import { afterEach, describe, expect, it, vi } from 'vitest';
import * as persistence from './configuratorPersistence';
import { configuratorConfigReducer, createEditorState, initialConfig, type EditorState } from './configuratorModel';

afterEach(() => vi.useRealTimers());

const key = 'twitch-chat-overlay.config.v4';
const previous = 'twitch-chat-overlay.config.v3';

function memoryStorage(values: Record<string, string> = {}) {
  const data = new Map(Object.entries(values));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: vi.fn((k: string, v: string) => { data.set(k, v); }),
  };
}

const cats = {
  ...initialConfig('cats'), catTheme: 'newyear' as const, catSize: 118, catFloat: false, visualAssetPack: 'auroraLoft' as const,
  bubbleSkinPreset: 'custom' as const, bubbleSkinCustomUrl: 'saved-bubble.png',
};
const kiku = {
  ...initialConfig('kiku'), hideAfter: 81, kikuSceneMode: 'bubbles' as const, kikuNameplateWidth: 66,
};

describe('configurator clipboard and storage boundaries', () => {
  it('fills missing Kiku text fields without replacing explicitly saved original or custom values', () => {
    const config = { theme: 'kiku', textColor: '#ffffff', kikuNameplateWidth: 78, timestampOpacity: 72 };
    const read = (data: unknown) => persistence.readSavedOverlayConfig(memoryStorage({ [previous]: JSON.stringify(data) }));
    for (const saved of [config, { config }]) {
      expect(read(saved)).toMatchObject({ ...config, usernameFontSize: 10.5, mentionColor: '#72316A' });
    }
    expect(read({ theme: 'dark' }).mentionColor).toBe(initialConfig('cats').mentionColor);
  });

  it.each(['pagehide', 'hidden'] as const)('flushes the current workspace on %s before the debounce finishes', event => {
    vi.useFakeTimers();
    const config = { ...kiku, channel: 'latest_edit' };
    const storage = memoryStorage();
    const page = new EventTarget();
    const visibility = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState });
    const autosave = persistence.startConfiguratorAutosave(
      ({ config, other }) => persistence.saveOverlayConfig(storage, config, other), page, visibility,
    );
    autosave.schedule({ config, other: cats });
    expect(storage.getItem(key)).toBeNull();
    if (event === 'pagehide') page.dispatchEvent(new Event('pagehide'));
    else { visibility.visibilityState = 'hidden'; visibility.dispatchEvent(new Event('visibilitychange')); }

    const reloaded = persistence.readSavedConfiguratorState(storage);
    expect(reloaded).toEqual({ config, other: { ...cats, channel: 'latest_edit' } });
    autosave.dispose();
  });

  it('cancels pending autosave and removes its lifecycle listeners without writing on cleanup', () => {
    vi.useFakeTimers();
    const page = new EventTarget();
    const visibility = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState });
    let stored = '';
    const autosave = persistence.startConfiguratorAutosave(() => { stored = 'saved'; return true; }, page, visibility);
    autosave.schedule(createEditorState());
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
    autosave.schedule(createEditorState());
    vi.advanceTimersByTime(250);
    const latest = { config: initialConfig('cats', 'latest'), other: initialConfig('kiku', 'latest') };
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
    let current: EditorState = createEditorState();
    let stored = '';
    const put = vi.fn((s: EditorState) => { stored = s.config.channel; return true; });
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
    const state = createEditorState();
    autosave.schedule(state);
    vi.advanceTimersByTime(300);
    expect(save).toHaveBeenCalledExactlyOnceWith(state);
    visibility.dispatchEvent(new Event('visibilitychange'));
    page.dispatchEvent(new Event('pagehide'));
    expect(save.mock.calls).toEqual([[state], [state]]);
    autosave.dispose();
  });

  it.each(['cats', 'kiku'] as const)('keeps both designs through import, save, reload and a switch back to %s', design => {
    const state = design === 'cats' ? { config: cats, other: kiku } : { config: kiku, other: cats };
    const storage = memoryStorage();
    const imported = configuratorConfigReducer(state, { type: 'import', input: { channel: 'newchannel' } });
    expect(persistence.saveOverlayConfig(storage, imported.config, imported.other)).toBe(true);
    const reloaded = persistence.readSavedConfiguratorState(storage);
    expect(reloaded).toEqual({ config: { ...state.config, channel: 'newchannel' }, other: { ...state.other, channel: 'newchannel' } });
    const swapped = configuratorConfigReducer(reloaded, { type: 'select', design: design === 'cats' ? 'kiku' : 'cats' });
    expect(swapped).toEqual({ config: reloaded.other, other: reloaded.config });
    expect(configuratorConfigReducer(swapped, { type: 'select', design })).toEqual(imported);
  });

  it('reports unavailable or denied clipboard writes for the manual-copy UI', async () => {
    expect(await persistence.tryCopyText('OBS URL', {})).toBe(false);
    expect(await persistence.tryCopyText('OBS URL', { clipboard: { writeText: async () => { throw new Error('denied'); } } })).toBe(false);
    let copied = '';
    expect(await persistence.tryCopyText('OBS URL', { clipboard: { writeText: async text => { copied = text; } } })).toBe(true);
    expect(copied).toBe('OBS URL');
  });

  it('loads a saved configuration and falls back safely for blocked or malformed storage', () => {
    expect(persistence.readSavedOverlayConfig(memoryStorage({ [previous]: '{"channel":"saved_channel"}' })).channel).toBe('saved_channel');
    expect(persistence.readSavedOverlayConfig(memoryStorage({ [key]: '{bad' }))).toEqual(initialConfig('cats'));
    expect(persistence.readSavedOverlayConfig({ getItem: () => { throw new Error('blocked'); } })).toEqual(initialConfig('cats'));
  });

  it('keeps the current edits when browser storage refuses a write', () => {
    const config = initialConfig('cats', 'unsaved_channel');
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
});

describe('migration from v3 to a pair of designs', () => {
  it('starts an empty store once and skips repeated writes of the same pair', () => {
    const storage = memoryStorage();
    const start = persistence.readConfiguratorStartup(storage);
    expect(start.state).toEqual(createEditorState());
    const save = persistence.createWorkspaceSaver(start);
    expect(save(storage, start.state)).toBe('saved');
    expect(save(storage, start.state)).toBe('saved');
    expect(storage.setItem).toHaveBeenCalledExactlyOnceWith(key, JSON.stringify(start.state));
    expect(persistence.readSavedConfiguratorState(storage)).toEqual(start.state);
  });

  it('fills partial v4 designs from their own defaults with the active channel', () => {
    const config = { layoutTemplate: 'catBubble', channel: '@Owner', catSize: 72 };
    const other = { theme: 'kiku', channel: 'stale', kikuNameplateWidth: 111 };
    const storage = memoryStorage({ [key]: JSON.stringify({ config, other }) });
    expect(persistence.readSavedConfiguratorState(storage)).toEqual({
      config: { ...initialConfig('cats', 'owner'), catSize: 72 },
      other: { ...initialConfig('kiku', 'owner'), kikuNameplateWidth: 111 },
    });
  });

  it.each([
    { config: { ...kiku, channel: 'stream' }, savedBeforeKiku: { ...cats, channel: 'old' } },
    { config: { ...cats, channel: 'stream' }, savedBeforeKiku: null },
  ])('migrates $config.theme without changing the old key and then prefers v4', envelope => {
    const raw = JSON.stringify(envelope);
    const storage = memoryStorage({ [previous]: raw });
    const start = persistence.readConfiguratorStartup(storage);
    const other = envelope.savedBeforeKiku ?? initialConfig('kiku');
    expect(start.state).toEqual({ config: envelope.config, other: { ...other, channel: 'stream' } });
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(persistence.createWorkspaceSaver(start)(storage, start.state)).toBe('saved');
    expect(storage.getItem(previous)).toBe(raw);
    expect(JSON.parse(storage.getItem(key)!)).toEqual(start.state);
    storage.setItem(previous, '{"channel":"older"}');
    expect(persistence.readSavedConfiguratorState(storage)).toEqual(start.state);
  });

  it.each([
    { channel: 'legacy' },
    { theme: 'dark', channel: ' #Legacy ', layoutTemplate: 'classicBubble', fontSize: 99, catSize: 39 },
    { config: { theme: 'custom', layoutTemplate: 'smsBubble', channel: 'legacy', hideAfter: 777 } },
  ])('recovers only the channel from old base layouts (%j)', data => {
    const storage = memoryStorage({ [previous]: JSON.stringify(data) });
    expect(persistence.readSavedConfiguratorState(storage)).toEqual({
      config: initialConfig('cats', 'legacy'), other: initialConfig('kiku', 'legacy'),
    });
  });

  it.each([null, [], 'bad', { theme: 'unknown' }, { theme: 'kiku' }, { layoutTemplate: 'smsBubble' }]
    .map(savedBeforeKiku => ({ savedBeforeKiku })))('ignores an unusable old snapshot: $savedBeforeKiku', ({ savedBeforeKiku }) => {
    const storage = memoryStorage({ [previous]: JSON.stringify({ config: kiku, savedBeforeKiku }) });
    expect(persistence.readSavedConfiguratorState(storage)).toEqual({ config: kiku, other: initialConfig('cats') });
  });

  it('checks a newer v3 revision and a competing v4 migration before replacing anything', () => {
    const storage = memoryStorage({ [previous]: JSON.stringify(cats) });
    const start = persistence.readConfiguratorStartup(storage);
    const draft = configuratorConfigReducer(start.state, { type: 'select', design: 'kiku' });
    const save = persistence.createWorkspaceSaver(start);
    const newer = JSON.stringify({ ...cats, catSize: 42 });
    storage.setItem(previous, newer);
    expect(save(storage, draft)).toBe('conflict');
    expect(storage.getItem(key)).toBeNull();
    const remote = JSON.stringify({ config: cats, other: kiku });
    storage.setItem(key, remote);
    expect(save(storage, draft, true)).toBe('changed-again');
    expect(storage.getItem(key)).toBe(remote);
    expect(save(storage, draft, true)).toBe('saved');
    expect(persistence.readSavedConfiguratorState(storage)).toEqual(draft);
    expect(storage.getItem(previous)).toBe(newer);
  });

  it('applies explicit startup fields to the selected design and preserves the other tab’s later edits', () => {
    const storage = memoryStorage({ [key]: JSON.stringify({ config: cats, other: kiku }) });
    const start = persistence.readConfiguratorStartup(storage, { theme: 'kiku', channel: 'url', hideAfter: 7 });
    expect(start.state).toEqual({ config: { ...kiku, channel: 'url', hideAfter: 7 }, other: { ...cats, channel: 'url' } });
    const remote = JSON.stringify({ config: cats, other: { ...kiku, hideAfter: 28 } });
    storage.setItem(key, remote);
    expect(persistence.createWorkspaceSaver(start)(storage, start.state)).toBe('conflict');
    expect(storage.getItem(key)).toBe(remote);
  });
});

describe('workspace revisions in a stale editing tab', () => {
  it.each([
    '', '[]', 'null', '42', '{"config":null,"savedBeforeKiku":{"channel":"kept"}}',
    '{"config":{"theme":"kiku"}}', '{"theme":"kiku","other":{"layoutTemplate":"catBubble"}}',
    '{"config":{"theme":"kiku"},"other":{"theme":"kiku"}}',
    '{"config":{"theme":"kiku","layoutTemplate":"catBubble"},"other":{"layoutTemplate":"catBubble"}}',
    '{"config":{"layoutTemplate":"catBubble"},"other":{"theme":"dark","layoutTemplate":"kikuChat"}}',
    '{"config":{"theme":"custom","layoutTemplate":null},"other":{"theme":"kiku"}}',
    '{"config":{"theme":"kiku"},"other":{"theme":"unknown","layoutTemplate":"catBubble"}}',
    '{"config":{"layoutTemplate":"smsBubble"},"other":{"theme":"kiku"}}',
    '{"config":{"layoutTemplate":"catBubble"},"other":null}',
  ])(
    'preserves an unreadable workspace shape until recovery is confirmed (%s)', raw => {
      const storage = memoryStorage({ [key]: raw, [previous]: JSON.stringify(cats) });
      const start = persistence.readConfiguratorStartup(storage);
      expect(persistence.createWorkspaceSaver(start)(storage, start.state)).toBe('damaged');
      expect(start.storedValue).toBe(raw);
      expect(storage.setItem).not.toHaveBeenCalled();
    },
  );

  it('reports a failed conditional save when another tab has edited the workspace', () => {
    const storage = memoryStorage({ [key]: 'newer' });
    expect(persistence.saveOverlayConfig(storage, cats, kiku, 'older')).toBe(false);
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  function fixture() {
    const storage = memoryStorage({ [key]: JSON.stringify({ config: cats, other: kiku }) });
    const start = persistence.readConfiguratorStartup(storage);
    return { storage, start, save: persistence.createWorkspaceSaver(start) };
  }

  it('does not split the foreign or draft Kiku envelopes, even when replacing after a second external save', () => {
    const { storage, start, save } = fixture();
    const draft = configuratorConfigReducer(start.state, { type: 'select', design: 'kiku' });
    const remote = JSON.stringify({ config: cats, other: { ...kiku, hideAfter: 54 } });
    storage.setItem(key, remote);
    expect(save(storage, draft)).toBe('conflict');
    expect(storage.getItem(key)).toBe(remote);
    const changedAgain = JSON.stringify({ config: { ...cats, catSize: 92 }, other: kiku });
    storage.setItem(key, changedAgain);
    expect(save(storage, draft, true)).toBe('changed-again');
    expect(storage.getItem(key)).toBe(changedAgain);
    expect(save(storage, draft, true)).toBe('saved');
    expect(persistence.readSavedConfiguratorState(storage)).toEqual(draft);
  });

  it.each([null, JSON.stringify({ config: cats, other: kiku })])(
    'checks recovered storage before a normal edit after startup read failed', recovered => {
      const storage = memoryStorage(recovered === null ? {} : { [key]: recovered });
      vi.spyOn(storage, 'getItem').mockImplementationOnce(() => { throw Error('read temporarily denied'); });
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
    const storage = { getItem: (k: string) => k === key ? raw : null, setItem: vi.fn((k: string, value: string) => {
      if (deny) throw Error('quota');
      if (k === key) raw = value;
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
    const storage = { getItem: (k: string) => k === key ? raw : null, setItem: vi.fn((k: string, value: string) => {
      if (k === key) raw = value;
    }) };
    const start = persistence.readConfiguratorStartup(storage), save = persistence.createWorkspaceSaver(start);
    raw = JSON.stringify({ config: cats, other: kiku });
    expect(save(storage, start.state, true)).toBe('damaged-changed');
    expect(save(storage, start.state)).toBe('damaged-changed');
    raw = JSON.stringify({ config: kiku, other: cats });
    expect(save(storage, start.state, true)).toBe('damaged-changed');
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(start.storedValue).toBe('{broken');
    expect(save(storage, start.state, true)).toBe('saved');
    expect(JSON.parse(raw).config).toEqual(start.state.config);
  });

  it('acknowledges an identical full envelope from another tab without rewriting it', () => {
    const { storage, start, save } = fixture();
    const newest = { ...start.state, config: { ...start.state.config, channel: 'same' } };
    persistence.saveOverlayConfig(storage, newest.config, newest.other);
    storage.setItem.mockClear();
    expect(save(storage, newest)).toBe('saved');
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(save(storage, { ...newest, config: { ...newest.config, channel: 'later' } })).toBe('saved');
    expect(storage.setItem).toHaveBeenCalledTimes(1);
  });
});
