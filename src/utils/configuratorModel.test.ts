import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../types/chat';
import {
  applyStarterRecipeConfig,
  CONFIGURATOR_TABS,
  getDefaultConfiguratorTab,
  getVisibleConfiguratorTabs,
  STARTER_RECIPES,
  transitionConfiguratorTheme,
} from './configuratorModel';
import * as configuratorModel from './configuratorModel';
import { applySceneProfile, resolveEffectiveOverlayConfig } from './overlayConfigTools';

describe('configurator model', () => {
  it('does not inherit the Kiku template on a theme-only JSON exit, but respects an explicit layout', () => {
    const entered = transitionConfiguratorTheme(DEFAULT_CONFIG, 'kiku', null);
    const load = (layoutTemplate?: string) => configuratorModel.configuratorConfigReducer(entered, {
      type: 'import', input: { theme: 'dark', channel: 'stream', layoutTemplate },
    });
    for (const value of [undefined, 'invalid']) {
      expect(load(value)).toMatchObject({
        config: { theme: 'dark', channel: 'stream', layoutTemplate: DEFAULT_CONFIG.layoutTemplate }, savedBeforeKiku: null,
      });
    }
    for (const value of ['smsBubble', 'kikuChat']) expect(load(value).config.layoutTemplate).toBe(value);
    expect(entered.config.layoutTemplate).toBe('kikuChat');
  });
  it('keeps reduced motion on theme changes, including a Kiku round trip', () => {
    const entered = transitionConfiguratorTheme({ ...DEFAULT_CONFIG, reducedMotion: true }, 'kiku', null);
    expect(entered.config.reducedMotion).toBe(true);
    expect(transitionConfiguratorTheme(entered.config, 'dark', entered.savedBeforeKiku).config.reducedMotion).toBe(true);
    expect(transitionConfiguratorTheme(entered.config, 'light', entered.savedBeforeKiku).config.reducedMotion).toBe(true);
  });

  it('applies a different requested theme when leaving a saved named-theme workspace', () => {
    const before = {
      ...DEFAULT_CONFIG, theme: 'dark' as const, messageBg: '#123456', fontFamily: 'Georgia', messageBorderRadius: 23,
    };
    const entered = transitionConfiguratorTheme(before, 'kiku', null);
    const exited = transitionConfiguratorTheme({ ...entered.config, channel: 'latest_channel', hideBots: false }, 'light', entered.savedBeforeKiku);

    expect(exited.config).toMatchObject({
      theme: 'light', messageBg: '#ffffff', fontFamily: 'Inter', messageBorderRadius: 8,
      channel: 'latest_channel', hideBots: false,
    });
    expect(exited.savedBeforeKiku).toBeNull();
  });

  it('keeps the pre-Kiku workspace when importing operational fields without an explicit theme', () => {
    const before = {
      ...DEFAULT_CONFIG,
      visualAssetPack: 'auroraLoft' as const,
      bubbleSkinPreset: 'custom' as const,
      bubbleSkinCustomUrl: 'saved-bubble.png',
    };
    const entered = configuratorModel.configuratorConfigReducer({ config: before, savedBeforeKiku: null }, { type: 'theme', theme: 'kiku' });
    const imported = configuratorModel.configuratorConfigReducer(entered, { type: 'import', input: { channel: 'newchannel', eventDurationMultiplier: 3 } });

    expect(imported.config).toMatchObject({ theme: 'kiku', channel: 'newchannel' });
    expect(imported.savedBeforeKiku).toEqual(before);
    const exited = configuratorModel.configuratorConfigReducer(imported, { type: 'theme', theme: 'dark' });
    expect(exited.config).toMatchObject({
      channel: 'newchannel', eventDurationMultiplier: 3, visualAssetPack: 'auroraLoft', bubbleSkinPreset: 'custom', bubbleSkinCustomUrl: 'saved-bubble.png',
    });
  });

  it('clears the pre-Kiku snapshot when the imported configuration explicitly supplies a theme', () => {
    const entered = configuratorModel.configuratorConfigReducer({ config: DEFAULT_CONFIG, savedBeforeKiku: null }, { type: 'theme', theme: 'kiku' });
    const imported = configuratorModel.configuratorConfigReducer(entered, { type: 'import', input: { ...entered.config, channel: 'imported', theme: 'kiku' } });

    expect(imported.savedBeforeKiku).toBeNull();
    expect(imported.config).toMatchObject({ channel: 'imported', theme: 'kiku' });
  });

  it('keeps the snapshot if a partial import supplies an invalid theme that normalization rejects', () => {
    const before = { ...DEFAULT_CONFIG, visualAssetPack: 'auroraLoft' as const, bubbleSkinCustomUrl: 'saved-bubble.png' };
    const entered = configuratorModel.configuratorConfigReducer({ config: before, savedBeforeKiku: null }, { type: 'theme', theme: 'kiku' });
    const imported = configuratorModel.configuratorConfigReducer(entered, { type: 'import', input: { theme: null, channel: 'newchannel' } });

    expect(imported.config).toMatchObject({ theme: 'kiku', channel: 'newchannel' });
    expect(imported.savedBeforeKiku).toEqual(before);
  });

  it('replays a theme change without losing the saved settings in StrictMode', () => {
    const config = { ...DEFAULT_CONFIG, visualAssetPack: 'auroraLoft' as const, bubbleSkinCustomUrl: 'saved.png' };
    const state = { config, savedBeforeKiku: null };
    const entered = configuratorModel.configuratorConfigReducer(state, { type: 'theme', theme: 'kiku' });
    const first = configuratorModel.configuratorConfigReducer(entered, { type: 'theme', theme: 'dark' });
    const replayed = configuratorModel.configuratorConfigReducer(entered, { type: 'theme', theme: 'dark' });

    expect(first.config.visualAssetPack).toBe('auroraLoft');
    expect(first.config.bubbleSkinCustomUrl).toBe('saved.png');
    expect(replayed).toEqual(first);
    expect(entered.savedBeforeKiku).toEqual(config);
  });

  it.each(['clean', 'cozy', 'minimal', 'broadcast', 'ticker'] as const)('leaves Kiku when applying %s', recipe => {
    const entered = transitionConfiguratorTheme({ ...DEFAULT_CONFIG, channel: 'streamer' }, 'kiku', null);
    const next = applyStarterRecipeConfig(entered.config, recipe);
    const effective = resolveEffectiveOverlayConfig(next);

    expect(effective.theme).not.toBe('kiku');
    expect(effective.layoutTemplate).not.toBe('kikuChat');
    expect(effective.channel).toBe('streamer');
    expect(effective.stylePack).not.toBe('none');
  });

  it.each(['clean', 'cozy', 'minimal', 'broadcast'] as const)('restores vertical layout after Ticker → %s', recipe => {
    const ticker = applyStarterRecipeConfig(DEFAULT_CONFIG, 'ticker');
    expect(applyStarterRecipeConfig(ticker, recipe).layoutStyle).toBe('vertical');
  });

  it.each(['gameplay', 'chatting', 'brb'] as const)('restores vertical layout after horizontal → %s scene', scene => {
    const ticker = applySceneProfile(DEFAULT_CONFIG, 'horizontal');
    expect(applySceneProfile(ticker, scene).layoutStyle).toBe('vertical');
  });

  it('keeps Kiku operational edits when a recipe restores the previous configuration', () => {
    const entered = configuratorModel.configuratorConfigReducer(
      { config: DEFAULT_CONFIG, savedBeforeKiku: null }, { type: 'theme', theme: 'kiku' },
    );
    const edited = { ...entered, config: { ...entered.config, channel: 'new_channel', hideCommands: false } };
    const next = configuratorModel.configuratorConfigReducer(edited, { type: 'recipe', recipeId: 'cozy' });

    expect(next.config).toMatchObject({ theme: 'custom', channel: 'new_channel', hideCommands: false, layoutTemplate: 'smsBubble' });
    expect(next.savedBeforeKiku).toBeNull();
  });

  it('restores hidden non-Kiku settings after leaving the isolated preset', () => {
    const beforeKiku = {
      ...DEFAULT_CONFIG,
      theme: 'dark' as const,
      channel: 'before_kiku',
      visualAssetPack: 'auroraLoft' as const,
      bubbleSkinPreset: 'custom' as const,
      bubbleSkinCustomUrl: 'saved-bubble.png',
      messageDecorationPreset: 'custom' as const,
      messageDecorationCustomUrl: 'saved-decoration.png',
    };

    const entered = transitionConfiguratorTheme(beforeKiku, 'kiku', null);
    const editedInKiku = {
      ...entered.config,
      channel: 'edited_in_kiku',
      hideCommands: false,
    };
    const exited = transitionConfiguratorTheme(editedInKiku, 'custom', entered.savedBeforeKiku);

    expect(exited.config).toMatchObject({
      theme: 'custom',
      channel: 'edited_in_kiku',
      hideCommands: false,
      visualAssetPack: 'auroraLoft',
      bubbleSkinPreset: 'custom',
      bubbleSkinCustomUrl: 'saved-bubble.png',
      messageDecorationPreset: 'custom',
      messageDecorationCustomUrl: 'saved-decoration.png',
    });
    expect(exited.savedBeforeKiku).toBeNull();
  });

  it('keeps the first screen focused on quick-start controls', () => {
    const tab = getDefaultConfiguratorTab();

    expect(tab.id).toBe('start');
    expect(tab.sectionIds).toEqual(['connection', 'recipes', 'scene', 'asset-pack']);
    expect(tab.sectionIds.length).toBeLessThanOrEqual(4);
  });

  it('keeps advanced controls out of the default visible tab set', () => {
    const visible = getVisibleConfiguratorTabs('focused').map(tab => tab.id);

    expect(visible).toContain('start');
    expect(visible).toContain('style');
    expect(visible).toContain('assets');
    expect(visible).toContain('behavior');
    expect(visible).toContain('obs');
    expect(visible).not.toContain('advanced');
  });

  it('does not duplicate section ownership across tabs', () => {
    const sectionIds = CONFIGURATOR_TABS.flatMap(tab => tab.sectionIds);
    const unique = new Set(sectionIds);

    expect(unique.size).toBe(sectionIds.length);
  });

  it('keeps every feature domain reachable from the tab model', () => {
    const sectionIds = CONFIGURATOR_TABS.flatMap(tab => tab.sectionIds);

    expect(sectionIds).toEqual(expect.arrayContaining([
      'bubble-background',
      'bubble-frame',
      'message-decoration',
      'frame-decoration',
      'typography',
      'roles',
      'events',
      'filters',
      'readability',
      'export',
    ]));
  });

  it('applies cozy art as a readable light SMS composition', () => {
    const next = applyStarterRecipeConfig(DEFAULT_CONFIG, 'cozy');

    expect(STARTER_RECIPES.some(recipe => recipe.id === 'cozy')).toBe(true);
    expect(next.layoutTemplate).toBe('smsBubble');
    expect(next.visualAssetPack).toBe('porcelainTea');
    expect(next.bubbleBackgroundMode).toBe('solid');
    expect(next.messageBg).toBe('#ffffff');
    expect(next.textColor).toBe('#1a1a1a');
    expect(next.textShadow).toBe('none');
  });
});
