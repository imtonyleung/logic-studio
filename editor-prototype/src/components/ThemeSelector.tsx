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
}

const MODE_LABEL: Record<string, string> = {
  dark: '深色',
  light: '浅色',
};

export function ThemeSelector({ onThemeChange }: Props) {
  const [active, setActive] = React.useState<ThemeMode>(getThemeMode);
  const lastKnownModeRef = useRef<ThemeMode>(active);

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
    <div style={styles.container}>
      <span style={styles.label}>主题</span>
      <div style={styles.grid}>
        {THEME_MODES.map((mode) => {
          const isActive = mode === active;
          return (
            <div
              key={mode}
              style={{
                ...styles.swatch,
                ...(isActive ? styles.swatchActive : {}),
              }}
              onClick={() => handleSelect(mode)}
              title={MODE_LABEL[mode]}
            >
              <div
                style={{
                  ...styles.swatchInner,
                  background: mode === 'dark' ? '#0B1220' : '#F2F4F7',
                  border:
                    mode === 'dark'
                      ? '1px solid #8493A6'
                      : '1px solid #5C6B7E',
                }}
              />
              <span style={{ color: 'var(--lsd-text-muted)', fontSize: 10 }}>
                {MODE_LABEL[mode]}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    padding: '8px 12px',
    borderBottom: '1px solid var(--lsd-border)',
  },
  label: {
    display: 'block',
    color: 'var(--lsd-text-muted)',
    fontSize: 11,
    fontWeight: 600,
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  grid: {
    display: 'flex',
    gap: 8,
  },
  swatch: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 4,
    cursor: 'pointer',
    padding: '4px 8px',
    borderRadius: 'var(--lsd-radius-sm)',
    border: '1px solid transparent',
    transition: 'all 0.2s',
  },
  swatchActive: {
    borderColor: 'var(--lsd-accent)',
    background: 'var(--lsd-panel)',
  },
  swatchInner: {
    width: 24,
    height: 24,
    borderRadius: '50%',
    boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
  },
};
