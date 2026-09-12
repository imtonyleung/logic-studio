/**
 * ThemeSelector · 主题选择器
 *
 * 在深色/浅色两套预设主题间切换（data-theme 属性机制）。
 * 自动监听 DOM data-theme 变化，确保 UI 状态与实际主题同步。
 */
import React, { useEffect, useRef } from 'react';
import { THEME_MODES, getThemeMode, toggleTheme, type ThemeMode } from '../utils/theme';

interface Props {
  onThemeChange?: (mode: ThemeMode) => void;
  themeMode?: ThemeMode;
}

const THEME_CONFIG: Record<ThemeMode, { label: string; dotBg: string; dotBorder: string; title: string }> = {
  dark: {
    label: '玄墨',
    dotBg: '#121316',
    dotBorder: '#3C3F47',
    title: '古法正玄墨模式（温润纯正）',
  },
  silk: {
    label: '绢纸',
    dotBg: '#F4EFE6',
    dotBorder: '#CFC6A9',
    title: '古卷绢纸护眼模式（微黄暖帛）',
  },
  bamboo: {
    label: '竹青',
    dotBg: '#EDF3EE',
    dotBorder: '#B5C7BA',
    title: '淡竹青豆沙护眼模式（清润舒缓）',
  },
  light: {
    label: '米白',
    dotBg: '#F7F5F0',
    dotBorder: '#C8C2B7',
    title: '现代米灰暖白模式',
  },
};

export function ThemeSelector({ onThemeChange, themeMode }: Props) {
  const [active, setActive] = React.useState<ThemeMode>(themeMode ?? getThemeMode);
  const lastKnownModeRef = useRef<ThemeMode>(active);

  useEffect(() => {
    if (themeMode && themeMode !== active) {
      setActive(themeMode);
      lastKnownModeRef.current = themeMode;
    }
  }, [themeMode, active]);

  // 监听 DOM data-theme 变化，确保 UI 与实际主题同步
  useEffect(() => {
    const html = document.documentElement;
    const observer = new MutationObserver(() => {
      const current = html.getAttribute('data-theme') as ThemeMode | null;
      if (current && current !== lastKnownModeRef.current) {
        lastKnownModeRef.current = current;
        setActive(current);
      }
    });
    observer.observe(html, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  const handleSelect = (mode: ThemeMode) => {
    toggleTheme(mode);
    lastKnownModeRef.current = mode;
    setActive(mode);
    onThemeChange?.(mode);
  };

  return (
    <div style={styles.row}>
      {THEME_MODES.map((mode) => {
        const isActive = mode === active;
        const cfg = THEME_CONFIG[mode] || { label: mode, dotBg: '#fff', dotBorder: '#ccc', title: mode };
        return (
          <button
            key={mode}
            onClick={() => handleSelect(mode)}
            title={cfg.title}
            style={{
              ...styles.btn,
              ...(isActive ? styles.btnActive : {}),
            }}
          >
            <div
              style={{
                width: 11,
                height: 11,
                borderRadius: '50%',
                background: cfg.dotBg,
                border: `1px solid ${cfg.dotBorder}`,
                flexShrink: 0,
              }}
            />
            <span style={styles.label}>{cfg.label}</span>
          </button>
        );
      })}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  row: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 2,
  },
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
};
