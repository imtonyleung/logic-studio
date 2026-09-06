/**
 * ExportPanel — 导出到本地（格式选择面板）
 * 将工具栏「导出」收拢为统一入口：项目包 / 图片 / 代码 / 文档 四类格式分区选择。
 * 图片类（PNG/SVG/GIF）点击后由外层继续弹分辨率窗口（ExportModal）。
 */
import React from 'react';

/** 全部可选导出格式 */
export type ExportFormat =
  | 'lsd'
  | 'png'
  | 'svg'
  | 'gif'
  | 'mermaid'
  | 'plantuml'
  | 'html'
  | 'word'
  | 'ppt'
  | 'visio';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** 点选某格式（由外层决定下载或继续弹分辨率窗口） */
  onPick: (format: ExportFormat) => void;
}

interface FormatDef {
  format: ExportFormat;
  /** 文件扩展名展示 */
  ext: string;
  name: string;
  desc: string;
}

/** 分区定义：{ groupTitle, hint, items[] } */
const GROUPS: { title: string; hint?: string; items: FormatDef[] }[] = [
  {
    title: '项目包',
    hint: '完整项目，可再次导入编辑',
    items: [{ format: 'lsd', ext: '.lsd', name: 'LSD 项目包', desc: '含全部页面/图层，可再导入' }],
  },
  {
    title: '图片',
    hint: '点击后选择分辨率',
    items: [
      { format: 'png', ext: '.png', name: 'PNG 图片', desc: '高清位图，便于分享' },
      { format: 'svg', ext: '.svg', name: 'SVG 矢量图', desc: '无损矢量，可缩放' },
      { format: 'gif', ext: '.gif', name: 'GIF 动图', desc: '循环流动动画（1.6s）' },
    ],
  },
  {
    title: '代码',
    hint: '导出为代码文本，可粘贴到其他工具',
    items: [
      { format: 'mermaid', ext: '.mmd', name: 'Mermaid', desc: 'Mermaid 代码' },
      { format: 'plantuml', ext: '.puml', name: 'PlantUML', desc: 'PlantUML 代码' },
    ],
  },
  {
    title: '文档',
    hint: '导出为可编辑文档',
    items: [
      { format: 'html', ext: '.html', name: 'HTML 网页', desc: '单文件网页，可直接打开' },
      { format: 'word', ext: '.docx', name: 'Word', desc: 'Office Word 文档' },
      { format: 'ppt', ext: '.pptx', name: 'PPT', desc: 'PowerPoint 演示' },
      { format: 'visio', ext: '.vsdx', name: 'Visio', desc: 'Visio 绘图' },
    ],
  },
];

export function ExportPanel({ isOpen, onClose, onPick }: Props) {
  if (!isOpen) return null;

  return (
    <div style={styles.overlay} onClick={onClose}>
      <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div style={styles.header}>
          <h2 style={styles.title}>导出到本地</h2>
          <button style={styles.closeBtn} onClick={onClose} title="关闭">
            ✕
          </button>
        </div>

        <div style={styles.content}>
          <p style={styles.note}>
            请选择导出格式。文件将下载到浏览器下载目录，文档本身始终保存在云端。
          </p>

          {GROUPS.map((group) => (
            <div key={group.title} style={styles.group}>
              <div style={styles.groupHead}>
                <span style={styles.groupTitle}>{group.title}</span>
                {group.hint && <span style={styles.groupHint}>{group.hint}</span>}
              </div>
              <div style={styles.grid}>
                {group.items.map((item) => (
                  <button
                    key={item.format}
                    style={styles.itemBtn}
                    onClick={() => onPick(item.format)}
                    title={item.desc}
                  >
                    <span style={styles.extChip}>{item.ext}</span>
                    <span style={styles.itemName}>{item.name}</span>
                    <span style={styles.itemDesc}>{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}

          <div style={styles.footer}>
            <button style={styles.btnCancel} onClick={onClose}>
              取消
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0, 0, 0, 0.7)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 200,
  },
  modal: {
    background: 'var(--lsd-panel-solid)',
    borderRadius: 'var(--lsd-radius-md)',
    width: '90%',
    maxWidth: 640,
    border: '1px solid var(--lsd-border)',
    display: 'flex',
    flexDirection: 'column',
    fontFamily: 'var(--lsd-font-sans)',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '18px 24px',
    borderBottom: '1px solid var(--lsd-border)',
  },
  title: { margin: 0, color: 'var(--lsd-text)', fontSize: 17, fontWeight: 600 },
  closeBtn: {
    background: 'none',
    border: 'none',
    color: 'var(--lsd-text-muted)',
    fontSize: 18,
    cursor: 'pointer',
    padding: '2px 8px',
    borderRadius: 6,
  },
  content: { padding: '8px 24px 20px' },
  note: {
    color: 'var(--lsd-text-muted)',
    fontSize: 12,
    margin: '12px 0 4px',
  },
  group: { marginTop: 16 },
  groupHead: {
    display: 'flex',
    alignItems: 'baseline',
    gap: 8,
    marginBottom: 8,
  },
  groupTitle: {
    fontSize: 12,
    fontWeight: 600,
    color: 'var(--lsd-text)',
    letterSpacing: 0.5,
  },
  groupHint: { fontSize: 11, color: 'var(--lsd-text-muted)' },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
    gap: 8,
  },
  itemBtn: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 2,
    padding: '10px 12px',
    background: 'var(--lsd-bg)',
    border: '1px solid var(--lsd-border)',
    borderRadius: 'var(--lsd-radius-sm)',
    cursor: 'pointer',
    transition: 'border-color 0.15s',
    textAlign: 'left',
  },
  extChip: {
    fontSize: 11,
    fontWeight: 700,
    color: 'var(--lsd-accent, #5fb7c4)',
    background: 'rgba(95, 183, 196, 0.12)',
    borderRadius: 4,
    padding: '1px 6px',
    marginBottom: 4,
    fontFamily: 'var(--lsd-font-mono)',
  },
  itemName: { color: 'var(--lsd-text)', fontSize: 13, fontWeight: 500 },
  itemDesc: { color: 'var(--lsd-text-muted)', fontSize: 11, lineHeight: 1.4 },
  footer: {
    display: 'flex',
    justifyContent: 'flex-end',
    marginTop: 20,
  },
  btnCancel: {
    padding: '9px 20px',
    borderRadius: 'var(--lsd-radius-sm)',
    border: '1px solid var(--lsd-border)',
    background: 'transparent',
    color: 'var(--lsd-text-muted)',
    cursor: 'pointer',
    fontSize: 13,
  },
};
