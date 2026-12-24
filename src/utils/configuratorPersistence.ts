import type { OverlayConfig } from '../types/chat';
import { normalizeOverlayConfig } from './normalizeOverlayConfig';
import {
  acceptsEditorFields, configuratorConfigReducer, createEditorState, designFromInput,
  designOf, hasValidDesignFields, initialConfig, type EditorState,
} from './configuratorModel';

const STORAGE_KEY = 'twitch-chat-overlay.config.v4';
const PREVIOUS_KEY = 'twitch-chat-overlay.config.v3';

export function getBrowserStorage(host: { readonly localStorage?: Storage }): Storage | undefined {
  try { return host.localStorage; } catch { return undefined; }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function readSavedOverlayConfig(storage?: Pick<Storage, 'getItem'>): OverlayConfig {
  return readSavedConfiguratorState(storage).config;
}

export function readSavedConfiguratorState(storage?: Pick<Storage, 'getItem'>): EditorState {
  return readConfiguratorStartup(storage).state;
}

function restoreWorkspace(source: unknown, previous: boolean): EditorState | null {
  if (!isRecord(source)) return null;
  const input = previous && !('config' in source) ? source : source.config;
  if (!isRecord(input)) return null;
  const kind = designFromInput(input);
  if (!previous && (!kind || !hasValidDesignFields(input))) return null;
  const fresh = createEditorState(kind === 'kiku' ? 'kiku' : 'cats');
  const config = kind === 'legacy'
    ? { ...fresh.config, channel: normalizeOverlayConfig(input).channel }
    : configuratorConfigReducer(fresh, { type: 'import', input }).config;
  const alternate = designOf(fresh.other);
  const stored = previous ? source.savedBeforeKiku : source.other;
  const hasOther = isRecord(stored) && designFromInput(stored) === alternate;
  if (!previous && (!hasOther || !hasValidDesignFields(stored))) return null;
  const other = hasOther
    ? configuratorConfigReducer({ config: fresh.other, other: config }, { type: 'import', input: stored }).config
    : fresh.other;
  return { config, other: { ...other, channel: config.channel } };
}

interface WorkspaceStart {
  state: EditorState;
  storedValue: string | null;
  imported?: true;
  skippedImport?: true;
  malformed?: true;
}

export function readConfiguratorStartup(storage?: Pick<Storage, 'getItem'>, imported?: Record<string, unknown>): WorkspaceStart {
  let storedValue: string | null = null;
  let saved: EditorState | null = null;
  try {
    const current = storage?.getItem(STORAGE_KEY) ?? null;
    storedValue = current ?? storage?.getItem(PREVIOUS_KEY) ?? null;
    if (storedValue !== null) saved = restoreWorkspace(JSON.parse(storedValue), current === null);
  } catch {}
  const start: WorkspaceStart = { state: saved ?? createEditorState(), storedValue };
  if (storedValue !== null && !saved) start.malformed = true;
  if (imported) {
    const input = designFromInput(imported) === 'legacy' ? { channel: imported.channel } : imported;
    if (!acceptsEditorFields(input)) return { ...start, skippedImport: true };
    start.state = configuratorConfigReducer(start.state, { type: 'import', input });
    start.imported = true;
  }
  return start;
}

type WorkspaceStorage = Pick<Storage, 'setItem'> & Partial<Pick<Storage, 'getItem'>>;
type WriteResult = { kind: 'saved'; raw: string } | { kind: 'conflict'; raw: string | null } | { kind: 'error' };

function writeWorkspace(storage: WorkspaceStorage | undefined, state: EditorState, expected?: string | null): WriteResult {
  try {
    if (!storage) return { kind: 'error' };
    const config = normalizeOverlayConfig(state.config);
    const raw = JSON.stringify({ config, other: normalizeOverlayConfig({ ...state.other, channel: config.channel }) });
    const current = expected === undefined ? undefined
      : storage.getItem?.(STORAGE_KEY) ?? storage.getItem?.(PREVIOUS_KEY) ?? null;
    if (current !== expected && current !== raw) return { kind: 'conflict', raw: current ?? null };
    if (current !== raw) storage.setItem(STORAGE_KEY, raw);
    return { kind: 'saved', raw };
  } catch { return { kind: 'error' }; }
}

export function saveOverlayConfig(
  storage: WorkspaceStorage | undefined, config: OverlayConfig,
  other = initialConfig(designOf(config) === 'kiku' ? 'cats' : 'kiku'), expectedStoredValue?: string | null,
): boolean {
  return writeWorkspace(storage, { config, other }, expectedStoredValue).kind === 'saved';
}

type RecoveryStatus = 'damaged' | 'damaged-changed' | 'damaged-error';
export type WorkspaceSaveStatus = 'saved' | 'conflict' | 'changed-again' | 'error' | RecoveryStatus;
export function createWorkspaceSaver(startup: WorkspaceStart) {
  let recovery: RecoveryStatus | undefined = startup.malformed ? 'damaged' : undefined;
  let expected = startup.storedValue;
  let offered: string | null | undefined;
  return (storage: WorkspaceStorage | undefined, state: EditorState, replace = false): WorkspaceSaveStatus => {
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
  save: (state: EditorState) => boolean,
  page: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>,
  visibility: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> & { readonly visibilityState: DocumentVisibilityState },
  current?: () => EditorState,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let scheduled: EditorState | undefined, saved: EditorState | undefined;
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
    schedule(state: EditorState) {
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
