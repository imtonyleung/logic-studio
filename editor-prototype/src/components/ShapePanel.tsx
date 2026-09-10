import React, { useState, useMemo } from 'react';
import { SYMBOL_DEFS } from '../render/symbols';

interface Props {
  onAddShape: (type: string) => void;
  /** 点击连线库条目放置连线到画布 */
  onAddConnector?: (type: string) => void;
  currentType: string | null;
  onSelectType: (type: string) => void;
  /** 左侧栏宽度（px），由父组件通过拖拽控制 */
  width?: number;
  /** 切换折叠状态 */
  onToggleCollapse?: () => void;
  /** 是否已折叠 */
  collapsed?: boolean;
}

/** 按 4+1 图类型分类形状（严格依据 ISO 5807 / C4 / UML 2.5 国际标准） */
const SHAPE_CATEGORIES: Record<string, { label: string; types: string[] }> = {
  basic: { label: '基础', types: ['terminator', 'process', 'decision', 'data', 'document', 'database', 'cloud', 'rect', 'circle', 'hexagon'] },
  flowchart: { label: '流程图', types: ['terminator', 'process', 'decision', 'data', 'document', 'predefinedProcess', 'database', 'cloud', 'connector', 'offPageConnector'] },
  structure: {
    label: '结构图',
    types: [
      'svc_frontend', 'svc_backend', 'svc_database', 'svc_cloud', 'svc_security', 'svc_message', 'svc_external', 'zone', 'actor'
    ]
  },
  sequence: { label: '时序图', types: ['actor', 'lifeline', 'activation', 'combinedFragment', 'destruction'] },
  stateMachine: { label: '状态机', types: ['initial', 'final', 'state', 'choice', 'forkJoin', 'compositeState'] },
};

/**
 * “所有”分类 = 各分类去重并集。
 * 曾因写死 types: [] 导致“所有”页签永远空白、一个形状都加不进来；
 * 现在从分类派生，新增形状只需在对应分类登记即自动出现。
 */
export const ALL_SHAPE_TYPES: string[] = [...new Set(Object.values(SHAPE_CATEGORIES).flatMap((c) => c.types))];

/** 左侧栏形状分类（含派生的“所有”页签） */
export const CATEGORY_MAP: Record<string, { label: string; types: string[] }> = {
  ...SHAPE_CATEGORIES,
  all: { label: '所有', types: ALL_SHAPE_TYPES },
};

/** 连线库分类（与定稿第 2.4 节一致） */
export const CONNECTOR_CATEGORIES: Record<string, { label: string; types: string[] }> = {
  lineStyle: { label: '线型', types: ['straight', 'orthogonal', 'bezier', 'dashed', 'dotted', 'dashdot'] },
  singleArrow: { label: '单向箭头', types: ['classic', 'block', 'circle', 'diamond'] },
  doubleArrow: { label: '双向箭头', types: ['doubleClassic', 'doubleBlock'] },
  noArrow: { label: '无箭头', types: ['line', 'dashed'] },
};

/** 形状中文名称映射字典（借鉴 archify 规范化语义标准，消除长英文强行折行） */
export const SHAPE_LABELS: Record<string, string> = {
  terminator: '起止',
  process: '处理',
  decision: '判断',
  data: '数据',
  document: '文档',
  cylinder: '圆柱',
  database: '数据库',
  cloud: '云端',
  rect: '矩形',
  circle: '圆形',
  hexagon: '六边形',
  manualOperation: '人工操作',
  predefinedProcess: '子流程',
  card: '卡片',
  tape: '磁带',
  entity: '实体',
  relationship: '关系',
  boundary: '边界',
  selfContainedSystem: '子系统',
  externalEntity: '外部实体',
  page: '页面',
  zone: '区域',
  internet: '公网',
  firewall: '防火墙',
  router: '路由器',
  switch: '交换机',
  server: '服务器',
  laptop: '终端',
  phone: '手机',
  svc_frontend: '前端应用',
  svc_backend: '后端微服务',
  svc_database: '数据库',
  svc_cloud: '云服务',
  svc_security: '安全网关',
  svc_message: '消息总线',
  svc_external: '外部接口',
  // flowchart
  connector: '页内连接',
  offPageConnector: '离页连接',
  // sequence
  actor: '参与者',
  lifeline: '生命线',
  activation: '激活条',
  combinedFragment: '组合片段',
  destruction: '对象销毁',
  message: '消息',
  lifeseline: '生命线',
  // stateMachine
  initial: '初始状态',
  final: '终止状态',
  state: '状态',
  choice: '判定分支',
  forkJoin: '分叉汇合',
  compositeState: '复合状态',
  activity: '活动',
  useCase: '用例',
};

/** 连线中文名称映射字典 */
export const CONNECTOR_LABELS: Record<string, string> = {
  straight: '直线',
  orthogonal: '折线',
  bezier: '贝塞尔',
  dashed: '虚线',
  dotted: '点线',
  dashdot: '点划线',
  classic: '三角',
  block: '实心',
  circle: '圆头',
  diamond: '菱形',
  doubleClassic: '双向三角',
  doubleBlock: '双向实心',
  line: '无箭头',
};

/**
 * 条目点击行为判定（单一事实来源，冒烟测试锁定该契约）：
 * - 形状库条目：点击 = 复制一份添加到画布（add）
 * - 连线库条目：点击 = 仅激活连线样式，绝不当作节点添加（activate）。
 *   连线类型（straight/classic/circle…）无节点几何定义，若走 onAddShape 会
 *   退化成 120×60 空白矩形（circle 还会与基础形状库同名节点语义串台）。
 */
export function clickBehavior(library: 'shape' | 'connector'): 'add' | 'activate' {
  return library === 'shape' ? 'add' : 'activate';
}

export function ShapePanel({
  onAddShape,
  onAddConnector,
  currentType,
  onSelectType,
  width = 168,
  onToggleCollapse,
  collapsed = false,
}: Props) {
  const [activeCategory, setActiveCategory] = useState('basic'); // 形状库当前分类
  const [activeConnectorCategory, setActiveConnectorCategory] = useState('lineStyle'); // 连线库当前分类
  const [activeLibrary, setActiveLibrary] = useState<'shape' | 'connector'>('shape');
  const [searchQuery, setSearchQuery] = useState('');

  // 两库各自记住上次的分类，切换库不串台（否则会出现“当前分类在该库不存在 → 列表空白”）
  const currentCategory = activeLibrary === 'shape' ? activeCategory : activeConnectorCategory;
  const switchCategory = (key: string) => {
    if (activeLibrary === 'shape') setActiveCategory(key);
    else setActiveConnectorCategory(key);
  };

  // 根据当前库类型获取分类映射
  const categoryMap = activeLibrary === 'shape' ? CATEGORY_MAP : CONNECTOR_CATEGORIES;
  const activeTypes = categoryMap[currentCategory]?.types ?? [];

  // 获取形状定义列表
  const defs = useMemo(() => {
    if (activeLibrary === 'shape') {
      return activeTypes
        .map((t) => SYMBOL_DEFS.find((d: any) => d.type === t))
        .filter(Boolean);
    } else {
      // 连线库：手动构建连线类型定义
      return activeTypes.map((type) => ({ type, geometry: 'line' }));
    }
  }, [activeLibrary, activeTypes]);

  // 搜索过滤（支持英文 type 及中文 label 模糊匹配）
  const filteredDefs = useMemo(() => {
    if (!searchQuery.trim()) return defs;
    const query = searchQuery.toLowerCase().trim();
    return defs.filter((def: any) => {
      const type = def?.type?.toLowerCase() || '';
      const label = (activeLibrary === 'shape' ? SHAPE_LABELS[def.type] : CONNECTOR_LABELS[def.type]) || '';
      return type.includes(query) || label.includes(query);
    });
  }, [defs, searchQuery, activeLibrary]);

  // 处理拖拽调整宽度
  const handleResize = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = width;
    const minW = 140;
    const maxW = 320;

    const onMouseMove = (ev: MouseEvent) => {
      const delta = ev.clientX - startX;
      const newWidth = Math.min(maxW, Math.max(minW, startWidth + delta));
      // 通过事件通知父组件更新宽度
      window.dispatchEvent(new CustomEvent('lsd-left-panel-resize', { detail: newWidth }));
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  if (collapsed) {
    return (
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 36, zIndex: 100 }}>
        <button
          onClick={onToggleCollapse}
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
    );
  }

  return (
    <div style={{
      width,
      minWidth: 140,
      maxWidth: 320,
      background: 'var(--lsd-panel-solid)',
      borderRight: '1px solid var(--lsd-border)',
      display: 'flex',
      flexDirection: 'column',
      position: 'relative',
      zIndex: 10,
      flexShrink: 0,
    }}>
      {/* ── 搜索框 ── */}
      <div style={{ padding: '8px 8px 6px', borderBottom: '1px solid var(--lsd-border)' }}>
        <input
          type="text"
          placeholder="搜索形状..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{
            width: '100%',
            padding: '4px 8px',
            fontSize: 11,
            border: '1px solid var(--lsd-border-strong)',
            borderRadius: 4,
            background: 'var(--lsd-bg)',
            color: 'var(--lsd-text)',
            boxSizing: 'border-box',
          }}
        />
      </div>

      {/* ── 库切换 tab + 折叠按钮 ── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        padding: '6px 8px',
        borderBottom: '1px solid var(--lsd-border)',
        gap: 2,
      }}>
        <button
          onClick={() => setActiveLibrary('shape')}
          style={{
            flex: 1,
            padding: '3px 4px',
            fontSize: 11,
            fontWeight: activeLibrary === 'shape' ? 600 : 400,
            color: activeLibrary === 'shape' ? 'var(--lsd-accent)' : 'var(--lsd-text-muted)',
            borderBottom: activeLibrary === 'shape' ? '2px solid var(--lsd-accent)' : '2px solid transparent',
            background: 'none',
            border: 'none',
            borderBottomWidth: activeLibrary === 'shape' ? 2 : 0,
            cursor: 'pointer',
          }}
        >
          形状库
        </button>
        <button
          onClick={() => setActiveLibrary('connector')}
          style={{
            flex: 1,
            padding: '3px 4px',
            fontSize: 11,
            fontWeight: activeLibrary === 'connector' ? 600 : 400,
            color: activeLibrary === 'connector' ? 'var(--lsd-accent)' : 'var(--lsd-text-muted)',
            borderBottom: activeLibrary === 'connector' ? '2px solid var(--lsd-accent)' : '2px solid transparent',
            background: 'none',
            border: 'none',
            borderBottomWidth: activeLibrary === 'connector' ? 2 : 0,
            cursor: 'pointer',
          }}
        >
          连线库
        </button>
        <button
          onClick={onToggleCollapse}
          style={{
            marginLeft: 'auto',
            background: 'none',
            border: 'none',
            color: 'var(--lsd-text-muted)',
            cursor: 'pointer',
            fontSize: 11,
            padding: '2px 4px',
          }}
          title="收起左侧栏"
        >
          ◀
        </button>
      </div>

      {/* ── 分类标签（3列双行胶囊，紧凑好点） ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gap: 3,
        padding: '6px 8px',
        borderBottom: '1px solid var(--lsd-border)',
      }}>
        {Object.entries(categoryMap).map(([key, cat]) => (
          <button
            key={key}
            onClick={() => switchCategory(key)}
            style={{
              padding: '3px 2px',
              fontSize: 10,
              fontWeight: currentCategory === key ? 600 : 400,
              color: currentCategory === key ? 'var(--lsd-accent)' : 'var(--lsd-text-muted)',
              background: currentCategory === key ? 'var(--lsd-sem-frontend-fill)' : 'transparent',
              border: '1px solid',
              borderColor: currentCategory === key ? 'var(--lsd-accent)' : 'var(--lsd-border)',
              borderRadius: 3,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* ── 内容网格（2列极简紧凑布局，最大化释放中央画布空间） ── */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: '6px 8px',
        display: 'grid',
        gridTemplateColumns: 'repeat(2, 1fr)',
        alignContent: 'start',
        gridAutoRows: 'max-content',
        gap: 6,
      }}>
        {filteredDefs.map((def: any) => {
          const isSelected = currentType === def.type;
          const displayName = (activeLibrary === 'shape' ? SHAPE_LABELS[def.type] : CONNECTOR_LABELS[def.type]) || def.type;
          return (
            <div
              key={def.type}
              title={`${displayName} (${def.type})`}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '6px 4px 5px',
                gap: 3,
                minHeight: 46,
                maxHeight: 50,
                cursor: 'grab',
                borderRadius: 4,
                border: isSelected ? '1px solid var(--lsd-accent)' : '1px solid var(--lsd-border-subtle, rgba(255,255,255,0.04))',
                background: isSelected ? 'var(--lsd-sem-frontend-fill)' : 'var(--lsd-panel, transparent)',
                boxSizing: 'border-box',
                overflow: 'hidden',
                transition: 'background 0.12s, border-color 0.12s',
              }}
              draggable={clickBehavior(activeLibrary) === 'add'}
              onDragStart={(e) => {
                // 类型写两份：自定义 MIME 供画布精确识别；text/plain 兜底
                (e.dataTransfer as any).setData('application/lsd-shape', def.type);
                e.dataTransfer.setData('text/plain', def.type);
                e.dataTransfer.effectAllowed = 'copy';
              }}
              onClick={() => {
                onSelectType(def.type);
                if (activeLibrary === 'shape') {
                  onAddShape(def.type);
                } else {
                  onAddConnector?.(def.type);
                }
              }}
            >
              <div style={{ width: 28, height: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {activeLibrary === 'shape' ? renderShapePreview(def) : renderConnectorPreview(def.type)}
              </div>
              <span style={{
                fontSize: 10,
                color: isSelected ? 'var(--lsd-accent)' : 'var(--lsd-text-muted)',
                textAlign: 'center',
                width: '100%',
                padding: '0 2px',
                boxSizing: 'border-box',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                lineHeight: 1.15,
              }}>
                {displayName}
              </span>
            </div>
          );
        })}
        {filteredDefs.length === 0 && (
          <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px 0', minHeight: 120, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--lsd-text-muted)', fontSize: 12 }}>
            未找到匹配的形状
          </div>
        )}
      </div>

      {/* ── 右侧拖拽手柄 ── */}
      <div
        style={{
          position: 'absolute',
          right: 0,
          top: 0,
          bottom: 0,
          width: 4,
          cursor: 'col-resize',
          background: 'transparent',
        }}
        onMouseDown={handleResize}
      />
    </div>
  );
}

/** 预览图标：借鉴 archify 的 Semantic Sigil 纯矢量线稿风格，轻盈、一致、克制 */
function renderShapePreview(def: any): React.ReactNode {
  const stroke = 'currentColor';
  const sw = 1.35;

  // 1. 带有自定义 SVG 路径的素材（网络安全/架构设备）—— 统一转为无底块的极简轻量线稿
  if (def.iconSvg) {
    return (
      <svg viewBox="0 0 100 100" width={22} height={18} style={{ display: 'block', color: 'var(--lsd-text)' }}>
        <rect x="8" y="8" width="84" height="84" rx="14" fill="none" stroke={stroke} strokeWidth="6" opacity={0.35} />
        <path d={def.iconSvg} fill="none" stroke={stroke} strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  // 2. 基础与标准流程图元纯矢量微缩
  const svgWrap = (children: React.ReactNode) => (
    <svg viewBox="0 0 24 18" width={24} height={18} style={{ display: 'block', color: 'var(--lsd-text)' }}>
      {children}
    </svg>
  );

  switch (def.type) {
    case 'terminator':
      return svgWrap(<rect x="3" y="3" width="18" height="12" rx="6" fill="none" stroke={stroke} strokeWidth={sw} />);
    case 'process':
      return svgWrap(<rect x="3" y="3" width="18" height="12" rx="1.5" fill="none" stroke={stroke} strokeWidth={sw} />);
    case 'decision':
    case 'diamond':
    case 'relationship':
      return svgWrap(<polygon points="12,2 21,9 12,16 3,9" fill="none" stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />);
    case 'data':
      return svgWrap(<polygon points="6,3 21,3 18,15 3,15" fill="none" stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />);
    case 'document':
      return svgWrap(<path d="M4 3h16v10c-2.5-1.2-5.5-1.2-8 0s-5.5 1.2-8 0V3Z" fill="none" stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />);
    case 'cylinder':
    case 'database':
      return svgWrap(
        <g fill="none" stroke={stroke} strokeWidth={sw}>
          <ellipse cx="12" cy="4.5" rx="7.5" ry="2" />
          <path d="M4.5 4.5v8.5c0 1.2 3.4 2 7.5 2s7.5-.8 7.5-2V4.5M4.5 8.5c0 1.2 3.4 2 7.5 2s7.5-.8 7.5-2" />
        </g>
      );
    case 'cloud':
    case 'internet':
      return svgWrap(<path d="M6 14h12a3.5 3.5 0 0 0 .5-7 5 5 0 0 0-9.5-1.5A4 4 0 0 0 6 14Z" fill="none" stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />);
    case 'rect':
      return svgWrap(<rect x="3" y="3" width="18" height="12" fill="none" stroke={stroke} strokeWidth={sw} />);
    case 'circle':
      return svgWrap(<circle cx="12" cy="9" r="6.5" fill="none" stroke={stroke} strokeWidth={sw} />);
    case 'hexagon':
      return svgWrap(<polygon points="6,3 18,3 21.5,9 18,15 6,15 2.5,9" fill="none" stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />);
    case 'manualOperation':
      return svgWrap(<polygon points="3,3 21,3 17,15 7,15" fill="none" stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />);
    case 'predefinedProcess':
      return svgWrap(
        <g fill="none" stroke={stroke} strokeWidth={sw}>
          <rect x="3" y="3" width="18" height="12" rx="1" />
          <path d="M6.5 3v12M17.5 3v12" />
        </g>
      );
    case 'connector':
      return svgWrap(<circle cx="12" cy="9" r="5" fill="none" stroke={stroke} strokeWidth={sw} />);
    case 'offPageConnector':
      return svgWrap(<polygon points="6,3 18,3 18,10 12,15.5 6,10" fill="none" stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />);
    case 'initial':
      return svgWrap(<circle cx="12" cy="9" r="5" fill={stroke} stroke="none" />);
    case 'final':
      return svgWrap(
        <g fill="none" stroke={stroke} strokeWidth={sw}>
          <circle cx="12" cy="9" r="6.5" />
          <circle cx="12" cy="9" r="2.8" fill={stroke} stroke="none" />
        </g>
      );
    case 'choice':
      return svgWrap(<polygon points="12,3 18,9 12,15 6,9" fill="none" stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />);
    case 'forkJoin':
      return svgWrap(<rect x="3" y="7.5" width="18" height="3" rx="0.5" fill={stroke} stroke="none" />);
    case 'lifeline':
    case 'lifeseline':
      return svgWrap(
        <g fill="none" stroke={stroke} strokeWidth={sw}>
          <rect x="6" y="2" width="12" height="6" rx="1" />
          <line x1="12" y1="8" x2="12" y2="16" strokeDasharray="2,1.5" />
        </g>
      );
    case 'activation':
      return svgWrap(<rect x="9.5" y="2" width="5" height="14" rx="0.5" fill="none" stroke={stroke} strokeWidth={sw} />);
    case 'destruction':
      return svgWrap(<path d="M7 4.5l10 9M17 4.5l-10 9" fill="none" stroke={stroke} strokeWidth={1.6} strokeLinecap="round" />);
    case 'combinedFragment':
      return svgWrap(
        <g fill="none" stroke={stroke} strokeWidth={sw}>
          <rect x="3" y="2" width="18" height="14" rx="1" strokeDasharray="3,1.5" />
          <polygon points="3,2 9,2 11,5.5 3,5.5" fill="none" stroke={stroke} strokeWidth={0.8} />
        </g>
      );
    case 'compositeState':
      return svgWrap(
        <g fill="none" stroke={stroke} strokeWidth={sw}>
          <rect x="3" y="2" width="18" height="14" rx="2" />
          <rect x="6" y="6" width="12" height="7" rx="1" strokeDasharray="2,1" />
        </g>
      );
    case 'card':
      return svgWrap(<polygon points="6,3 21,3 21,15 3,15 3,6" fill="none" stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />);
    case 'tape':
      return svgWrap(<path d="M3 9c0-3.5 4-6 9-6s9 2.5 9 6-4 6-9 6H3l3.5-3M3 15l3.5 3" fill="none" stroke={stroke} strokeWidth={sw} />);
    case 'zone':
    case 'boundary':
      return svgWrap(<rect x="3" y="3" width="18" height="12" rx="2" fill="none" stroke={stroke} strokeWidth={sw} strokeDasharray="2.5,1.5" />);
    case 'actor':
      return svgWrap(
        <g fill="none" stroke={stroke} strokeWidth={sw} strokeLinecap="round">
          <circle cx="12" cy="4.5" r="2.2" />
          <path d="M12 7v5M8 9.5h8M9.5 15.5l2.5-3.5 2.5 3.5" />
        </g>
      );
    case 'server':
      return svgWrap(
        <g fill="none" stroke={stroke} strokeWidth={sw}>
          <rect x="4" y="2.5" width="16" height="3.5" rx="0.8" />
          <rect x="4" y="7.2" width="16" height="3.5" rx="0.8" />
          <rect x="4" y="12" width="16" height="3.5" rx="0.8" />
          <circle cx="6.5" cy="4.2" r="0.5" fill={stroke} stroke="none" />
          <circle cx="6.5" cy="9" r="0.5" fill={stroke} stroke="none" />
          <circle cx="6.5" cy="13.7" r="0.5" fill={stroke} stroke="none" />
        </g>
      );
    case 'page':
      return svgWrap(
        <g fill="none" stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <path d="M5 2h9l5 5v9H5V2Z" />
          <path d="M14 2v5h5" />
        </g>
      );
    case 'state':
      return svgWrap(<rect x="3" y="3" width="18" height="12" rx="4.5" fill="none" stroke={stroke} strokeWidth={sw} />);
    case 'activity':
      return svgWrap(<rect x="3" y="3" width="18" height="12" rx="6" fill="none" stroke={stroke} strokeWidth={sw} />);
    case 'useCase':
      return svgWrap(<ellipse cx="12" cy="9" rx="9" ry="5.5" fill="none" stroke={stroke} strokeWidth={sw} />);
    case 'entity':
      return svgWrap(
        <g fill="none" stroke={stroke} strokeWidth={sw}>
          <rect x="3" y="3" width="18" height="12" rx="1.5" />
          <path d="M3 7.5h18" />
        </g>
      );
    case 'selfContainedSystem':
      return svgWrap(
        <g fill="none" stroke={stroke} strokeWidth={sw}>
          <rect x="3" y="3" width="18" height="12" rx="1.5" strokeDasharray="3,1.5" />
          <rect x="6" y="6" width="12" height="6" rx="1" />
        </g>
      );
    default:
      if (def.geometry === 'ellipse') {
        return svgWrap(<circle cx="12" cy="9" r="6.5" fill="none" stroke={stroke} strokeWidth={sw} />);
      }
      if (def.geometry === 'polygon') {
        return svgWrap(<polygon points="12,2 21,9 12,16 3,9" fill="none" stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />);
      }
      return svgWrap(<rect x="3" y="3" width="18" height="12" rx="1.5" fill="none" stroke={stroke} strokeWidth={sw} />);
  }
}

/** 连线预览图标：统一用纯矢量线段与箭头，清晰雅致 */
function renderConnectorPreview(type: string): React.ReactNode {
  const stroke = 'currentColor';
  const sw = 1.35;
  const svgWrap = (children: React.ReactNode) => (
    <svg viewBox="0 0 24 16" width={24} height={16} style={{ display: 'block', color: 'var(--lsd-text)' }}>
      {children}
    </svg>
  );

  switch (type) {
    case 'straight':
      return svgWrap(
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round">
          <path d="M2 8h16" />
          <polygon points="17,5 22,8 17,11" fill="currentColor" stroke="none" />
        </g>
      );
    case 'orthogonal':
      return svgWrap(
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" fill="none">
          <path d="M3 13h8V4h8" />
          <polygon points="18,1 23,4 18,7" fill="currentColor" stroke="none" />
        </g>
      );
    case 'bezier':
      return svgWrap(
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" fill="none">
          <path d="M3 12c6 0 6-8 15-8" />
          <polygon points="17,1 22,4 17,7" fill="currentColor" stroke="none" />
        </g>
      );
    case 'dashed':
      return svgWrap(
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round">
          <path d="M2 8h16" strokeDasharray="3,2" />
          <polygon points="17,5 22,8 17,11" fill="currentColor" stroke="none" />
        </g>
      );
    case 'dotted':
      return svgWrap(
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round">
          <path d="M2 8h16" strokeDasharray="1.5,2" />
          <polygon points="17,5 22,8 17,11" fill="currentColor" stroke="none" />
        </g>
      );
    case 'dashdot':
      return svgWrap(
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round">
          <path d="M2 8h16" strokeDasharray="5,2,1.5,2" />
          <polygon points="17,5 22,8 17,11" fill="currentColor" stroke="none" />
        </g>
      );
    case 'classic':
      return svgWrap(
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" fill="none">
          <path d="M2 8h15" />
          <polygon points="16,4 22,8 16,12" strokeLinejoin="round" />
        </g>
      );
    case 'block':
      return svgWrap(
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round">
          <path d="M2 8h15" />
          <rect x="17" y="5.5" width="5" height="5" fill="currentColor" stroke="none" />
        </g>
      );
    case 'circle':
      return svgWrap(
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round">
          <path d="M2 8h15" />
          <circle cx="19.5" cy="8" r="2.8" fill="currentColor" stroke="none" />
        </g>
      );
    case 'diamond':
      return svgWrap(
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round">
          <path d="M2 8h15" />
          <polygon points="19.5,5 22.5,8 19.5,11 16.5,8" fill="currentColor" stroke="none" />
        </g>
      );
    case 'doubleClassic':
      return svgWrap(
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round" fill="none">
          <polygon points="6,4 1,8 6,12" strokeLinejoin="round" />
          <path d="M5 8h14" />
          <polygon points="18,4 23,8 18,12" strokeLinejoin="round" />
        </g>
      );
    case 'doubleBlock':
      return svgWrap(
        <g stroke={stroke} strokeWidth={sw} strokeLinecap="round">
          <rect x="1" y="5.5" width="4.5" height="5" fill="currentColor" stroke="none" />
          <path d="M5.5 8h13" />
          <rect x="18.5" y="5.5" width="4.5" height="5" fill="currentColor" stroke="none" />
        </g>
      );
    case 'line':
    default:
      return svgWrap(<path d="M2 8h20" stroke={stroke} strokeWidth={sw} strokeLinecap="round" />);
  }
}
