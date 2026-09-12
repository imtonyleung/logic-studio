import React from 'react';
import type { AlignDirection, DistributeDirection } from '../commands';
import { ThemeSelector } from './ThemeSelector';
import type { ThemeMode } from '../utils/theme';

export type ToolMode = 'select' | 'move' | 'line';

type GroupId = 'file' | 'undo' | 'tool' | 'insert' | 'align' | 'format' | 'view' | 'theme';

interface Props {
  /** ── 文件 ── */
  onBack?: () => void;
  onTemplate?: () => void;
  onNew?: () => void;
  /** 点模板项 → 新建对应类型文档（type + 标题），由外层完成创建与跳转 */
  onCreateFromTemplate?: (tpl: { type: string; title: string }) => void;
  onSave: () => void;
  onSaving: boolean;
  saveMsg?: string | null;
  onImport?: () => void;
  onExport: () => void;
  /** 版本历史（M6.2：列表/回滚/对比/审计），并入文件组末尾 */
  onHistory?: () => void;
  /** 历史是否禁用（如只读） */
  onHistoryDisabled?: boolean;
  /** ── 撤销/重做 ── */
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo: () => void;
  onRedo: () => void;
  /** ── 工具模式 ── */
  activeTool: ToolMode;
  onToolChange: (tool: ToolMode) => void;
  /** ── 插入 ── */
  onInsertNode?: () => void;
  onInsertEdge?: () => void;
  /** ── 排列 ── */
  selectionCount: number;
  onAlign: (dir: AlignDirection) => void;
  onDistribute: (dir: DistributeDirection) => void;
  /** ── 格式 ── */
  isFormatBrushing?: boolean;
  onFormatBrush?: () => void;
  onClearFormat?: () => void;
  hasGroupSelected?: boolean;
  onCombine?: () => void;
  onUngroup?: () => void;
  /** ── 视图 ── */
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onFit?: () => void;
  zoomPercent?: number;
  onResetZoom?: () => void;
  gridVisible?: boolean;
  onToggleGrid?: () => void;
  /** ── 校验 ── */
  onSystemCheck?: () => void;
  onAiCheck?: () => void;
  onVisualCheck?: () => void;
  /** ── 主题 ── */
  themeMode?: ThemeMode;
  onThemeChange?: (mode: ThemeMode) => void;
  /** ── 校验行右端 ── */
  docTitle?: string;
  readOnly?: boolean;
}

/** 第一行默认分组顺序 */
const ROW1_DEFAULT: GroupId[] = ['file', 'undo', 'tool', 'insert'];
/** 第二行默认分组顺序 */
const ROW2_DEFAULT: GroupId[] = ['align', 'format', 'view', 'theme'];

export function MenuBar({
  onBack,
  onTemplate,
  onNew,
  onCreateFromTemplate,
  onSave,
  onSaving,
  saveMsg,
  onImport,
  onExport,
  onHistory,
  onHistoryDisabled,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  activeTool,
  onToolChange,
  onInsertNode,
  onInsertEdge,
  selectionCount = 0,
  onAlign,
  onDistribute,
  isFormatBrushing = false,
  onFormatBrush,
  onClearFormat,
  hasGroupSelected = false,
  onCombine,
  onUngroup,
  onZoomIn,
  onZoomOut,
  onFit,
  zoomPercent = 100,
  onResetZoom,
  gridVisible,
  onToggleGrid,
  onSystemCheck,
  onAiCheck,
  onVisualCheck,
  themeMode,
  onThemeChange,
  docTitle,
  readOnly = false,
}: Props) {
  // 分组顺序状态（支持拖拽重排 + localStorage 持久化）
  const [row1Order, setRow1Order] = React.useState<GroupId[]>(() => {
    try {
      const saved = localStorage.getItem('lsd_toolbar_order_row1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return ROW1_DEFAULT;
  });

  const [row2Order, setRow2Order] = React.useState<GroupId[]>(() => {
    try {
      const saved = localStorage.getItem('lsd_toolbar_order_row2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return ROW2_DEFAULT;
  });

  const [templateOpen, setTemplateOpen] = React.useState(false);
  const [dragOverGroupId, setDragOverGroupId] = React.useState<string | null>(null);
  /** 正在拖拽的分组所属行（state：拖拽期间把另一条空行临时显示为可放置的空槽） */
  const [dragSourceRow, setDragSourceRow] = React.useState<'row1' | 'row2' | null>(null);
  const dragSourceRef = React.useRef<{ row: 'row1' | 'row2'; id: GroupId } | null>(null);

  // 持久化保存
  React.useEffect(() => {
    try {
      localStorage.setItem('lsd_toolbar_order_row1', JSON.stringify(row1Order));
      localStorage.setItem('lsd_toolbar_order_row2', JSON.stringify(row2Order));
    } catch {}
  }, [row1Order, row2Order]);

  // 点击外部关闭下拉
  React.useEffect(() => {
    if (!templateOpen) return;
    const handler = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('.template-trigger')) setTemplateOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [templateOpen]);

  // ── 拖拽事件 ──
  const dragRowRef = React.useRef<'row1' | 'row2' | null>(null);

  const handleDragStart = (row: 'row1' | 'row2', id: GroupId) => (e: React.DragEvent) => {
    dragSourceRef.current = { row, id };
    dragRowRef.current = row;
    setDragSourceRow(row);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
    (e.currentTarget as HTMLElement).classList.add('dragging');
  };

  const handleDragEnd = (e: React.DragEvent) => {
    (e.currentTarget as HTMLElement).classList.remove('dragging');
    setDragOverGroupId(null);
    setDragSourceRow(null);
    dragSourceRef.current = null;
    dragRowRef.current = null;
  };

  // 行级别 dragover：允许放置在行内空白处
  const handleRowDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  // 行级别 drop：拖到行尾（空白处）
  const handleRowDrop = (targetRow: 'row1' | 'row2') => (e: React.DragEvent) => {
    e.preventDefault();
    const src = dragSourceRef.current;
    if (!src) return;
    // 如果 drop 发生在 group 上，由 group 的 handleDrop 处理
    // 如果 drop 发生在行空白处，排到行尾
    const target = e.target as HTMLElement;
    if (target.closest('.group')) return;
    doMove(src, targetRow, null);
  };

  // 组级别 dragover
  const handleGroupDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  // 组级别 dragEnter
  const handleGroupDragEnter = (id: GroupId) => (e: React.DragEvent) => {
    e.preventDefault();
    setDragOverGroupId(id);
  };

  const handleGroupDragLeave = () => {
    setDragOverGroupId(null);
  };

  const handleGroupDrop = (targetRow: 'row1' | 'row2', targetId: GroupId) => (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverGroupId(null);
    const src = dragSourceRef.current;
    if (!src || src.id === targetId) return;
    doMove(src, targetRow, targetId);
  };

  const doMove = (src: { row: 'row1' | 'row2'; id: GroupId }, targetRow: 'row1' | 'row2', targetId: GroupId | null) => {
    const setOrder = targetRow === 'row1' ? setRow1Order : setRow2Order;
    const currentOrder = targetRow === 'row1' ? row1Order : row2Order;

    if (src.row === targetRow) {
      // 同行移动
      const srcIdx = currentOrder.indexOf(src.id);
      if (srcIdx < 0) return;
      const next = [...currentOrder];
      next.splice(srcIdx, 1);
      if (targetId !== null) {
        const tgtIdx = next.indexOf(targetId);
        if (tgtIdx >= 0) next.splice(tgtIdx, 0, src.id);
        else next.push(src.id);
      } else {
        next.push(src.id);
      }
      setOrder(next);
    } else {
      // 跨行移动
      const srcOrder = src.row === 'row1' ? row1Order : row2Order;
      const srcOrderSet = src.row === 'row1' ? setRow1Order : setRow2Order;
      const srcIdx = srcOrder.indexOf(src.id);
      if (srcIdx < 0) return;
      const srcNext = [...srcOrder];
      srcNext.splice(srcIdx, 1);
      srcOrderSet(srcNext);

      const tgtNext = [...currentOrder];
      if (targetId !== null) {
        const tgtIdx = tgtNext.indexOf(targetId);
        if (tgtIdx >= 0) tgtNext.splice(tgtIdx, 0, src.id);
        else tgtNext.push(src.id);
      } else {
        tgtNext.push(src.id);
      }
      setOrder(tgtNext);
    }
  };

  // ── 渲染分组 ──
  const renderGroup = (id: GroupId, row: 'row1' | 'row2') => {
    const isOver = dragOverGroupId === id;
    const isDragging = dragSourceRef.current?.id === id;
    const groupStyle: React.CSSProperties = {
      ...styles.group,
      ...(isOver ? styles.groupDragOver : {}),
      ...(isDragging ? styles.groupDragging : {}),
    };

    const wrap = (content: React.ReactNode) => (
      <div
        key={id}
        className="group"
        style={groupStyle}
        onDragOver={handleGroupDragOver}
        onDragEnter={handleGroupDragEnter(id)}
        onDragLeave={handleGroupDragLeave}
        onDrop={handleGroupDrop(row, id)}
      >
        <span
          className="group-grip"
          style={styles.grip}
          draggable
          onDragStart={handleDragStart(row, id)}
          onDragEnd={handleDragEnd}
          title="按住拖拽调整此分组位置"
        >
          ⠿
        </span>
        {content}
      </div>
    );

    switch (id) {
      case 'file':
        return wrap(
          <>
            <button style={styles.btn} onClick={onBack} title="返回文档列表">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>
              </svg>
              <span style={styles.label}>返回</span>
            </button>
            <div className="template-trigger" style={{ position: 'relative', display: 'inline-flex' }}>
              <button style={styles.btn} onClick={() => setTemplateOpen(v => !v)} title="模板">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/>
                  <rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>
                </svg>
                <span style={styles.label}>模板</span>
                <span style={{ fontSize: 9, marginLeft: 2 }}>▼</span>
              </button>
              {templateOpen && (
                <div style={styles.dropdown}>
                  <div style={styles.dropdownTitle}>选择模板</div>

                  {/* 流程图：二级项 + hover 滑出三级 */}
                  <div className="tpl-item tpl-has-sub" style={{ position: 'relative', ...styles.tplItem }}>
                    <span style={styles.tplIcon}>
                      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="3" width="18" height="6" rx="1"/><rect x="3" y="15" width="18" height="6" rx="1"/>
                        <path d="M12 9v2a2 2 0 0 0 2 2h1"/><path d="M3 21h18"/>
                      </svg>
                    </span>
                    <span style={styles.tplText}>
                      <span style={styles.tplName}>流程图</span>
                      <span style={styles.tplDesc}>基础 / 复杂流程图</span>
                    </span>
                    <span style={styles.tplArrow}>›</span>
                    <div className="tpl-sub" style={styles.tplSub}>
                      <div style={styles.tplSubTitle}>流程图模板</div>
                      <button style={styles.tplSubItem} onClick={() => { onCreateFromTemplate?.({ type: 'flowchart', title: '基础流程图' }); setTemplateOpen(false); }}>基础流程图</button>
                      <button style={styles.tplSubItem} onClick={() => { onCreateFromTemplate?.({ type: 'flowchart', title: '复杂流程图' }); setTemplateOpen(false); }}>复杂流程图</button>
                    </div>
                  </div>

                  <button style={styles.tplItem} onClick={() => { onCreateFromTemplate?.({ type: 'structure', title: '结构图' }); setTemplateOpen(false); }}>
                    <span style={styles.tplIcon}>
                      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="5" y="3" width="14" height="5" rx="1"/><rect x="2" y="14" width="6" height="7" rx="1"/>
                        <rect x="16" y="14" width="6" height="7" rx="1"/><path d="M12 8v3"/><path d="M5 14v-3h14v3"/>
                      </svg>
                    </span>
                    <span style={styles.tplText}>
                      <span style={styles.tplName}>结构图</span>
                      <span style={styles.tplDesc}>系统架构 / 组织图</span>
                    </span>
                  </button>

                  <button style={styles.tplItem} onClick={() => { onCreateFromTemplate?.({ type: 'sequence', title: '时序图' }); setTemplateOpen(false); }}>
                    <span style={styles.tplIcon}>
                      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="2" y="3" width="20" height="4" rx="1"/><rect x="2" y="17" width="20" height="4" rx="1"/>
                        <path d="M6 7v10" strokeDasharray="3 2"/><path d="M18 7v10" strokeDasharray="3 2"/>
                        <path d="M12 11l4 3-4 3"/><path d="M12 11v6"/>
                      </svg>
                    </span>
                    <span style={styles.tplText}>
                      <span style={styles.tplName}>时序图</span>
                      <span style={styles.tplDesc}>消息交互序列</span>
                    </span>
                  </button>

                  <button style={styles.tplItem} onClick={() => { onCreateFromTemplate?.({ type: 'stateMachine', title: '状态机' }); setTemplateOpen(false); }}>
                    <span style={styles.tplIcon}>
                      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="6" cy="6" r="3.2"/><circle cx="18" cy="12" r="3.2"/><circle cx="6" cy="18" r="3.2"/>
                        <path d="M9 6h5a2 2 0 0 1 2 2v1"/><path d="M9 18h5a2 2 0 0 0 2-2v-1"/>
                      </svg>
                    </span>
                    <span style={styles.tplText}>
                      <span style={styles.tplName}>状态机</span>
                      <span style={styles.tplDesc}>状态 + 转换</span>
                    </span>
                  </button>
                </div>
              )}
            </div>
            <button style={styles.btn} onClick={onNew} title="新建 (空白流程图)">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
              </svg>
              <span style={styles.label}>新建</span>
            </button>
            <button
              style={{
                ...styles.btn,
                color: readOnly ? 'var(--lsd-text-muted)' : 'var(--lsd-accent)',
                opacity: readOnly ? 0.35 : 1,
                cursor: readOnly ? 'not-allowed' : 'pointer',
              }}
              onClick={onSave}
              disabled={readOnly || onSaving}
              title={readOnly ? '只读模式（未获得独占编辑锁）' : '保存 (Ctrl+S)'}
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>
              </svg>
              <span style={styles.label}>{onSaving ? '保存中...' : '保存'}</span>
            </button>
            <button
              style={{
                ...styles.btn,
                opacity: readOnly ? 0.35 : 1,
                cursor: readOnly ? 'not-allowed' : 'pointer',
              }}
              onClick={readOnly ? undefined : onImport}
              disabled={readOnly}
              title={readOnly ? '只读模式无法导入' : '导入 (LSD / Mermaid / PlantUML)'}
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
              </svg>
              <span style={styles.label}>导入</span>
            </button>
            <button style={styles.btn} onClick={() => { onExport?.(); }} title="导出">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
              </svg>
              <span style={styles.label}>导出</span>
            </button>
            {onHistory && (
              <button
                style={{
                  ...styles.btn,
                  opacity: onHistoryDisabled ? 0.35 : 1,
                  cursor: onHistoryDisabled ? 'not-allowed' : 'pointer',
                }}
                onClick={onHistory}
                disabled={onHistoryDisabled}
                title="版本历史 / 回滚 / 对比 / 审计（M6.2）"
              >
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>
                </svg>
                <span style={styles.label}>历史</span>
              </button>
            )}
            {saveMsg && (
              <span style={saveMsg.includes('失败') ? styles.saveError : styles.saveOk} title={saveMsg}>
                {saveMsg}
              </span>
            )}
          </>
        );

      case 'undo':
        return wrap(
          <>
            <button
              style={{
                ...styles.btn,
                opacity: canUndo ? 1 : 0.35,
                cursor: canUndo ? 'pointer' : 'not-allowed',
              }}
              onClick={onUndo}
              disabled={!canUndo}
              title={canUndo ? '撤销 (Ctrl+Z)' : '暂无可撤销历史'}
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-4.5"/>
              </svg>
              <span style={styles.label}>撤销</span>
            </button>
            <button
              style={{
                ...styles.btn,
                opacity: canRedo ? 1 : 0.35,
                cursor: canRedo ? 'pointer' : 'not-allowed',
              }}
              onClick={onRedo}
              disabled={!canRedo}
              title={canRedo ? '重做 (Ctrl+Y / Ctrl+Shift+Z)' : '暂无可重做历史'}
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-.49-4.5"/>
              </svg>
              <span style={styles.label}>重做</span>
            </button>
          </>
        );

      case 'tool':
        return wrap(
          <>
            {(['select', 'move', 'line'] as const).map(mode => (
              <button
                key={mode}
                style={{ ...styles.btn, ...styles.modeBtn, ...(activeTool === mode ? styles.modeActive : {}) }}
                onClick={() => onToolChange(mode)}
                title={mode === 'select' ? '选择 (V)' : mode === 'move' ? '移动 (M)' : '连线'}
              >
                {mode === 'select' ? (
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 3l7.07 16.97 2.51-7.39 7.39-2.51L3 3z"/><path d="M13 13l6 6"/>
                  </svg>
                ) : mode === 'move' ? (
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="5 9 2 12 5 15"/><polyline points="9 5 12 2 15 5"/>
                    <polyline points="15 19 12 22 9 19"/><polyline points="19 9 22 12 19 15"/>
                    <line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/>
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>
                  </svg>
                )}
                <span style={styles.label}>{mode === 'select' ? '选择' : mode === 'move' ? '移动' : '连线'}</span>
              </button>
            ))}
          </>
        );

      case 'insert':
        return wrap(
          <>
            <button
              style={{
                ...styles.btn,
                opacity: readOnly ? 0.35 : 1,
                cursor: readOnly ? 'not-allowed' : 'pointer',
              }}
              onClick={readOnly ? undefined : onInsertNode}
              disabled={readOnly}
              title={readOnly ? '只读模式无法插入' : '在视口中央快速插入标准处理节点'}
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="3"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>
              </svg>
              <span style={styles.label}>节点</span>
            </button>
            <button
              style={{
                ...styles.btn,
                opacity: readOnly ? 0.35 : 1,
                cursor: readOnly ? 'not-allowed' : 'pointer',
              }}
              onClick={readOnly ? undefined : onInsertEdge}
              disabled={readOnly}
              title={readOnly ? '只读模式无法插入' : '连接选中节点或切换为连线模式'}
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="5" cy="12" r="3"/><circle cx="19" cy="12" r="3"/><path d="M8 12h8"/>
              </svg>
              <span style={styles.label}>连线</span>
            </button>
          </>
        );

      case 'align':
        return wrap(
          <>
            {([
              ['left', '左', '左对齐'],
              ['right', '右', '右对齐'],
              ['hcenter', '水平居中', '水平居中'],
              ['top', '顶', '顶对齐'],
              ['bottom', '底', '底对齐'],
              ['vcenter', '垂直居中', '垂直居中'],
            ] as [AlignDirection, string, string][]).map(([dir, label, tip]) => (
              <button
                key={dir}
                style={{
                  ...styles.btn,
                  opacity: selectionCount >= 2 ? 1 : 0.35,
                  cursor: selectionCount >= 2 ? 'pointer' : 'not-allowed',
                }}
                onClick={() => onAlign(dir)}
                disabled={selectionCount < 2}
                title={`${tip}（需选中 ≥2 节点，当前已选 ${selectionCount}）`}
              >
                {dir === 'left' ? (
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="3" y1="3" x2="3" y2="21" strokeWidth="2.2"/><rect x="5" y="5" width="12" height="5" rx="1"/><rect x="5" y="14" width="8" height="5" rx="1"/>
                  </svg>
                ) : dir === 'right' ? (
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="21" y1="3" x2="21" y2="21" strokeWidth="2.2"/><rect x="7" y="5" width="12" height="5" rx="1"/><rect x="11" y="14" width="8" height="5" rx="1"/>
                  </svg>
                ) : dir === 'hcenter' ? (
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="12" y1="2" x2="12" y2="22" strokeDasharray="2 2"/><rect x="4" y="5" width="16" height="5" rx="1"/><rect x="6" y="14" width="12" height="5" rx="1"/>
                  </svg>
                ) : dir === 'top' ? (
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="3" y1="3" x2="21" y2="3" strokeWidth="2.2"/><rect x="5" y="5" width="5" height="12" rx="1"/><rect x="14" y="5" width="5" height="8" rx="1"/>
                  </svg>
                ) : dir === 'bottom' ? (
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="3" y1="21" x2="21" y2="21" strokeWidth="2.2"/><rect x="5" y="7" width="5" height="12" rx="1"/><rect x="14" y="11" width="5" height="8" rx="1"/>
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="2" y1="12" x2="22" y2="12" strokeDasharray="2 2"/><rect x="5" y="4" width="5" height="16" rx="1"/><rect x="14" y="6" width="5" height="12" rx="1"/>
                  </svg>
                )}
                <span style={styles.label}>{label}</span>
              </button>
            ))}
          </>
        );

      case 'format':
        return wrap(
          <>
            <button
              style={{
                ...styles.btn,
                opacity: selectionCount >= 3 ? 1 : 0.35,
                cursor: selectionCount >= 3 ? 'pointer' : 'not-allowed',
              }}
              onClick={() => onDistribute('horizontal')}
              disabled={selectionCount < 3}
              title={selectionCount >= 3 ? `水平等距分布（已选 ${selectionCount} 节点）` : '水平等距分布（需选中 ≥3 节点）'}
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="8" width="4" height="8" rx="1"/><rect x="10" y="6" height="12" rx="1"/><rect x="18" y="8" width="4" height="8" rx="1"/>
                <line x1="6" y1="12" x2="10" y2="12" strokeDasharray="2 1"/><line x1="14" y1="12" x2="18" y2="12" strokeDasharray="2 1"/>
              </svg>
              <span style={styles.label}>分布</span>
            </button>
            <button
              style={{
                ...styles.btn,
                ...(isFormatBrushing ? styles.modeActive : {}),
                opacity: (selectionCount >= 1 || isFormatBrushing) ? 1 : 0.35,
                cursor: (selectionCount >= 1 || isFormatBrushing) ? 'pointer' : 'not-allowed',
              }}
              onClick={onFormatBrush}
              disabled={selectionCount === 0 && !isFormatBrushing}
              title={
                isFormatBrushing
                  ? '格式刷激活中：点击目标节点涂刷（再次点击取消）'
                  : selectionCount >= 2
                  ? '批量格式刷：将首个节点样式复制给其余选中节点'
                  : selectionCount === 1
                  ? '吸取选中节点样式，进入涂刷模式'
                  : '格式刷（需先选中 1 个或多个节点）'
              }
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 2H5a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z"/><path d="M3 8v8a2 2 0 0 0 2 2h4"/><path d="M9 14l3 3 3-3"/>
              </svg>
              <span style={styles.label}>{isFormatBrushing ? '涂刷中' : '格式刷'}</span>
            </button>
            <button
              style={{
                ...styles.btn,
                opacity: selectionCount >= 1 ? 1 : 0.35,
                cursor: selectionCount >= 1 ? 'pointer' : 'not-allowed',
              }}
              onClick={onClearFormat}
              disabled={selectionCount === 0}
              title={selectionCount >= 1 ? '清除选中节点自定义样式，恢复标准语义色' : '清除格式（需先选中节点）'}
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/><line x1="2" y1="2" x2="22" y2="22" stroke="var(--lsd-sem-security)" strokeWidth="2"/>
              </svg>
              <span style={styles.label}>清除</span>
            </button>
            <button
              style={{
                ...styles.btn,
                opacity: selectionCount >= 2 ? 1 : 0.35,
                cursor: selectionCount >= 2 ? 'pointer' : 'not-allowed',
              }}
              onClick={onCombine}
              disabled={selectionCount < 2}
              title={selectionCount >= 2 ? `将选中的 ${selectionCount} 个节点组合为一个逻辑分组` : '组合（需选中 ≥2 节点）'}
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="2" width="8" height="8" rx="1"/><rect x="14" y="14" width="8" height="8" rx="1"/><path d="M10 6h4"/><path d="M6 10v4"/>
              </svg>
              <span style={styles.label}>组合</span>
            </button>
            <button
              style={{
                ...styles.btn,
                opacity: (hasGroupSelected || selectionCount >= 1) ? 1 : 0.35,
                cursor: (hasGroupSelected || selectionCount >= 1) ? 'pointer' : 'not-allowed',
              }}
              onClick={onUngroup}
              disabled={!hasGroupSelected && selectionCount === 0}
              title={hasGroupSelected ? '取消所选节点的分组关系' : '取消组合（需选中已分组节点）'}
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="2" width="8" height="8" rx="1"/><rect x="14" y="14" width="8" height="8" rx="1"/><path d="M10 6h4"/><path d="M6 10v4"/>
                <line x1="1" y1="1" x2="23" y2="23" stroke="var(--lsd-sem-security)" strokeWidth="1.5"/>
              </svg>
              <span style={styles.label}>拆分</span>
            </button>
          </>
        );

      case 'view':
        return wrap(
          <>
            <button style={styles.btn} onClick={onZoomIn} title="放大画布 (Ctrl++)">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/>
              </svg>
              <span style={styles.label}>放大</span>
            </button>
            <button style={styles.btn} onClick={onZoomOut} title="缩小画布 (Ctrl+-)">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/>
              </svg>
              <span style={styles.label}>缩小</span>
            </button>
            {onResetZoom && (
              <button style={styles.btn} onClick={onResetZoom} title="重置缩放为 100%">
                <span style={{ ...styles.label, fontWeight: 600, fontSize: 11, minWidth: 32, textAlign: 'center' }}>
                  {Math.round(zoomPercent)}%
                </span>
              </button>
            )}
            <button style={styles.btn} onClick={onFit} title="适应画布">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>
              </svg>
              <span style={styles.label}>适应</span>
            </button>
            <button style={{ ...styles.btn, ...(gridVisible ? styles.btnActive : {}) }} onClick={onToggleGrid} title="显示/隐藏画布背景网格">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="4" height="4"/><rect x="17" y="3" width="4" height="4"/>
                <rect x="3" y="17" width="4" height="4"/><rect x="17" y="17" width="4" height="4"/>
                <rect x="10" y="10" width="4" height="4" fill="currentColor" opacity="0.2"/>
              </svg>
              <span style={styles.label}>网格</span>
            </button>
          </>
        );

      case 'theme':
        return wrap(<ThemeSelector onThemeChange={onThemeChange} themeMode={themeMode} />);
    }
  };

  return (
    <>
      <div style={styles.wrapper}>
        {/* ═══ 第一行（组数为 0 且非拖拽目标时整行隐藏）═══ */}
        {(row1Order.length > 0 || dragSourceRow === 'row2') && (
          <div style={styles.row} onDragOver={handleRowDragOver} onDrop={handleRowDrop('row1')}>
            {row1Order.map(id => renderGroup(id, 'row1'))}
            {row1Order.length === 0 && <span style={styles.emptySlot}>将分组放到第一行</span>}
          </div>
        )}

        {/* ═══ 第二行（组数为 0 且非拖拽目标时整行隐藏）═══ */}
        {(row2Order.length > 0 || dragSourceRow === 'row1') && (
          <div style={styles.row} onDragOver={handleRowDragOver} onDrop={handleRowDrop('row2')}>
            {row2Order.map(id => renderGroup(id, 'row2'))}
            {row2Order.length === 0 && <span style={styles.emptySlot}>将分组放到第二行</span>}
          </div>
        )}

        {/* ═══ 第三行：校验（固定，不参与拖拽）═══ */}
        <div data-check-row style={styles.checkRow}>
          <button style={styles.checkBtn} onClick={onSystemCheck} title="系统校验">
            <span style={{ ...styles.dot, background: '#3B82F6' }} />
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
            </svg>
            系统校验
          </button>
          <button style={{ ...styles.checkBtn, color: '#7C3AED', borderColor: '#7C3AED' }} onClick={onAiCheck} title="AI校验">
            <span style={{ ...styles.dot, background: '#8b5cf6' }} />
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
            </svg>
            AI校验
          </button>
          <button style={{ ...styles.checkBtn, color: '#059669', borderColor: '#059669' }} onClick={onVisualCheck} title="视觉校验">
            <span style={{ ...styles.dot, background: '#10b981' }} />
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
            视觉校验
          </button>
          {docTitle && <span style={styles.docTitleInCheck} title={docTitle}>{docTitle}</span>}
        </div>
      </div>

      <style>{`
        .group {
          position: relative;
          padding-left: 14px;
          transition: background 0.15s, opacity 0.15s;
        }
        .group.dragging {
          opacity: 0.35;
        }
        .group .group-grip {
          position: absolute;
          left: 0;
          top: 50%;
          transform: translateY(-50%);
          font-size: 10px;
          color: var(--lsd-text-muted);
          cursor: grab;
          opacity: 0;
          transition: opacity 0.15s;
          user-select: none;
        }
        .group:hover .group-grip { opacity: 0.5; }

        /* 模板下拉：项 hover 背景 + 流程图 hover 滑出三级子菜单 */
        .tpl-item { transition: background 0.12s; }
        .tpl-item:hover { background: var(--lsd-panel); }
        /* 三级子菜单默认隐藏。基础 display:none 必须放 CSS（而非内联 style），否则内联优先级会压过下面的 :hover 显示规则 */
        .tpl-sub { display: none; }
        .tpl-has-sub:hover .tpl-sub,
        .tpl-has-sub:focus-within .tpl-sub { display: block; }
        .tpl-sub button:hover { background: var(--lsd-panel); }
      `}</style>
    </>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: {
    background: 'var(--lsd-panel-solid)',
    borderBottom: '1px solid var(--lsd-border)',
    padding: '8px 12px',
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    paddingBottom: 6,
    marginBottom: 6,
    borderBottom: '1px solid var(--lsd-border)',
  },
  emptySlot: {
    flex: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 26,
    border: '1px dashed var(--lsd-border-strong)',
    borderRadius: 6,
    color: 'var(--lsd-text-muted)',
    fontSize: 11,
    letterSpacing: 0.5,
  },
  group: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 2,
    padding: '2px 4px 2px 14px',
    borderRadius: 6,
    background: 'transparent',
  },
  groupDragOver: {
    background: 'var(--lsd-panel)',
    outline: '1px dashed var(--lsd-border-strong)',
  },
  groupDragging: {
    opacity: 0.35,
  },
  grip: {
    position: 'absolute',
    left: 0,
    top: '50%',
    transform: 'translateY(-50%)',
    fontSize: 10,
    color: 'var(--lsd-text-muted)',
    cursor: 'grab',
    opacity: 0,
    transition: 'opacity 0.15s',
    userSelect: 'none',
  } as React.CSSProperties,
  btn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    padding: '4px 6px',
    border: 'none',
    background: 'none',
    borderRadius: 4,
    cursor: 'pointer',
    color: 'var(--lsd-text-muted)',
    fontSize: 12,
    lineHeight: 1.3,
    whiteSpace: 'nowrap',
  } as React.CSSProperties,
  btnActive: {
    background: 'var(--lsd-panel)',
    color: 'var(--lsd-accent)',
  },
  label: {
    fontSize: 11,
    lineHeight: 1,
  },
  modeBtn: {
    borderRadius: 4,
  } as React.CSSProperties,
  modeActive: {
    background: 'var(--lsd-panel)',
    color: 'var(--lsd-accent)',
  },
  checkRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '6px 12px',
    background: 'var(--lsd-bg)',
    borderRadius: 8,
    border: '1px solid var(--lsd-border)',
  },
  checkBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '4px 10px',
    border: '1px solid var(--lsd-border)',
    borderRadius: 6,
    background: 'var(--lsd-panel-solid)',
    cursor: 'pointer',
    color: 'var(--lsd-text)',
    fontSize: 12,
    fontWeight: 600,
    lineHeight: 1.3,
  } as React.CSSProperties,
  dot: {
    display: 'inline-block',
    width: 8,
    height: 8,
    borderRadius: '50%',
  },
  dropdown: {
    position: 'absolute',
    top: '100%',
    left: 0,
    marginTop: 4,
    background: 'var(--lsd-panel-solid)',
    border: '1px solid var(--lsd-border)',
    borderRadius: 8,
    boxShadow: 'var(--lsd-shadow-md)',
    padding: '4px 0',
    minWidth: 150,
    zIndex: 1000,
  },
  dropdownTitle: {
    padding: '8px 12px 4px',
    fontSize: 11,
    color: 'var(--lsd-text-muted)',
    fontWeight: 600,
  },
  dropdownItem: {
    display: 'flex',
    alignItems: 'center',
    padding: '6px 12px',
    fontSize: 13,
    color: 'var(--lsd-text)',
    cursor: 'pointer',
    border: 'none',
    background: 'none',
    width: '100%',
    textAlign: 'left' as const,
    gap: 4,
  } as React.CSSProperties,
  /* ── 模板下拉项（定稿 1.5：含描述 + hover 三级子菜单，无 emoji）── */
  tplItem: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    padding: '8px 8px',
    border: 'none',
    background: 'none',
    borderRadius: 6,
    cursor: 'pointer',
    textAlign: 'left' as const,
  } as React.CSSProperties,
  tplIcon: {
    width: 28,
    height: 28,
    flexShrink: 0,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    background: 'var(--lsd-panel)',
    color: 'var(--lsd-accent)',
  },
  tplText: { flex: 1, display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 },
  tplName: { fontSize: 13, fontWeight: 500, color: 'var(--lsd-text)', lineHeight: 1.3 },
  tplDesc: { fontSize: 11, color: 'var(--lsd-text-muted)', lineHeight: 1.2 },
  tplArrow: { color: 'var(--lsd-text-muted)', fontSize: 14, lineHeight: 1 },
  tplSub: {
    position: 'absolute',
    left: '100%',
    top: 0,
    /* 与父项紧贴无悬空间隙，保证 hover 从父项平滑滑入子菜单 */
    minWidth: 170,
    background: 'var(--lsd-panel-solid)',
    border: '1px solid var(--lsd-border)',
    borderRadius: 8,
    boxShadow: 'var(--lsd-shadow-md)',
    padding: '4px',
    zIndex: 1001,
  },
  tplSubTitle: {
    padding: '6px 10px 3px',
    fontSize: 11,
    color: 'var(--lsd-text-muted)',
    fontWeight: 600,
    letterSpacing: 0.3,
  },
  tplSubItem: {
    display: 'block',
    width: '100%',
    padding: '7px 10px',
    border: 'none',
    background: 'none',
    borderRadius: 5,
    fontSize: 12.5,
    color: 'var(--lsd-text)',
    textAlign: 'left' as const,
    cursor: 'pointer',
  } as React.CSSProperties,
  saveOk: {
    fontSize: 11,
    color: 'var(--lsd-sem-backend)',
    marginLeft: 4,
  },
  saveError: {
    fontSize: 11,
    color: 'var(--lsd-sem-security)',
    marginLeft: 4,
  },
  docTitleInCheck: {
    marginLeft: 'auto',
    fontSize: 11,
    color: 'var(--lsd-text-muted)',
    maxWidth: '40%',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
};