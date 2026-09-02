import React from 'react';
import * as zrender from 'zrender';
import { pageToSpecs } from '../render/canvas/specs';
import { pageToSVG } from '../render/canvas/specsToSVG';
import { lsdToMermaid } from '../code/mermaid-converter';
import { lsdToPlantUml } from '../code/plantuml-converter';
import { ThemeSelector } from './ThemeSelector';
import type { AlignDirection, DistributeDirection } from '../commands';
import type { LsdDocument } from '../model/types';

interface Props {
  docTitle?: string;
  onSave: () => void;
  onSaving: boolean;
  /** 保存结果提示（如「已保存」/「保存失败: ...」） */
  saveMsg?: string | null;
  onExport: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onBack: () => void;
  /** zrender 实例，用于 PNG 导出 */
  zr?: zrender.ZRenderType;
  /** 当前图数据，用于 SVG 导出 */
  nodes?: any[];
  edges?: any[];
  /** 视觉校验回调 */
  onVisualAudit?: () => void;
  /** 图例显示状态 */
  legendVisible?: boolean;
  /** 图例开关回调 */
  onToggleLegend?: () => void;
  /** 一键排版回调（ELK 分层布局 + 正交避障，可撤销） */
  onAutoLayout?: () => void;
  /** 排版执行中（防止连点） */
  layouting?: boolean;
  /** 选中节点数量（排列/格式组按钮禁用依据） */
  selectionCount?: number;
  /** 对齐（需 ≥2 选中） */
  onAlign?: (direction: AlignDirection) => void;
  /** 等距分布（需 ≥3 选中） */
  onDistribute?: (direction: DistributeDirection) => void;
  /** 格式刷：选中 ≥2 时第一个为源、其余为目标 */
  onFormatBrush?: () => void;
  /** 代码模式（M3-4）：切换代码面板显隐 */
  codeModeActive?: boolean;
  onToggleCodeMode?: () => void;
  /** 代码面板布局（M3-3.2）：below / split */
  codePanelLayout?: 'below' | 'split';
  onToggleCodePanelLayout?: () => void;
  /** Mermaid 导出回调（传入完整 LsdDocument） */
  onExportMermaid?: (doc: LsdDocument) => void;
  /** PlantUML 导出回调（传入完整 LsdDocument） */
  onExportPlantUml?: (doc: LsdDocument) => void;
  /** HTML 导出回调（传入完整 LsdDocument） */
  onExportHtml?: (doc: LsdDocument) => void;
  /** Word 导出回调（传入完整 LsdDocument） */
  onExportWord?: (doc: LsdDocument) => void;
  /** PPT 导出回调（传入完整 LsdDocument） */
  onExportPpt?: (doc: LsdDocument) => void;
  /** Visio 导出回调（传入完整 LsdDocument） */
  onExportVisio?: (doc: LsdDocument) => void;
  /** 打开导入弹窗 */
  onOpenImport?: () => void;
  /** 打开 AI 助手弹窗 */
  onOpenAi?: () => void;
}

export function MenuBar({
  docTitle,
  onSave,
  onSaving,
  saveMsg,
  onExport,
  onUndo,
  onRedo,
  onBack,
  zr,
  nodes,
  edges,
  onVisualAudit,
  legendVisible,
  onToggleLegend,
  onAutoLayout,
  layouting = false,
  selectionCount = 0,
  onAlign,
  onDistribute,
  onFormatBrush,
  codeModeActive = false,
  onToggleCodeMode,
  codePanelLayout = 'below',
  onToggleCodePanelLayout,
  onExportMermaid,
  onExportPlantUml,
  onExportHtml,
  onExportWord,
  onExportPpt,
  onExportVisio,
  onOpenImport,
  onOpenAi,
}: Props) {
  const [exportOpen, setExportOpen] = React.useState(false);

  // 点击外部关闭下拉
  React.useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.export-menu-trigger')) setExportOpen(false);
    };
    if (exportOpen) document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [exportOpen]);

  // ── 导出功能 ────────────────────────────────────────────────────────────────

  const handlePNG = () => {
    setExportOpen(false);
    if (!zr) return;
    try {
      const zrWithCanvas = zr as unknown as {
        getRenderedCanvas: (opts: { pixelRatio: number; backgroundColor: string }) => HTMLCanvasElement;
      };
      // 导出画布底色固定浅色，不随 UI 主题漂移（导出口径）
      const canvas = zrWithCanvas.getRenderedCanvas({ pixelRatio: 2, backgroundColor: '#F2F4F7' });
      const link = document.createElement('a');
      link.download = `${(docTitle || 'diagram').replace(/\s+/g, '_')}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (err) {
      console.error('PNG 导出失败:', err);
    }
  };

  const handleSVG = () => {
    setExportOpen(false);
    try {
      // 复用现有 specs 工具函数
      const draw = pageToSpecs(nodes ?? [], edges ?? []);
      const svgString = pageToSVG(draw);
      const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = `${(docTitle || 'diagram').replace(/\s+/g, '_')}.svg`;
      link.href = url;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('SVG 导出失败:', err);
    }
  };

  const handlePDF = () => {
    setExportOpen(false);
    window.print();
  };

  const handleLSD = () => {
    setExportOpen(false);
    onExport();
  };

  const handleExportMermaid = () => {
    setExportOpen(false);
    if (onExportMermaid && nodes && edges) {
      const doc: LsdDocument = {
        schemaVersion: '1.0',
        meta: { id: 'export', name: docTitle || 'diagram', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
        pages: [{ id: 'page-1', name: '页面 1', nodes, edges }],
      };
      onExportMermaid(doc);
    }
  };

  const handleExportPlantUml = () => {
    setExportOpen(false);
    if (onExportPlantUml && nodes && edges) {
      const doc: LsdDocument = {
        schemaVersion: '1.0',
        meta: { id: 'export', name: docTitle || 'diagram', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
        pages: [{ id: 'page-1', name: '页面 1', nodes, edges }],
      };
      onExportPlantUml(doc);
    }
  };

  const buildLsdDoc = (): LsdDocument | null => {
    if (!nodes || !edges) return null;
    return {
      schemaVersion: '1.0',
      meta: { id: 'export', name: docTitle || 'diagram', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      pages: [{ id: 'page-1', name: '页面 1', nodes, edges }],
    };
  };

  // ── 渲染 ────────────────────────────────────────────────────────────────────

  return (
    <>
      {/* ── 第一行：文件 + 撤销重做 + 工具 + 插入 ──────────────── */}
      <div style={styles.row}>
        <button style={styles.btn} onClick={onBack}>← 返回</button>
        <span style={styles.title}>{docTitle || '未命名文档'}</span>
        <div style={styles.actions}>
          <button style={styles.btn} onClick={onUndo} title="撤销 (Ctrl+Z)">↩ 撤销</button>
          <button style={styles.btn} onClick={onRedo} title="重做 (Ctrl+Shift+Z)">↪ 重做</button>
          <button
            style={{ ...styles.btn, ...styles.layoutBtn }}
            onClick={onAutoLayout}
            disabled={layouting}
            title="一键排版：ELK 分层布局 + 交叉最小化 + 正交避障连线（可撤销）"
          >
            {layouting ? '排版中...' : '✦ 一键排版'}
          </button>
          {onToggleCodeMode && (
            <button
              style={{
                ...styles.btn,
                ...(codeModeActive ? styles.btnActive : {}),
              }}
              onClick={onToggleCodeMode}
              title="代码模式：lsd ↔ Mermaid / PlantUML 双向转换（M3）"
            >
              {codeModeActive ? '▣ 代码模式' : '☰ 代码模式'}
            </button>
          )}
          {onToggleCodePanelLayout && (
            <button
              style={styles.btn}
              onClick={onToggleCodePanelLayout}
              title={`代码面板布局：${codePanelLayout === 'below' ? '左右分屏 → 点我切回下方' : '下方展开 → 点我切回分屏'}`}
            >
              {codePanelLayout === 'split' ? '⊞ 分屏' : '⊟ 下方'}
            </button>
          )}
          <button style={styles.btnPrimary} onClick={onSave} disabled={onSaving}>
            {onSaving ? '保存中...' : '💾 保存'}
          </button>
          {saveMsg && (
            <span
              style={saveMsg.includes('失败') ? styles.saveError : styles.saveOk}
              title={saveMsg}
            >
              {saveMsg}
            </span>
          )}

          {/* 导出下拉按钮 */}
          <div className="export-menu-trigger" style={{ position: 'relative' }}>
            <button
              style={styles.btn}
              onClick={() => setExportOpen(v => !v)}
              onMouseEnter={() => setExportOpen(true)}
            >
              📤 导出 ▾
            </button>
            {exportOpen && (
              <div style={styles.dropdown}>
                <button style={styles.dropItem} onClick={handlePNG} disabled={!zr}>
                  🖼 PNG（当前视口）{!zr && ' · 画布未就绪'}
                </button>
                <button style={styles.dropItem} onClick={handleSVG}>
                  ✦ SVG（矢量全图）
                </button>
                <button style={styles.dropItem} onClick={handlePDF}>
                  📥 PDF
                </button>
                <div style={styles.dropDivider} />
                <button style={styles.dropItem} onClick={handleLSD}>
                  💾 LSD（完整项目）
                </button>
                <button style={styles.dropItem} onClick={handleExportMermaid} disabled={!onExportMermaid}>
                  📊 Mermaid
                </button>
                <button style={styles.dropItem} onClick={handleExportPlantUml} disabled={!onExportPlantUml}>
                  🌿 PlantUML
                </button>
                <button style={styles.dropItem} onClick={() => { const doc = buildLsdDoc(); if (doc) onExportHtml?.(doc); }} disabled={!buildLsdDoc()}>
                  🌐 HTML（可交互）
                </button>
                <button style={styles.dropItem} onClick={() => { const doc = buildLsdDoc(); if (doc) onExportWord?.(doc); }} disabled={!onExportWord || !buildLsdDoc()}>
                  📘 Word
                </button>
                <button style={styles.dropItem} onClick={() => { const doc = buildLsdDoc(); if (doc) onExportPpt?.(doc); }} disabled={!onExportPpt || !buildLsdDoc()}>
                  📙 PPT
                </button>
                <button style={styles.dropItem} onClick={() => { const doc = buildLsdDoc(); if (doc) onExportVisio?.(doc); }} disabled={!onExportVisio || !buildLsdDoc()}>
                  📕 Visio
                </button>
              </div>
            )}
          </div>

          {/* 导入按钮 */}
          {onOpenImport && (
            <button style={styles.btn} onClick={onOpenImport} title="导入 Mermaid/PlantUML/LSD">
              📥 导入
            </button>
          )}

          {/* 主题切换（深色/浅色） */}
          <ThemeSelector />
        </div>
      </div>

      {/* ── 第二行：排列 + 格式 +  ────────────────────────── */}
      <div style={styles.row}>
        <div style={styles.actions}>
          {/* 排列组：对齐（≥2）/ 分布（≥3） */}
          <span style={styles.groupLabel}>排列</span>
          {(
            [
              ['left', '⊣', '左对齐'],
              ['hcenter', '⇔', '水平居中'],
              ['right', '⊢', '右对齐'],
              ['top', '⊤', '顶部对齐'],
              ['vcenter', '⇕', '垂直居中'],
              ['bottom', '⊥', '底部对齐'],
            ] as [AlignDirection, string, string][]
          ).map(([dir, icon, tip]) => (
            <button
              key={dir}
              style={styles.btn}
              onClick={() => onAlign?.(dir)}
              disabled={selectionCount < 2}
              title={`${tip}（需选中 ≥2 节点，当前 ${selectionCount}）`}
            >
              {icon}
            </button>
          ))}
          {(
            [
              ['horizontal', '⇆', '水平等距分布'],
              ['vertical', '⇅', '垂直等距分布'],
            ] as [DistributeDirection, string, string][]
          ).map(([dir, icon, tip]) => (
            <button
              key={dir}
              style={styles.btn}
              onClick={() => onDistribute?.(dir)}
              disabled={selectionCount < 3}
              title={`${tip}（需选中 ≥3 节点，当前 ${selectionCount}）`}
            >
              {icon}
            </button>
          ))}

          {/* 格式组：格式刷（≥2，第一个为源） */}
          <span style={styles.groupLabel}>格式</span>
          <button
            style={styles.btn}
            onClick={onFormatBrush}
            disabled={selectionCount < 2}
            title="格式刷：以第一个选中节点为源，将其样式应用到其余选中节点（需 ≥2）"
          >
            🖌 格式刷
          </button>

          {/* 视图组 */}
          <span style={styles.groupLabel}>视图</span>
          <button
            style={{ ...styles.btn, ...(legendVisible ? styles.legendOnBtn : {}) }}
            onClick={onToggleLegend}
            title="显示/隐藏自动生成的图例"
          >
            {legendVisible ? '图例：开' : '图例：关'}
          </button>
        </div>
      </div>

      {/* ── 第三行：校验固定（check-toolbar-row，不参与拖拽）─── */}
      <div style={styles.checkRow}>
        <button style={styles.checkBtn} title="系统校验">✓ 系统校验</button>
        <button style={{ ...styles.checkBtn, color: '#7C3AED', borderColor: '#7C3AED', fontWeight: 600 }} onClick={onOpenAi} title="AI 助手：Route A/B/审核">
          ✦ AI 助手
        </button>
        <button
          style={{ ...styles.checkBtn, ...styles.visualAuditBtn }}
          onClick={onVisualAudit}
          title="视觉校验 (F3)"
        >
          ● 视觉校验
        </button>
      </div>

      {/* CSS：下拉项 hover */}
      <style>{`
        .export-menu-trigger button:hover { color: var(--lsd-text); }
      `}</style>
    </>
  );
}

// ── 样式 ─────────────────────────────────────────────────────────────────────

const styles: Record<string, React.CSSProperties> = {
  row: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '0 16px',
    height: 40,
    background: 'var(--lsd-panel-solid)',
    borderBottom: '1px solid var(--lsd-border)',
    fontFamily: 'var(--lsd-font-sans)',
    userSelect: 'none',
  },
  checkRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '0 16px',
    height: 40,
    background: 'var(--lsd-bg-subtle, #f8fafc)',
    borderBottom: '1px solid var(--lsd-border)',
    fontFamily: 'var(--lsd-font-sans)',
    userSelect: 'none',
  },
  title: { flex: 1, color: 'var(--lsd-text)', fontSize: 14, fontWeight: 500, textAlign: 'center' as const },
  actions: { display: 'flex', gap: 8, alignItems: 'center' },
  groupLabel: {
    color: 'var(--lsd-text-muted)',
    fontSize: 12,
    fontWeight: 600,
    marginRight: 2,
    userSelect: 'none' as const,
  },
  btn: {
    padding: '6px 14px',
    borderRadius: 'var(--lsd-radius-sm)',
    border: '1px solid var(--lsd-border)',
    background: 'transparent',
    color: 'var(--lsd-text-muted)',
    cursor: 'pointer',
    fontSize: 13,
    transition: 'all 0.15s',
  },
  btnPrimary: {
    padding: '6px 14px',
    borderRadius: 'var(--lsd-radius-sm)',
    border: 'none',
    background: 'var(--lsd-accent)',
    color: '#fff',
    cursor: 'pointer',
    fontSize: 13,
    fontWeight: 600,
  },
  checkBtn: {
    padding: '4px 12px',
    borderRadius: 'var(--lsd-radius-sm)',
    border: '1px solid var(--lsd-border)',
    background: 'transparent',
    color: 'var(--lsd-text-muted)',
    cursor: 'pointer',
    fontSize: 12,
    transition: 'all 0.15s',
  },
  dropdown: {
    position: 'absolute',
    top: 'calc(100% + 6px)',
    right: 0,
    background: 'var(--lsd-panel-solid)',
    border: '1px solid var(--lsd-border)',
    borderRadius: 'var(--lsd-radius-sm)',
    padding: '4px 0',
    minWidth: 200,
    boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
    zIndex: 1000,
  },
  dropItem: {
    display: 'block',
    width: '100%',
    boxSizing: 'border-box',
    padding: '8px 16px',
    background: 'transparent',
    border: 'none',
    color: 'var(--lsd-text)',
    fontSize: 13,
    textAlign: 'left' as const,
    cursor: 'pointer',
  },
  dropDivider: { height: 1, background: 'var(--lsd-border)', margin: '4px 0' },
  visualAuditBtn: {
    color: '#10B981',
    borderColor: '#10B981',
    fontWeight: 600,
  },
  legendOnBtn: {
    color: 'var(--lsd-accent, #5fb7c4)',
    borderColor: 'var(--lsd-accent, #5fb7c4)',
    fontWeight: 600,
  },
  layoutBtn: {
    color: '#7C3AED',
    borderColor: '#7C3AED',
    fontWeight: 600,
  },
  btnActive: {
    color: '#3B82F6',
    borderColor: '#3B82F6',
    background: 'rgba(59, 130, 246, 0.08)',
    fontWeight: 600,
  },
  saveOk: {
    fontSize: 12,
    color: 'var(--lsd-sem-success, #10B981)',
    marginLeft: 8,
  },
  saveError: {
    fontSize: 12,
    color: 'var(--lsd-sem-security, #E5484D)',
    marginLeft: 8,
  },
};
