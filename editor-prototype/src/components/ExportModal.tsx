/**
 * ExportModal — 图片导出弹窗（PNG / SVG / GIF 三格式统一交互）
 *
 * 三种格式共享同一套配置流程（与参照修图软件的自选框导出一致）：
 *   · 内容范围：显示当前内容外接矩形（px），作为推荐分辨率基准；
 *   · 精度：屏幕 1× / 高清 2× / 超清 4× / 自定义（GIF 上限 2×，无 4×），
 *     以内容 bbox × 倍率给出推荐分辨率（单边超出格式上限自动降回）；
 *   · 分辨率（可输入）：W × H 直接编辑，默认锁定内容比例；
 *   · 两条出口：整幅图导出 / 框选范围导出（画布等比例裁剪框精确框选）。
 *
 * 实际渲染由 FlowchartEditor 按 type 分发到离屏 scene-export / gif-export，
 * 本组件只做参数收集，不持有 zr。
 */
import React, { useState, useCallback, useEffect } from 'react';
import { recommendOutput, type SceneBounds } from '../render/canvas/scene-export';

export type ImageExportType = 'png' | 'svg' | 'gif';

interface ExportModalProps {
  open: boolean;
  type: ImageExportType;
  docTitle?: string;
  /** 当前页内容外接矩形（px，逻辑坐标）；空画布为 null */
  bounds: SceneBounds | null;
  /** 统一出口：kind=crop 进入画布框选；kind=full 直接整幅导出 */
  onPick: (kind: 'crop' | 'full', w: number, h: number) => void;
  onClose: () => void;
}

interface Tier {
  key: string;
  label: string;
  factor: number | null;
}

/** PNG / SVG：四档精度 */
const TIERS_FULL: Tier[] = [
  { key: 'screen', label: '屏幕 (1×)', factor: 1 },
  { key: 'hd', label: '高清 (2×)', factor: 2 },
  { key: 'uhd', label: '超清 (4×)', factor: 4 },
  { key: 'custom', label: '自定义', factor: null },
];

/** GIF：动画编码体积/耗时敏感，上限 2×（无 4× 档） */
const TIERS_GIF: Tier[] = [
  { key: 'screen', label: '屏幕 (1×)', factor: 1 },
  { key: 'hd', label: '高清 (2× 上限)', factor: 2 },
  { key: 'custom', label: '自定义', factor: null },
];

interface FormatInfo {
  ext: string;
  title: string;
  note: string;
  maxDim: number;
  tiers: Tier[];
}

const FORMATS: Record<ImageExportType, FormatInfo> = {
  png: {
    ext: 'PNG',
    title: '导出 PNG',
    note: '位图 · 适合分享与插入文档',
    maxDim: 8192,
    tiers: TIERS_FULL,
  },
  svg: {
    ext: 'SVG',
    title: '导出 SVG',
    note: '矢量 · 任意放大不失真',
    maxDim: 8192,
    tiers: TIERS_FULL,
  },
  gif: {
    ext: 'GIF',
    title: '导出 GIF',
    note: '动画 · 虚线流动 1.6s 无缝循环（上限 2×）',
    maxDim: 3840,
    tiers: TIERS_GIF,
  },
};

const digits = (s: string) => s.replace(/\D/g, '');

export function ExportModal({ open, type, docTitle = 'diagram', bounds, onPick, onClose }: ExportModalProps) {
  const cfg = FORMATS[type];

  const [tier, setTier] = useState<Tier>(() => cfg.tiers[Math.min(1, cfg.tiers.length - 1)]);
  const [outW, setOutW] = useState('0');
  const [outH, setOutH] = useState('0');
  const [ratioLocked, setRatioLocked] = useState(true);

  /** 推荐基准：内容 bbox 宽高比（无内容回退 16:9） */
  const baseRatio = bounds && bounds.w > 0 && bounds.h > 0 ? bounds.w / bounds.h : 16 / 9;

  // 切格式时保证档位合法（GIF 无 4× 档：从 PNG 切过来时回退到 2× 上限档）
  useEffect(() => {
    if (!cfg.tiers.some(t => t.key === tier.key)) {
      setTier(cfg.tiers[Math.min(1, cfg.tiers.length - 1)]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  // 打开 / 切格式 / 切精度 / 内容变化时按当前档位刷新推荐分辨率
  useEffect(() => {
    if (!open || !bounds) return;
    const f = tier.factor;
    if (f != null) {
      const r = recommendOutput(bounds, f, cfg.maxDim);
      setOutW(String(r.w));
      setOutH(String(r.h));
    } else if (outW === '0') {
      // 自定义档：从未有值时给 bbox 原始尺寸
      setOutW(String(Math.max(1, Math.round(bounds.w))));
      setOutH(String(Math.max(1, Math.round(bounds.h))));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, type, bounds, tier.key]);

  const pickTier = (t: Tier) => {
    setTier(t);
    if (t.factor != null && bounds) {
      const r = recommendOutput(bounds, t.factor, cfg.maxDim);
      setOutW(String(r.w));
      setOutH(String(r.h));
    } else if (t.key === 'custom' && bounds) {
      setOutW(String(Math.max(1, Math.round(bounds.w))));
      setOutH(String(Math.max(1, Math.round(bounds.h))));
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
  const ready = bounds != null && numW > 0 && numH > 0;

  const handleKey = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Enter' && ready) onPick('crop', numW, numH);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready, numW, numH, onClose, onPick],
  );

  useEffect(() => {
    if (!open) return;
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, handleKey]);

  if (!open) return null;

  const capNote =
    bounds && (numW >= cfg.maxDim || numH >= cfg.maxDim)
      ? `（已达单边上限 ${cfg.maxDim}px）`
      : '';

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div style={modalStyle} onClick={e => e.stopPropagation()}>
        <h3 style={titleStyle}>{cfg.title}</h3>
        <p style={noteStyle}>
          {cfg.note} · 以内容为基准推荐分辨率，可输入修改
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
            {cfg.tiers.map(t => (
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

        <div style={btnRowStyle}>
          <button style={ghostBtnStyle} disabled={!ready} onClick={() => onPick('full', numW, numH)}>
            整幅图导出
          </button>
          <button style={primaryBtnStyle} disabled={!ready} onClick={() => onPick('crop', numW, numH)}>
            框选范围导出
          </button>
          <button style={cancelBtnStyle} onClick={onClose}>取消</button>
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
  background: 'var(--lsd-bg, #f5f5f5)',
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
  background: 'var(--lsd-bg, #f5f5f5)',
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
