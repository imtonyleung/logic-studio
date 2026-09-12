import React, { useState, useEffect, useCallback, useRef, useLayoutEffect } from 'react';
import { pageToView } from './bridge/to-view';
import { connectToEdge } from './bridge/from-view';
import CanvasStage from './render/canvas/CanvasStage';
import type { NodeMove } from './render/canvas/CanvasStage';
import { MenuBar } from './components/MenuBar';
import type { ToolMode } from './components/MenuBar';
import { getThemeMode, type ThemeMode } from './utils/theme';
import { ExportModal } from './components/ExportModal';
import { ExportPanel, type ExportFormat } from './components/ExportPanel';
import { CropOverlay } from './components/CropOverlay';
import {
  computeSceneBounds,
  renderRegionToCanvas,
  renderRegionToSvg,
  downloadPng,
  downloadSvg,
  initialCropBox,
  logicalFromScreen,
  type SceneBounds,
} from './render/canvas/scene-export';
import { exportRegionAnimatedGif } from './utils/gif-export';
import { HintBar } from './components/HintBar';
import { Ruler } from './components/Ruler';
import { ReferenceLines } from './components/ReferenceLines';
import { CanvasGrid } from './components/CanvasGrid';
import { PropertyPanel } from './components/PropertyPanel';
import { ShapePanel } from './components/ShapePanel';
import type { Lane, Page, Phase, NodeType, Layer, LsdDocument } from './model/types';
import type { ViewNode, ViewEdge } from './bridge/to-view';
import { CommandHistory } from './commands/history';
import type { Command } from './commands';
import { AddNodeCommand, AddEdgeCommand, RemoveEdgeCommand, RemoveNodeCommand, UpdateNodeCommand, UpdateNodeStyleCommand, createEdge } from './commands';
import { AlignCommand, DistributeCommand, FormatBrushCommand, UpdateEdgeCommand, LayoutCommand, UpdatePageCommand } from './commands';
import { CreateSubflowCommand } from './commands/subflow-commands';
import type { AlignDirection, DistributeDirection } from './commands';
import { layoutPage } from './model/layout-engine';
import { symbolDefForType } from './render/symbols';
import { CustomShapeImport } from './components/CustomShapeImport';
import type { Node, Edge } from './model/types';
import { auditRender } from './model/render-audit';
import type { AuditIssue } from './model/render-audit';
import { validateSemantics } from './model/semantic-validator';
import { lintGeometry } from './render/geometry-lint';
import { ValidationReportPanel } from './components/ValidationReportPanel';
import { LayerPanel } from './components/LayerPanel';
import { ComponentLibraryPanel } from './components/ComponentLibraryPanel';
import type { LibraryComponent } from './components/ComponentLibraryPanel';
import { ContextMenu } from './components/ContextMenu';
import { lsdToMermaid } from './code/mermaid-converter';
import { lsdToPlantUml } from './code/plantuml-converter';
import { CodePanel } from './components/CodePanel';
import { LockBanner } from './components/LockManager';
import { ImportModal } from './components/ImportModal';
import { AiModal } from './components/AiModal';
import { downloadHtml } from './utils/html-export';
import { downloadWord } from './utils/doc-export';
import { downloadPptx } from './utils/ppt-export';
import { downloadVsdx } from './utils/visio-export';

interface Props {
  graph: any;
  onChange: (graph: any) => void;
  readOnly?: boolean;
  /** 文档标题，用于导出文件名 */
  docTitle?: string;
  /** 排他锁信息（来自 Editor.tsx useLockManager） */
  lockInfo?: { lockedBy?: string; ttlSeconds?: number };
  /** 保存控制（可选）：由外层提供真实保存回调；缺省时工具栏保存按钮为空操作 */
  onSave?: () => void;
  saving?: boolean;
  saveMsg?: string | null;
  /** 返回文档列表（外壳条移除后，由工具栏文件组「返回」承担） */
  onBack?: () => void;
  /** 打开版本历史（M6.2） */
  onHistory?: () => void;
  /** 点工具栏模板项 → 新建对应类型文档（由外层创建并跳转） */
  onCreateFromTemplate?: (tpl: { type: string; title: string }) => void;
  /** 工具栏「新建」→ 新建空白文档（由外层创建并跳转） */
  onNew?: () => void;
}

/* ── graph ↔ Page 转换（兼容 pages 格式与 {nodes,edges} 格式） ── */

/** 属性面板对齐枚举（left/center/right/top/middle/bottom）→ AlignDirection */
const ALIGN_DIRECTION_MAP: Record<string, AlignDirection> = {
  left: 'left',
  center: 'hcenter',
  right: 'right',
  top: 'top',
  middle: 'vcenter',
  bottom: 'bottom',
};

/* ── 一键排版（2.3）────────────────────────────────────── */

/**
 * 结构图节点类型集合：与 ShapePanel structure 分组（entity/relationship/boundary/
 * selfContainedSystem/externalEntity/page）+ semantic-type-schema 架构语义类型
 * （application/service/storage/database/queue/apiGateway/loadBalancer/
 * externalSystem/user/network/cloud）合并，用于判定"图是否为结构图"。
 */
const STRUCTURE_NODE_TYPES = new Set<string>([
  'entity', 'relationship', 'boundary', 'selfContainedSystem', 'externalEntity', 'page',
  'application', 'service', 'storage', 'database', 'queue', 'apiGateway',
  'loadBalancer', 'externalSystem', 'user', 'network', 'cloud',
  // C7：网络安全/架构素材（NetDraw 借鉴）
  'internet', 'firewall', 'router', 'switch', 'server', 'laptop', 'phone',
]);

/**
 * 结构图按架构层次排列（arch-004：用户→网关→服务→存储）。
 * 映射为 ELK 层优先级（越大越靠上层），由布局引擎写入 layered.priority。
 */
function structureLayerPriority(type: string): number {
  switch (type) {
    // 用户/边界/入口 → 顶层
    case 'user': case 'actor': case 'externalSystem': case 'externalEntity':
    case 'network': case 'cloud': case 'boundary': case 'page':
      return 100;
    // C7 网络/终端素材：终端设备与外网入口视作顶层参与者
    case 'internet': case 'laptop': case 'phone':
      return 100;
    // 网关
    case 'apiGateway': case 'loadBalancer':
      return 80;
    // 网络设备/安全边界 → 网关层
    case 'firewall': case 'router': case 'switch':
      return 80;
    // 服务/实体 → 中间层
    case 'application': case 'service': case 'queue': case 'entity':
    case 'relationship': case 'selfContainedSystem':
      return 50;
    // 存储 → 底层
    case 'storage': case 'database':
      return 10;
    // C7 服务器/主机 → 底层设施
    case 'server':
      return 10;
    default:
      return 60;
  }
}

/** 判定页面是否为结构图（结构/架构类节点占比 ≥ 50%） */
function isStructureLike(nodes: NodeType[]): boolean {
  if (nodes.length === 0) return false;
  const structureCount = nodes.filter((t) => STRUCTURE_NODE_TYPES.has(t)).length;
  return structureCount / nodes.length >= 0.5;
}

/** 从外部 graph 提取活动页（作为命令引擎的活动页引用） */
function extractSinglePage(graph: any): Page | null {
  if (!graph) return null;
  if (Array.isArray(graph.pages) && graph.pages.length > 0) {
    return graph.pages[0] as Page;
  }
  if (Array.isArray(graph.nodes) || Array.isArray(graph.edges)) {
    return {
      id: 'page_1',
      name: '未命名',
      nodes: (graph.nodes || []).map((n: any) => ({
        id: n.id,
        type: n.type ?? 'rect',
        x: n.x ?? n.position?.x ?? 0,
        y: n.y ?? n.position?.y ?? 0,
        width: n.width ?? 120,
        height: n.height ?? 60,
        label: n.label ?? n.data?.label ?? '',
        style: n.style ?? n.data?.style ?? {},
        data: n.data ?? {},
        edges: [],
        groups: [],
        zIndex: n.zIndex ?? 0,
      })),
      edges: graph.edges || [],
      groups: [],
      data: {},
      viewport: { x: 0, y: 0, zoom: 1 },
      background: '#fafafa',
      grid: { visible: false, size: 20, type: 'dot' },
    } as unknown as Page;
  }
  // 空文档兜底：graph 存在但不含 pages/nodes/edges（如仅 meta 的新建空白文档）时，
  // 也构造一个可编辑空页，保证命令历史引擎能初始化（否则空文档所有编辑静默失效）。
  return {
    id: 'page_1',
    name: '未命名',
    nodes: [],
    edges: [],
    groups: [],
    data: {},
    viewport: { x: 0, y: 0, zoom: 1 },
    background: '#fafafa',
    grid: { visible: false, size: 20, type: 'dot' },
  } as unknown as Page;
}

/** 从外部 graph 提取全部页面（2.4.1 多页文档；单页格式兼容） */
function extractPages(graph: any): Page[] {
  if (!graph) return [];
  if (Array.isArray(graph.pages) && graph.pages.length > 0) {
    return graph.pages as Page[];
  }
  const single = extractSinglePage(graph);
  return single ? [single] : [];
}

/** 将命令引擎全部页面重建为外部 graph（保持原格式） */
function rebuildGraph(orig: any, pages: Page[]): any {
  if (orig && Array.isArray(orig.pages) && orig.pages.length > 0) {
    return { ...orig, pages };
  }
  return { nodes: pages[0]?.nodes ?? [], edges: pages[0]?.edges ?? [] };
}

export default function FlowchartEditor({ graph, onChange, readOnly = false, docTitle, lockInfo, onSave, saving, saveMsg, onBack, onHistory, onCreateFromTemplate, onNew }: Props) {
  const [viewModel, setViewModel] = useState<{ nodes: any[]; edges: any[] }>({ nodes: [], edges: [] });
  const [lanes, setLanes] = useState<Lane[]>([]);
  const [phases, setPhases] = useState<Phase[]>([]);
  /** 图层列表（2.4.5，PPT 式显隐/锁定/排序） */
  const [layers, setLayers] = useState<Layer[]>([]);
  /** 多选节点 ID（框选/rubber-band；单选时仅一项） */
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  /** 当前选中的形状类型（用于左侧栏高亮） */
  const [selectedType, setSelectedType] = useState<string | null>(null);
  /** 个人组件库（2.4.4，localStorage 持久化） */
  const [components, setComponents] = useState<LibraryComponent[]>([]);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  /** 视觉校验结果 */
  const [auditIssues, setAuditIssues] = useState<AuditIssue[] | null>(null);
  /** 是否显示自动生成图例 */
  const [showLegend, setShowLegend] = useState(true);
  /** 一键排版执行中（防止连点） */
  const [layouting, setLayouting] = useState(false);
  /** 导出弹窗状态 */
  const [exportType, setExportType] = useState<'png' | 'svg' | 'gif' | null>(null);
  /** 图片裁剪导出任务（PNG/SVG/GIF 共用框选模式；非空时画布出现 CropOverlay） */
  const [cropJob, setCropJob] = useState<null | { id: number; type: 'png' | 'svg' | 'gif'; outW: number; outH: number; bounds: SceneBounds }>(null);
  /** 图片离屏导出忙碌（转圈提示 + 防连点；GIF 异步期间常驻） */
  const [imgBusy, setImgBusy] = useState(false);
  /** 图片导出失败信息（浮层展示，避免静默无反应） */
  const [imgError, setImgError] = useState<string | null>(null);
  /** 导出进度（GIF 逐帧 0–100；PNG/SVG 同步瞬时不展示） */
  const [imgProgress, setImgProgress] = useState(0);
  /** 导出格式面板（工具栏「导出」统一入口） */
  const [exportPanelOpen, setExportPanelOpen] = useState(false);
  /** 左侧栏形状拖拽经过画布（显示可放置高亮） */
  const [dragOverCanvas, setDragOverCanvas] = useState(false);
  /** 画布变换状态（来自 CanvasStage 回调） */
  const [zoom, setZoom] = useState(1);
  const [originX, setOriginX] = useState(0);
  const [originY, setOriginY] = useState(0);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const contentRef = useRef<HTMLDivElement>(null);
  /** 参考线状态 */
  const [horizontalRulers, setHorizontalRulers] = useState<number[]>([]);
  const [verticalRulers, setVerticalRulers] = useState<number[]>([]);
  /** 网格状态 */
  const [gridVisible, setGridVisible] = useState(true);
  const [gridSize, setGridSize] = useState(20);
  /** 工具模式（选择/移动/连线） */
  const [toolMode, setToolMode] = useState<ToolMode>('select');
  /** 当前主题模式 */
  const [themeMode, setThemeMode] = useState<ThemeMode>(getThemeMode);

  /* ── 命令历史（undo/redo 中枢） ─────────────────────── */
  const historyRef = useRef<CommandHistory | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const graphRef = useRef(graph);
  graphRef.current = graph;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  /** 记录上一次向外派发的 graph 引用，防止父组件更新回流时误将当前画布重置清空 */
  const lastEmittedGraphRef = useRef<any>(null);
  /** 活动页面 ID（2.4.1 多页导航） */
  const [activePageId, setActivePageId] = useState<string>('');
  /** 面包屑导航栈（[根页, …, 当前页]） */
  const [pageStack, setPageStack] = useState<{ id: string; name: string }[]>([]);
  const pageStackRef = useRef(pageStack);
  pageStackRef.current = pageStack;
  /** 代码模式（M3-4）：CodePanel 显隐 */
  const [showCode, setShow] = useState(false);
  /** 导入弹窗 */
  const [showImport, setShowImport] = useState(false);
  /** AI 助手弹窗 */
  const [showAi, setShowAi] = useState(false);
  const [aiModalTab, setAiModalTab] = useState<'route-a' | 'route-b' | 'audit'>('route-a');
  /** AI 出图后待审核/微调浮条状态 */
  const [aiReviewBanner, setAiReviewBanner] = useState<{ title: string; nodeCount: number; edgeCount: number } | null>(null);
  /** AI 审核结果常驻缓存（编辑器生命周期内保留，关闭弹窗不销毁，绝不重复烧 Token） */
  const [cachedAuditResult, setCachedAuditResult] = useState<any>(null);
  /** 代码面板布局：below / split */
  const [codePanelLayout, setCodePanelLayout] = useState<'below' | 'split'>('below');
  /** 左侧栏折叠状态 */
  const [leftPanelCollapsed, setLeftPanelCollapsed] = useState(false);
  /** 右侧栏折叠状态 */
  const [rightPanelCollapsed, setRightPanelCollapsed] = useState(false);
  /** 左侧栏宽度（px），默认 168（双列紧凑布局） */
  const [leftPanelWidth, setLeftPanelWidth] = useState(168);
  /** 右侧栏宽度（px），默认 220 */
  const [rightPanelWidth, setRightPanelWidth] = useState(220);
  /** 连线工具待连接状态（类似 PPT 连线，依次点击两节点或一键连接） */
  const [pendingConnector, setPendingConnector] = useState<{
    sourceNodeId?: string;
    lineType: 'orthogonal' | 'straight' | 'bezier';
    arrowhead: 'none' | 'classic' | 'block' | 'triangle' | 'diamond' | 'circle';
    labelName: string;
  } | null>(null);

  /** 格式刷待刷模式：记录吸取的节点样式 */
  const [formatBrushStyle, setFormatBrushStyle] = useState<Record<string, any> | null>(null);

  /** 编辑器本地提示消息（格式刷/系统校验/快捷操作反馈） */
  const [localMsg, setLocalMsg] = useState<string | null>(null);
  const showToast = useCallback((msg: string, timeout = 2500) => {
    setLocalMsg(msg);
    setTimeout(() => setLocalMsg(null), timeout);
  }, []);

  /** toolMode 切换为 line 时，自动激活 pendingConnector */
  useEffect(() => {
    if (toolMode === 'line') {
      setPendingConnector({
        lineType: 'orthogonal',
        arrowhead: 'classic',
        labelName: '连线',
      });
      showToast('已进入连线模式：依次点击起点与终点节点完成连线（Esc退出）');
    } else if (toolMode === 'select' && pendingConnector?.labelName === '连线') {
      setPendingConnector(null);
    }
  }, [toolMode, showToast]);

  // 初始化命令历史：注册全部页面，订阅变更统一驱动 viewModel 与 onChange
  useEffect(() => {
    // 1. 如果传入的 graph 是自身上一次发出的对象，属于正常数据回流，绝对不 reset 画布
    if (graph && graph === lastEmittedGraphRef.current) {
      return;
    }
    const pages = extractPages(graph);
    if (historyRef.current) {
      // 2. 仅当文档页面真正被外部完全替换（例如加载新文件且页面ID不同）时才允许 reset
      const isNewDoc =
        pages.length > 0 &&
        !historyRef.current.getAllPages().some((p) => p.id === pages[0]!.id);
      if (isNewDoc) {
        historyRef.current.reset(pages[0]!);
        for (let i = 1; i < pages.length; i++) historyRef.current.registerPage(pages[i]!);
        setActivePageId(pages[0]!.id);
        setPageStack([{ id: pages[0]!.id, name: pages[0]!.name }]);
        setViewModel(pageToView(pages[0]!));
      }
      return;
    }
    if (pages.length === 0) return;
    const history = new CommandHistory(pages[0]!);
    for (let i = 1; i < pages.length; i++) history.registerPage(pages[i]!);
    history.subscribe((snap) => {
      setCanUndo(snap.canUndo);
      setCanRedo(snap.canRedo);
      const current = history.currentPage;
      setViewModel(pageToView(current));
      setLanes(current.lanes ?? []);
      setPhases(current.phases ?? []);
      setLayers(current.layers ?? []);
      // 面包屑修正：活动页不在栈顶时同步导航状态（含撤销注销子页的回退）
      const top = pageStackRef.current[pageStackRef.current.length - 1];
      if (top?.id !== current.id) {
        const idx = pageStackRef.current.findIndex((p) => p.id === current.id);
        setActivePageId(current.id);
        if (idx >= 0) {
          // 回退到栈中已有页面（面包屑点击 / 撤销注销子页）→ 截断栈
          setPageStack(pageStackRef.current.slice(0, idx + 1));
        } else {
          // 进入新页面（创建子流程 / 双击子流程节点 / 跨页边）→ 追加到栈尾
          setPageStack([...pageStackRef.current, { id: current.id, name: current.name }]);
        }
      }
      const nextGraph = rebuildGraph(graphRef.current, history.getAllPages());
      lastEmittedGraphRef.current = nextGraph;
      onChangeRef.current?.(nextGraph);
    });
    historyRef.current = history;
    setActivePageId(pages[0]!.id);
    setPageStack([{ id: pages[0]!.id, name: pages[0]!.name }]);
    setViewModel(pageToView(pages[0]!));
    setLanes(pages[0]!.lanes ?? []);
    setPhases(pages[0]!.phases ?? []);
    setLayers(pages[0]!.layers ?? []);
  }, [graph]);

  // 挂载后立即读取容器实际尺寸，避免初始 0 尺寸导致 Ruler/Grid 不渲染
  useLayoutEffect(() => {
    if (contentRef.current) {
      const { width, height } = contentRef.current.getBoundingClientRect();
      if (width > 0 && height > 0) {
        setCanvasSize({ width, height });
      }
    }
  }, []);

  const handleSelect = useCallback((id: string | null) => {
    if (readOnly) return;

    // ── 格式刷待刷模式：点击目标节点涂刷样式 ──
    if (formatBrushStyle) {
      if (id && !id.startsWith('e_') && !id.startsWith('imported_edge_')) {
        const history = historyRef.current;
        if (history) {
          history.execute(new UpdateNodeStyleCommand(id, { ...formatBrushStyle }), '应用格式刷');
          setFormatBrushStyle(null);
          setSelectedIds([id]);
          showToast('已应用格式');
          return;
        }
      } else if (!id) {
        // 点击空白处退出格式刷模式
        setFormatBrushStyle(null);
        showToast('已退出格式刷', 1500);
        setSelectedIds([]);
        return;
      }
    }

    // ── 连线工具模式处理（类似 PPT，在两个真实节点间建立连线） ──
    if (pendingConnector) {
      if (!id) {
        // 点击空白处：退出连线模式
        setPendingConnector(null);
        setToolMode('select');
        setSelectedIds([]);
        return;
      }
      // 如果点击的是边，不作为端点
      if (id.startsWith('e_') || id.startsWith('imported_edge_')) {
        setSelectedIds([id]);
        return;
      }

      // 阶段 1：选定起点
      if (!pendingConnector.sourceNodeId) {
        setPendingConnector({ ...pendingConnector, sourceNodeId: id });
        setSelectedIds([id]);
        return;
      }

      // 阶段 2：已有起点，点击目标节点完成连接（目标须与起点不同）
      if (pendingConnector.sourceNodeId !== id) {
        const history = historyRef.current;
        if (history) {
          const edgeId = `e_${Date.now()}`;
          history.execute(
            new AddEdgeCommand(
              createEdge({
                id: edgeId,
                from: pendingConnector.sourceNodeId,
                to: id,
                lineType: pendingConnector.lineType,
                style: {
                  arrowhead: pendingConnector.arrowhead,
                },
              }),
              `添加 ${pendingConnector.labelName} 连线`,
            ),
          );
          setSelectedIds([edgeId]);
          setPendingConnector(null);
          setToolMode('select');
          return;
        }
      }
    }

    setSelectedIds(id ? [id] : []);
  }, [readOnly, pendingConnector, formatBrushStyle, showToast]);

  /** 从左侧栏选择形状类型（仅激活，不立即添加） */
  const handleSelectType = useCallback((type: string) => {
    setSelectedType(type);
  }, []);

  /** 从左侧栏添加形状到当前视口中心 */
  const handleAddShape = useCallback((type: string) => {
    const history = historyRef.current;
    if (!history) {
      // 失败可见：编辑器命令引擎未就绪时给出提示，避免“点了没反应”无法定位
      setImgError('编辑器命令引擎未就绪（history 未初始化），请刷新页面或重开文档');
      return;
    }
    if (readOnly) return;
    try {
      const id = `n_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      // 自适应当前视口：依据当前画布尺寸与平移缩放计算当前可视区域中心点
      const screenW = canvasSize.width > 0 ? canvasSize.width : 800;
      const screenH = canvasSize.height > 0 ? canvasSize.height : 600;
      const canvasCenter = logicalFromScreen(screenW / 2, screenH / 2, zoom, originX, originY);

      const def = symbolDefForType(type);
      const nodeW = def.defaultWidth || 120;
      const nodeH = def.defaultHeight || 60;
      const defaultStyle = def.defaultStyle ? { ...def.defaultStyle } : {};

      history.execute(
        new AddNodeCommand(
          {
            id,
            type: type as any,
            x: canvasCenter.x - nodeW / 2,
            y: canvasCenter.y - nodeH / 2,
            width: nodeW,
            height: nodeH,
            label: '',
            style: defaultStyle,
          },
          `添加 ${type}`,
        ),
      );
      setSelectedIds([id]);
      setSelectedType(type);
    } catch (err) {
      console.error('添加形状失败:', err);
      setImgError(`添加形状失败：${err instanceof Error ? err.message : String(err)}`);
    }
  }, [readOnly, canvasSize, zoom, originX, originY]);

  /** 从左侧连线库点击：智能连线或激活连线绘制模式（彻底废弃伪造“起点/终点”双节点） */
  const handleAddConnector = useCallback((connectorType: string) => {
    const history = historyRef.current;
    if (!history) return;
    if (readOnly) return;
    try {
      // 解析连线形态与箭头属性
      let lineType: 'straight' | 'orthogonal' | 'bezier' = 'orthogonal';
      let arrowhead: 'none' | 'classic' | 'block' | 'triangle' | 'diamond' | 'circle' = 'classic';

      if (connectorType === 'straight') lineType = 'straight';
      else if (connectorType === 'bezier') lineType = 'bezier';
      else if (connectorType === 'block') arrowhead = 'block';
      else if (connectorType === 'circle') arrowhead = 'circle';
      else if (connectorType === 'diamond') arrowhead = 'diamond';
      else if (connectorType === 'line') arrowhead = 'none';

      const labelName = lineType === 'orthogonal' ? '折线' : lineType === 'straight' ? '直线' : '贝塞尔曲线';

      // 提取当前画布上已选中的节点 ID（排除边）
      const currentSelectedNodes = selectedIds.filter(
        (id) => !id.startsWith('e_') && !id.startsWith('imported_edge_')
      );

      // 场景 1：如果用户当前在画布上已多选了 2 个节点 [A, B]，直接在两节点间连线！
      if (currentSelectedNodes.length >= 2) {
        const edgeId = `e_${Date.now()}`;
        history.execute(
          new AddEdgeCommand(
            createEdge({
              id: edgeId,
              from: currentSelectedNodes[0],
              to: currentSelectedNodes[1],
              lineType,
              style: {
                arrowhead,
              },
            }),
            `连接两节点（${labelName}）`,
          ),
        );
        setSelectedIds([edgeId]);
        setPendingConnector(null);
        return;
      }

      // 场景 2：如果当前只选中了 1 个节点 A，以 A 为起点，提示用户点击目标节点
      if (currentSelectedNodes.length === 1) {
        setPendingConnector({
          sourceNodeId: currentSelectedNodes[0],
          lineType,
          arrowhead,
          labelName,
        });
        return;
      }

      // 场景 3：当前未选节点，激活连线模式，等待用户在画布上依次点击起点和目标节点
      setPendingConnector({
        lineType,
        arrowhead,
        labelName,
      });
      setSelectedType(connectorType);
    } catch (err) {
      console.error('激活连线工具失败:', err);
      setImgError(`激活连线工具失败：${err instanceof Error ? err.message : String(err)}`);
    }
  }, [readOnly, selectedIds]);

  /** 左侧栏形状拖入画布区：声明可接收（否则 onDrop 不触发，浏览器显示禁止光标） */
  const handleCanvasDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    // 画布区无其他外部 HTML5 拖入源（Ruler 参考线是画布内部拖放，由 Ruler 自身处理），
    // 故对外部拖拽一律放行声明可接收；drop 端再校验是否为形状。若在此用自定义 MIME
    // 过滤（dragover 阶段 types 可能被浏览器过滤为空）会导致「能拖不能放」。
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setDragOverCanvas(true);
  }, []);

  /** 拖离画布区时取消可放置高亮 */
  const handleCanvasDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    // relatedTarget 不在容器内才算真正离开（避免子元素间移动误关高亮）
    if (!e.currentTarget.contains(e.relatedTarget as HTMLElement | null)) setDragOverCanvas(false);
  }, []);

  /** 画布区接收形状：落点（容器内屏幕坐标→逻辑坐标）为中心放置节点 */
  const handleCanvasDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    setDragOverCanvas(false);
    if (readOnly) return;
    // 优先自定义 MIME，其次 text/plain（ShapePanel 双写兜底）
    const type = e.dataTransfer.getData('application/lsd-shape') || e.dataTransfer.getData('text/plain');
    if (!type) return;
    e.preventDefault();
    const history = historyRef.current;
    if (!history) {
      setImgError('编辑器命令引擎未就绪（history 未初始化），请刷新页面或重开文档');
      return;
    }
    try {
      const rect = e.currentTarget.getBoundingClientRect();
      // 容器内坐标 → 逻辑坐标（与 Ruler/Grid/裁剪同一映射 screen=(logical+origin)·zoom）
      const pt = logicalFromScreen(e.clientX - rect.left, e.clientY - rect.top, zoom, originX, originY);
      // 统一沿用 SymbolDef 的规范默认尺寸与默认样式，避免非矩形/时序图生命线等被错误压扁为 120x60
      const def = symbolDefForType(type);
      const w = def.defaultWidth || 120;
      const h = def.defaultHeight || 60;
      const defaultStyle = def.defaultStyle ? { ...def.defaultStyle } : {};
      const id = `n_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      history.execute(
        new AddNodeCommand(
          {
            id,
            type: type as any,
            x: Math.round(pt.x - w / 2),
            y: Math.round(pt.y - h / 2),
            width: w,
            height: h,
            label: '',
            style: defaultStyle,
          },
          `添加 ${type}`,
        ),
      );
      setSelectedIds([id]);
      setSelectedType(type);
    } catch (err) {
      console.error('拖放添加形状失败:', err);
      setImgError(`拖放添加形状失败：${err instanceof Error ? err.message : String(err)}`);
    }
  }, [readOnly, zoom, originX, originY]);

  /** 框选多选（CanvasStage onMultiSelect） */
  const handleMultiSelect = useCallback((ids: string[]) => {
    if (readOnly) return;
    setSelectedIds(ids);
  }, [readOnly]);

  const handleDoubleClick = useCallback(() => {
    if (readOnly) return;
    // 添加新节点的逻辑
  }, [readOnly]);

  // 接住 CanvasStage 的变换和尺寸回调
  const handleZoomChange = useCallback((_zoom: number, _originX: number, _originY: number) => {
    setZoom(_zoom);
    setOriginX(_originX);
    setOriginY(_originY);
  }, []);

  const handlePanChange = useCallback((_originX: number, _originY: number) => {
    setOriginX(_originX);
    setOriginY(_originY);
  }, []);

  const handleSizeChange = useCallback((w: number, h: number) => {
    setCanvasSize({ width: w, height: h });
  }, []);

  // 创建参考线
  const handleDropRuler = useCallback((type: 'horizontal' | 'vertical', position: number) => {
    if (type === 'horizontal') {
      setHorizontalRulers(prev => [...prev, position]);
    } else {
      setVerticalRulers(prev => [...prev, position]);
    }
  }, []);

  // 删除参考线
  const handleRemoveRuler = useCallback((id: string) => {
    if (id.startsWith('hr-')) {
      const idx = parseInt(id.replace('hr-', ''), 10);
      setHorizontalRulers(prev => prev.filter((_, i) => i !== idx));
    } else if (id.startsWith('vr-')) {
      const idx = parseInt(id.replace('vr-', ''), 10);
      setVerticalRulers(prev => prev.filter((_, i) => i !== idx));
    }
  }, []);

  // 过滤已选中的节点 / 连线（多选支持：selectedIds）
  const selectedNodes: ViewNode[] = viewModel.nodes.filter((n: any) => selectedIds.includes(n.id)) as ViewNode[];
  const selectedEdges: ViewEdge[] = viewModel.edges.filter((e: any) => selectedIds.includes(e.id)) as ViewEdge[];

  // ── 图层派生（2.4.5）：隐藏层过滤 + 锁定层标记 + 叠放顺序 ───────────────
  // 面板列表顶部 = 最顶层（最后绘制）；未入层节点恒在最顶（方便编辑）
  const { renderNodes } = React.useMemo(() => {
    const hiddenIds = new Set<string>();
    const lockedIds = new Set<string>();
    const rank = new Map<string, number>();
    layers.forEach((l, idx) => {
      l.nodes.forEach((nid) => {
        rank.set(nid, layers.length - 1 - idx);
        if (!l.visible) hiddenIds.add(nid);
        if (l.locked) lockedIds.add(nid);
      });
    });
    const renderNodes = viewModel.nodes
      .filter((n) => !hiddenIds.has(n.id))
      .map((n) => ({ ...n, data: { ...n.data, locked: lockedIds.has(n.id) } }))
      .sort((a, b) => (rank.get(a.id) ?? 100000) - (rank.get(b.id) ?? 100000));
    return { renderNodes };
  }, [viewModel.nodes, layers]);

  /** 当前页内容外接矩形（导出推荐分辨率 / 裁剪初始框基准；16px 留白防箭头贴边被裁） */
  const contentBounds = React.useMemo(() => computeSceneBounds(renderNodes, 16), [renderNodes]);

  // 命令处理：所有编辑操作进入 CommandHistory，支持 undo/redo
  const handleCommand = useCallback((cmd: any) => {
    const history = historyRef.current;
    if (!history || !cmd || !cmd.type) return;
    switch (cmd.type) {
      case 'DELETE': {
        const nodeId = cmd.nodeId;
        if (!nodeId) return;
        history.execute(new RemoveNodeCommand(nodeId), '删除节点');
        setSelectedIds((prev) => (prev.includes(nodeId) ? prev.filter((id) => id !== nodeId) : prev));
        break;
      }
      case 'ALIGN': {
        const direction = ALIGN_DIRECTION_MAP[cmd.alignType];
        if (!direction || !Array.isArray(cmd.nodeIds) || cmd.nodeIds.length < 2) return;
        history.execute(new AlignCommand({ direction }, new Set(cmd.nodeIds)), `对齐（${cmd.alignType}）`);
        break;
      }
      case 'DISTRIBUTE': {
        if (!Array.isArray(cmd.nodeIds) || cmd.nodeIds.length < 3) return;
        const direction = cmd.direction === 'vertical' ? 'vertical' : 'horizontal';
        const distributeType = cmd.distributeType === 'center' ? 'center' : 'space';
        history.execute(
          new DistributeCommand({ direction, distributeType }, new Set(cmd.nodeIds)),
          `等距分布（${direction}）`
        );
        break;
      }
      case 'UPDATE_EDGE': {
        if (!cmd.edgeId) return;
        history.execute(new UpdateEdgeCommand(cmd.edgeId, cmd.patch ?? {}), cmd.label ?? '更新连线属性');
        break;
      }
      case 'DELETE_EDGE': {
        if (!cmd.edgeId) return;
        history.execute(new RemoveEdgeCommand(cmd.edgeId), '删除连线');
        setSelectedIds((prev) => (prev.includes(cmd.edgeId) ? prev.filter((id) => id !== cmd.edgeId) : prev));
        break;
      }
      case 'FORMAT_BRUSH': {
        if (!cmd.sourceId) return;
        const targetIds: string[] = Array.isArray(cmd.targetIds) ? cmd.targetIds : [];
        if (targetIds.length === 0) break; // 仅激活，待 PropertyPanel 选择目标后带 targetIds 触发
        history.execute(
          new FormatBrushCommand({ sourceNodeId: cmd.sourceId, targetNodeIds: targetIds }, new Set(targetIds)),
          '格式刷'
        );
        break;
      }
      default:
        break;
    }
  }, []);

  // 节点属性更新：label/data 走 UpdateNodeCommand，style 走 UpdateNodeStyleCommand（可合并）
  const handleUpdateNode = useCallback((id: string, updates: Partial<{ label: string; style: any; data: any }>) => {
    const history = historyRef.current;
    if (!history || !id) return;
    const cmds: Command[] = [];
    if (updates.label !== undefined) {
      cmds.push(new UpdateNodeCommand(id, { label: updates.label }));
    }
    if (updates.data !== undefined) {
      cmds.push(new UpdateNodeCommand(id, { data: updates.data }));
    }
    if (updates.style) {
      cmds.push(new UpdateNodeStyleCommand(id, updates.style));
    }
    if (cmds.length > 0) {
      history.execute(cmds, '更新节点属性');
    }
  }, []);

  // ── 图层管理（2.4.5：显隐/锁定/排序，走 UpdatePageCommand({layers})） ──────
  const commitLayers = useCallback((next: Layer[], label: string) => {
    const history = historyRef.current;
    if (!history) return;
    history.execute(new UpdatePageCommand({ layers: next }), label);
  }, []);

  const handleAddLayer = useCallback(() => {
    const history = historyRef.current;
    if (!history) return;
    const page = history.currentPage;
    const existing = page.layers ?? [];
    const layer: Layer = {
      id: `l_${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`,
      name: `图层 ${existing.length + 1}`,
      visible: true,
      locked: false,
      nodes: [],
    };
    commitLayers([...existing, layer], '新建图层');
  }, [commitLayers]);

  const handleRemoveLayer = useCallback((id: string) => {
    const history = historyRef.current;
    if (!history) return;
    const page = history.currentPage;
    commitLayers((page.layers ?? []).filter((l) => l.id !== id), '删除图层');
  }, [commitLayers]);

  const handleRenameLayer = useCallback((id: string, name: string) => {
    const history = historyRef.current;
    if (!history) return;
    const page = history.currentPage;
    commitLayers((page.layers ?? []).map((l) => (l.id === id ? { ...l, name } : l)), '重命名图层');
  }, [commitLayers]);

  const handleToggleVisible = useCallback((id: string) => {
    const history = historyRef.current;
    if (!history) return;
    const page = history.currentPage;
    commitLayers((page.layers ?? []).map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)), '显示/隐藏图层');
  }, [commitLayers]);

  const handleToggleLocked = useCallback((id: string) => {
    const history = historyRef.current;
    if (!history) return;
    const page = history.currentPage;
    commitLayers((page.layers ?? []).map((l) => (l.id === id ? { ...l, locked: !l.locked } : l)), '锁定/解锁图层');
  }, [commitLayers]);

  const handleMoveLayer = useCallback((id: string, dir: 'up' | 'down') => {
    const history = historyRef.current;
    if (!history) return;
    const page = history.currentPage;
    const arr = page.layers ?? [];
    const idx = arr.findIndex((l) => l.id === id);
    const target = dir === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || target < 0 || target >= arr.length) return;
    const next = [...arr];
    [next[idx], next[target]] = [next[target]!, next[idx]!];
    commitLayers(next, '调整图层顺序');
  }, [commitLayers]);

  const handleAddSelectedToLayer = useCallback((layerId: string) => {
    const history = historyRef.current;
    if (!history || selectedIds.length === 0) return;
    const page = history.currentPage;
    commitLayers(
      (page.layers ?? []).map((l) =>
        l.id === layerId
          ? { ...l, nodes: [...new Set([...l.nodes, ...selectedIds])] }
          : l
      ),
      '加入图层',
    );
  }, [commitLayers, selectedIds]);

  const handleRemoveNodeFromLayer = useCallback((layerId: string, nodeId: string) => {
    const history = historyRef.current;
    if (!history) return;
    const page = history.currentPage;
    commitLayers(
      (page.layers ?? []).map((l) =>
        l.id === layerId ? { ...l, nodes: l.nodes.filter((n) => n !== nodeId) } : l
      ),
      '移出图层',
    );
  }, [commitLayers]);

  // ── 组件库（2.4.4：存组件 / 插入 / 导出 .lsd / 导入 / 删除，localStorage 持久化） ──
  const COMPONENTS_KEY = 'lsd-user-components';

  const loadComponents = useCallback(() => {
    try {
      const raw = localStorage.getItem(COMPONENTS_KEY);
      if (raw) setComponents(JSON.parse(raw));
    } catch { /* 忽略损坏数据 */ }
  }, []);

  useEffect(() => { loadComponents(); }, [loadComponents]);

  const persistComponents = useCallback((next: LibraryComponent[]) => {
    setComponents(next);
    try { localStorage.setItem(COMPONENTS_KEY, JSON.stringify(next)); } catch { /* 存储满等忽略 */ }
  }, []);

  const handleSaveComponent = useCallback((name: string) => {
    const history = historyRef.current;
    if (!history || selectedIds.length === 0) return;
    const page = history.currentPage;
    const nodes = page.nodes.filter((n) => selectedIds.includes(n.id));
    if (nodes.length === 0) return;
    // 仅保留选中节点间的连线
    const nodeIdSet = new Set(nodes.map((n) => n.id));
    const edges = page.edges.filter((e) => nodeIdSet.has(e.from) && nodeIdSet.has(e.to));
    const comp: LibraryComponent = {
      id: `c_${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`,
      name,
      nodes: JSON.parse(JSON.stringify(nodes)),
      edges: JSON.parse(JSON.stringify(edges)),
    };
    persistComponents([...components, comp]);
  }, [selectedIds, components, persistComponents]);

  const handleInsertComponent = useCallback((comp: LibraryComponent) => {
    const history = historyRef.current;
    if (!history) return;
    const page = history.currentPage;
    // 重新生成 ID（避免与画布已有节点冲突），位置平移到(80,80)起
    const idMap = new Map<string, string>();
    const gen = (prefix: 'n' | 'e') => `${prefix}_${Date.now().toString(36)}${Math.floor(Math.random() * 100000)}`;
    const newNodes = comp.nodes.map((n) => {
      const id = gen('n');
      idMap.set(n.id, id);
      return { ...n, id };
    });
    const minX = Math.min(...newNodes.map((n) => n.x), 0);
    const minY = Math.min(...newNodes.map((n) => n.y), 0);
    const placedNodes = newNodes.map((n) => ({ ...n, x: n.x - minX + 80, y: n.y - minY + 80 }));
    const newEdges = comp.edges
      .map((e) => {
        const from = idMap.get(e.from);
        const to = idMap.get(e.to);
        if (!from || !to) return null;
        return { ...e, id: gen('e'), from, to };
      })
      .filter((e): e is Edge => e !== null);
    // 单个事务：先加节点再加连线，一次撤销
    history.execute([
      ...placedNodes.map((n) => new AddNodeCommand(n)),
      ...newEdges.map((e) => new AddEdgeCommand(e)),
    ], `插入组件 ${comp.name}`);
  }, []);

  const handleExportComponent = useCallback((comp: LibraryComponent) => {
    const payload = {
      schemaVersion: '1.0',
      kind: 'lsd-component',
      name: comp.name,
      exportedAt: new Date().toISOString(),
      nodes: comp.nodes,
      edges: comp.edges,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${comp.name.replace(/\s+/g, '_')}.lsd`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const handleImportFile = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.nodes)) {
          alert('不是有效的组件文件（缺少 nodes）');
          return;
        }
        const comp: LibraryComponent = {
          id: `c_${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`,
          name: parsed.name || '导入组件',
          nodes: parsed.nodes,
          edges: Array.isArray(parsed.edges) ? parsed.edges : [],
        };
        persistComponents([...components, comp]);
      } catch {
        alert('组件文件解析失败');
      }
    };
    reader.readAsText(file);
  }, [components, persistComponents]);

  const handleDeleteComponent = useCallback((id: string) => {
    persistComponents(components.filter((c) => c.id !== id));
  }, [components, persistComponents]);

  // 拖拽移动结束：提交 UpdateNodeCommand（一次手势一条历史，可撤销）；泳道自动归属
  const handleMoveNodes = useCallback((moves: NodeMove[]) => {
    const history = historyRef.current;
    if (!history || moves.length === 0) return;
    const cmds: Command[] = moves
      .filter((m) => m && m.id)
      .map((m) => {
        const patch: Record<string, unknown> = { x: m.x, y: m.y };
        if (m.lane !== undefined) patch.lane = m.lane;
        return new UpdateNodeCommand(m.id, patch);
      });
    if (cmds.length > 0) {
      history.execute(cmds, '移动节点');
    }
  }, []);

  // 自定义形状：注册成功后添加一个该类型的节点（进命令历史）
  const handleAddCustomShape = useCallback((type: string, name: string, width: number, height: number) => {
    const history = historyRef.current;
    if (!history) return;
    const id = `n_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    history.execute(
      new AddNodeCommand(
        {
          id,
          type: type as any,
          x: 160,
          y: 120,
          width,
          height,
          label: name,
          style: {},
        },
        `添加自定义形状 ${name}`,
      ),
    );
    setSelectedIds([id]);
  }, []);

  // 端口拖出创建连线
  const handleEdgeCreate = useCallback((conn: { source: string; sourceHandle?: string; target: string; targetHandle?: string }) => {
    const history = historyRef.current;
    if (!history) return;
    connectToEdge(history, {
      source: conn.source,
      sourceHandle: conn.sourceHandle ?? null,
      target: conn.target,
      targetHandle: conn.targetHandle ?? null,
    });
  }, []);

  const handleUndo = useCallback(() => {
    historyRef.current?.undo();
  }, []);

  const handleRedo = useCallback(() => {
    historyRef.current?.redo();
  }, []);

  // ── LSD 完整项目导出（2.4.1 多页面：pages 数组全部导出） ─────────────
  const handleExportLsd = useCallback(() => {
    const history = historyRef.current;
    if (!history) return;
    const orig = graphRef.current;
    const meta = orig?.meta ?? {};
    const doc: LsdDocument = {
      schemaVersion: '1.0',
      meta: {
        id: meta.id ?? `doc_${Date.now().toString(36)}`,
        name: meta.name ?? docTitle ?? '未命名文档',
        createdAt: meta.createdAt ?? new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      pages: history.getAllPages(),
    };
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(docTitle || 'diagram').replace(/\s+/g, '_')}.lsd`;
    a.click();
    URL.revokeObjectURL(url);
  }, [docTitle]);

  // ── Mermaid 导出 ────────────────────────────────────────────────────────
  const handleExportMermaid = useCallback(() => {
    const history = historyRef.current;
    if (!history) return;
    const orig = graphRef.current;
    const meta = orig?.meta ?? {};
    const doc: LsdDocument = {
      schemaVersion: '1.0',
      meta: {
        id: meta.id ?? `doc_${Date.now().toString(36)}`,
        name: meta.name ?? docTitle ?? '未命名文档',
        createdAt: meta.createdAt ?? new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      pages: history.getAllPages(),
    };
    const mermaidCode = lsdToMermaid(doc);
    const blob = new Blob([mermaidCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(docTitle || 'diagram').replace(/\s+/g, '_')}.mmd`;
    a.click();
    URL.revokeObjectURL(url);
  }, [docTitle]);

  // ── PlantUML 导出 ───────────────────────────────────────────────────────
  const handleExportPlantUml = useCallback(() => {
    const history = historyRef.current;
    if (!history) return;
    const orig = graphRef.current;
    const meta = orig?.meta ?? {};
    const doc: LsdDocument = {
      schemaVersion: '1.0',
      meta: {
        id: meta.id ?? `doc_${Date.now().toString(36)}`,
        name: meta.name ?? docTitle ?? '未命名文档',
        createdAt: meta.createdAt ?? new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      pages: history.getAllPages(),
    };
    const plantUmlCode = lsdToPlantUml(doc);
    const blob = new Blob([plantUmlCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(docTitle || 'diagram').replace(/\s+/g, '_')}.puml`;
    a.click();
    URL.revokeObjectURL(url);
  }, [docTitle]);

  // ── HTML 导出（M7-7.1.6） ─────────────────────────────────────────────────
  const buildLsdDoc = useCallback((): LsdDocument | null => {
    const history = historyRef.current;
    if (!history) return null;
    const orig = graphRef.current;
    const meta = orig?.meta ?? {};
    return {
      schemaVersion: '1.0',
      meta: {
        id: meta.id ?? `doc_${Date.now().toString(36)}`,
        name: meta.name ?? docTitle ?? '未命名文档',
        createdAt: meta.createdAt ?? new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      pages: history.getAllPages(),
    };
  }, [docTitle]);

  const handleExportHtml = useCallback(() => {
    const doc = buildLsdDoc();
    if (!doc) return;
    downloadHtml(doc, { title: docTitle });
  }, [docTitle, buildLsdDoc]);

  const handleExportWord = useCallback(() => {
    const doc = buildLsdDoc();
    if (!doc) return;
    downloadWord(doc, { title: docTitle });
  }, [docTitle, buildLsdDoc]);

  const handleExportPpt = useCallback(() => {
    const doc = buildLsdDoc();
    if (!doc) return;
    downloadPptx(doc, { title: docTitle });
  }, [docTitle, buildLsdDoc]);

  const handleExportVisio = useCallback(() => {
    const doc = buildLsdDoc();
    if (!doc) return;
    downloadVsdx(doc, { title: docTitle });
  }, [docTitle, buildLsdDoc]);

  /** 导出面板 → 格式分发：文档类直接下载；图片类交给 ExportModal 选分辨率 */
  const handleExportPick = (format: ExportFormat) => {
    setExportPanelOpen(false);
    switch (format) {
      case 'lsd':
        handleExportLsd();
        break;
      case 'mermaid':
        handleExportMermaid();
        break;
      case 'plantuml':
        handleExportPlantUml();
        break;
      case 'html':
        handleExportHtml();
        break;
      case 'word':
        handleExportWord();
        break;
      case 'ppt':
        handleExportPpt();
        break;
      case 'visio':
        handleExportVisio();
        break;
      case 'png':
      case 'svg':
      case 'gif':
        setExportType(format);
        break;
    }
  };

  // ── 图片导出（PNG/SVG/GIF 统一裁剪/整幅，离屏精确渲染走 scene-export） ──
  /** 按 type 分发离屏渲染并触发下载（PNG/SVG 同步执行紧跟用户手势；GIF 异步逐帧带进度） */
  const runImageRender = async (
    type: 'png' | 'svg' | 'gif',
    region: SceneBounds,
    w: number,
    h: number,
    suffix: string,
  ) => {
    const nodes = renderNodes;
    const edges = viewModel.edges as ViewEdge[];
    const fileBase = (docTitle || 'diagram').replace(/\s+/g, '_');
    const name = `${fileBase}_${suffix}_${w}x${h}`;
    setImgError(null);
    setImgBusy(true);
    setImgProgress(0);
    try {
      if (type === 'png') {
        const canvas = renderRegionToCanvas(nodes, edges, region, w, h);
        downloadPng(canvas, name);
      } else if (type === 'svg') {
        const svg = renderRegionToSvg(nodes, edges, region, w, h);
        downloadSvg(svg, name);
      } else {
        await exportRegionAnimatedGif(nodes, edges, region, w, h, {
          docTitle: name,
          onProgress: (done, total) => setImgProgress(Math.round((done / total) * 100)),
        });
      }
    } catch (err) {
      console.error(`${type.toUpperCase()} 导出失败:`, err);
      setImgError(err instanceof Error ? err.message : String(err));
    } finally {
      setImgBusy(false);
    }
  };

  /** 图片弹窗出口：full = 整幅等比导出；crop = 进入画布裁剪框选 */
  const handleImagePick = (kind: 'crop' | 'full', w: number, h: number) => {
    const type = exportType ?? 'png';
    setExportType(null);
    if (!contentBounds || w <= 0 || h <= 0) return;
    if (kind === 'full') {
      void runImageRender(type, contentBounds, w, h, '全图');
      return;
    }
    setCropJob({ id: Date.now(), type, outW: w, outH: h, bounds: contentBounds });
  };

  /** 裁剪确认：屏幕框 → 逻辑区域 → 按 cropJob.type 精确输出 W×H */
  const handleCropConfirm = (screenBox: SceneBounds) => {
    if (!cropJob) return;
    // 叠加层与画布共用同一套 screen = (logical + origin)·zoom 映射
    const tl = logicalFromScreen(screenBox.x, screenBox.y, zoom, originX, originY);
    const br = logicalFromScreen(screenBox.x + screenBox.w, screenBox.y + screenBox.h, zoom, originX, originY);
    const region: SceneBounds = {
      x: tl.x,
      y: tl.y,
      w: Math.max(1, br.x - tl.x),
      h: Math.max(1, br.y - tl.y),
    };
    const { type, outW, outH } = cropJob;
    setCropJob(null);
    void runImageRender(type, region, outW, outH, '选区');
  };

  const handleCropCancel = () => setCropJob(null);

  /** 导入图（.lsd/.json/.vsdx/Draw.io/Mermaid/PlantUML/AI出图 → {nodes,edges}）→ 真正替换文档内容 */
  const handleImportGraph = useCallback(async (graph: any, title: string, options?: { isAiImported?: boolean }) => {
    const orig = graphRef.current ?? {};
    // React Flow 风格节点 → 内部 Page 节点（x/y/宽高/标签/样式/泳道归属）
    const IMP_TYPES = new Set(['rect','roundRect','diamond','hexagon','circle','cylinder','page','cloud','database','image','process','decision','terminator','data','actor','entity','useCase','subprocess','predefinedProcess']);
    const nodes: Page['nodes'] = (graph?.nodes || []).map((n: any, i: number) => ({
      id: String(n.id ?? `imported_${i}`),
      type: n.type && IMP_TYPES.has(n.type) ? n.type : 'rect',
      x: Number(n.position?.x ?? n.x ?? 0),
      y: Number(n.position?.y ?? n.y ?? 0),
      width: Number(n.width ?? 140),
      height: Number(n.height ?? 60),
      label: n.data?.label ?? n.label ?? '',
      style: n.data?.style ?? {},
      data: n.data?.sourceData ?? n.data ?? {},
      lane: n.data?.lane ?? n.lane,
      phase: n.data?.phase ?? n.phase,
      zIndex: n.zIndex ?? 0,
    }));
    // React Flow 风格边 {source,target} → 内部边 {from,to}
    const edges: Page['edges'] = (graph?.edges || []).map((e: any, i: number) => ({
      id: e.id ?? `imported_edge_${Date.now().toString(36)}_${i}`,
      from: e.source,
      to: e.target,
      label: e.label ?? '',
      style: e.data?.style ?? {},
      order: e.zIndex ?? 0,
    }));
    // 生成全新页面 ID，避免被旧文档的 isNewDoc 机制拦截导致画布不刷新
    const newPageId = `page_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const page: Page = {
      id: newPageId,
      name: title,
      nodes,
      edges,
      lanes: graph.lanes ?? [],
      phases: graph.phases ?? [],
      viewport: { x: 0, y: 0, zoom: 1 },
      background: '#fafafa',
      grid: { visible: false, size: 20 },
    };

    // 直接在历史引擎与视图模型中强制重置并刷新画布
    if (historyRef.current) {
      historyRef.current.reset(page);
      setActivePageId(page.id);
      setPageStack([{ id: page.id, name: page.name }]);
      setViewModel(pageToView(page));
      setLanes(page.lanes ?? []);
      setPhases(page.phases ?? []);
      setLayers(page.layers ?? []);
    }

    // 视口重置至原点，确保图元完全进入视野
    setZoom(1);
    setOriginX(0);
    setOriginY(0);

    const nextGraph = Array.isArray(orig.pages)
      ? { ...orig, pages: [page], meta: { ...orig.meta, name: title } }
      : { ...orig, nodes, edges, meta: { ...orig.meta, name: title } };
    lastEmittedGraphRef.current = nextGraph;
    onChangeRef.current?.(nextGraph);

    // 若来自 AI 文档/图片导入，在画布悬挂审核浮条
    if (options?.isAiImported) {
      setAiReviewBanner({
        title,
        nodeCount: nodes.length,
        edgeCount: edges.length,
      });
    } else {
      setAiReviewBanner(null);
    }
  }, []);

  // ── 工具栏排列/格式组（2.4 后补齐 UI 入口，命令层已就绪） ────────────

  /** 代码 → 画布：整体替换文档并重置历史（等价于加载新文件） */
  const handleApplyCode = useCallback((newDoc: LsdDocument) => {
    const nextGraph = {
      ...graphRef.current,
      schemaVersion: '1.0',
      meta: newDoc.meta,
      pages: newDoc.pages,
    };
    onChangeRef.current?.(nextGraph);
  }, []);

  // ── 工具栏排列/格式组（2.4 后补齐 UI 入口，命令层已就绪） ────────────
  const handleAlign = useCallback((direction: AlignDirection) => {
    const history = historyRef.current;
    if (!history || selectedIds.length < 2) return;
    history.execute(new AlignCommand({ direction }, new Set(selectedIds)), `对齐（${direction}）`);
  }, [selectedIds]);

  const handleDistribute = useCallback((direction: DistributeDirection) => {
    const history = historyRef.current;
    if (!history || selectedIds.length < 3) return;
    history.execute(
      new DistributeCommand({ direction, distributeType: 'space' }, new Set(selectedIds)),
      `等距分布（${direction}）`,
    );
  }, [selectedIds]);

  /** 工具栏：快速插入标准处理节点 */
  const handleInsertNode = useCallback(() => {
    const history = historyRef.current;
    if (!history) return;
    const id = `n_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const viewW = canvasSize.width || 1200;
    const viewH = canvasSize.height || 800;
    const curZoom = zoom || 1;
    const centerX = Math.round((-originX + viewW / 2) / curZoom - 70);
    const centerY = Math.round((-originY + viewH / 2) / curZoom - 30);
    history.execute(
      new AddNodeCommand(
        {
          id,
          type: 'process',
          x: Math.max(20, centerX),
          y: Math.max(20, centerY),
          width: 140,
          height: 60,
          label: '处理过程',
          style: {},
        },
        '插入处理节点',
      ),
    );
    setSelectedIds([id]);
    showToast('已插入节点');
  }, [canvasSize, originX, originY, zoom, showToast]);

  /** 工具栏：插入连线（选中2个节点直接连接，否则切为连线模式） */
  const handleInsertEdge = useCallback(() => {
    const history = historyRef.current;
    if (!history) return;
    if (selectedIds.length === 2) {
      connectToEdge(history, {
        source: selectedIds[0]!,
        target: selectedIds[1]!,
        sourceHandle: null,
        targetHandle: null,
      });
      showToast('已连接选中的两个节点');
    } else {
      setToolMode('line');
    }
  }, [selectedIds, showToast]);

  /** 工具栏格式刷：选中 ≥2 批量复制；选中 1 个进入吸取涂刷模式；再次点击取消 */
  const handleToolbarFormatBrush = useCallback(() => {
    const history = historyRef.current;
    if (!history) return;

    if (formatBrushStyle) {
      setFormatBrushStyle(null);
      showToast('已退出格式刷', 1500);
      return;
    }

    if (selectedIds.length >= 2) {
      const sourceId = selectedIds[0]!;
      const targetIds = selectedIds.slice(1);
      history.execute(
        new FormatBrushCommand({ sourceNodeId: sourceId, targetNodeIds: targetIds }, new Set(targetIds)),
        '批量格式刷',
      );
      showToast(`已将样式复制至 ${targetIds.length} 个节点`);
    } else if (selectedIds.length === 1) {
      const page = history.currentPage;
      const node = page?.nodes.find((n) => n.id === selectedIds[0]);
      if (node) {
        setFormatBrushStyle({ ...(node.style ?? {}) });
        showToast('已吸取样式：点击目标节点涂刷（Esc取消）');
      }
    }
  }, [selectedIds, formatBrushStyle, showToast]);

  /** 缩放 / 适应 / 网格 */
  const handleZoomIn = useCallback(() => {
    setZoom(z => Math.min(z * 1.2, 5));
  }, []);
  const handleZoomOut = useCallback(() => {
    setZoom(z => Math.max(z / 1.2, 0.1));
  }, []);
  const handleFit = useCallback(() => {
    if (!contentBounds || contentBounds.w <= 0 || contentBounds.h <= 0) {
      setZoom(1);
      setOriginX(0);
      setOriginY(0);
      return;
    }
    const viewW = canvasSize.width || 1200;
    const viewH = canvasSize.height || 800;
    const pad = 60;
    const scaleX = (viewW - pad * 2) / contentBounds.w;
    const scaleY = (viewH - pad * 2) / contentBounds.h;
    const newZoom = Math.max(0.1, Math.min(1.5, Math.min(scaleX, scaleY)));
    const newOriginX = Math.round((viewW - contentBounds.w * newZoom) / 2 - contentBounds.x * newZoom);
    const newOriginY = Math.round((viewH - contentBounds.h * newZoom) / 2 - contentBounds.y * newZoom);
    setZoom(Number(newZoom.toFixed(2)));
    setOriginX(newOriginX);
    setOriginY(newOriginY);
  }, [contentBounds, canvasSize]);

  /** 清除格式：批量命令单次事务，支持一次撤销；恢复标准语义样式 */
  const handleClearFormat = useCallback(() => {
    const history = historyRef.current;
    if (!history || selectedIds.length === 0) return;
    const cmds = selectedIds.map(id => {
      return new UpdateNodeStyleCommand(id, {
        fillColor: undefined,
        strokeColor: undefined,
        strokeWidth: undefined,
        fontSize: undefined,
        fontWeight: undefined,
      });
    });
    history.execute(cmds, `清除 ${selectedIds.length} 个节点格式`);
    showToast('已恢复默认标准样式');
  }, [selectedIds, showToast]);

  /** 组合：将选中的节点打包为一个逻辑 Group */
  const handleCombine = useCallback(() => {
    const history = historyRef.current;
    if (!history || selectedIds.length < 2) return;
    const page = history.currentPage;
    if (!page) return;

    const currentGroups = page.groups ?? [];
    const newGroupId = `g_${Date.now().toString(36)}`;
    const groupName = `分组 ${currentGroups.length + 1}`;
    const newGroup = { id: newGroupId, name: groupName, nodes: [...selectedIds] };

    const updatedGroups = currentGroups
      .map(g => ({ ...g, nodes: g.nodes.filter(nid => !selectedIds.includes(nid)) }))
      .filter(g => g.nodes.length > 0);
    updatedGroups.push(newGroup);

    history.execute(new UpdatePageCommand({ groups: updatedGroups }, `组合节点（${groupName}）`));
    showToast(`已组合 ${selectedIds.length} 个节点（${groupName}）`);
  }, [selectedIds, showToast]);

  /** 拆分：解除选中节点所在的分组关系 */
  const handleUngroup = useCallback(() => {
    const history = historyRef.current;
    if (!history || selectedIds.length === 0) return;
    const page = history.currentPage;
    if (!page?.groups || page.groups.length === 0) return;

    const removedGroupNames: string[] = [];
    const updatedGroups = page.groups.filter(g => {
      const hit = g.nodes.some(nid => selectedIds.includes(nid));
      if (hit) removedGroupNames.push(g.name);
      return !hit;
    });

    if (removedGroupNames.length > 0) {
      history.execute(new UpdatePageCommand({ groups: updatedGroups }, `取消组合（${removedGroupNames.join('、')}）`));
      showToast(`已取消组合：${removedGroupNames.join('、')}`);
    }
  }, [selectedIds, showToast]);

  /** 系统校验：业务语义校验（M2）+ 渲染质量自检全面结合 */
  const handleSystemCheck = useCallback(() => {
    const history = historyRef.current;
    if (!history) return;
    const page = history.currentPage;
    if (!page) return;

    // 1. 语义校验
    const diagramType = (graphRef.current?.type as any) || 'flowchart';
    const semanticReport = validateSemantics(page, diagramType);

    // 2. 几何与渲染校验
    const estimate = auditRender(page, canvasSize);
    const { nodes: viewNodes, edges: viewEdges } = pageToView(page);
    const geometry = lintGeometry(viewNodes, viewEdges);

    const semanticIssues: AuditIssue[] = semanticReport.issues.map((i) => ({
      code: i.ruleCode as any,
      severity: i.severity,
      message: `[${diagramType} 语义] ${i.message}`,
      path: i.path,
      affectedIds: i.affectedIds,
    }));

    const renderIssues: AuditIssue[] = [
      ...estimate.issues.filter((i) => i.code !== 'node-collision' && i.code !== 'edge-node-intersect'),
      ...geometry.issues,
    ];

    const merged: AuditIssue[] = [...semanticIssues, ...renderIssues];
    if (merged.length === 0) {
      showToast('✅ 系统校验通过：未发现任何语义缺陷或排版异常', 3000);
      setAuditIssues(null);
    } else {
      setAuditIssues(merged);
    }
  }, [canvasSize, showToast]);

  /** AI 校验：直接进入 audit 审核/优化 Tab */
  const handleAiCheck = useCallback(() => {
    setAiModalTab('audit');
    setShowAi(true);
  }, []);

  /** 批量删除选中节点（连边一并删除，进历史；快捷键 Delete 触发） */
  const handleDeleteSelected = useCallback(() => {
    const history = historyRef.current;
    if (!history || selectedIds.length === 0) return;
    history.execute(
      selectedIds.map((id) => new RemoveNodeCommand(id)),
      `删除 ${selectedIds.length} 个节点`,
    );
    setSelectedIds([]);
  }, [selectedIds]);

  // ── 键盘快捷键：Ctrl+Z 撤销 / Ctrl+Shift+Z、Ctrl+Y 重做 / Delete 删除 / Ctrl+S 保存 / Ctrl+A 全选 / Escape 取消 ──
  useEffect(() => {
    if (readOnly) return;
    const handler = (e: KeyboardEvent) => {
      // 文本输入（输入框/文本域/可编辑元素）中不拦截（Escape 除外）
      const el = document.activeElement as HTMLElement | null;
      const inTextInput = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
      if (inTextInput && e.key !== 'Escape') return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      // Ctrl+S / Cmd+S — 保存
      if (mod && key === 's') {
        e.preventDefault();
        onSave?.();
        return;
      }

      // Ctrl+A / Cmd+A — 全选（非文本输入时）
      if (mod && key === 'a' && !inTextInput) {
        e.preventDefault();
        const allIds = viewModel.nodes.map((n: any) => n.id) as string[];
        if (allIds.length > 0) setSelectedIds(allIds);
        return;
      }

      // Escape — 取消选中并退出格式刷/连线模式
      if (e.key === 'Escape') {
        e.preventDefault();
        setSelectedIds([]);
        setContextMenu(null);
        setAuditIssues(null);
        setFormatBrushStyle(null);
        if (toolMode === 'line') setToolMode('select');
        return;
      }

      // 模式切换快捷键（非修饰键模式）：V (选择) / M (移动) / L (连线)
      if (!mod && !inTextInput) {
        if (key === 'v') {
          e.preventDefault();
          setToolMode('select');
          return;
        }
        if (key === 'm') {
          e.preventDefault();
          setToolMode('move');
          return;
        }
        if (key === 'l') {
          e.preventDefault();
          setToolMode('line');
          return;
        }
      }

      // Ctrl++ / Ctrl+- / Ctrl+0 — 缩放画布
      if (mod && (e.key === '=' || e.key === '+' || key === '+')) {
        e.preventDefault();
        handleZoomIn();
        return;
      }
      if (mod && (e.key === '-' || key === '-')) {
        e.preventDefault();
        handleZoomOut();
        return;
      }
      if (mod && (e.key === '0' || key === '0')) {
        e.preventDefault();
        setZoom(1);
        return;
      }

      // Ctrl+G 组合 / Ctrl+Shift+G 拆分
      if (mod && key === 'g') {
        e.preventDefault();
        if (e.shiftKey) {
          handleUngroup();
        } else {
          handleCombine();
        }
        return;
      }

      // Ctrl+Z 撤销 / Ctrl+Shift+Z、Ctrl+Y 重做
      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) historyRef.current?.redo();
        else historyRef.current?.undo();
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        historyRef.current?.redo();
        return;
      }

      // Delete / Backspace 删除选中
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length > 0) {
        e.preventDefault();
        handleDeleteSelected();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [readOnly, selectedIds, handleDeleteSelected, onSave, viewModel, handleZoomIn, handleZoomOut, handleUngroup, handleCombine, toolMode]);

  // ── 多页导航（2.4.1 跨页子流程） ──────────────────────────
  /** 进入指定页面（子流程节点双击/⤴ 徽标/跨页边导航） */
  const handleNavigatePage = useCallback((pageId: string) => {
    const history = historyRef.current;
    if (!history || !history.hasPage(pageId)) return;
    history.switchPage(pageId);
    // activePageId / pageStack 由 subscriber 统一修正（面包屑追加）
  }, []);

  /** 面包屑点击返回（subscriber 会自动截断栈到目标层级） */
  const handleGoToPage = useCallback((index: number) => {
    const history = historyRef.current;
    if (!history) return;
    const target = pageStack[index];
    if (!target) return;
    history.switchPage(target.id);
  }, [pageStack]);

  /** 创建子流程：选中节点 → 新建子页 + 搬片段 + 原位留子流程节点 → 跳转子页 */
  const handleCreateSubflow = useCallback((name?: string) => {
    const history = historyRef.current;
    if (!history || selectedIds.length === 0) return;
    const page = history.currentPage;
    const subflowName = name?.trim() || `子流程（${page.nodes.filter((n) => selectedIds.includes(n.id)).length} 节点）`;
    const cmd = new CreateSubflowCommand({
      nodeIds: [...selectedIds],
      subflowName,
      onPageRegistered: (child) => {
        history.registerPage(child);
        // 注册后立即跳转子页（面包屑由 subscriber 追加）
        history.switchPage(child.id);
      },
      onPageUnregistered: (pageId) => {
        history.unregisterPage(pageId);
      },
    });
    history.execute(cmd, `创建子流程 ${subflowName}`);
    setSelectedIds([]);
  }, [selectedIds]);

  // ── 右键菜单（2.4.1：创建子流程入口） ───────────────────
  const [contextMenu, setContextMenu] = useState<{
    pageX: number; pageY: number; x: number; y: number; nodeIds: string[];
  } | null>(null);

  const handleContextMenu = useCallback((info: { pageX: number; pageY: number; x: number; y: number; nodeIds: string[] }) => {
    if (readOnly) return;
    // 右键命中节点：若不在当前选中集则将其设为唯一选中（右键即选中）
    if (info.nodeIds.length > 0) {
      const hitId = info.nodeIds[0]!;
      setSelectedIds((prev) => (prev.includes(hitId) ? prev : info.nodeIds));
    }
    setContextMenu(info);
  }, [readOnly]);

  /**
   * 视觉校验（F3 / 菜单）：
   * - 估计类规则（文本溢出/对比度/字号/可点面积/边界）仍由 page 级 auditRender 出；
   * - 几何类（节点碰撞/连线穿节点/连线交叉）改由 specs 真实几何 lint 出（render/geometry-lint.ts），
   *   因为 auditRender 的连线路径是「中心直线+单拐角」估计值，会漏报/误报真实布线。
   * 两类合并进同一报告面板，只读展示、不拦截编辑。
   */
  const handleVisualAudit = useCallback(() => {
    const history = historyRef.current;
    if (!history) return;
    const page = history.currentPage;
    if (!page) return;
    const estimate = auditRender(page, canvasSize);
    const { nodes: viewNodes, edges: viewEdges } = pageToView(page);
    const geometry = lintGeometry(viewNodes, viewEdges);
    const merged: AuditIssue[] = [
      ...estimate.issues.filter((i) => i.code !== 'node-collision' && i.code !== 'edge-node-intersect'),
      ...geometry.issues,
    ];
    setAuditIssues(merged);
  }, [canvasSize]);

  /** 校验报告「定位到节点」：affectedIds[0] 可能是连线 id，回退到 source/target 节点高亮 */
  const handleAuditNavigate = useCallback(
    (nodeId: string) => {
      let target = viewModel.nodes.find((n: any) => n.id === nodeId);
      if (!target) {
        const edge = viewModel.edges.find((e: any) => e.id === nodeId);
        if (edge) target = viewModel.nodes.find((n: any) => n.id === edge.source) ?? null;
      }
      if (target) setSelectedIds([target.id]);
    },
    [viewModel.nodes, viewModel.edges]
  );

  /**
   * 一键排版（2.3.1/2.3.3/2.3.4）：
   * 1. elkjs 分层布局 + 交叉最小化（结构图附加 arch-004 层优先级）；
   * 2. 正交边路由（对齐→直线，错位→折线，见 specs.ts 默认 orthogonal）；
   * 3. render-audit 回退检查：布局后自检，异常项展示在报告面板。
   * 整个排版作为一个命令进入历史，可一键撤销/重做。
   */
  const handleAutoLayout = useCallback(async () => {
    const history = historyRef.current;
    if (!history || layouting) return;
    const page = history.currentPage;
    if (!page || page.nodes.length === 0) return;

    const structureLike = isStructureLike(page.nodes.map((n) => n.type));
    const layerPriority = new Map<string, number>();
    if (structureLike) {
      for (const n of page.nodes) layerPriority.set(n.id, structureLayerPriority(n.type));
    }

    setLayouting(true);
    try {
      const result = await layoutPage(page, {
        algorithm: 'elk-hierarchical',
        edgeRouting: 'orthogonal',
        snapToGrid: true,
        gridSize: 20,
        center: true,
        layerPriority,
      });

      if (!result.success || result.nodePositions.size === 0) {
        if (result.warnings.length > 0) console.warn('[一键排版]', result.warnings);
        return;
      }

      const positions = new Map<string, { x: number; y: number }>();
      for (const [id, pos] of result.nodePositions) {
        positions.set(id, { x: pos.x, y: pos.y });
      }
      history.execute(new LayoutCommand(positions), '一键排版');

      // 排版后自检：估计类规则 + specs 真实几何 lint 合并进报告面板
      const estimate = auditRender(history.currentPage, canvasSize);
      const { nodes: viewNodes, edges: viewEdges } = pageToView(history.currentPage);
      const geometry = lintGeometry(viewNodes, viewEdges);
      setAuditIssues([
        ...estimate.issues.filter((i) => i.code !== 'node-collision' && i.code !== 'edge-node-intersect'),
        ...geometry.issues,
      ]);
    } finally {
      setLayouting(false);
    }
  }, [layouting, canvasSize]);

  // F3 快捷键触发视觉校验
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'F3') {
        e.preventDefault();
        handleVisualAudit();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleVisualAudit]);

  // 面板拖拽调整宽度
  useEffect(() => {
    const handleLeftResize = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (typeof detail === 'number') setLeftPanelWidth(detail);
    };
    const handleRightResize = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (typeof detail === 'number') setRightPanelWidth(detail);
    };
    window.addEventListener('lsd-left-panel-resize', handleLeftResize);
    window.addEventListener('lsd-right-panel-resize', handleRightResize);
    return () => {
      window.removeEventListener('lsd-left-panel-resize', handleLeftResize);
      window.removeEventListener('lsd-right-panel-resize', handleRightResize);
    };
  }, []);

  if (readOnly) {
    return (
      <div style={{ width: '100%', height: '100%', background: 'var(--lsd-bg)', display: 'flex', flexDirection: 'column' }}>
        <LockBanner
          isReadOnly
          lockedBy={lockInfo?.lockedBy}
          ttlSeconds={lockInfo?.ttlSeconds}
        />
        <div style={{ flex: 1, position: 'relative', minHeight: 0 }}>
        <CanvasStage
          nodes={viewModel.nodes}
          edges={viewModel.edges}
          selectedIds={[]}
          onSelect={() => {}}
          onZoomChange={handleZoomChange}
          onPanChange={handlePanChange}
          onSizeChange={handleSizeChange}
          lanes={lanes}
          phases={phases}
          readOnly
        />
        </div>
      </div>
    );
  }

  const hasGroupSelected = React.useMemo(() => {
    if (!historyRef.current || selectedIds.length === 0) return false;
    const page = historyRef.current.currentPage;
    if (!page?.groups || page.groups.length === 0) return false;
    return page.groups.some(g => g.nodes.some(nid => selectedIds.includes(nid)));
  }, [selectedIds, viewModel]);

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: 'var(--lsd-bg)' }}>
      <MenuBar
        onBack={onBack}
        onCreateFromTemplate={onCreateFromTemplate}
        onSave={onSave ?? (() => {})}
        onSaving={saving ?? false}
        saveMsg={localMsg ?? saveMsg}
        onImport={() => setShowImport(true)}
        onExport={() => setExportPanelOpen(true)}
        onNew={onNew ?? (() => {})}
        onHistory={onHistory}
        onHistoryDisabled={readOnly}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
        activeTool={toolMode}
        onToolChange={setToolMode}
        onInsertNode={handleInsertNode}
        onInsertEdge={handleInsertEdge}
        selectionCount={selectedIds.length}
        onAlign={handleAlign}
        onDistribute={handleDistribute}
        isFormatBrushing={formatBrushStyle !== null}
        onFormatBrush={handleToolbarFormatBrush}
        onClearFormat={handleClearFormat}
        hasGroupSelected={hasGroupSelected}
        onCombine={handleCombine}
        onUngroup={handleUngroup}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onFit={handleFit}
        zoomPercent={Math.round(zoom * 100)}
        onResetZoom={() => setZoom(1)}
        gridVisible={gridVisible}
        onToggleGrid={() => setGridVisible(v => !v)}
        onSystemCheck={handleSystemCheck}
        onAiCheck={handleAiCheck}
        onVisualCheck={handleVisualAudit}
        themeMode={themeMode}
        onThemeChange={setThemeMode}
        docTitle={docTitle}
        readOnly={readOnly}
      />
      {/* 主体区域：below 模式为 column（画布行在上、代码面板在下）；split 模式为 row（画布行在左、代码面板在右） */}
      <div ref={contentRef} style={{
        flex: 1,
        position: 'relative',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: codePanelLayout === 'split' ? 'row' : 'column',
        cursor: toolMode === 'move' ? 'grab' : toolMode === 'line' ? 'crosshair' : formatBrushStyle ? 'copy' : undefined,
      }}>
        {/* 画布 + 左侧栏 + 右侧栏行（always rendered） */}
        <div style={{ flex: 1, position: 'relative', minHeight: 0, display: 'flex', flexDirection: 'row' }}>
        {/* 左侧栏：形状库（168px 双列紧凑宽度，最大化释放画布） */}
        {!leftPanelCollapsed && (
          <ShapePanel
            onAddShape={handleAddShape}
            onAddConnector={handleAddConnector}
            currentType={selectedIds.length === 1 ? viewModel.nodes.find(n => n.id === selectedIds[0])?.type ?? null : null}
            onSelectType={handleSelectType}
            width={leftPanelWidth}
            collapsed={leftPanelCollapsed}
            onToggleCollapse={() => setLeftPanelCollapsed(true)}
          />
        )}
        {leftPanelCollapsed && (
          <div style={{ width: 36, flexShrink: 0, position: 'relative' }}>
            <button
              onClick={() => {
                setLeftPanelCollapsed(false);
                setLeftPanelWidth(168);
              }}
              style={{
                position: 'absolute',
                right: 0,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'var(--lsd-panel-solid)',
                border: '1px solid var(--lsd-border)',
                borderRadius: '0 4px 4px 0',
                padding: '8px 4px',
                cursor: 'pointer',
                color: 'var(--lsd-text-muted)',
                fontSize: 10,
              }}
              title="展开左侧栏"
            >
              ▶
            </button>
          </div>
        )}
        {/* 画布区（flex:1）；含左侧栏形状拖放接收端（onDragOver/onDrop） */}
        <div
          style={{
            flex: 1,
            position: 'relative',
            minWidth: 0,
            ...(dragOverCanvas
              ? { outline: '2px dashed var(--lsd-accent, #5fb7c4)', outlineOffset: -2, borderRadius: 4 }
              : {}),
          }}
          onDragOver={handleCanvasDragOver}
          onDragLeave={handleCanvasDragLeave}
          onDrop={handleCanvasDrop}
        >
        {/* 标尺 */}
        <Ruler
          zoom={zoom}
          originX={originX}
          originY={originY}
          width={canvasSize.width}
          height={canvasSize.height}
          horizontalRulers={horizontalRulers}
          verticalRulers={verticalRulers}
          onDropRuler={handleDropRuler}
          onRemoveRuler={handleRemoveRuler}
        />
        {/* 参考线 */}
        <ReferenceLines
          horizontalRulers={horizontalRulers}
          verticalRulers={verticalRulers}
          originX={originX}
          originY={originY}
          zoom={zoom}
          containerWidth={canvasSize.width}
          containerHeight={canvasSize.height}
          onRemoveRuler={handleRemoveRuler}
        />
        {/* 网格 */}
        <CanvasGrid
          zoom={zoom}
          originX={originX}
          originY={originY}
          gridSize={gridSize}
          visible={gridVisible}
          width={canvasSize.width}
          height={canvasSize.height}
        />
        {/* 画布（renderNodes：隐藏层已过滤、锁定层已标记、已按层排序） */}
        <CanvasStage
          nodes={renderNodes}
          edges={viewModel.edges}
          selectedIds={selectedIds}
          onSelect={handleSelect}
          onMultiSelect={handleMultiSelect}
          onDoubleClick={handleDoubleClick}
          onNavigatePage={handleNavigatePage}
          onContextMenu={handleContextMenu}
          zoom={zoom}
          originX={originX}
          originY={originY}
          onZoomChange={handleZoomChange}
          onPanChange={handlePanChange}
          onSizeChange={handleSizeChange}
          gridSize={20}
          onMoveCommit={handleMoveNodes}
          onEdgeCreate={handleEdgeCreate}
          lanes={lanes}
          phases={phases}
          showLegend={showLegend}
          background="transparent"
          zIndex={2}
        />
        {/* 图片导出裁剪框（导出范围选择；覆盖画布之上，修图软件式交互） */}
        {cropJob && canvasSize.width > 0 && canvasSize.height > 0 && (
          <CropOverlay
            key={cropJob.id}
            initial={initialCropBox(
              cropJob.bounds,
              cropJob.outW / cropJob.outH,
              canvasSize.width,
              canvasSize.height,
            )}
            outW={cropJob.outW}
            outH={cropJob.outH}
            viewW={canvasSize.width}
            viewH={canvasSize.height}
            onConfirm={handleCropConfirm}
            onCancel={handleCropCancel}
          />
        )}
        {/* 图片离屏导出：忙碌（PNG/SVG 同步瞬时不展示；GIF 逐帧带进度）/ 失败提示 */}
        {(imgBusy || imgError) && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 11,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              pointerEvents: imgError ? 'auto' : 'none',
            }}
          >
            <div
              style={{
                background: imgError ? 'rgba(127,29,29,0.95)' : 'rgba(15,23,42,0.85)',
                color: '#fff',
                borderRadius: 10,
                padding: '12px 20px',
                fontSize: 13,
                fontFamily: 'var(--lsd-font-sans, sans-serif)',
                maxWidth: 480,
                lineHeight: 1.5,
                minWidth: 160,
              }}
              onClick={imgError ? () => setImgError(null) : undefined}
            >
              {imgError ? (
                <>
                  导出失败：{imgError}
                  <div style={{ marginTop: 6, fontSize: 12, opacity: 0.8 }}>点击此提示关闭</div>
                </>
              ) : (
                <>
                  <div>正在导出 {cropJob ? cropJob.type.toUpperCase() : '图片'}…</div>
                  {imgProgress > 0 && imgProgress < 100 && (
                    <div
                      style={{
                        marginTop: 8,
                        height: 4,
                        borderRadius: 2,
                        background: 'rgba(255,255,255,0.25)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          height: '100%',
                          width: `${imgProgress}%`,
                          background: '#fff',
                          transition: 'width 0.12s ease',
                        }}
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
        {/* 页面面包屑（2.4.1：父页面 › 子流程 可点击返回） */}
        {pageStack.length > 0 && (
          <div style={{
            position: 'absolute',
            top: 34,
            left: 8,
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            padding: '3px 10px',
            background: 'var(--lsd-panel-solid)',
            border: '1px solid var(--lsd-border)',
            borderRadius: 'var(--lsd-radius-sm)',
            fontSize: 12,
            color: 'var(--lsd-text-muted)',
            boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
            zIndex: 50,
            userSelect: 'none',
          }}>
            {pageStack.map((p, i) => {
              const isLast = i === pageStack.length - 1;
              return (
                <React.Fragment key={p.id}>
                  {i > 0 && <span style={{ margin: '0 2px', color: 'var(--lsd-text-muted)' }}>›</span>}
                  <button
                    onClick={() => handleGoToPage(i)}
                    title={isLast ? '当前页面' : '返回此页面'}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      cursor: isLast ? 'default' : 'pointer',
                      color: isLast ? 'var(--lsd-accent, #5fb7c4)' : 'var(--lsd-text-muted)',
                      fontSize: 12,
                      fontWeight: isLast ? 600 : 400,
                      padding: '2px 4px',
                    }}
                  >
                    {isLast && '📄 '}{p.name}
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        )}
        {/* 右键菜单（2.4.1：创建子流程） */}
        {contextMenu && (
          <ContextMenu
            x={contextMenu.pageX}
            y={contextMenu.pageY}
            nodeIds={contextMenu.nodeIds}
            selectedCount={selectedIds.length}
            onCreateSubflow={handleCreateSubflow}
            onClose={() => setContextMenu(null)}
          />
        )}
        {/* 视觉校验报告面板 */}
        {auditIssues !== null && (
          <ValidationReportPanel
            auditIssues={auditIssues}
            onNavigate={handleAuditNavigate}
            onClose={() => setAuditIssues(null)}
          />
        )}
        {/* 自定义形状导入（浮动按钮） */}
        {!readOnly && <CustomShapeImport onAdd={handleAddCustomShape} />}
        {/* AI 出图待审核/微调浮条 */}
        {aiReviewBanner && (
          <div
            style={{
              position: 'absolute',
              top: 16,
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 100,
              background: 'var(--lsd-panel-solid, #ffffff)',
              border: '1.5px solid var(--lsd-accent, #3B82F6)',
              borderRadius: 30,
              boxShadow: '0 6px 24px rgba(0,0,0,0.18)',
              padding: '6px 18px',
              display: 'flex',
              alignItems: 'center',
              gap: 16,
              pointerEvents: 'auto',
            }}
          >
            <span style={{ fontSize: 13, color: 'var(--lsd-text)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 16 }}>💡</span>
              <span>
                <strong>AI 出图就绪</strong>：已从「{aiReviewBanner.title}」生成 {aiReviewBanner.nodeCount} 个节点、{aiReviewBanner.edgeCount} 条连线
              </span>
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                style={{
                  background: 'var(--lsd-accent, #3B82F6)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 14,
                  padding: '5px 12px',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                }}
                onClick={() => {
                  setAiModalTab('audit');
                  setShowAi(true);
                }}
              >
                🔍 AI 智能审核
              </button>
              <button
                style={{
                  background: 'transparent',
                  color: 'var(--lsd-text-muted, #64748b)',
                  border: '1px solid var(--lsd-border, #cbd5e1)',
                  borderRadius: 14,
                  padding: '5px 12px',
                  fontSize: 12,
                  cursor: 'pointer',
                }}
                onClick={() => setAiReviewBanner(null)}
              >
                ✅ 确认定稿
              </button>
            </div>
          </div>
        )}

        {/* 连线工具模式待连接引导浮条 */}
        {pendingConnector && (
          <div
            style={{
              position: 'absolute',
              top: aiReviewBanner ? 68 : 16,
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 100,
              background: 'var(--lsd-panel-solid, #1e293b)',
              border: '1.5px solid var(--lsd-accent, #5fb7c4)',
              borderRadius: 30,
              boxShadow: '0 6px 24px rgba(0,0,0,0.25)',
              padding: '6px 18px',
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              pointerEvents: 'auto',
            }}
          >
            <span style={{ fontSize: 13, color: 'var(--lsd-text)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 16 }}>🔗</span>
              <span>
                <strong>连线模式（{pendingConnector.labelName}）</strong>：
                {pendingConnector.sourceNodeId
                  ? '已选定起点节点，请在画布上点击【目标节点】完成连接'
                  : '请在画布上依次点击【起点节点】与【目标节点】完成连接'}
              </span>
            </span>
            <button
              style={{
                background: 'transparent',
                color: 'var(--lsd-text-muted, #94a3b8)',
                border: '1px solid var(--lsd-border, #475569)',
                borderRadius: 14,
                padding: '4px 10px',
                fontSize: 12,
                cursor: 'pointer',
              }}
              onClick={() => setPendingConnector(null)}
            >
              ✕ 取消
            </button>
          </div>
        )}

        {/* 导入弹窗（M8：Mermaid/PlantUML/LSD） */}
        <ImportModal
          isOpen={showImport}
          onClose={() => setShowImport(false)}
          onImport={handleImportGraph}
        />
        {/* AI 助手弹窗（M9）— 必须受 showAi 控制，否则无条件渲染导致永远弹出且关不掉 */}
        {showAi && (
          <AiModal
            initialTab={aiModalTab}
            cachedAuditResult={cachedAuditResult}
            onAuditResultChange={setCachedAuditResult}
            onClose={() => setShowAi(false)}
            graphData={buildLsdDoc() ?? ({} as LsdDocument)}
            onApplyGraph={(newData) => {
              onChange?.(newData);
              setShowAi(false);
            }}
          />
        )}
        </div>

        {/* 右侧栏：属性面板（220px 默认宽度，可拖拽调整） */}
        {!rightPanelCollapsed && (
          <div style={{ flexShrink: 0, overflow: 'hidden' }}>
            <PropertyPanel
              selectedNodes={selectedNodes}
              selectedEdges={selectedEdges}
              edges={viewModel.edges}
              graphData={{ nodes: viewModel.nodes, edges: viewModel.edges }}
              colorPresets={['#FFFFFF', '#FEE2E2', '#FEF2F2', '#ECFDF5', '#EFF6FF', '#F5F3FF', '#FFF7ED', '#F0F9FF', '#1E293B', '#334155', '#475569', '#64748B', '#3B82F6', '#10B981', '#F59E0B', '#EF4444']}
              onCommand={handleCommand}
              onClearSelection={() => setSelectedIds([])}
              onUpdateNode={handleUpdateNode}
              width={rightPanelWidth}
              collapsed={rightPanelCollapsed}
              onToggleCollapse={() => setRightPanelCollapsed(true)}
            />
          </div>
        )}
        {rightPanelCollapsed && (
          <div style={{ width: 36, flexShrink: 0, position: 'relative' }}>
            <button
              onClick={() => setRightPanelCollapsed(false)}
              style={{
                position: 'absolute',
                left: 0,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'var(--lsd-panel-solid)',
                border: '1px solid var(--lsd-border)',
                borderRadius: '4px 0 0 4px',
                padding: '8px 4px',
                cursor: 'pointer',
                color: 'var(--lsd-text-muted)',
                fontSize: 10,
              }}
              title="展开右侧栏"
            >
              ◂
            </button>
          </div>
        )}
        </div>
        {/* 代码模式（M3-4/3.3.2）：lsd ↔ Mermaid/PlantUML 双向转换面板 */}
        {/* below 模式：行内末尾，height 由 CodePanel 内部控制 */}
        {/* split 模式：独立列，与画布行并排，高度填满 contentRef */}
        {showCode && (
          <div style={{
            borderTop: codePanelLayout === 'below' ? '2px solid #94a3b8' : undefined,
            borderLeft: codePanelLayout === 'split' ? '2px solid #94a3b8' : undefined,
            background: 'var(--lsd-bg, #f8fafc)',
            flexShrink: 0,
            ...(codePanelLayout === 'split'
              ? {
                  flex: '0 0 45%',
                  minWidth: 320,
                  display: 'flex',
                  flexDirection: 'column',
                }
              : {}),
          }}>
            <CodePanel
              doc={buildLsdDoc() ?? ({} as LsdDocument)}
              onApply={handleApplyCode}
              height={codePanelLayout === 'split' ? undefined : 280}
              layout={codePanelLayout}
              autoSync={true}
            />
          </div>
        )}
      </div>
      {/* 底部快捷键提示条 */}
      <HintBar />
      {/* 导出格式面板（工具栏「导出」统一入口） */}
      <ExportPanel
        isOpen={exportPanelOpen}
        onClose={() => setExportPanelOpen(false)}
        onPick={handleExportPick}
      />
      {/* 导出分辨率弹窗（PNG/SVG/GIF 统一配置交互） */}
      <ExportModal
        open={exportType !== null}
        type={exportType ?? 'png'}
        docTitle={docTitle}
        bounds={contentBounds}
        onPick={handleImagePick}
        onClose={() => setExportType(null)}
      />
    </div>
  );
}
