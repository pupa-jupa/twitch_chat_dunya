import { describe, expect, it } from 'vitest';
import { parseConfigFromSearch } from '../components/OverlayPage';
import { DEFAULT_CONFIG } from '../types/chat';
import { CONFIG_ENUMS } from '../types/configEnums';
import { configuratorConfigReducer as reduce, createEditorState, initialConfig, type Design, type ConfiguratorConfigAction } from './configuratorModel';
import { readSavedConfiguratorState } from './configuratorPersistence';
import { applySceneProfile, resolveEffectiveOverlayConfig } from './overlayConfigTools';
import { buildOverlayUrl } from './overlayUrl';

const pairs = [
  { active: 'cats', alternate: 'kiku' },
  { active: 'kiku', alternate: 'cats' },
] as const;
const select = (design: Design) => ({ type: 'select', design } as const);

describe('two independent editor designs', () => {
  it('checks every transition of the finite two-design model against independent named profiles', () => {
    const profile = (design: Design, mask: number, channel: string) => ({
      ...initialConfig(design, channel),
      ...(mask & 1 ? { hideAfter: 39 } : {}),
      ...(mask & 2 ? { textColor: '#112233' } : {}),
      ...(mask & 4 ? design === 'cats' ? { catSize: 123 } : { kikuNameplateWidth: 78 } : {}),
    });
    let transitions = 0;
    for (const { active, alternate } of pairs) for (const channel of ['', 'stream']) {
      for (let c = 0; c < 8; c++) for (let k = 0; k < 8; k++) {
        const profiles = { cats: profile('cats', c, channel), kiku: profile('kiku', k, channel) };
        const start = { config: profiles[active], other: profiles[alternate] };
        const check = (action: ConfiguratorConfigAction, target: Design, expected = profiles[target], shared = channel) => {
          const actual = reduce(start, action);
          const other = profiles[target === 'cats' ? 'kiku' : 'cats'];
          expect(actual).toEqual({ config: expected, other: { ...other, channel: shared } });
          transitions++;
        };
        check(select('cats'), 'cats');
        check(select('kiku'), 'kiku');
        check({ type: 'reset' }, active, initialConfig(active, channel));
        check({ type: 'update', update: v => ({ ...v, hideAfter: 39 }) }, active, { ...profiles[active], hideAfter: 39 });
        const next = channel ? '' : 'stream';
        check({ type: 'update', update: v => ({ ...v, channel: next }) }, active, { ...profiles[active], channel: next }, next);
        check({ type: 'import', input: { layoutTemplate: 'catBubble', catSize: 123 } }, 'cats', { ...profiles.cats, catSize: 123 });
        check({ type: 'import', input: { theme: 'kiku', kikuNameplateWidth: 78 } }, 'kiku', { ...profiles.kiku, kikuNameplateWidth: 78 });
        check({ type: 'import', input: { textColor: '#112233' } }, active, { ...profiles[active], textColor: '#112233' });
        check({ type: 'import', input: { theme: 'dark', channel: next } }, active);
        const raw = JSON.stringify(start);
        expect(readSavedConfiguratorState({ getItem: () => raw })).toEqual(start);
      }
    }
    expect(transitions).toBe(2304);
  });

  it('starts with a transparent vertical cat chat and a fresh readable Kiku design', () => {
    const { config, other } = createEditorState();
    expect(config).toMatchObject({
      theme: 'custom', layoutTemplate: 'catBubble', layoutStyle: 'vertical', chatFrameStyle: 'none',
      visualAssetPack: 'none', enableSpamCollapse: false, collapseSameUser: false, priorityMode: false,
      previewCanvasWidth: 400, previewCanvasHeight: 640, fontFamily: 'Comfortaa', maxMessages: 4,
      catSide: 'alternate', catFloat: true, enableMessageTilt: true, textGlowIntensity: 0,
      bubbleSkinPreset: 'none', messageDecorationPreset: 'none', chatFrameDecorationPreset: 'none',
    });
    expect(other).toMatchObject({
      theme: 'kiku', layoutTemplate: 'kikuChat', kikuSceneMode: 'transparent',
      usernameFontSize: 10.5, textColor: '#383653', kikuNameplateWidth: 136,
    });
    expect(createEditorState('kiku')).toEqual({ config: other, other: config });
  });

  it.each(pairs)('restores all $active edits after editing $alternate, sharing only the channel', ({ active, alternate }) => {
    const start = createEditorState(active);
    const a = {
      ...start.config, channel: 'one', maxMessages: 21, hideAfter: 33, reducedMotion: true,
      hideCommands: true, hideBots: false, eventDurationMultiplier: 3, mentionColor: '#cc00ff',
      catOpacity: 43, kikuNameplateWidth: 84, kikuSceneMode: 'bubbles' as const,
      bubbleSkinCustomUrl: 'data:image/png;base64,AA==', messageDecorationCustomUrl: 'https://example.org/art.png',
      chatFrameDecorationCustomUrl: 'file:///C:/OBS/frame.png',
    };
    const edited = reduce(start, { type: 'update', update: a });
    const switched = reduce(edited, select(alternate));
    expect(switched).toEqual({ config: { ...start.other, channel: 'one' }, other: a });
    const b = { ...start.other, channel: 'two', maxMessages: 7, hideAfter: 4, textColor: '#112233' };
    const changed = reduce(switched, { type: 'update', update: c => ({ ...c, ...b }) });
    const returned = reduce(changed, select(active));
    expect(returned).toEqual({ config: { ...a, channel: 'two' }, other: b });
    expect(reduce(returned, select(active))).toBe(returned);
    expect(reduce(changed, select(active))).toEqual(returned);
    expect(reduce(returned, select(alternate))).toEqual(changed);
    expect(reduce(returned, { type: 'reset' })).toEqual({ config: { ...start.config, channel: 'two' }, other: b });
    expect(start).toEqual(createEditorState(active));
  });

  it.each(pairs)('targets a partial or complete $alternate import from $active without copying defaults across', ({ active, alternate }) => {
    const start = createEditorState(active);
    const state = { config: { ...start.config, hideAfter: 19 }, other: { ...start.other, hideAfter: 55 } };
    const selector = alternate === 'kiku' ? { theme: 'kiku' } : { layoutTemplate: 'catBubble' };
    const input = { ...selector, channel: ' #Some_Channel ', catSize: 999, kikuNameplateWidth: 1, textColor: '#f08' };
    const partial = reduce(state, { type: 'import', input });
    expect(partial).toEqual({
      config: { ...state.other, channel: 'some_channel', catSize: 128, kikuNameplateWidth: 60, textColor: '#ff0088' },
      other: { ...state.config, channel: 'some_channel' },
    });
    expect(reduce(partial, { type: 'import', input })).toEqual(partial);
    const full = { ...initialConfig(alternate), hideAfter: 21, maxMessages: 10, channel: 'full' };
    expect(reduce(state, { type: 'import', input: full })).toEqual({
      config: full, other: { ...state.config, channel: 'full' },
    });
  });

  it.each(pairs)('keeps $active selected on invalid selectors and protects its identity on direct updates', ({ active }) => {
    const state = createEditorState(active);
    const input = { theme: null, layoutTemplate: 'invalid', channel: 'bad login', hideAfter: 38 };
    expect(reduce(state, { type: 'import', input })).toEqual({ ...state, config: { ...state.config, hideAfter: 38 } });
    const update = { ...state.config, layoutTemplate: state.other.layoutTemplate, theme: state.other.theme, fontSize: 16 };
    expect(reduce(state, { type: 'update', update })).toEqual({ ...state, config: { ...state.config, fontSize: 16 } });
    expect(reduce(state, { type: 'update', update: c => c })).toBe(state);
  });

  it('keeps edited cat settings through effective OBS export and clamps invalid URL fields', () => {
    const input = { catSide: 'right', catTheme: 'newyear', catFloat: false, catSize: 105, catOpacity: 77 };
    const edited = reduce(createEditorState(), { type: 'import', input });
    expect(edited.config).toMatchObject({ layoutTemplate: 'catBubble', ...input });
    const effective = resolveEffectiveOverlayConfig(edited.config);
    const url = new URL(buildOverlayUrl('file:///chat.html', effective));
    expect(parseConfigFromSearch(url.search)).toEqual(effective);
    expect(parseConfigFromSearch('?layoutTemplate=catBubble&catSize=9999&catSide=x&catTheme=x&catOpacity=-1&catFloat=0'))
      .toMatchObject({ layoutTemplate: 'catBubble', catSize: 128, catSide: 'alternate', catTheme: 'pearl', catOpacity: 0, catFloat: false });
  });

  const legacy = CONFIG_ENUMS.layoutTemplate.filter(layout => layout !== 'kikuChat' && layout !== 'catBubble');
  it.each(legacy)('honors %s in old OBS links without installing a third design', layoutTemplate => {
    const config = parseConfigFromSearch('?mode=overlay&theme=dark&channel=old&layoutTemplate=' + layoutTemplate);
    expect(config).toMatchObject({ theme: 'dark', channel: 'old', layoutTemplate });
    for (const { active } of pairs) {
      const state = createEditorState(active);
      expect(reduce(state, { type: 'import', input: config })).toBe(state);
    }
  });

  it.each(['gameplay', 'chatting', 'brb'] as const)('restores vertical layout after horizontal → %s scene', scene => {
    const ticker = applySceneProfile(DEFAULT_CONFIG, 'horizontal');
    expect(applySceneProfile(ticker, scene).layoutStyle).toBe('vertical');
  });
});

describe('cat editor geometry', () => {
  it('never lets a pair of insets consume the canvas, on import or a later resize', () => {
    const state = createEditorState();
    for (const frame of ['solid', 'none', 'glass'] as const) {
      for (const width of [240, 400, 960]) for (const height of [160, 180, 640]) {
        const input = {
          previewCanvasWidth: width, previewCanvasHeight: height, chatFrameStyle: frame,
          safeAreaX: 80, safeAreaY: 80, chatFramePadding: 32,
        };
        for (const { config } of [
          reduce(state, { type: 'import', input }),
          reduce(state, { type: 'update', update: { ...state.config, ...input } }),
        ]) {
          const inset = config.chatFramePadding + (frame === 'none' ? 0 : 1);
          expect(width - 2 * (inset + config.safeAreaX)).toBeGreaterThanOrEqual(144);
          expect(height - 2 * (inset + config.safeAreaY)).toBeGreaterThanOrEqual(100);
          expect(config.safeAreaX).toBeLessThanOrEqual(80);
          expect(config.safeAreaY).toBeLessThanOrEqual(80);
        }
      }
    }
  });

  it('keeps a shared nickname color from old files until a user chooses its own color', () => {
    const start = reduce(createEditorState(), { type: 'import', input: {
      layoutTemplate: 'catBubble', layoutStyle: 'bento', usernamePill: false, messageBg: '#eaeaea', usernamePillBg: '#999999',
    } });
    expect(start.config).toMatchObject({ usernamePill: true, usernamePillBg: '#eaeaea', layoutStyle: 'vertical' });
    const changed = reduce(start, { type: 'update', update: c => ({ ...c, usernamePillBg: '#00ffee' }) });
    expect(changed.config.usernamePillBg).toBe('#00ffee');
    expect(changed.config.messageBg).toBe('#eaeaea');
  });
});
