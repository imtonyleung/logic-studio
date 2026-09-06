import React, { useEffect, useRef, useState, forwardRef, useImperativeHandle } from 'react';
import * as zrender from 'zrender';
// zrender 6 ESM 下 painter 需显式注册（all.js 注册副作用在打包时被 tree-shake，
// 否则 zrender.init() 时报 "qe[o] is not a constructor"，painter 注册表为空）
import 'zrender/lib/canvas/canvas';
import type { ViewNode, ViewEdge } from '../../bridge/to-view';
import { nodeToSpecs, edgeToSpecs } from './specs';
import { getCssVar } from '../../utils/theme';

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
}

/** 将 ShapeSpec 转换为 zrender 元素 */
function createShapeFromSpec(spec: any): zrender.Element | null {
  switch (spec.kind) {
    case 'rect': {
      const rect = new zrender.Rect({
        shape: {
          x: spec.x,
          y: spec.y,
          width: spec.width,
          height: spec.height,
          r: spec.r ?? 0,
        },
        style: {
          fill: spec.fill ?? 'transparent',
          stroke: spec.stroke ?? 'none',
          lineWidth: spec.lineWidth ?? 1,
          opacity: spec.opacity ?? 1,
          // B6：虚线矩形（zone 容器、用户虚线样式）
          ...(spec.dashArray ? { lineDash: spec.dashArray.split(',').map(Number) } : {}),
        },
      });
      return rect;
    }
    case 'ellipse': {
      return new zrender.Ellipse({
        shape: { cx: spec.cx, cy: spec.cy, rx: spec.rx, ry: spec.ry },
        style: {
          fill: spec.fill ?? 'transparent',
          stroke: spec.stroke ?? 'none',
          lineWidth: spec.lineWidth ?? 1,
          opacity: spec.opacity ?? 1,
        },
      });
    }
    case 'polygon': {
      return new zrender.Polygon({
        shape: { points: spec.points },
        style: {
          fill: spec.fill ?? 'transparent',
          stroke: spec.stroke ?? 'none',
          lineWidth: spec.lineWidth ?? 1,
          opacity: spec.opacity ?? 1,
        },
      });
    }
    case 'polyline': {
      return new zrender.Polyline({
        shape: { points: spec.points },
        style: {
          stroke: spec.stroke ?? '#64748b',
          lineWidth: spec.lineWidth ?? 2,
          opacity: spec.opacity ?? 1,
          ...(spec.dashArray ? { lineDash: spec.dashArray.split(',').map(Number) } : {}),
        },
      });
    }
    case 'path': {
      // 自定义形状 / C7 图标素材：从 path d 物化为 zrender path 元素（0,0 基准，平移至 x,y）
      const el = zrender.path.createFromString(spec.d ?? '');
      el.setStyle({
        fill: spec.fill ?? 'none',
        stroke: spec.stroke ?? 'none',
        lineWidth: spec.lineWidth ?? 1.5,
        opacity: spec.opacity ?? 1,
      });
      el.x = spec.x ?? 0;
      el.y = spec.y ?? 0;
      return el;
    }
    case 'subprocess': {
      // 子流程：矩形 + 内部两条竖线（预定义处理符号）
      const group = new zrender.Group();
      const { x, y, width, height, innerLines = 2 } = spec;
      const lineSpacing = width / (innerLines + 1);

      // 外框矩形
      const frame = new zrender.Rect({
        shape: { x, y, width, height, r: 0 },
        style: {
          fill: spec.fill ?? 'transparent',
          stroke: spec.stroke ?? '#475569',
          lineWidth: spec.lineWidth ?? 1.5,
          opacity: spec.opacity ?? 1,
        },
      });
      group.add(frame);

      // 内部竖线
      for (let i = 1; i <= innerLines; i++) {
        const lineX = x + i * lineSpacing;
        const line = new zrender.Line({
          shape: { x1: lineX, y1: y + 4, x2: lineX, y2: y + height - 4 },
          style: {
            stroke: spec.stroke ?? '#475569',
            lineWidth: spec.lineWidth ?? 1,
            opacity: spec.opacity ?? 0.7,
          },
        });
        group.add(line);
      }
      return group;
    }
    case 'text': {
      return new zrender.Text({
        style: {
          text: spec.text,
          x: spec.x,
          y: spec.y,
          fill: spec.fill ?? '#0f172a',
          fontSize: spec.fontSize ?? 13,
          fontWeight: spec.fontWeight,
          fontFamily: spec.fontFamily,
          align: spec.align ?? 'left',
          // B6：支持 top/middle/bottom 垂直对齐（zone 顶部标签、上下标签位）
          verticalAlign:
            spec.baseline === 'top' ? 'top'
            : spec.baseline === 'bottom' ? 'bottom'
            : 'middle',
        },
      });
    }
    default:
      return null;
  }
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
}: Props, ref) {
  const containerRef = useRef<HTMLDivElement>(null);
  const zrRef = useRef<zrender.ZRenderType | null>(null);
  const elementsRef = useRef<Map<string, zrender.Element>>(new Map());
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const selectedIdRef = useRef(selectedId);
  const selectedIdsRef = useRef<string[]>(selectedIds || []);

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

  /** 渲染全部元素 */
  const renderAll = () => {
    const zr = zrRef.current;
    if (!zr) return;

    const currentNodes = nodesRef.current;
    const currentEdges = edgesRef.current;
    const currentSelectedId = selectedIdRef.current;
    const currentSelectedIds = selectedIdsRef.current;

    // 读取主题实际色值（canvas 绘制无法直接用 var()）
    const colorSelected = getCssVar('--lsd-accent', '#5fb7c4');
    const colorNav = getCssVar('--lsd-sem-cloud', '#d9b871');
    const colorCollapse = getCssVar('--lsd-text-muted', '#8493a6');

    zr.clear();
    elementsRef.current.clear();

    const nodeById = new Map<string, ViewNode>(currentNodes.map((n) => [n.id, n]));

    // 渲染边
    for (const edge of currentEdges) {
      const draw = edgeToSpecs(edge, nodeById);
      if (!draw) continue;
      for (const spec of draw.shapes) {
        const el = createShapeFromSpec(spec);
        if (el) {
          (el as any).attr('id', edge.id);
          (el as any).attr('cursor', 'pointer');
          // 动画边（虚线流动）：标记折线元素，供 GIF 导出逐帧驱动
          if (draw.animated && spec.kind === 'polyline') {
            (el as any).__lsdAnimated = true;
          }
          zr.add(el);
          elementsRef.current.set(edge.id, el);
        }
      }
      // 跨页边：在起点添加导航图标
      if (draw.targetPageId) {
        const sourceNode = nodeById.get(edge.source);
        if (sourceNode) {
          const { x, y } = sourceNode.position;
          const width = sourceNode.width ?? 120;
          const navIcon = new zrender.Text({
            style: {
              text: '⇢',
              x: x + width / 2,
              y: y - 16,
              fill: colorNav,
              fontSize: 14,
              align: 'center',
            },
          });
          (navIcon as any).attr('cursor', 'pointer');
          navIcon.on('click', () => onNavigatePage?.(draw.targetPageId!));
          zr.add(navIcon);
          elementsRef.current.set(`${edge.id}-nav`, navIcon);
        }
      }
    }

    // 渲染节点（B6：zone 容器垫底先绘制，避免盖住其内部节点）
    const zoneNodes = currentNodes.filter((n) => n.type === 'zone');
    const regularNodes = currentNodes.filter((n) => n.type !== 'zone');
    for (const node of [...zoneNodes, ...regularNodes]) {
      const draw = nodeToSpecs(node);
      const isSelected = currentSelectedIds?.includes(node.id) || node.id === currentSelectedId;

      for (const spec of draw.shapes) {
        // 图标/装饰层（fill none 白线稿）保持自身描边；卡片底色层才做选中高亮描边
        const isDecorLayer = (spec as any).fill === 'none';
        const shapeSpec = isSelected && !isDecorLayer
          ? { ...spec, stroke: colorSelected, lineWidth: (spec as any).lineWidth ? (spec as any).lineWidth + 2 : 3 }
          : spec;
        const el = createShapeFromSpec(shapeSpec);
        if (el) {
          (el as any).attr('id', node.id);
          (el as any).attr('cursor', 'pointer');
          zr.add(el);
          elementsRef.current.set(node.id, el);
        }
      }
      // 渲染文字标签
      if (draw.label) {
        const labelEl = createShapeFromSpec(draw.label);
        if (labelEl) {
          (labelEl as any).attr('cursor', 'pointer');
          zr.add(labelEl);
        }
      }

      // 渲染折叠指示器（子流程折叠/展开时）
      const hasChildren = node.data?.children && node.data.children.length > 0;
      if (node.data?.collapsed && (node.type === 'predefinedProcess' || hasChildren)) {
        const { x, y } = node.position;
        const width = node.width ?? 120;
        const badge = new zrender.Text({
          style: {
            text: '▶',
            x: x + width - 14,
            y: y + 4,
            fill: colorCollapse,
            fontSize: 10,
            align: 'right',
          },
        });
        (badge as any).attr('cursor', 'pointer');
        badge.on('click', () => onCollapseToggle?.(node.id));
        zr.add(badge);
        elementsRef.current.set(`${node.id}-collapse`, badge);

        // 渲染展开指示器（如果展开且有 children）
      } else if (!node.data?.collapsed && (node.type === 'predefinedProcess' || hasChildren)) {
        const { x, y } = node.position;
        const width = node.width ?? 120;
        const badge = new zrender.Text({
          style: {
            text: '▼',
            x: x + width - 14,
            y: y + 4,
            fill: colorCollapse,
            fontSize: 10,
            align: 'right',
          },
        });
        (badge as any).attr('cursor', 'pointer');
        badge.on('click', () => onCollapseToggle?.(node.id));
        zr.add(badge);
        elementsRef.current.set(`${node.id}-collapse`, badge);
      }
    }
  };

  // ── 初始化 zrender ──────────────────────────────────────────────────────
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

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

    // 边/节点点击
    zr.on('click', (e: any) => {
      const targetId = (e.target as any)?._id || (e.target as any)?.attr('id');
      if (targetId) {
        onSelect(targetId);
      } else {
        onSelect(null);
      }
    });

    return () => {
      zr.dispose();
      zrRef.current = null;
    };
  }, []); // 只初始化一次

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

  // ── 双击事件（折叠/展开） ──────────────────────────────────────────────
  useEffect(() => {
    const zr = zrRef.current;
    if (!zr) return;

    const dblClickHandler = (e: any) => {
      const targetId = (e.target as any)?._id || (e.target as any)?.attr('id');
      if (targetId) {
        const node = nodesRef.current.find((n) => n.id === targetId);
        if (node && (node.type === 'predefinedProcess' || (node.data?.children?.length ?? 0) > 0)) {
          onCollapseToggle?.(targetId);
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
        background: 'var(--lsd-bg)',
        position: 'relative',
        overflow: 'hidden',
      }}
    />
  );
});

export default CanvasStage;
