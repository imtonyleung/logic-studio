import React, { useEffect, useRef, useState, forwardRef, useImperativeHandle } from 'react';
import * as zrender from 'zrender';
import type { ViewNode, ViewEdge } from '../../bridge/to-view';
import { nodeToSpecs, edgeToSpecs } from './specs';
import { createShapeFromSpec } from './specElements';
import { getCssVar } from '../../utils/theme';
import { computeSwimlaneLayout, type SwimlaneLayout } from '../swimlane-layout';

export interface NodeMove {
  id: string;
  x: number;
  y: number;
  /** 拖拽后自动归属的泳道（发生变化时提交） */
  lane?: string;
}

interface Props {
  nodes: ViewNode[];
  edges: ViewEdge[];
  /** 选中节点 ID（单选兼容；多选时用 selectedIds） */
  selectedId?: string | null;
  /** 多选节点 ID 列表（优先于 selectedId） */
  selectedIds?: string[];
  onSelect: (id: string | null) => void;
  /** 框选结果回调（rubber-band 多选） */
  onMultiSelect?: (ids: string[]) => void;
  onDoubleClick?: () => void;
  /** 折叠/展开子流程（双击时触发，返回 nodeId） */
  onCollapseToggle?: (nodeId: string) => void;
  /** 点击跨页边导航 */
  onNavigatePage?: (pageId: string) => void;
  /**
   * 画布右键菜单（2.4.1）：命中节点返回其 ID 列表 + 逻辑坐标 + 屏幕坐标；
   * 空白处 nodeIds 为空数组。调用方负责渲染菜单。
   */
  onContextMenu?: (info: { pageX: number; pageY: number; x: number; y: number; nodeIds: string[] }) => void;
  /** zr 初始化完成后回调，供外部获取 zr 实例（用于 PNG 导出等） */
  onZrReady?: (zr: zrender.ZRenderType) => void;
  /** 当前缩放比例（受控） */
  zoom?: number;
  /** 当前 X 平移偏移（受控） */
  originX?: number;
  /** 当前 Y 平移偏移（受控） */
  originY?: number;
  /** 缩放变化回调（zoom, originX, originY） */
  onZoomChange?: (zoom: number, originX: number, originY: number) => void;
  /** 平移变化回调（originX, originY） */
  onPanChange?: (originX: number, originY: number) => void;
  /** 容器尺寸变化回调（width, height） */
  onSizeChange?: (width: number, height: number) => void;
  /** 拖拽吸附网格大小（<=0 禁用网格吸附），默认 20 */
  gridSize?: number;
  /** 拖拽结束提交移动（接入命令系统） */
  onMoveCommit?: (moves: NodeMove[]) => void;
  /** 端口拖出创建连线（接入命令系统） */
  onEdgeCreate?: (conn: { source: string; sourceHandle?: string; target: string; targetHandle?: string }) => void;
  /** 泳道列表（flowchart 泳道图，可选） */
  lanes?: any[];
  /** 阶段列表（可选） */
  phases?: any[];
  /** 只读模式：禁止拖拽/选择 */
  readOnly?: boolean;
  /** 是否显示自动生成的图例（画布右下角说明牌） */
  showLegend?: boolean;
  /**
   * 画布容器背景色。默认 var(--lsd-bg)。
   * 主编辑器与 CanvasGrid 叠层场景传 'transparent'，
   * 让网格层（zIndex=1）在画布内容下方透出，而不是叠在节点上方。
   */
  background?: string;
  /** 画布容器层叠序。主编辑器传 2（高于 CanvasGrid 的 1），默认不设置保持原样 */
  zIndex?: number;
}

export const CanvasStage = forwardRef(function CanvasStage({
  nodes,
  edges,
  selectedId,
  selectedIds,
  onSelect,
  onMultiSelect,
  onDoubleClick,
  onCollapseToggle,
  onNavigatePage,
  onContextMenu,
  onZrReady,
  zoom = 1,
  originX = 0,
  originY = 0,
  onZoomChange,
  onPanChange,
  onSizeChange,
  gridSize = 20,
  onMoveCommit,
  onEdgeCreate,
  lanes = [],
  phases = [],
  readOnly = false,
  showLegend = false,
  background,
  zIndex,
}: Props, ref) {
  const containerRef = useRef<HTMLDivElement>(null);
  const zrRef = useRef<zrender.ZRenderType | null>(null);
  /** 根视图变换容器组（缩放 zoom 与平移 originX/originY 统一作用于此） */
  const rootGroupRef = useRef<zrender.Group | null>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const originXRef = useRef(originX);
  originXRef.current = originX;
  const originYRef = useRef(originY);
  originYRef.current = originY;
  const isSpacePressedRef = useRef(false);
  const elementsRef = useRef<Map<string, zrender.Element>>(new Map());
  /** node.id → 该节点全部顶层元素（shape/label/badge/子流程 group），拖拽时增量整体平移 */
  const nodeElsRef = useRef<Map<string, zrender.Element[]>>(new Map());
  /** edge.id → 该边全部元素（折线+箭头+跨页导航），拖拽中局部替换相连边 */
  const edgeElsRef = useRef<Map<string, zrender.Element[]>>(new Map());
  /** 处于流动动画状态的连线元素集合（供全局 RAF 驱动滚动） */
  const animatingElsRef = useRef<Set<zrender.Element>>(new Set());
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const selectedIdRef = useRef(selectedId);
  const selectedIdsRef = useRef<string[]>(selectedIds || []);
  /** 最新 props 供一次性绑定的 zr 事件读取（避免闭包过期） */
  const propsRef = useRef({ readOnly, gridSize, onSelect, onMoveCommit });
  propsRef.current = { readOnly, gridSize, onSelect, onMoveCommit };
  /** 拖拽刚刚结束标志位，防止拖动释放时的紧随 click 事件误触发点击选中/取消 */
  const dragJustEndedRef = useRef(false);
  /** 刚刚在 mouseup 阶段完成单选的节点 ID，防止紧随其后的 zr.on('click') 因图元重建误判定为空白取消选中 */
  const lastClickedNodeIdRef = useRef<string | null>(null);
  /** 刚刚点击选中的连线 ID，防止紧随其后的空白画布事件误取消连线选中 */
  const lastClickedEdgeIdRef = useRef<string | null>(null);
  /** 节点拖拽状态（v5 脏矩形增量：drift 平移节点元素 + setShape 重路由相连边，零重建） */
  const dragRef = useRef<null | {
    nodeId: string;
    /** 被拖节点全部顶层元素引用（nodeElsRef 快照；拖拽中不重建故引用持续有效） */
    els: zrender.Element[];
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    /** 起拖后累计位移（drift 按相对增量调用；也用于去重与最终吸附） */
    lastDx: number;
    lastDy: number;
    /** 已越过起拖阈值（≥4px），避免点击抖动被提交成误移动 */
    moved: boolean;
  }>(null);

  // 暴露 focusNode 方法供 Viewer 深链使用
  useImperativeHandle(ref, () => ({
    focusNode: (nodeId: string) => {
      const zr = zrRef.current;
      if (!zr) return;
      const node = nodesRef.current.find(n => n.id === nodeId);
      if (!node) return;
      // 计算节点中心坐标
      const cx = node.position.x + (node.width || 120) / 2;
      const cy = node.position.y + (node.height || 60) / 2;
      // 平移到视口中心
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const viewX = rect.width / 2 - cx;
      const viewY = rect.height / 2 - cy;
      // 使用 zrender 的内部方法（已验证可用）
      (zr as any).setZoomLevel && (zr as any).setZoomLevel(1);
      (zr as any).zoomTo && (zr as any).zoomTo(1, [viewX + cx, viewY + cy]);
    },
  }));

  // 订阅主题变化 → 重绘 canvas
  const [themeTick, setThemeTick] = useState(0);
  useEffect(() => {
    const observer = new MutationObserver(() => setThemeTick(t => t + 1));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  // 保持 ref 最新
  nodesRef.current = nodes;
  edgesRef.current = edges;
  selectedIdRef.current = selectedId;
  selectedIdsRef.current = selectedIds || [];

  /** 元素登记：按 key 分类收集，供拖拽局部重建后清理/重查 */
  const pushElLocal = (map: Map<string, zrender.Element[]>, key: string, el: zrender.Element | null) => {
    if (!el) return;
    const arr = map.get(key);
    if (arr) arr.push(el);
    else map.set(key, [el]);
  };

  /** 将图元统一添加到 rootGroup（若未初始化则回退 zr） */
  const addToStage = (el: zrender.Element | null) => {
    if (!el) return;
    if (rootGroupRef.current) {
      rootGroupRef.current.add(el);
    } else if (zrRef.current) {
      zrRef.current.add(el);
    }
  };

  /** 从舞台中移除图元 */
  const removeFromStage = (el: zrender.Element | null) => {
    if (!el) return;
    if (rootGroupRef.current) {
      rootGroupRef.current.remove(el);
    } else if (zrRef.current) {
      zrRef.current.remove(el);
    }
  };

  /** 挂载一条边（shape+箭头 → zr），拖拽局部重建与全量渲染共用保证视觉一致 */
  const mountEdge = (edge: ViewEdge, nodeById: Map<string, ViewNode>) => {
    const zrIns = zrRef.current;
    if (!zrIns) return;
    const isSelected = selectedIdsRef.current.includes(edge.id) || edge.id === selectedIdRef.current;
    const colorSelected = getCssVar('--lsd-accent', '#5fb7c4');
    const draw = edgeToSpecs(edge, nodeById);
    if (!draw) return;
    for (const spec of draw.shapes) {
      const shapeSpec = isSelected
        ? {
            ...spec,
            stroke: (spec as any).stroke ? colorSelected : (spec as any).stroke,
            fill: (spec as any).fill && (spec as any).fill !== 'none' && (spec as any).fill !== 'transparent' ? colorSelected : (spec as any).fill,
            lineWidth: (spec as any).lineWidth ? (spec as any).lineWidth + 1.5 : 3.5,
          }
        : spec;
      const el = createShapeFromSpec(shapeSpec);
      if (!el) continue;
      (el as any).attr('id', edge.id);
      (el as any).attr('cursor', 'pointer');
      (el as { __lsdEdgeId?: string }).__lsdEdgeId = edge.id;
      if (draw.animated && spec.kind === 'polyline') {
        (el as any).__lsdAnimated = true;
        animatingElsRef.current.add(el);
      }
      addToStage(el);
      pushElLocal(edgeElsRef.current, edge.id, el);
      if (spec.kind === 'polyline') elementsRef.current.set(edge.id, el);
    }
    // 跨页边：导航图标锚在源节点上
    if (draw.targetPageId) {
      const colorNav = getCssVar('--lsd-sem-cloud', '#d9b871');
      const sourceNode = nodeById.get(edge.source);
      if (sourceNode) {
        const { x, y } = sourceNode.position;
        const width = sourceNode.width ?? 120;
        const navIcon = new zrender.Text({
          style: { text: '⇢', x: x + width / 2, y: y - 16, fill: colorNav, fontSize: 14, align: 'center' },
        });
        (navIcon as any).attr('cursor', 'pointer');
        navIcon.on('click', () => onNavigatePage?.(draw.targetPageId!));
        addToStage(navIcon);
        elementsRef.current.set(`${edge.id}-nav`, navIcon);
        pushElLocal(nodeElsRef.current, edge.source, navIcon);
      }
    }
  };

  /** 挂载一个节点（shape+label+badge → zr），拖拽局部重建与全量渲染共用 */
  const mountNode = (node: ViewNode) => {
    const zrIns = zrRef.current;
    if (!zrIns) return;
    const readOnlyNow = propsRef.current.readOnly;
    const isSelected = selectedIdsRef.current.includes(node.id) || node.id === selectedIdRef.current;
    const draggable = !readOnlyNow && !(node.data as { locked?: boolean } | undefined)?.locked;
    const colorSelected = getCssVar('--lsd-accent', '#5fb7c4');
    const colorCollapse = getCssVar('--lsd-text-muted', '#8493a6');
    const draw = nodeToSpecs(node);

    // 遮罩层（Masking System，借鉴 archify 理念）：
    // 在实体节点最底层铺设一层当前主题面板实心底色（--lsd-panel-solid），彻底遮断底层穿行的杂线，保证文字与图标永远干净清晰
    if (node.type !== 'zone' && node.type !== 'boundary' && draw.shapes.length > 0) {
      const baseSpec = draw.shapes[0];
      const maskSpec = {
        ...baseSpec,
        fill: getCssVar('--lsd-panel-solid', '#ffffff'),
        stroke: 'none',
        lineWidth: 0,
        opacity: 1,
      };
      const maskEl = createShapeFromSpec(maskSpec);
      if (maskEl) {
        addToStage(maskEl);
        pushElLocal(nodeElsRef.current, node.id, maskEl);
      }
    }

    for (const spec of draw.shapes) {
      // 图标/装饰层（fill none 白线稿）保持自身描边；卡片底色层才做高亮描边
      const isDecorLayer = (spec as any).fill === 'none';
      const shapeSpec = isSelected && !isDecorLayer
        ? { ...spec, stroke: colorSelected, lineWidth: (spec as any).lineWidth ? (spec as any).lineWidth + 2 : 3 }
        : spec;
      const el = createShapeFromSpec(shapeSpec);
      if (!el) continue;
      (el as any).attr('id', node.id);
      (el as any).attr('cursor', draggable ? 'grab' : 'pointer');
      (el as { __lsdNodeId?: string }).__lsdNodeId = node.id;
      addToStage(el);
      elementsRef.current.set(node.id, el);
      pushElLocal(nodeElsRef.current, node.id, el);
    }
    // 文字标签
    if (draw.label) {
      const labelEl = createShapeFromSpec(draw.label);
      if (labelEl) {
        (labelEl as any).attr('cursor', draggable ? 'grab' : 'pointer');
        (labelEl as { __lsdNodeId?: string }).__lsdNodeId = node.id;
        addToStage(labelEl);
        pushElLocal(nodeElsRef.current, node.id, labelEl);
      }
    }
    // 为多边形（菱形 decision / 梯形等）提供透明外接盒容差命中层，避免点击棱角外侧判定为点击空白
    const isPolygonOrPath = draw.shapes.some((s) => s.kind === 'polygon' || s.kind === 'path');
    if (isPolygonOrPath) {
      const hitBox = new zrender.Rect({
        shape: {
          x: node.position.x,
          y: node.position.y,
          width: node.width ?? 120,
          height: node.height ?? 60,
        },
        style: {
          fill: 'transparent',
          stroke: 'none',
        },
      });
      (hitBox as any).attr('cursor', draggable ? 'grab' : 'pointer');
      (hitBox as { __lsdNodeId?: string }).__lsdNodeId = node.id;
      addToStage(hitBox);
      pushElLocal(nodeElsRef.current, node.id, hitBox);
    }
    // 折叠/展开指示器
    const hasChildren = node.data?.children && node.data.children.length > 0;
    if ((node.type === 'predefinedProcess' || hasChildren) && node.data) {
      const { x, y } = node.position;
      const width = node.width ?? 120;
      const collapsed = node.data.collapsed === true;
      const badge = new zrender.Text({
        style: {
          text: collapsed ? '▶' : '▼',
          x: x + width - 14,
          y: y + 4,
          fill: colorCollapse,
          fontSize: 10,
          align: 'right',
        },
      });
      (badge as any).attr('cursor', 'pointer');
      badge.on('click', () => onCollapseToggle?.(node.id));
      addToStage(badge);
      elementsRef.current.set(`${node.id}-collapse`, badge);
      // 徽标不打 __lsdNodeId：保留自身折叠点击；随节点组收集（重建时一并清理）
      pushElLocal(nodeElsRef.current, node.id, badge);
    }
  };

  /** 绘制泳道与阶段底图（放置于 rootGroup 最底层） */
  const renderSwimlaneBackground = (layout: SwimlaneLayout) => {
    const borderColor = getCssVar('--lsd-border', '#334155');
    const headerBg = getCssVar('--lsd-panel-solid', '#1e293b');
    const textColor = getCssVar('--lsd-text', '#e2e8f0');
    const altRowBg = getCssVar('--lsd-panel', '#0f172a');

    // 1. 绘制水平泳道 (Lanes)
    layout.lanes.forEach((lane, idx) => {
      // 泳道内容区主体背景（从 x: LANE_HEADER_W 开始向右延伸）
      const laneBody = new zrender.Rect({
        shape: {
          x: lane.content.x,
          y: lane.content.y,
          width: lane.content.width,
          height: lane.content.height,
        },
        style: {
          fill: idx % 2 === 0 ? 'transparent' : altRowBg,
          stroke: borderColor,
          lineWidth: 1,
          lineDash: [4, 4],
        },
        silent: true,
      });
      addToStage(laneBody);

      // 泳道左侧固定角色铭牌背景（严格锁定在 x: 0 ~ LANE_HEADER_W，绝不再横贯全图正中央）
      const headerBox = new zrender.Rect({
        shape: {
          x: lane.header.x,
          y: lane.header.y,
          width: lane.header.width,
          height: lane.header.height,
        },
        style: {
          fill: headerBg,
          stroke: borderColor,
          lineWidth: 1.5,
        },
        silent: true,
      });
      addToStage(headerBox);

      // 泳道左侧角色文字铭牌（在左侧 150px 宽的立式铭牌内居中自动折行）
      const headerText = new zrender.Text({
        style: {
          text: lane.name,
          x: lane.header.x + lane.header.width / 2,
          y: lane.header.y + lane.header.height / 2,
          fill: textColor,
          fontSize: 13,
          fontWeight: 600,
          align: 'center',
          verticalAlign: 'middle',
          width: lane.header.width - 24,
          overflow: 'break',
        },
        silent: true,
      });
      addToStage(headerText);
    });

    // 2. 绘制业务阶段表头与垂直分割线 (Phases)
    if (layout.phases && layout.phases.length > 0) {
      layout.phases.forEach((phase) => {
        // 阶段顶部表头背景（从 x: LANE_HEADER_W 开始向右排布）
        const phaseHeader = new zrender.Rect({
          shape: {
            x: phase.rect.x,
            y: phase.rect.y,
            width: phase.rect.width,
            height: phase.rect.height,
          },
          style: {
            fill: headerBg,
            stroke: borderColor,
            lineWidth: 1.2,
          },
          silent: true,
        });
        addToStage(phaseHeader);

        // 阶段文字
        const phaseText = new zrender.Text({
          style: {
            text: phase.name,
            x: phase.rect.x + phase.rect.width / 2,
            y: phase.rect.y + phase.rect.height / 2,
            fill: textColor,
            fontSize: 12,
            fontWeight: 600,
            align: 'center',
            verticalAlign: 'middle',
          },
          silent: true,
        });
        addToStage(phaseText);

        // 阶段垂直贯穿分割虚线（自阶段左边界垂直延伸到底部）
        const phaseLine = new zrender.Line({
          shape: {
            x1: phase.rect.x,
            y1: phase.rect.y + phase.rect.height,
            x2: phase.rect.x,
            y2: layout.height,
          },
          style: {
            stroke: borderColor,
            lineWidth: 1,
            lineDash: [3, 3],
          },
          silent: true,
        });
        addToStage(phaseLine);
      });
    }
  };

  /** 渲染全部元素（nodes/edges/选中态全量重建；数据变化/初始化时调用） */
  const renderAll = () => {
    const zr = zrRef.current;
    if (!zr) return;
    const currentNodes = nodesRef.current;
    const currentEdges = edgesRef.current;
    zr.clear();

    // 创建根视图变换容器组，统一承载所有图元
    const rootGroup = new zrender.Group();
    rootGroupRef.current = rootGroup;
    rootGroup.attr({
      scaleX: zoomRef.current ?? 1,
      scaleY: zoomRef.current ?? 1,
      x: originXRef.current ?? 0,
      y: originYRef.current ?? 0,
    });
    zr.add(rootGroup);

    elementsRef.current.clear();
    nodeElsRef.current.clear();
    edgeElsRef.current.clear();
    animatingElsRef.current.clear();

    // 1. 最底层：绘制泳道与阶段底图
    if (lanes && lanes.length > 0) {
      const layout = computeSwimlaneLayout(currentNodes, lanes, phases);
      if (layout) {
        renderSwimlaneBackground(layout);
      }
    }

    const nodeById = new Map<string, ViewNode>(currentNodes.map((n) => [n.id, n]));
    // 2. 垫底绘制容器节点与边，实体节点在上
    for (const edge of currentEdges) mountEdge(edge, nodeById);
    const containerNodes = currentNodes.filter((n) => n.type === 'zone' || n.type === 'boundary');
    const regularNodes = currentNodes.filter((n) => n.type !== 'zone' && n.type !== 'boundary');
    for (const node of [...containerNodes, ...regularNodes]) mountNode(node);
    zr.refreshImmediately();
  };

  /** 命中元素沿 parent 链向上找所属节点（子流程 Group 的内部子图元 → Group 上的 __lsdNodeId） */
  const resolveNodeId = (target: unknown): string | null => {
    let el = target as (zrender.Element & { __lsdNodeId?: string }) | null | undefined;
    while (el) {
      if (el.__lsdNodeId) return el.__lsdNodeId;
      el = el.parent as (zrender.Element & { __lsdNodeId?: string }) | null | undefined;
    }
    return null;
  };

  /** 命中元素沿 parent 链向上找所属连线 */
  const resolveEdgeId = (target: unknown): string | null => {
    let el = target as (zrender.Element & { __lsdEdgeId?: string }) | null | undefined;
    while (el) {
      if (el.__lsdEdgeId) return el.__lsdEdgeId;
      el = el.parent as (zrender.Element & { __lsdEdgeId?: string }) | null | undefined;
    }
    return null;
  };

  /**
   * 原地更新一条边的几何（拖拽重路由用）：按 nodeById 重算路由 spec，setShape 更新既有元素
   * （polyline/polygon/ellipse 点与位置），不 remove/add、不重建 → 脏矩形只重绘该边区域。
   * 元素数/类型与 spec 不匹配时（异常态）回退到整边重建。
   */
  const updateEdgeEls = (edge: ViewEdge, nodeById: Map<string, ViewNode>) => {
    const zrIns = zrRef.current;
    if (!zrIns) return;
    const draw = edgeToSpecs(edge, nodeById);
    if (!draw) return;
    const els = edgeElsRef.current.get(edge.id);
    if (!els || els.length !== draw.shapes.length) {
      // 回退：移除旧元素重建（仅异常时发生）
      const old = edgeElsRef.current.get(edge.id);
      if (old) for (const o of old) {
        animatingElsRef.current.delete(o);
        removeFromStage(o);
      }
      edgeElsRef.current.delete(edge.id);
      const prevNav = elementsRef.current.get(`${edge.id}-nav`);
      if (prevNav) removeFromStage(prevNav);
      elementsRef.current.delete(edge.id);
      elementsRef.current.delete(`${edge.id}-nav`);
      mountEdge(edge, nodeById);
      return;
    }
    draw.shapes.forEach((spec, i) => {
      const el = els[i] as any;
      if (!el) return;
      const sh = el.shape || {};
      if (spec.kind === 'polyline' || spec.kind === 'polygon') {
        if (sh && sh.points) el.setShape({ points: spec.points });
      } else if (spec.kind === 'ellipse') {
        if (sh && sh.cx != null) el.setShape({ cx: spec.cx, cy: spec.cy, rx: spec.rx, ry: spec.ry });
      }
      el.dirty();
    });
    // 跨页导航图标锚在源节点，随源节点 drift 平移，无需处理
  };

  /** 拖拽中强制画布同步重绘 */
  const incrementalRefresh = () => {
    const zrIns = zrRef.current;
    if (!zrIns) return;
    zrIns.refreshImmediately();
  };

  // ── 初始化 zrender ──────────────────────────────────────────────────────
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // 采用标准渲染，关闭脏矩形裁剪，保证所有形状图元绘制绝对可靠、零漏画、永不消失
    const zr = zrender.init(container);
    zrRef.current = zr;

    // 通知外部 zr 实例已就绪（用于 PNG 导出等）
    onZrReady?.(zr);

    // 监听缩放/平移变化 → 回调父组件
    zr.on('dzrchange', () => {
      const t = (zr as any).transform;
      if (!t) return;
      const zoom = t[0];
      const originX = -(t[4] * zoom);
      const originY = -(t[5] * zoom);
      onZoomChange?.(zoom, originX, originY);
      onPanChange?.(originX, originY);
    });

    renderAll();

    // 边/节点点击（单一事实来源：统一由 click 事件处理空白取消；节点选中由 mouseup 与 click 双保险）
    zr.on('click', (e: any) => {
      if (dragJustEndedRef.current) {
        dragJustEndedRef.current = false;
        return;
      }
      if (lastClickedNodeIdRef.current) {
        lastClickedNodeIdRef.current = null;
        return;
      }
      if (lastClickedEdgeIdRef.current) {
        lastClickedEdgeIdRef.current = null;
        return;
      }
      const nid = resolveNodeId(e?.target);
      if (nid) {
        propsRef.current.onSelect?.(nid);
        return;
      }
      const eid = resolveEdgeId(e?.target);
      if (eid) {
        propsRef.current.onSelect?.(eid);
        return;
      }
      propsRef.current.onSelect?.(null);
    });

    // ── 节点拖拽（v5 增量）：起拖 → 节点元素 drift 平移 + 相连边 setShape 重路由 → mouseup 提交 ──
    // 依赖 useDirtyRect 脏矩形增量刷新：每帧只重绘变化元素的新旧位置小区域，零 remove/add、零整层重绘。
    // （演进：v1 全量重建=卡顿闪烁；v2/v3 drift 但 useDirtyRect=false=整层重绘路径不可靠/中间帧丢；
    //  v4 局部重建+paintAll=每帧整层清空重绘=闪烁且开销大。v5 为资源最小且不闪的最终形态。）
    // 注意：mousedown 不调用 onSelect（会触发 React 全量重建使元素引用失效），选中统一在 mouseup 处理。
    const onDocMouseMove = (ev: MouseEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const curZoom = zoomRef.current ?? 1;
      const dx = (ev.clientX - d.startX) / curZoom;
      const dy = (ev.clientY - d.startY) / curZoom;
      if (!d.moved) {
        // 起拖阈值：移动 <4px 视为点击，不产生位移
        if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
        d.moved = true;
      }
      ev.preventDefault?.();
      if (dx === d.lastDx && dy === d.lastDy) return;
      const incX = dx - d.lastDx;
      const incY = dy - d.lastDy;
      d.lastDx = dx;
      d.lastDy = dy;
      // 1) 节点元素整体平移（drift 自动 markRedraw → 脏矩形只重绘其新旧区域）
      const els = d.els;
      for (let k = 0; k < els.length; k++) els[k].drift(incX, incY);
      // 2) 相连边实时重路由：原地 setShape 更新（不重建）
      const tempNodes = nodesRef.current.map((n) =>
        n.id === d.nodeId ? { ...n, position: { x: d.origX + dx, y: d.origY + dy } } : n,
      );
      const tempNodeById = new Map<string, ViewNode>(tempNodes.map((n) => [n.id, n]));
      for (const edge of edgesRef.current) {
        if (edge.source === d.nodeId || edge.target === d.nodeId) updateEdgeEls(edge, tempNodeById);
      }
      // 3) 脏矩形同步增量重绘
      incrementalRefresh();
    };

    const endDrag = () => {
      document.removeEventListener('mousemove', onDocMouseMove);
      document.removeEventListener('mouseup', endDrag);
      window.removeEventListener('blur', endDrag);
      const d = dragRef.current;
      dragRef.current = null;
      if (!d) return;
      const nodeId = d.nodeId;
      // 单击（未越阈值）：无位移，立即派发单选；同时打标保护，防止随后原生的 click 事件误判定为空白取消
      if (!d.moved) {
        lastClickedNodeIdRef.current = nodeId;
        propsRef.current.onSelect?.(nodeId);
        return;
      }
      // 真实发生了拖拽位移：打标防止随后浏览器派发的 click 事件误触发选择/取消
      dragJustEndedRef.current = true;
      // 最终坐标对齐网格（提交吸附值；画布元素同步吸附消除释放跳变）
      const gs = propsRef.current.gridSize > 0 ? propsRef.current.gridSize : 0;
      const fx = gs > 0 ? Math.round((d.origX + d.lastDx) / gs) * gs : d.origX + d.lastDx;
      const fy = gs > 0 ? Math.round((d.origY + d.lastDy) / gs) * gs : d.origY + d.lastDy;
      const els = d.els;
      const alignX = fx - (d.origX + d.lastDx);
      const alignY = fy - (d.origY + d.lastDy);
      for (let k = 0; k < els.length; k++) els[k].drift(alignX, alignY);
      const alignedNodes = nodesRef.current.map((n) =>
        n.id === nodeId ? { ...n, position: { x: fx, y: fy } } : n,
      );
      const alignedById = new Map<string, ViewNode>(alignedNodes.map((n) => [n.id, n]));
      for (const edge of edgesRef.current) {
        if (edge.source === nodeId || edge.target === nodeId) updateEdgeEls(edge, alignedById);
      }
      incrementalRefresh();
      propsRef.current.onSelect?.(nodeId);
      // 有实际位移才提交命令（UpdateNodeCommand → 一条历史，可撤销/重做）；未跨网格线自动归位不产生历史
      if (fx !== d.origX || fy !== d.origY) {
        propsRef.current.onMoveCommit?.([{ id: nodeId, x: fx, y: fy }]);
      }
    };
    const onZrMouseDown = (e: any) => {
      if (propsRef.current.readOnly) return;
      const edgeId = resolveEdgeId(e?.target);
      if (edgeId) {
        lastClickedEdgeIdRef.current = edgeId;
        propsRef.current.onSelect?.(edgeId);
        return;
      }
      const nodeId = resolveNodeId(e?.target);
      if (!nodeId) return;
      const node = nodesRef.current.find((n) => n.id === nodeId);
      if (!node || (node.data as { locked?: boolean } | undefined)?.locked) return;
      const native = (e as any)?.event as MouseEvent | undefined;
      if (!native) return;
      // 记录节点全部顶层元素引用（拖拽全程不重建，引用保持有效；选中放到 mouseup，避免中途 React 重建）
      const els = nodeElsRef.current.get(nodeId) ?? [];
      dragRef.current = {
        nodeId,
        els,
        startX: native.clientX,
        startY: native.clientY,
        origX: node.position.x,
        origY: node.position.y,
        moved: false,
        lastDx: 0,
        lastDy: 0,
      };
      document.addEventListener('mousemove', onDocMouseMove);
      document.addEventListener('mouseup', endDrag);
      // 兜底：鼠标拖出窗口（在浏览器外松开）时结束拖拽
      window.addEventListener('blur', endDrag);
      // 注意：切勿在此调用 native.preventDefault()，否则浏览器会取消随后的原生 click 事件派发，导致 zr.on('click') 无法触发节点选中
    };
    zr.on('mousedown', onZrMouseDown);



    return () => {
      document.removeEventListener('mousemove', onDocMouseMove);
      document.removeEventListener('mouseup', endDrag);
      window.removeEventListener('blur', endDrag);
      zr.off('mousedown', onZrMouseDown);
      zr.dispose();
      zrRef.current = null;
      rootGroupRef.current = null;
    };
  }, []); // 只初始化一次

  // 外部受控 zoom / originX / originY 发生变化时，实时驱动根视图变换组，图元与标尺完全联动
  useEffect(() => {
    const rootGroup = rootGroupRef.current;
    if (!rootGroup) return;
    rootGroup.attr({
      scaleX: zoom,
      scaleY: zoom,
      x: originX,
      y: originY,
    });
    zrRef.current?.refreshImmediately();
  }, [zoom, originX, originY]);

  // 监听鼠标滚轮平滑缩放与空格/中键画布自由平移（Pan）
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const curOriginX = originXRef.current ?? 0;
      const curOriginY = originYRef.current ?? 0;

      // 1. Shift + 滚轮 或 触控板水平滑动：横向快速平移画布（左右快速漫游大图）
      if (e.shiftKey || (Math.abs(e.deltaX) > 0 && Math.abs(e.deltaX) >= Math.abs(e.deltaY))) {
        const delta = e.deltaX !== 0 ? e.deltaX : e.deltaY;
        const nextOriginX = Math.round(curOriginX - delta * 1.2);
        onPanChange?.(nextOriginX, curOriginY);
        return;
      }

      // 2. 普通垂直滚轮：以鼠标当前光标所在点为中心锚定平滑缩放
      const rect = container.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const curZoom = zoomRef.current ?? 1;
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      const newZoom = Math.max(0.08, Math.min(5.0, Number((curZoom * factor).toFixed(3))));

      const logicX = (mouseX - curOriginX) / curZoom;
      const logicY = (mouseY - curOriginY) / curZoom;

      const newOriginX = Math.round(mouseX - logicX * newZoom);
      const newOriginY = Math.round(mouseY - logicY * newZoom);

      onZoomChange?.(newZoom, newOriginX, newOriginY);
      onPanChange?.(newOriginX, newOriginY);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isSpacePressedRef.current && (e.target as HTMLElement).tagName !== 'INPUT' && (e.target as HTMLElement).tagName !== 'TEXTAREA') {
        isSpacePressedRef.current = true;
        container.style.cursor = 'grab';
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        isSpacePressedRef.current = false;
        container.style.cursor = '';
      }
    };

    let isPanning = false;
    let panMoved = false;
    let startX = 0;
    let startY = 0;
    let startOriginX = 0;
    let startOriginY = 0;

    const handleMouseDown = (e: MouseEvent) => {
      // 只要没有击中节点或连线（dragRef/lastClickedEdgeId/lastClickedNodeId 均为空），空白处左键(0)、中键(1)、右键(2)或空格键才拖动画布
      const isTargetHit = Boolean(dragRef.current) || Boolean(lastClickedEdgeIdRef.current) || Boolean(lastClickedNodeIdRef.current);
      if (!isTargetHit) {
        // 空白处支持左键、中键、右键拖动画布
        if (e.button === 0 || e.button === 1 || e.button === 2 || isSpacePressedRef.current) {
          isPanning = true;
          panMoved = false;
          startX = e.clientX;
          startY = e.clientY;
          startOriginX = originXRef.current ?? 0;
          startOriginY = originYRef.current ?? 0;
          container.style.cursor = 'grabbing';
          if (e.button === 1 || e.button === 2 || isSpacePressedRef.current) {
            e.preventDefault();
          }
        }
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!isPanning) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        panMoved = true;
      }
      const nextOriginX = Math.round(startOriginX + dx);
      const nextOriginY = Math.round(startOriginY + dy);
      onPanChange?.(nextOriginX, nextOriginY);
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (isPanning) {
        isPanning = false;
        container.style.cursor = isSpacePressedRef.current ? 'grab' : '';
        // 确保纯点击空白处且没有命中任何图元时才取消选中
        if (!panMoved && e.button === 0 && !lastClickedEdgeIdRef.current && !lastClickedNodeIdRef.current) {
          propsRef.current.onSelect?.(null);
        }
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      // 如果右键进行了拖拽平移，阻止弹出系统右键菜单
      if (panMoved) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    container.addEventListener('mousedown', handleMouseDown);
    container.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      container.removeEventListener('wheel', handleWheel);
      container.removeEventListener('mousedown', handleMouseDown);
      container.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [onZoomChange, onPanChange]);

  // ── ResizeObserver 修复容器尺寸 bug ─────────────────────────────────────
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          zrRef.current?.resize({ width, height });
          renderAll();
          onSizeChange?.(width, height);
        }
      }
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // ── 数据变化时重绘 ─────────────────────────────────────────────────────
  useEffect(() => {
    renderAll();
  }, [nodes, edges, selectedId, selectedIds]);

  // ── 连线流动光效动画帧循环（基于 lineDashOffset 滚动） ─────────────────────────
  useEffect(() => {
    let animId: number | null = null;
    let lastTime = performance.now();

    const loop = (time: number) => {
      const dt = Math.min((time - lastTime) / 1000, 0.1);
      lastTime = time;
      const zr = zrRef.current;
      const animating = animatingElsRef.current;

      if (zr && animating.size > 0) {
        // 速度：每秒向前流动 24 像素（对应 8,6 周期即 14px，平滑前进）
        const offsetDelta = 24 * dt;
        animating.forEach((el: any) => {
          if (el && el.style) {
            const cur = el.style.lineDashOffset ?? 0;
            el.style.lineDashOffset = (cur - offsetDelta) % 14;
            el.dirty();
          }
        });
        zr.refreshImmediately();
      }

      if (animating.size > 0) {
        animId = requestAnimationFrame(loop);
      } else {
        animId = null;
      }
    };

    if (animatingElsRef.current.size > 0) {
      animId = requestAnimationFrame(loop);
    }

    return () => {
      if (animId != null) cancelAnimationFrame(animId);
    };
  }, [edges]);

  // ── 双击事件（折叠/展开） ──────────────────────────────────────────────
  useEffect(() => {
    const zr = zrRef.current;
    if (!zr) return;

    const dblClickHandler = (e: any) => {
      const nodeId = resolveNodeId(e?.target);
      if (nodeId) {
        const node = nodesRef.current.find((n) => n.id === nodeId);
        if (node && (node.type === 'predefinedProcess' || (node.data?.children?.length ?? 0) > 0)) {
          onCollapseToggle?.(nodeId);
          return;
        }
      }
      onDoubleClick?.();
    };

    zr.on('dblclick', dblClickHandler);

    return () => {
      zr.off('dblclick', dblClickHandler);
    };
  }, [onDoubleClick, onCollapseToggle]);

  // ── 键盘快捷键 ─────────────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onSelect(null);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onSelect]);

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height: '100%',
        background: background ?? 'var(--lsd-bg)',
        position: 'relative',
        overflow: 'hidden',
        ...(zIndex !== undefined ? { zIndex } : {}),
      }}
    />
  );
});

export default CanvasStage;
