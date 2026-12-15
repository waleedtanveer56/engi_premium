export type ThemeMode = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'engi_theme_v1';
export const DEFAULT_THEME_MODE: ThemeMode = 'light';

export function normalizeThemeMode(value: unknown): ThemeMode {
  return value === 'dark' ? 'dark' : 'light';
}

export function getStoredThemeMode(): ThemeMode {
  if (typeof window === 'undefined') return DEFAULT_THEME_MODE;
  try {
    return normalizeThemeMode(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return DEFAULT_THEME_MODE;
  }
}

export function saveThemeMode(theme: ThemeMode): ThemeMode {
  const normalized = normalizeThemeMode(theme);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }
  return normalized;
}

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const normalized = normalizeThemeMode(theme);
  const root = document.documentElement;
  root.dataset.theme = normalized;
  root.classList.toggle('dark', normalized === 'dark');
  root.classList.toggle('light', normalized === 'light');
  root.style.colorScheme = normalized;

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', normalized === 'light' ? '#F6F2E9' : '#090A0D');
  }
}
