import { describe, expect, it } from 'vitest';
import { parseConfigFromSearch } from '../components/OverlayPage';
import { DEFAULT_CONFIG } from '../types/chat';

describe('configuration input boundaries', () => {
  it('ignores unknown preset names before expanding their values', () => {
    const search = '?stylePack=unknown&sceneProfile=missing&theme=nope&visualAssetPack=broken&messageStylePreset=invalid';
    expect(() => parseConfigFromSearch(search)).not.toThrow();
    expect(parseConfigFromSearch(search)).toEqual(DEFAULT_CONFIG);
  });

  it('bounds message retention even for a hand-edited non-Kiku URL', () => {
    expect(parseConfigFromSearch('?maxMessages=0').maxMessages).toBe(1);
    expect(parseConfigFromSearch('?maxMessages=999999').maxMessages).toBe(200);
    expect(parseConfigFromSearch('?maxMessages=3.7').maxMessages).toBe(4);
  });

  it('keeps invalid booleans at their defaults and accepts explicit zero/one', () => {
    expect(parseConfigFromSearch('?hideBots=yes').hideBots).toBe(true);
    expect(parseConfigFromSearch('?hideBots=0').hideBots).toBe(false);
    expect(parseConfigFromSearch('?showTimestamp=1').showTimestamp).toBe(true);
  });

  it('repairs unsafe dimensions, opacity, and invalid enum fields', () => {
    const config = parseConfigFromSearch('?chatAnchor=null&layoutStyle=bad&fontSize=-20&previewCanvasWidth=0&messageBgOpacity=120');
    expect(config.chatAnchor).toBe('bottom-left');
    expect(config.layoutStyle).toBe('vertical');
    expect(config.fontSize).toBe(1);
    expect(config.previewCanvasWidth).toBe(16);
    expect(config.messageBgOpacity).toBe(100);
  });

  it('normalizes a channel while rejecting text that cannot be a Twitch login', () => {
    expect(parseConfigFromSearch('?channel=%23TwitchDev').channel).toBe('twitchdev');
    expect(parseConfigFromSearch('?channel=bad%0D%0AJOIN%20%23other').channel).toBe('');
  });

  it('preserves explicit overrides on top of valid presets', () => {
    const config = parseConfigFromSearch('?theme=glass&fontSize=21.5&hideBots=false&messageBgOpacity=32');
    expect(config.theme).toBe('glass');
    expect(config.bubbleBackgroundMode).toBe('glass');
    expect(config.fontSize).toBe(21.5);
    expect(config.messageBgOpacity).toBe(32);
    expect(config.hideBots).toBe(false);
  });

  it('uses accepted CSS colors in Kiku instead of silently reverting to white', () => {
    const config = parseConfigFromSearch('?theme=kiku&textColor=red&customUsernameColor=rgba(12,34,56,0.8)');
    expect(config.textColor).toBe('red');
    expect(config.customUsernameColor).toBe('rgba(12,34,56,0.8)');
  });
});
