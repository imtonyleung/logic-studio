/**
 * ExportModal — 图片导出弹窗
 *
 * PNG：新裁剪导出流程
 *   四档精度（屏幕 1× / 高清 2× / 超清 4× / 自定义），以“内容外接矩形”为基准给出
 *   推荐分辨率（可输入修改）；两条出口：
 *     · 整幅图导出 → 全内容等比缩放居中输出到 W×H
 *     · 框选范围导出 → 画布出现等比例裁剪框，拖动/缩放后按框区域输出 W×H
 *   （实际渲染由 FlowchartEditor 走离屏 scene-export，此处只做参数收集）
 *
 * SVG / GIF：保留原「预设 + 自定义 + 锁宽高比」直接导出逻辑（GIF 上限 2×）。
 */
import React, { useState, useCallback, useEffect } from 'react';
import { exportAnimatedGif } from '../utils/gif-export';
import { recommendOutput, type SceneBounds } from '../render/canvas/scene-export';

interface ExportModalProps {
  open: boolean;
  type: 'png' | 'svg' | 'gif';
  zr: unknown;
  docTitle?: string;
  /** 当前页内容外接矩形（px，逻辑坐标）；空画布为 null */
  bounds: SceneBounds | null;
  /** PNG 新流程出口：kind=crop 进入画布框选；kind=full 直接整幅导出 */
  onPngPick?: (kind: 'crop' | 'full', w: number, h: number) => void;
  onClose: () => void;
}

const LEGACY_PRESETS: { label: string; w: number; h: number }[] = [
  { label: '1× (屏幕)', w: 1920, h: 1080 },
  { label: '2× (高清)', w: 3840, h: 2160 },
  { label: '4× (超清)', w: 7680, h: 4320 },
];

/** PNG 精度档位：factor 倍率。自定义档为 null */
const TIERS: { key: 'screen' | 'hd' | 'uhd' | 'custom'; label: string; factor: number | null }[] = [
  { key: 'screen', label: '屏幕 (1×)', factor: 1 },
  { key: 'hd', label: '高清 (2×)', factor: 2 },
  { key: 'uhd', label: '超清 (4×)', factor: 4 },
  { key: 'custom', label: '自定义', factor: null },
];

const digits = (s: string) => s.replace(/\D/g, '');

export function ExportModal({ open, type, zr, docTitle = 'diagram', bounds, onPngPick, onClose }: ExportModalProps) {
  // ── SVG/GIF 旧流程状态 ──────────────────────────────────────────────
  const [presetIdx, setPresetIdx] = useState(1);
  const [customW, setCustomW] = useState('3840');
  const [customH, setCustomH] = useState('2160');
  const [lockRatio, setLockRatio] = useState(true);
  const [usingCustom, setUsingCustom] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  // ── PNG 新流程状态 ─────────────────────────────────────────────────
  const [tier, setTier] = useState<{ key: string; factor: number | null }>(TIERS[1]); // 默认高清 2×
  const [outW, setOutW] = useState('0');
  const [outH, setOutH] = useState('0');
  const [ratioLocked, setRatioLocked] = useState(true);

  /** PNG 推荐基准：内容 bbox 宽高比（无内容回退 16:9） */
  const baseRatio = bounds && bounds.w > 0 && bounds.h > 0 ? bounds.w / bounds.h : 16 / 9;

  // 打开时按当前 bbox 刷新推荐分辨率
  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    if (type === 'png') {
      const f = tier.factor;
      if (f != null && bounds) {
        const r = recommendOutput(bounds, f);
        setOutW(String(r.w));
        setOutH(String(r.h));
      } else if (f == null) {
        // 切到自定义时保留上次值；若从未有值则给 bbox 原始尺寸
        if (outW === '0' && bounds) {
          setOutW(String(Math.round(bounds.w)));
          setOutH(String(Math.round(bounds.h)));
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, type, bounds, tier.key]);

  const pickTier = (t: { key: string; factor: number | null }) => {
    setTier(t);
    if (t.factor != null && bounds) {
      const r = recommendOutput(bounds, t.factor);
      setOutW(String(r.w));
      setOutH(String(r.h));
    } else if (t.key === 'custom' && bounds) {
      setOutW(String(Math.round(bounds.w)));
      setOutH(String(Math.round(bounds.h)));
    }
  };

  const applyW = (raw: string) => {
    const w = digits(raw);
    setOutW(w);
    if (ratioLocked) {
      const n = Number(w);
      if (n > 0) setOutH(String(Math.max(1, Math.round(n / baseRatio))));
    }
  };
  const applyH = (raw: string) => {
    const h = digits(raw);
    setOutH(h);
    if (ratioLocked) {
      const n = Number(h);
      if (n > 0) setOutW(String(Math.max(1, Math.round(n * baseRatio))));
    }
  };

  const numW = Math.max(1, Number(outW) || 0);
  const numH = Math.max(1, Number(outH) || 0);
  const pngReady = bounds != null && numW > 0 && numH > 0;

  // ── SVG/GIF 旧逻辑 ─────────────────────────────────────────────────
  const resolvePixelRatio = () => {
    if (usingCustom) {
      const r = Math.max(1, Math.round(Number(customW) / 1920) || 1);
      return type === 'gif' ? Math.min(r, 2) : r;
    }
    const label = LEGACY_PRESETS[presetIdx].label;
    const r = label.startsWith('1×') ? 1 : label.startsWith('2×') ? 2 : 4;
    return type === 'gif' ? Math.min(r, 2) : r;
  };

  const handleLegacyExport = useCallback(async () => {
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

  const handleKey = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Enter') {
        if (type === 'png') {
          if (pngReady) onPngPick?.('crop', numW, numH);
        } else if (!exporting) {
          handleLegacyExport();
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [type, onClose, onPngPick, pngReady, numW, numH, exporting, handleLegacyExport],
  );

  useEffect(() => {
    if (!open) return;
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, handleKey]);

  if (!open) return null;

  // ── PNG 新流程 UI ───────────────────────────────────────────────────
  if (type === 'png') {
    const capNote = bounds && (numW >= 8192 || numH >= 8192) ? '（已达单边上限 8192px）' : '';
    return (
      <div style={overlayStyle} onClick={onClose}>
        <div style={modalStyle} onClick={e => e.stopPropagation()}>
          <h3 style={titleStyle}>导出 PNG</h3>
          <p style={noteStyle}>
            选择精度 → 画布上出现等比例裁剪框 → 拖动/缩放框选导出区域
          </p>

          <div style={sectionStyle}>
            <div style={labelStyle}>内容范围</div>
            <div style={infoLineStyle}>
              {bounds ? (
                <span>
                  {Math.round(bounds.w)} × {Math.round(bounds.h)} px
                  <span style={{ color: 'var(--lsd-text-muted, #888)', marginLeft: 8 }}>
                    （推荐分辨率以内容为基准）
                  </span>
                </span>
              ) : (
                <span style={{ color: 'var(--lsd-sem-security, #E5484D)' }}>画布为空，无内容可导出</span>
              )}
            </div>
          </div>

          <div style={sectionStyle}>
            <div style={labelStyle}>精度</div>
            <div style={presetRowStyle}>
              {TIERS.map(t => (
                <button
                  key={t.key}
                  style={{ ...presetBtnStyle, ...(tier.key === t.key ? presetActiveStyle : {}) }}
                  onClick={() => pickTier(t)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div style={sectionStyle}>
            <div style={labelStyle}>分辨率（可输入）{capNote}</div>
            <div style={customRowStyle}>
              <input style={inputStyle} type="text" inputMode="numeric" value={outW} onChange={e => applyW(e.target.value)} placeholder="宽" />
              <span style={xStyle}>×</span>
              <input style={inputStyle} type="text" inputMode="numeric" value={outH} onChange={e => applyH(e.target.value)} placeholder="高" />
              <label style={checkStyle}>
                <input type="checkbox" checked={ratioLocked} onChange={e => setRatioLocked(e.target.checked)} /> 锁定比例
              </label>
            </div>
          </div>

          {errorMsg && <p style={errorTextStyle}>导出失败：{errorMsg}</p>}

          <div style={btnRowStyle}>
            <button style={ghostBtnStyle} disabled={!pngReady} onClick={() => onPngPick?.('full', numW, numH)}>
              整幅图导出
            </button>
            <button style={primaryBtnStyle} disabled={!pngReady} onClick={() => onPngPick?.('crop', numW, numH)}>
              框选范围导出
            </button>
            <button style={cancelBtnStyle} onClick={onClose}>取消</button>
          </div>
        </div>
      </div>
    );
  }

  // ── SVG/GIF 旧流程 UI ───────────────────────────────────────────────
  return (
    <div style={overlayStyle} onClick={onClose}>
      <div style={modalStyle} onClick={e => e.stopPropagation()}>
        <h3 style={titleStyle}>导出 {type.toUpperCase()}</h3>
        <p style={noteStyle}>
          {type === 'gif'
            ? '导出循环流动动画 GIF（1.6s 无缝循环，上限 2×）'
            : '选择分辨率导出图片'}
        </p>

        <div style={sectionStyle}>
          <div style={labelStyle}>预设</div>
          <div style={presetRowStyle}>
            {LEGACY_PRESETS.map((p, i) => (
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
              value={usingCustom ? customW : String(LEGACY_PRESETS[presetIdx].w)}
              onChange={e => {
                setUsingCustom(true);
                const w = digits(e.target.value);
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
              value={usingCustom ? customH : String(LEGACY_PRESETS[presetIdx].h)}
              onChange={e => {
                setUsingCustom(true);
                const h = digits(e.target.value);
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
          <button style={primaryBtnStyle} onClick={handleLegacyExport} disabled={exporting}>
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
  maxWidth: 520,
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
const infoLineStyle: React.CSSProperties = {
  fontSize: 13, color: 'var(--lsd-text, #333)',
  background: 'var(--lsd-panel2, #f5f5f5)',
  border: '1px solid var(--lsd-border, #e2e8f0)',
  borderRadius: 8, padding: '8px 10px',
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
const primaryBtnStyle: React.CSSProperties = {
  padding: '8px 24px', borderRadius: 8, border: 'none',
  background: 'var(--lsd-accent, #5fb7c4)', color: '#fff',
  cursor: 'pointer', fontSize: 13, fontWeight: 600,
};
const ghostBtnStyle: React.CSSProperties = {
  padding: '8px 24px', borderRadius: 8, border: '1px solid var(--lsd-accent, #5fb7c4)',
  background: 'transparent', color: 'var(--lsd-accent, #5fb7c4)',
  cursor: 'pointer', fontSize: 13, fontWeight: 600,
};
const cancelBtnStyle: React.CSSProperties = {
  padding: '8px 24px', borderRadius: 8, border: '1px solid var(--lsd-border, #ddd)',
  background: 'transparent', color: 'var(--lsd-text-muted, #666)',
  cursor: 'pointer', fontSize: 13,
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
