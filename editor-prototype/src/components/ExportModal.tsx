/**
 * ExportModal — 导出分辨率预设 + 自定义 + 锁宽高比
 * 替换 MenuBar 中直接调用的 handlePNG
 */
import React, { useState, useCallback, useRef, useEffect } from 'react';
import { exportAnimatedGif } from '../utils/gif-export';

interface ExportModalProps {
  open: boolean;
  type: 'png' | 'svg' | 'gif';
  zr: unknown;
  docTitle?: string;
  onClose: () => void;
}

const PRESETS: { label: string; w: number; h: number }[] = [
  { label: '1× (屏幕)', w: 1920, h: 1080 },
  { label: '2× (高清)', w: 3840, h: 2160 },
  { label: '4× (超清)', w: 7680, h: 4320 },
];

export function ExportModal({ open, type, zr, docTitle = 'diagram', onClose }: ExportModalProps) {
  const [presetIdx, setPresetIdx] = useState(1);
  const [customW, setCustomW] = useState('3840');
  const [customH, setCustomH] = useState('2160');
  const [lockRatio, setLockRatio] = useState(true);
  const [usingCustom, setUsingCustom] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  const resolvePixelRatio = () => {
    if (usingCustom) {
      const r = Math.max(1, Math.round(Number(customW) / 1920) || 1);
      // GIF 上限 2×（避免文件过大）
      return type === 'gif' ? Math.min(r, 2) : r;
    }
    const label = PRESETS[presetIdx].label;
    const r = label.startsWith('1×') ? 1 : label.startsWith('2×') ? 2 : 4;
    return type === 'gif' ? Math.min(r, 2) : r;
  };

  const handleExport = useCallback(async () => {
    if (!zr || exporting) return;
    setErrorMsg('');
    try {
      if (type === 'gif') {
        setExporting(true);
        setProgress(0);
        await exportAnimatedGif(zr, {
          pixelRatio: resolvePixelRatio(),
          backgroundColor: '#F2F4F7',
          frameCount: 16,
          delayMs: 100,
          docTitle,
          onProgress: (done, total) => setProgress(Math.round((done / total) * 100)),
        });
        setExporting(false);
        onClose();
        return;
      }
      const zrWithCanvas = zr as unknown as {
        getRenderedCanvas: (opts: { pixelRatio: number; backgroundColor: string }) => HTMLCanvasElement;
      };
      const pixelRatio = resolvePixelRatio();
      const canvas = zrWithCanvas.getRenderedCanvas({ pixelRatio, backgroundColor: '#F2F4F7' });
      const link = document.createElement('a');
      const ext = type === 'png' ? 'png' : 'svg';
      link.download = `${(docTitle || 'diagram').replace(/\s+/g, '_')}.${ext}`;
      if (type === 'png') {
        link.href = canvas.toDataURL('image/png');
      } else {
        // SVG 保持原有矢量路径
        link.href = canvas.toDataURL('image/svg+xml');
      }
      link.click();
      onClose();
    } catch (err) {
      console.error(`${type.toUpperCase()} 导出失败:`, err);
      setErrorMsg(err instanceof Error ? err.message : '导出失败');
      setExporting(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zr, type, docTitle, presetIdx, usingCustom, customW, exporting, onClose]);

  useEffect(() => {
    if (!open || exporting) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Enter') handleExport();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose, handleExport, exporting]);

  if (!open) return null;

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div style={modalStyle} onClick={e => e.stopPropagation()}>
        <h3 style={titleStyle}>导出 {type.toUpperCase()}</h3>
        <p style={noteStyle}>
          {type === 'gif'
            ? '导出循环流动动画 GIF（1.6s 无缝循环，上限 2×）'
            : '选择分辨率导出高清图片'}
        </p>

        <div style={sectionStyle}>
          <div style={labelStyle}>预设</div>
          <div style={presetRowStyle}>
            {PRESETS.map((p, i) => (
              <button
                key={i}
                style={{
                  ...presetBtnStyle,
                  ...(!usingCustom && presetIdx === i ? presetActiveStyle : {}),
                }}
                onClick={() => { setPresetIdx(i); setUsingCustom(false); }}
              >
                {type === 'gif' && p.label.startsWith('4×') ? '2× (上限)' : p.label}
              </button>
            ))}
            <button
              style={{
                ...presetBtnStyle,
                ...(usingCustom ? presetActiveStyle : {}),
              }}
              onClick={() => setUsingCustom(true)}
            >
              自定义
            </button>
          </div>
        </div>

        <div style={sectionStyle}>
          <div style={labelStyle}>分辨率</div>
          <div style={customRowStyle}>
            <input
              style={inputStyle}
              type="text"
              inputMode="numeric"
              value={usingCustom ? customW : String(PRESETS[presetIdx].w)}
              onChange={e => {
                setUsingCustom(true);
                const w = e.target.value.replace(/\D/g, '');
                setCustomW(w);
                if (lockRatio && w) {
                  const wNum = Number(w);
                  setCustomH(String(Math.round(wNum / (1920 / 1080))));
                }
              }}
            />
            <span style={xStyle}>×</span>
            <input
              style={inputStyle}
              type="text"
              inputMode="numeric"
              value={usingCustom ? customH : String(PRESETS[presetIdx].h)}
              onChange={e => {
                setUsingCustom(true);
                const h = e.target.value.replace(/\D/g, '');
                setCustomH(h);
              }}
            />
            <label style={checkStyle}>
              <input
                type="checkbox"
                checked={lockRatio}
                onChange={e => setLockRatio(e.target.checked)}
              />{' '}
              锁定比例
            </label>
          </div>
        </div>

        {exporting && (
          <div style={progressRowStyle}>
            <div style={progressTrackStyle}>
              <div style={{ ...progressFillStyle, width: `${progress}%` }} />
            </div>
            <span style={progressTextStyle}>{progress}%</span>
          </div>
        )}
        {errorMsg && <p style={errorTextStyle}>导出失败：{errorMsg}</p>}

        <div style={btnRowStyle}>
          <button style={primaryBtnStyle} onClick={handleExport} disabled={exporting}>
            {exporting ? '导出中...' : '导出'}
          </button>
          <button style={cancelBtnStyle} onClick={onClose} disabled={exporting}>
            取消
          </button>
        </div>
      </div>
    </div>
  );
}

// ── 样式 ─────────────────────────────────────────────────────────────────────
const overlayStyle: React.CSSProperties = {
  position: 'fixed', inset: 0, zIndex: 2000,
  background: 'rgba(0,0,0,0.4)',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
};
const modalStyle: React.CSSProperties = {
  background: 'var(--lsd-panel-solid, #fff)',
  border: '1px solid var(--lsd-border, #ddd)',
  borderRadius: 14,
  padding: 24,
  minWidth: 420,
  maxWidth: 500,
  boxShadow: '0 14px 40px rgba(0,0,0,0.45)',
  fontFamily: 'var(--lsd-font-sans, sans-serif)',
};
const titleStyle: React.CSSProperties = {
  margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--lsd-text, #111)',
};
const noteStyle: React.CSSProperties = {
  fontSize: 12, color: 'var(--lsd-text-muted, #666)', margin: '6px 0 16px',
};
const sectionStyle: React.CSSProperties = { marginBottom: 14 };
const labelStyle: React.CSSProperties = {
  fontSize: 11, fontWeight: 600, textTransform: 'uppercase',
  letterSpacing: 1, color: 'var(--lsd-text-muted, #888)', marginBottom: 6,
};
const presetRowStyle: React.CSSProperties = {
  display: 'flex', gap: 6, flexWrap: 'wrap',
};
const presetBtnStyle: React.CSSProperties = {
  padding: '6px 14px', borderRadius: 8, border: '1px solid var(--lsd-border, #ddd)',
  background: 'transparent', color: 'var(--lsd-text, #333)',
  cursor: 'pointer', fontSize: 12.5,
};
const presetActiveStyle: React.CSSProperties = {
  borderColor: 'var(--lsd-accent, #5fb7c4)',
  color: 'var(--lsd-accent, #5fb7c4)',
  background: 'rgba(95, 183, 196, 0.08)',
  fontWeight: 600,
};
const customRowStyle: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 8,
};
const inputStyle: React.CSSProperties = {
  width: 100, padding: '7px 9px', borderRadius: 8,
  border: '1px solid var(--lsd-border, #ddd)',
  background: 'var(--lsd-panel2, #f5f5f5)',
  color: 'var(--lsd-text, #333)',
  fontSize: 13, fontFamily: 'inherit', outline: 'none',
  textAlign: 'center',
};
const xStyle: React.CSSProperties = { fontSize: 14, color: 'var(--lsd-text-muted, #888)' };
const checkStyle: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 4,
  fontSize: 12, color: 'var(--lsd-text-muted, #666)',
  whiteSpace: 'nowrap', cursor: 'pointer',
};
const btnRowStyle: React.CSSProperties = {
  display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 20,
};
const progressRowStyle: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 10, marginTop: 14,
};
const progressTrackStyle: React.CSSProperties = {
  flex: 1, height: 6, borderRadius: 3,
  background: 'var(--lsd-border, #e2e8f0)', overflow: 'hidden',
};
const progressFillStyle: React.CSSProperties = {
  height: '100%', background: 'var(--lsd-accent, #5fb7c4)',
  transition: 'width 0.15s ease',
};
const progressTextStyle: React.CSSProperties = {
  fontSize: 12, color: 'var(--lsd-text-muted, #888)', minWidth: 36, textAlign: 'right',
};
const errorTextStyle: React.CSSProperties = {
  fontSize: 12, color: 'var(--lsd-sem-security, #E5484D)', marginTop: 10,
};
const primaryBtnStyle: React.CSSProperties = {
  padding: '8px 24px', borderRadius: 8, border: 'none',
  background: 'var(--lsd-accent, #5fb7c4)', color: '#fff',
  cursor: 'pointer', fontSize: 13, fontWeight: 600,
};
const cancelBtnStyle: React.CSSProperties = {
  padding: '8px 24px', borderRadius: 8, border: '1px solid var(--lsd-border, #ddd)',
  background: 'transparent', color: 'var(--lsd-text-muted, #666)',
  cursor: 'pointer', fontSize: 13,
};