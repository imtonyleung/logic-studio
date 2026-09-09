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

/** 按 4+1 图类型分类形状（与定稿 ui-layout-spec-v1.md 第 2.2 节一致；不含“所有”，后者派生） */
const SHAPE_CATEGORIES: Record<string, { label: string; types: string[] }> = {
  basic: { label: '基础', types: ['terminator', 'process', 'decision', 'data', 'document', 'cylinder', 'database', 'cloud', 'rect', 'circle', 'hexagon'] },
  flowchart: { label: '流程图', types: ['process', 'decision', 'terminator', 'data', 'document', 'cylinder', 'database', 'cloud', 'hexagon', 'circle', 'manualOperation', 'predefinedProcess', 'card', 'tape'] },
  structure: { label: '结构图', types: ['entity', 'relationship', 'boundary', 'selfContainedSystem', 'externalEntity', 'page', 'zone', 'internet', 'firewall', 'router', 'switch', 'server', 'laptop', 'phone'] },
  sequence: { label: '时序图', types: ['actor', 'message', 'lifeseline'] },
  stateMachine: { label: '状态机', types: ['state', 'activity', 'useCase'] },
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
  width = 260,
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

  // 搜索过滤
  const filteredDefs = useMemo(() => {
    if (!searchQuery.trim()) return defs;
    const query = searchQuery.toLowerCase();
    return defs.filter((def: any) => def?.type?.toLowerCase().includes(query));
  }, [defs, searchQuery]);

  // 处理拖拽调整宽度
  const handleResize = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = width;
    const minW = 180;
    const maxW = 400;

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
      minWidth: 180,
      maxWidth: 400,
      background: 'var(--lsd-panel-solid)',
      borderRight: '1px solid var(--lsd-border)',
      display: 'flex',
      flexDirection: 'column',
      position: 'relative',
      zIndex: 10,
      flexShrink: 0,
    }}>
      {/* ── 搜索框 ── */}
      <div style={{ padding: '10px 12px 8px', borderBottom: '1px solid var(--lsd-border)' }}>
        <input
          type="text"
          placeholder="搜索形状..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{
            width: '100%',
            padding: '6px 10px',
            fontSize: 12,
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
        padding: '8px 12px',
        borderBottom: '1px solid var(--lsd-border)',
        gap: 4,
      }}>
        <button
          onClick={() => setActiveLibrary('shape')}
          style={{
            flex: 1,
            padding: '4px 8px',
            fontSize: 12,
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
            padding: '4px 8px',
            fontSize: 12,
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
            fontSize: 12,
            padding: '2px 6px',
          }}
          title="收起左侧栏"
        >
          ◀
        </button>
      </div>

      {/* ── 分类标签（均分） ── */}
      <div style={{
        display: 'flex',
        gap: 2,
        padding: '6px 8px',
        borderBottom: '1px solid var(--lsd-border)',
      }}>
        {Object.entries(categoryMap).map(([key, cat]) => (
          <button
            key={key}
            onClick={() => switchCategory(key)}
            style={{
              flex: 1,
              padding: '4px 2px',
              fontSize: 11,
              fontWeight: currentCategory === key ? 600 : 400,
              color: currentCategory === key ? 'var(--lsd-accent)' : 'var(--lsd-text-muted)',
              background: currentCategory === key ? 'var(--lsd-sem-frontend-fill)' : 'transparent',
              border: '1px solid',
              borderColor: currentCategory === key ? 'var(--lsd-accent)' : 'var(--lsd-border)',
              borderRadius: 4,
              cursor: 'pointer',
            }}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* ── 内容网格（纵向滚动） ── */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: '8px',
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gap: 6,
      }}>
        {filteredDefs.map((def: any) => (
          <div
            key={def.type}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 4,
              padding: '8px 4px',
              cursor: 'grab',
              borderRadius: 4,
              border: currentType === def.type ? '1px solid var(--lsd-accent)' : '1px solid transparent',
              background: currentType === def.type ? 'var(--lsd-sem-frontend-fill)' : 'transparent',
            }}
            draggable={clickBehavior(activeLibrary) === 'add'}
            onDragStart={(e) => {
              // 类型写两份：自定义 MIME 供画布精确识别；text/plain 兜底
              // （部分场景自定义 MIME 会被浏览器过滤，导致拖过来却无法放置）。
              (e.dataTransfer as any).setData('application/lsd-shape', def.type);
              e.dataTransfer.setData('text/plain', def.type);
              // 语义是“从图库复制一份到画布”（源项保留），effectAllowed 必须含 copy，
              // 否则与接收端 dropEffect='copy' 无交集 → 浏览器禁止放置。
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
            <div style={{ width: 42, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {activeLibrary === 'shape' ? renderShapePreview(def) : renderConnectorPreview(def.type)}
            </div>
            <span style={{ fontSize: 10, color: 'var(--lsd-text-muted)', textAlign: 'center', wordBreak: 'break-all' }}>
              {def.type.replace(/([A-Z])/g, ' $1').trim()}
            </span>
          </div>
        ))}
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

/** 预览图标：用 Unicode 字符模拟不同形状 */
function renderShapePreview(def: any): React.ReactNode {
  switch (def.geometry) {
    case 'ellipse':
      return <span style={{ fontSize: 20, lineHeight: 1, color: 'var(--lsd-text)' }}>○</span>;
    case 'polygon':
      if (def.type === 'decision' || def.type === 'diamond' || def.type === 'relationship') {
        return <span style={{ fontSize: 20, lineHeight: 1, color: 'var(--lsd-text)' }}>◇</span>;
      }
      if (def.type === 'data') {
        return <span style={{ fontSize: 20, lineHeight: 1, color: 'var(--lsd-text)' }}>⬡</span>;
      }
      if (def.type === 'hexagon') {
        return <span style={{ fontSize: 20, lineHeight: 1, color: 'var(--lsd-text)' }}>⬢</span>;
      }
      if (def.type === 'document') {
        return <span style={{ fontSize: 20, lineHeight: 1, color: 'var(--lsd-text)' }}>⌖</span>;
      }
      return <span style={{ fontSize: 20, lineHeight: 1, color: 'var(--lsd-text)' }}>◇</span>;
    case 'rect':
    default:
      // B6：zone 容器虚线圆角矩形容器预览
      if (def.type === 'zone') {
        return <span style={{ fontSize: 18, lineHeight: 1, color: 'var(--lsd-text)' }}>⬚</span>;
      }
      // C7：网络安全/架构素材 —— 彩色卡片底 + 白色线稿图标预览
      if (def.iconSvg) {
        const fill = def.defaultStyle?.fillColor || '#64748b';
        const stroke = def.defaultStyle?.strokeColor || 'rgba(15,23,42,0.2)';
        return (
          <svg viewBox="0 0 100 100" width={44} height={36} style={{ display: 'block' }}>
            <rect x={6} y={6} width={88} height={88} rx={12} fill={fill} stroke={stroke} strokeWidth={2} />
            <path d={def.iconSvg} fill="none" stroke="#ffffff" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
      }
      return <span style={{ fontSize: 20, lineHeight: 1, color: 'var(--lsd-text)' }}>▭</span>;
  }
}

/** 连线预览图标 */
function renderConnectorPreview(type: string): React.ReactNode {
  const style = { fontSize: 18, lineHeight: 1, color: 'var(--lsd-text)' };
  switch (type) {
    case 'straight':
    case 'line':
      return <span style={style}>{'──>'}</span>;
    case 'orthogonal':
      return <span style={style}>{'└→'}</span>;
    case 'bezier':
      return <span style={style}>{'～>'}</span>;
    case 'dashed':
      return <span style={style}>{'-·->'}</span>;
    case 'dotted':
      return <span style={style}>{'···>'}</span>;
    case 'dashdot':
      return <span style={style}>{'-·->'}</span>;
    case 'classic':
      return <span style={style}>{'──▷'}</span>;
    case 'block':
      return <span style={style}>{'──■'}</span>;
    case 'circle':
      return <span style={style}>{'──○'}</span>;
    case 'diamond':
      return <span style={style}>{'──◇'}</span>;
    case 'doubleClassic':
      return <span style={style}>{'←→'}</span>;
    case 'doubleBlock':
      return <span style={style}>{'■-■'}</span>;
    default:
      return <span style={style}>{'──>'}</span>;
  }
}
