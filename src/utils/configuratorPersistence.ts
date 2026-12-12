import { DEFAULT_CONFIG, type OverlayConfig } from '../types/chat';
import { KIKU_TEXT_PRESETS } from './kikuPreset';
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
  if (!isRecord(input)) return null;
  const theme = input.theme;
  if (theme === 'kiku' || !isConfigEnumValue('theme', theme)) return null;
  return normalizeOverlayConfig(input);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function readSavedConfiguratorState(storage?: Pick<Storage, 'getItem'>): ConfiguratorThemeTransition {
  return readConfiguratorStartup(storage).state;
}

interface WorkspaceStart {
  state: ConfiguratorThemeTransition;
  storedValue: string | null;
  imported?: true;
  malformed?: true; // Retain the exact source for manual recovery, not just normalized defaults.
}
export function readConfiguratorStartup(storage?: Pick<Storage, 'getItem'>, imported?: OverlayConfig): WorkspaceStart {
  // An unreadable workspace is not permission to overwrite a nonempty one.
  let storedValue: string | null = null;
  try { storedValue = storage?.getItem(STORAGE_KEY) ?? null; } catch {}
  if (imported) return { state: { config: imported, savedBeforeKiku: null }, storedValue, imported: true };
  try {
    const parsed: unknown = storedValue ? JSON.parse(storedValue) : {};
    const envelope = isRecord(parsed) && 'config' in parsed ? parsed : null;
    const input = envelope ? envelope.config : parsed;
    if (isRecord(input)) {
      const config = normalizeOverlayConfig(input, input.theme === 'kiku'
        ? { ...DEFAULT_CONFIG, ...KIKU_TEXT_PRESETS.readable } : DEFAULT_CONFIG);
      const savedBeforeKiku = config.theme === 'kiku' ? normalizeSnapshot(envelope?.savedBeforeKiku) : null;
      return { state: { config, savedBeforeKiku }, storedValue };
    }
  } catch {}
  return { state: { config: DEFAULT_CONFIG, savedBeforeKiku: null }, storedValue, malformed: storedValue ? true : undefined };
}

type WorkspaceStorage = Pick<Storage, 'setItem'> & Partial<Pick<Storage, 'getItem'>>;
type WriteResult = { kind: 'saved'; raw: string } | { kind: 'conflict'; raw: string | null } | { kind: 'error' };

function writeWorkspace(storage: WorkspaceStorage | undefined, state: ConfiguratorThemeTransition, expected?: string | null): WriteResult {
  try {
    if (!storage) return { kind: 'error' };
    const config = normalizeOverlayConfig(state.config);
    const raw = JSON.stringify({ config, savedBeforeKiku: config.theme === 'kiku' ? normalizeSnapshot(state.savedBeforeKiku) : null });
    const current = expected === undefined ? undefined : storage.getItem?.(STORAGE_KEY);
    if (current !== expected && current !== raw) return { kind: 'conflict', raw: current ?? null };
    if (current !== raw) storage.setItem(STORAGE_KEY, raw);
    return { kind: 'saved', raw };
  } catch { return { kind: 'error' }; }
}

export function saveOverlayConfig(
  storage: WorkspaceStorage | undefined, config: OverlayConfig,
  savedBeforeKiku: OverlayConfig | null = null, expectedStoredValue?: string | null,
): boolean {
  return writeWorkspace(storage, { config, savedBeforeKiku }, expectedStoredValue).kind === 'saved';
}

type RecoveryStatus = 'damaged' | 'damaged-changed' | 'damaged-error';
export type WorkspaceSaveStatus = 'saved' | 'conflict' | 'changed-again' | 'error' | RecoveryStatus;
/** Preserve the entire observed envelope, including Kiku's return snapshot. This is not a cross-tab transaction. */
export function createWorkspaceSaver(startup: WorkspaceStart) {
  let recovery: RecoveryStatus | undefined = startup.malformed ? 'damaged' : undefined;
  let expected = startup.storedValue;
  let offered: string | null | undefined;
  return (storage: WorkspaceStorage | undefined, state: ConfiguratorThemeTransition, replace = false): WorkspaceSaveStatus => {
    if (recovery && !replace) return recovery; // A default or edited draft does not own the damaged source.
    const dirty = startup.imported || state !== startup.state;
    const compare = replace && offered !== undefined ? offered : expected;
    const result = writeWorkspace(storage, state, compare);
    if (result.kind === 'saved') {
      recovery = undefined;
      expected = result.raw;
      offered = undefined;
    } else if (result.kind === 'conflict') {
      if (!dirty && !recovery) return 'saved'; // An idle editor does not claim the other tab's version.
      if (replace || offered === undefined) offered = result.raw;
      if (replace) return recovery ? (recovery = 'damaged-changed') : 'changed-again';
    } else if (recovery) return (recovery = 'damaged-error');
    return result.kind;
  };
}

export async function tryCopyText(text: string, host: { readonly clipboard?: Pick<Clipboard, 'writeText'> }): Promise<boolean> {
  try {
    const clipboard = host.clipboard;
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
