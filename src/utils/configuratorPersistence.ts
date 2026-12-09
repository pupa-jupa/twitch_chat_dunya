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
  return readConfiguratorStartup(storage).state;
}

export function readConfiguratorStartup(storage?: Pick<Storage, 'getItem'>): {
  state: ConfiguratorThemeTransition;
  storedValue: string | null;
} {
  // An unreadable workspace is not permission to overwrite a nonempty one.
  let storedValue: string | null = null;
  try {
    storedValue = storage?.getItem(STORAGE_KEY) ?? null;
    const parsed: unknown = storedValue ? JSON.parse(storedValue) : null;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && Object.prototype.hasOwnProperty.call(parsed, 'config')) {
      const envelope = parsed as Record<string, unknown>;
      const config = normalizeOverlayConfig(envelope.config);
      const savedBeforeKiku = config.theme === 'kiku' ? normalizeSnapshot(envelope.savedBeforeKiku) : null;
      return { state: { config, savedBeforeKiku }, storedValue };
    }
    return { state: { config: normalizeOverlayConfig(parsed), savedBeforeKiku: null }, storedValue };
  } catch { return { state: { config: DEFAULT_CONFIG, savedBeforeKiku: null }, storedValue }; }
}

export function saveOverlayConfig(
  storage: (Pick<Storage, 'setItem'> & Partial<Pick<Storage, 'getItem'>>) | undefined,
  config: OverlayConfig,
  savedBeforeKiku: OverlayConfig | null = null,
  expectedStoredValue?: string | null,
): boolean {
  try {
    if (!storage) return false;
    const normalized = normalizeOverlayConfig(config);
    const value = JSON.stringify({
      config: normalized,
      savedBeforeKiku: normalized.theme === 'kiku' ? normalizeSnapshot(savedBeforeKiku) : null,
    });
    if (expectedStoredValue !== undefined && storage.getItem?.(STORAGE_KEY) !== expectedStoredValue) return true;
    if (value !== expectedStoredValue) storage.setItem(STORAGE_KEY, value);
    return true;
  } catch { return false; }
}

export async function tryCopyText(text: string, clipboard?: Pick<Clipboard, 'writeText'>): Promise<boolean> {
  try {
    if (!clipboard) return false;
    await clipboard.writeText(text);
    return true;
  } catch { return false; }
}

export function startConfiguratorAutosave(
  save: (state: ConfiguratorThemeTransition) => boolean,
  page: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>,
  visibility: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> & { readonly visibilityState: DocumentVisibilityState },
  current?: () => ConfiguratorThemeTransition,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let scheduled: ConfiguratorThemeTransition | undefined, saved: ConfiguratorThemeTransition | undefined;
  const flush = () => {
    clearTimeout(timer);
    timer = undefined;
    const latest = current?.() ?? scheduled;
    if (latest && latest !== saved && save(latest)) saved = latest;
  };
  const onVisibilityChange = () => { if (visibility.visibilityState === 'hidden') flush(); };
  page.addEventListener('pagehide', flush);
  visibility.addEventListener('visibilitychange', onVisibilityChange);
  return {
    schedule(state: ConfiguratorThemeTransition) {
      scheduled = state;
      clearTimeout(timer);
      if (state !== saved) timer = setTimeout(flush, 300);
    },
    dispose() {
      clearTimeout(timer);
      scheduled = saved = undefined;
      page.removeEventListener('pagehide', flush);
      visibility.removeEventListener('visibilitychange', onVisibilityChange);
    },
  };
}
