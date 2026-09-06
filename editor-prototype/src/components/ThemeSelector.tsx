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
    <div style={styles.row}>
      {THEME_MODES.map((mode) => {
        const isActive = mode === active;
        return (
          <button
            key={mode}
            onClick={() => handleSelect(mode)}
            title={mode === 'dark' ? '深色模式' : '浅色模式'}
            style={{
              ...styles.btn,
              ...(isActive ? styles.btnActive : {}),
            }}
          >
            <div
              style={{
                width: 12,
                height: 12,
                borderRadius: '50%',
                background: mode === 'dark' ? '#0B1220' : '#F2F4F7',
                border: mode === 'dark' ? '1px solid #8493A6' : '1px solid #5C6B7E',
                flexShrink: 0,
              }}
            />
            <span style={styles.label}>{mode === 'dark' ? '深色' : '浅色'}</span>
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
