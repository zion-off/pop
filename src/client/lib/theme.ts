import { useCallback, useSyncExternalStore } from 'react';
import { z } from 'zod';

export const COLOR_MODES = ['system', 'light', 'dark'] as const;
export const colorModeSchema = z.enum(COLOR_MODES);
export type ColorMode = z.infer<typeof colorModeSchema>;

type ResolvedMode = 'light' | 'dark';

const STORAGE_KEY = 'pop-color-mode';
const DARK_QUERY = '(prefers-color-scheme: dark)';
const THEME_COLORS: Record<ResolvedMode, string> = {
  light: '#ffffff',
  dark: '#000000',
};

const listeners = new Set<() => void>();

function readStoredMode(): ColorMode {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = colorModeSchema.safeParse(raw);
    return parsed.success ? parsed.data : 'system';
  } catch {
    return 'system';
  }
}

function resolveMode(mode: ColorMode): ResolvedMode {
  if (mode !== 'system') return mode;
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

function applyResolvedMode(resolved: ResolvedMode): void {
  const root = document.documentElement;
  root.dataset.mode = resolved;
  // The glass kit follows data-theme and the dark class, not data-mode.
  root.dataset.theme = resolved;
  root.classList.toggle('dark', resolved === 'dark');
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
  if (meta !== null) {
    meta.content = THEME_COLORS[resolved];
  }
}

let currentMode: ColorMode = 'system';

export function initColorMode(): void {
  currentMode = readStoredMode();
  applyResolvedMode(resolveMode(currentMode));

  const media = window.matchMedia(DARK_QUERY);
  media.addEventListener('change', () => {
    if (currentMode === 'system') {
      applyResolvedMode(resolveMode('system'));
      listeners.forEach((listener) => listener());
    }
  });
}

function setStoredMode(next: ColorMode): void {
  currentMode = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Ignore storage quota or private-browsing failures.
  }
  applyResolvedMode(resolveMode(next));
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): ColorMode {
  return currentMode;
}

export function useColorMode(): { mode: ColorMode; setMode: (next: ColorMode) => void } {
  const mode = useSyncExternalStore(subscribe, getSnapshot);
  const setMode = useCallback((next: ColorMode) => setStoredMode(next), []);
  return { mode, setMode };
}
