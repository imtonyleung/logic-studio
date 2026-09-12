/**
 * Theme System · 主题系统
 *
 * 主题机制：通过 <html data-theme="dark|light"> 属性切换，
 * 具体 token 定义在 index.css 的 :root / [data-theme="light"] 中。
 * 影响编辑器 UI chrome（菜单、工具栏、面板、标尺、画布底色），
 * 不影响用户绘制内容的颜色。
 */

export type ThemeMode = 'dark' | 'silk' | 'bamboo' | 'light';

const STORAGE_KEY = 'lsd-theme-mode';
/** 旧版存储 key（对象格式），用于平滑迁移 */
const LEGACY_STORAGE_KEY = 'lsd-theme';

/** 预设主题模式 */
export const THEME_MODES: ThemeMode[] = ['dark', 'silk', 'bamboo', 'light'];

/** 获取当前主题模式（从 localStorage，兼容旧对象格式） */
export function getThemeMode(): ThemeMode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'dark' || stored === 'silk' || stored === 'bamboo' || stored === 'light') return stored;

    // 兼容旧版对象格式 { name: 'light'|'dark', ... }
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy);
      if (parsed && (parsed.name === 'dark' || parsed.name === 'light' || parsed.name === 'silk' || parsed.name === 'bamboo')) {
        return parsed.name;
      }
    }
  } catch {
    // ignore
  }
  return 'dark'; // 默认深色
}

/** 保存主题模式到 localStorage */
export function saveThemeMode(mode: ThemeMode): void {
  localStorage.setItem(STORAGE_KEY, mode);
}

/** 应用主题：切换 html 的 data-theme 属性 */
export function applyTheme(mode: ThemeMode): void {
  document.documentElement.setAttribute('data-theme', mode);
}

/** 初始化主题：读取存储并应用到页面（首次渲染前调用） */
export function initTheme(): ThemeMode {
  const mode = getThemeMode();
  applyTheme(mode);
  return mode;
}

/** 切换主题并持久化 */
export function toggleTheme(mode: ThemeMode): void {
  saveThemeMode(mode);
  applyTheme(mode);
}

/** 读取当前生效的 CSS 变量实际值（用于 canvas 等无法直接使用 var() 的场景） */
export function getCssVar(name: string, fallback = ''): string {
  if (typeof document === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}
