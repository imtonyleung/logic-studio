import React, { useCallback, useRef, useState } from 'react';
import { parseSvgToPath, normalizePathToViewBox, registerSymbolDef } from '../render/symbols';

interface Props {
  /** 注册成功后回调：type 为 custom_xxx，宽高按 viewBox 比例计算 */
  onAdd: (type: string, name: string, width: number, height: number) => void;
}

/** 自定义形状导入（1.1.3）：SVG 粘贴/上传 → 解析首个 <path> → 归一化 0~100 → 注册动态符号 */
export function CustomShapeImport({ onAdd }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [svg, setSvg] = useState('');
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      setSvg(text);
      setError('');
    } catch {
      setError('文件读取失败。');
    }
  }, []);

  const handleRegister = useCallback(() => {
    const parsed = parseSvgToPath(svg);
    if (!parsed) {
      setError('未找到有效 <path> 元素，请粘贴包含路径的 SVG。');
      return;
    }
    const typeName = (name.trim() || 'custom').replace(/\s+/g, '_');
    const type = `custom_${typeName}`;
    const d = normalizePathToViewBox(parsed.d, parsed.width, parsed.height);
    const aspect = parsed.height / parsed.width;
    const w = 120;
    const h = Math.max(40, Math.round(w * aspect));
    registerSymbolDef({ type, geometry: 'path', svgPath: d, defaultWidth: w, defaultHeight: h });
    setError('');
    setOpen(false);
    const label = name.trim() || '自定义形状';
    setName('');
    setSvg('');
    onAdd(type, label, w, h);
  }, [name, svg, onAdd]);

  return (
    <>
      <button
        style={styles.floating}
        title="导入自定义形状（SVG path）"
        onClick={() => setOpen(!open)}
      >
        ＋ 形状
      </button>
      {open && (
        <div style={styles.backdrop} onClick={() => setOpen(false)}>
          <div style={styles.dialog} onClick={(e) => e.stopPropagation()}>
            <div style={styles.title}>自定义形状</div>
            <div style={styles.field}>
              <label style={styles.label}>名称（可选）</label>
              <input
                style={styles.input}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：星星"
              />
            </div>
            <div style={styles.field}>
              <label style={styles.label}>SVG 内容（粘贴）</label>
              <textarea
                style={{ ...styles.input, height: 120, resize: 'vertical' as const, fontFamily: 'monospace', fontSize: 11 }}
                value={svg}
                onChange={(e) => setSvg(e.target.value)}
                placeholder={'<svg viewBox="0 0 100 100"><path d="..."/></svg>'}
              />
            </div>
            <div style={styles.field}>
              <label style={styles.label}>或上传 .svg 文件</label>
              <input
                ref={fileRef}
                type="file"
                accept=".svg,image/svg+xml"
                style={{ display: 'none' }}
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
              <button style={styles.secondary} onClick={() => fileRef.current?.click()}>
                选择文件…
              </button>
            </div>
            {error && <div style={styles.error}>{error}</div>}
            <div style={styles.actions}>
              <button style={styles.secondary} onClick={() => setOpen(false)}>
                取消
              </button>
              <button
                style={{ ...styles.primary, ...(svg.trim() ? {} : styles.disabled) }}
                disabled={!svg.trim()}
                onClick={handleRegister}
              >
                注册并添加
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

const styles: Record<string, React.CSSProperties> = {
  floating: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    zIndex: 30,
    padding: '8px 14px',
    borderRadius: 8,
    border: '1px solid var(--lsd-border)',
    background: 'var(--lsd-panel-solid)',
    color: 'var(--lsd-text)',
    cursor: 'pointer',
    fontSize: 13,
    boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
  },
  backdrop: {
    position: 'absolute',
    inset: 0,
    zIndex: 40,
    background: 'rgba(0,0,0,0.35)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialog: {
    width: 380,
    maxWidth: '90%',
    background: 'var(--lsd-panel-solid)',
    border: '1px solid var(--lsd-border)',
    borderRadius: 10,
    padding: 16,
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 12,
  },
  title: { fontSize: 15, fontWeight: 600, color: 'var(--lsd-text)' },
  field: { display: 'flex', flexDirection: 'column' as const, gap: 4 },
  label: { fontSize: 11, color: 'var(--lsd-text-muted)' },
  input: {
    background: 'var(--lsd-bg)',
    border: '1px solid var(--lsd-border)',
    borderRadius: 6,
    padding: '6px 8px',
    fontSize: 13,
    color: 'var(--lsd-text)',
    outline: 'none',
  },
  error: { fontSize: 12, color: '#ef4444' },
  actions: { display: 'flex', justifyContent: 'flex-end', gap: 8 },
  primary: {
    padding: '6px 14px', borderRadius: 6, border: 'none',
    background: 'var(--lsd-accent)', color: '#fff', cursor: 'pointer', fontSize: 13,
  },
  secondary: {
    padding: '6px 14px', borderRadius: 6,
    border: '1px solid var(--lsd-border)',
    background: 'var(--lsd-bg)', color: 'var(--lsd-text)', cursor: 'pointer', fontSize: 13,
  },
  disabled: { opacity: 0.5, cursor: 'not-allowed' },
};
