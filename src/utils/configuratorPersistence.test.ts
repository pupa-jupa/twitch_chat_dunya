import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG } from '../types/chat';
import * as persistence from './configuratorPersistence';
import { configuratorConfigReducer, type ConfiguratorThemeTransition } from './configuratorModel';

afterEach(() => vi.useRealTimers());

describe('configurator clipboard and storage boundaries', () => {
  it('fills missing Kiku text fields without replacing explicitly saved original or custom values', () => {
    const config = { theme: 'kiku', textColor: '#ffffff', kikuNameplateWidth: 78, timestampOpacity: 72 };
    const read = (data: unknown) => persistence.readSavedOverlayConfig({ getItem: () => JSON.stringify(data) });
    for (const saved of [config, { config }]) {
      expect(read(saved)).toMatchObject({ ...config, usernameFontSize: 10.5, mentionColor: '#72316A' });
    }
    expect(read({ theme: 'dark' }).mentionColor).toBe(DEFAULT_CONFIG.mentionColor);
  });

  it.each(['pagehide', 'hidden'] as const)('flushes the current workspace on %s before the debounce finishes', event => {
    vi.useFakeTimers();
    const config = { ...DEFAULT_CONFIG, channel: 'latest_edit', theme: 'kiku' as const };
    const snapshot = { ...DEFAULT_CONFIG, visualAssetPack: 'auroraLoft' as const, bubbleSkinCustomUrl: 'saved-bubble.png' };
    let stored = '';
    const storage = { getItem: () => stored, setItem: (_key: string, value: string) => { stored = value; } };
    const page = new EventTarget();
    const visibility = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState });
    const autosave = persistence.startConfiguratorAutosave(
      ({ config, savedBeforeKiku }) => persistence.saveOverlayConfig(storage, config, savedBeforeKiku), page, visibility,
    );
    autosave.schedule({ config, savedBeforeKiku: snapshot });
    expect(stored).toBe('');
    if (event === 'pagehide') page.dispatchEvent(new Event('pagehide'));
    else { visibility.visibilityState = 'hidden'; visibility.dispatchEvent(new Event('visibilitychange')); }

    const reloaded = persistence.readSavedConfiguratorState(storage);
    expect(reloaded.config.channel).toBe('latest_edit');
    expect(reloaded.savedBeforeKiku).toMatchObject({ visualAssetPack: 'auroraLoft', bubbleSkinCustomUrl: 'saved-bubble.png' });
    autosave.dispose();
  });

  it('cancels pending autosave and removes its lifecycle listeners without writing on cleanup', () => {
    vi.useFakeTimers();
    const page = new EventTarget();
    const visibility = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState });
    let stored = '';
    const autosave = persistence.startConfiguratorAutosave(() => { stored = 'saved'; return true; }, page, visibility);
    autosave.schedule({ config: DEFAULT_CONFIG, savedBeforeKiku: null });
    autosave.dispose();
    page.dispatchEvent(new Event('pagehide'));
    visibility.visibilityState = 'hidden';
    visibility.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(1000);
    expect(stored).toBe('');
  });

  it('saves only the latest edit and skips duplicate lifecycle flushes after success', () => {
    vi.useFakeTimers();
    const page = new EventTarget();
    const visibility = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState });
    const save = vi.fn(() => true);
    const autosave = persistence.startConfiguratorAutosave(save, page, visibility);
    autosave.schedule({ config: DEFAULT_CONFIG, savedBeforeKiku: null });
    vi.advanceTimersByTime(250);
    const latest = { config: { ...DEFAULT_CONFIG, channel: 'latest' }, savedBeforeKiku: null };
    autosave.schedule(latest);
    vi.advanceTimersByTime(250);
    expect(save).not.toHaveBeenCalled();
    vi.advanceTimersByTime(50);
    visibility.visibilityState = 'hidden';
    visibility.dispatchEvent(new Event('visibilitychange'));
    page.dispatchEvent(new Event('pagehide'));
    expect(save).toHaveBeenCalledExactlyOnceWith(latest);
    autosave.dispose();
  });

  it('does not overwrite another tab when a frame publishes an edit already saved on hide', () => {
    vi.useFakeTimers();
    const page = new EventTarget(), visibility = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState });
    let current: ConfiguratorThemeTransition = { config: DEFAULT_CONFIG, savedBeforeKiku: null };
    let stored = '';
    const put = vi.fn((s: ConfiguratorThemeTransition) => { stored = s.config.channel; return true; });
    const autosave = persistence.startConfiguratorAutosave(put, page, visibility, () => current);
    autosave.schedule(current);
    vi.advanceTimersByTime(300);
    current = { ...current, config: { ...current.config, channel: 'last_local_input' } };
    page.dispatchEvent(new Event('pagehide'));
    expect(stored).toBe('last_local_input');
    stored = 'other_tab';
    autosave.schedule(current);
    vi.advanceTimersByTime(300);
    page.dispatchEvent(new Event('pagehide'));
    expect(stored).toBe('other_tab');
    expect(put).toHaveBeenCalledTimes(2);
    autosave.dispose();
  });

  it('retries on lifecycle events until a pending write succeeds', () => {
    vi.useFakeTimers();
    const page = new EventTarget();
    const visibility = Object.assign(new EventTarget(), { visibilityState: 'hidden' as DocumentVisibilityState });
    const save = vi.fn().mockReturnValueOnce(false).mockReturnValue(true);
    const autosave = persistence.startConfiguratorAutosave(save, page, visibility);
    const state = { config: DEFAULT_CONFIG, savedBeforeKiku: null };
    autosave.schedule(state);
    vi.advanceTimersByTime(300);
    expect(save).toHaveBeenCalledExactlyOnceWith(state);
    visibility.dispatchEvent(new Event('visibilitychange'));
    page.dispatchEvent(new Event('pagehide'));
    expect(save.mock.calls).toEqual([[state], [state]]);
    autosave.dispose();
  });

  it('keeps imported operational fields and the pre-Kiku assets across a reload', () => {
    const before = {
      ...DEFAULT_CONFIG,
      visualAssetPack: 'auroraLoft' as const,
      bubbleSkinPreset: 'custom' as const,
      bubbleSkinCustomUrl: 'saved-bubble.png',
    };
    const entered = configuratorConfigReducer({ config: before, savedBeforeKiku: null }, { type: 'theme', theme: 'kiku' });
    const imported = configuratorConfigReducer(entered, { type: 'import', input: { channel: 'newchannel' } });
    let stored = '';
    const storage = { getItem: () => stored, setItem: (_key: string, value: string) => { stored = value; } };
    expect(persistence.saveOverlayConfig(storage, imported.config, imported.savedBeforeKiku)).toBe(true);
    const reloaded = persistence.readSavedConfiguratorState(storage);
    const exited = configuratorConfigReducer(reloaded, { type: 'theme', theme: 'dark' });

    expect(exited.config).toMatchObject({
      channel: 'newchannel', visualAssetPack: 'auroraLoft', bubbleSkinPreset: 'custom', bubbleSkinCustomUrl: 'saved-bubble.png',
    });
  });

  it('reports unavailable or denied clipboard writes for the manual-copy UI', async () => {
    expect(await persistence.tryCopyText('OBS URL', {})).toBe(false);
    expect(await persistence.tryCopyText('OBS URL', { clipboard: { writeText: async () => { throw new Error('denied'); } } })).toBe(false);
    let copied = '';
    expect(await persistence.tryCopyText('OBS URL', { clipboard: { writeText: async text => { copied = text; } } })).toBe(true);
    expect(copied).toBe('OBS URL');
  });

  it('loads a saved configuration and falls back safely for blocked or malformed storage', () => {
    expect(persistence.readSavedOverlayConfig({ getItem: () => '{"channel":"saved_channel"}' }).channel).toBe('saved_channel');
    expect(persistence.readSavedOverlayConfig({ getItem: () => '{bad' })).toEqual(DEFAULT_CONFIG);
    expect(persistence.readSavedOverlayConfig({ getItem: () => { throw new Error('blocked'); } })).toEqual(DEFAULT_CONFIG);
  });

  it('keeps the current edits when browser storage refuses a write', () => {
    const config = { ...DEFAULT_CONFIG, channel: 'unsaved_channel' };
    expect(persistence.saveOverlayConfig({ setItem: () => { throw new Error('quota exceeded'); } }, config)).toBe(false);
    expect(config.channel).toBe('unsaved_channel');
    let stored = '';
    expect(persistence.saveOverlayConfig({ setItem: (_key, value) => { stored = value; } }, config)).toBe(true);
    expect(JSON.parse(stored).config.channel).toBe('unsaved_channel');
  });

  it('handles a throwing localStorage getter on local file pages', () => {
    const host = { get localStorage(): Storage { throw new Error('SecurityError'); } };
    expect(persistence.getBrowserStorage(host)).toBeUndefined();
  });

  it('restores the pre-Kiku assets after saving, reloading, and leaving Kiku', () => {
    const config = {
      ...DEFAULT_CONFIG,
      visualAssetPack: 'auroraLoft' as const,
      bubbleSkinPreset: 'custom' as const,
      bubbleSkinCustomUrl: 'saved-bubble.png',
    };
    const entered = configuratorConfigReducer({ config, savedBeforeKiku: null }, { type: 'theme', theme: 'kiku' });
    let stored = '';
    const storage = { getItem: () => stored, setItem: (_key: string, value: string) => { stored = value; } };
    persistence.saveOverlayConfig(storage, entered.config, entered.savedBeforeKiku);
    const reloaded = persistence.readSavedConfiguratorState(storage);
    const exited = configuratorConfigReducer(reloaded, { type: 'theme', theme: 'dark' });

    expect(exited.config).toMatchObject({ visualAssetPack: 'auroraLoft', bubbleSkinPreset: 'custom', bubbleSkinCustomUrl: 'saved-bubble.png' });
    expect(exited.savedBeforeKiku).toBeNull();
  });

  it('supports the legacy plain config without inventing a Kiku snapshot', () => {
    const state = persistence.readSavedConfiguratorState({ getItem: () => '{"channel":"legacy"}' });
    expect(state.config.channel).toBe('legacy');
    expect(state.savedBeforeKiku).toBeNull();
  });

  it.each([null, [], 'bad', { theme: 'unknown' }, { theme: 'kiku' }].map(savedBeforeKiku => ({ savedBeforeKiku })))('ignores an invalid pre-Kiku snapshot: $savedBeforeKiku', ({ savedBeforeKiku }) => {
    const storage = { getItem: () => JSON.stringify({ config: { ...DEFAULT_CONFIG, theme: 'kiku' }, savedBeforeKiku }) };
    const state = persistence.readSavedConfiguratorState(storage);
    expect(state.config.theme).toBe('kiku');
    expect(state.savedBeforeKiku).toBeNull();
  });
});

describe('workspace revisions in a stale editing tab', () => {
  it.each(['[]', 'null', '42', '{"config":null,"savedBeforeKiku":{"channel":"kept"}}'])(
    'preserves an unreadable workspace shape until recovery is confirmed (%s)', raw => {
      const storage = { getItem: () => raw, setItem: vi.fn() };
      const start = persistence.readConfiguratorStartup(storage);
      expect(persistence.createWorkspaceSaver(start)(storage, start.state)).toBe('damaged');
      expect(start.storedValue).toBe(raw);
      expect(storage.setItem).not.toHaveBeenCalled();
    },
  );

  it('reports a failed conditional save when another tab has edited the workspace', () => {
    const storage = { getItem: () => 'newer', setItem: vi.fn() };
    expect(persistence.saveOverlayConfig(storage, DEFAULT_CONFIG, null, 'older')).toBe(false);
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  const key = 'twitch-chat-overlay.config.v3';
  function fixture() {
    let raw: string | null = JSON.stringify({ channel: 'first' });
    const storage = { getItem: () => raw, setItem: vi.fn((_key: string, value: string) => { raw = value; }) };
    const start = persistence.readConfiguratorStartup(storage);
    return { storage, start, save: persistence.createWorkspaceSaver(start) };
  }

  it('does not split the foreign or draft Kiku envelopes, even when replacing after a second external save', () => {
    const { storage, start, save } = fixture();
    const draft = configuratorConfigReducer(start.state, { type: 'theme', theme: 'kiku' });
    const remote = JSON.stringify({ config: { theme: 'light', channel: 'remote' }, savedBeforeKiku: null });
    storage.setItem(key, remote);
    expect(save(storage, draft)).toBe('conflict');
    expect(storage.getItem()).toBe(remote);
    const changedAgain = JSON.stringify({ config: { channel: 'newest' }, savedBeforeKiku: null });
    storage.setItem(key, changedAgain);
    expect(save(storage, draft, true)).toBe('changed-again');
    expect(storage.getItem()).toBe(changedAgain);
    expect(save(storage, draft, true)).toBe('saved');
    expect(persistence.readSavedConfiguratorState(storage)).toEqual(draft);
  });

  it.each([null, JSON.stringify({ config: { channel: 'saved_before_read_failed' }, savedBeforeKiku: null })])(
    'checks recovered storage before a normal edit after startup read failed', recovered => {
      const storage = { getItem: vi.fn().mockImplementationOnce(() => { throw Error('read temporarily denied'); }).mockReturnValue(recovered), setItem: vi.fn() };
      const start = persistence.readConfiguratorStartup(storage);
      const save = persistence.createWorkspaceSaver(start);
      const draft = { ...start.state, config: { ...start.state.config, fontFamily: 'Georgia' } };
      expect(save(storage, draft)).toBe(recovered === null ? 'saved' : 'conflict');
      expect(storage.setItem).toHaveBeenCalledTimes(recovered === null ? 1 : 0);
      if (recovered !== null) {
        expect(save(storage, draft, true)).toBe('saved');
        expect(storage.setItem).toHaveBeenCalledTimes(1);
      }
    },
  );

  it('preserves malformed source until an explicit replacement and retries a refused write', () => {
    const source = '{"channel":"первый"\n';
    let raw = source, deny = true;
    const storage = { getItem: () => raw, setItem: vi.fn((_k: string, value: string) => {
      if (deny) throw Error('quota');
      raw = value;
    }) };
    const start = persistence.readConfiguratorStartup(storage), save = persistence.createWorkspaceSaver(start);
    const draft = { ...start.state, config: { ...start.state.config, channel: 'draft' } };
    expect(start).toMatchObject({ malformed: true, storedValue: source });
    expect(save(storage, start.state)).toBe('damaged');
    expect(save(storage, draft)).toBe('damaged');
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(save(storage, draft, true)).toBe('damaged-error');
    deny = false;
    expect(save(storage, draft)).toBe('damaged-error');
    expect(raw).toBe(source);
    expect(save(storage, draft, true)).toBe('saved');
    expect(JSON.parse(raw).config.channel).toBe('draft');
    expect(save(storage, { ...draft, config: { ...draft.config, channel: 'next' } })).toBe('saved');
    expect(JSON.parse(raw).config.channel).toBe('next');
  });

  it('does not replace a repaired workspace until its new revision has been explicitly confirmed, even for an untouched draft', () => {
    let raw = '{broken';
    const storage = { getItem: () => raw, setItem: vi.fn((_k: string, value: string) => { raw = value; }) };
    const start = persistence.readConfiguratorStartup(storage), save = persistence.createWorkspaceSaver(start);
    raw = '{"channel":"repaired"}';
    expect(save(storage, start.state, true)).toBe('damaged-changed');
    expect(save(storage, start.state)).toBe('damaged-changed');
    raw = '{"channel":"repaired_again"}';
    expect(save(storage, start.state, true)).toBe('damaged-changed');
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(start.storedValue).toBe('{broken');
    expect(save(storage, start.state, true)).toBe('saved');
    expect(JSON.parse(raw).config).toEqual(start.state.config);
  });

  it('acknowledges an identical full envelope from another tab without rewriting it', () => {
    const { storage, start, save } = fixture();
    const newest = { ...start.state, config: { ...start.state.config, channel: 'same' } };
    persistence.saveOverlayConfig(storage, newest.config);
    storage.setItem.mockClear();
    expect(save(storage, newest)).toBe('saved');
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(save(storage, { ...newest, config: { ...newest.config, channel: 'later' } })).toBe('saved');
    expect(storage.setItem).toHaveBeenCalledTimes(1);
  });
});
