import { DEFAULT_CONFIG, type OverlayConfig } from '../types/chat';
import { isConfigEnumValue, normalizeOverlayConfig } from './normalizeOverlayConfig';
import type { ConfiguratorThemeTransition } from './configuratorModel';

const STORAGE_KEY = 'twitch-chat-overlay.config.v3';

export function getBrowserStorage(host: { readonly localStorage?: Storage }): Storage | undefined {
  try { return host.localStorage; } catch { return undefined; }
}

export function readSavedOverlayConfig(storage?: Pick<Storage, 'getItem'>): OverlayConfig {
  return readSavedConfiguratorState(storage).config;
}

function normalizeSnapshot(input: unknown): OverlayConfig | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const theme = (input as Record<string, unknown>).theme;
  if (theme === 'kiku' || !isConfigEnumValue('theme', theme)) return null;
  return normalizeOverlayConfig(input);
}

export function readSavedConfiguratorState(storage?: Pick<Storage, 'getItem'>): ConfiguratorThemeTransition {
  try {
    const saved = storage?.getItem(STORAGE_KEY);
    const parsed: unknown = saved ? JSON.parse(saved) : null;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && Object.prototype.hasOwnProperty.call(parsed, 'config')) {
      const envelope = parsed as Record<string, unknown>;
      const config = normalizeOverlayConfig(envelope.config);
      return { config, savedBeforeKiku: config.theme === 'kiku' ? normalizeSnapshot(envelope.savedBeforeKiku) : null };
    }
    return { config: normalizeOverlayConfig(parsed), savedBeforeKiku: null };
  } catch { return { config: DEFAULT_CONFIG, savedBeforeKiku: null }; }
}

/** A failed save leaves the in-memory configuration available for export. */
export function saveOverlayConfig(storage: Pick<Storage, 'setItem'> | undefined, config: OverlayConfig, savedBeforeKiku: OverlayConfig | null = null): boolean {
  try {
    if (!storage) return false;
    const normalized = normalizeOverlayConfig(config);
    storage.setItem(STORAGE_KEY, JSON.stringify({
      config: normalized,
      savedBeforeKiku: normalized.theme === 'kiku' ? normalizeSnapshot(savedBeforeKiku) : null,
    }));
    return true;
  } catch { return false; }
}

/** Let the caller offer manual copying when Clipboard API is unavailable or denied. */
export async function tryCopyText(text: string, clipboard?: Pick<Clipboard, 'writeText'>): Promise<boolean> {
  try {
    if (!clipboard) return false;
    await clipboard.writeText(text);
    return true;
  } catch { return false; }
}

/** Flush before reload/backgrounding; disposing an effect never writes its stale workspace. */
export function startConfiguratorAutosave(
  save: () => void,
  page: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>,
  visibility: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> & { readonly visibilityState: DocumentVisibilityState },
): () => void {
  const timer = setTimeout(save, 300);
  const flush = () => { clearTimeout(timer); save(); };
  const onVisibilityChange = () => { if (visibility.visibilityState === 'hidden') flush(); };
  page.addEventListener('pagehide', flush);
  visibility.addEventListener('visibilitychange', onVisibilityChange);
  return () => {
    clearTimeout(timer);
    page.removeEventListener('pagehide', flush);
    visibility.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
