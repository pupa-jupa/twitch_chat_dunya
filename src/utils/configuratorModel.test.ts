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

describe('configurator model', () => {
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
