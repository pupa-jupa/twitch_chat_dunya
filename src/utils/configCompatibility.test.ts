import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import readable from '../../docs/examples/kiku-readable.json';
import { DEFAULT_CONFIG, THEMES, type ChatMessage, type OverlayConfig } from '../types/chat';
import { parseConfigFromSearch } from '../components/OverlayPage';
import {
  applySceneProfile,
  applyStylePack,
  buildConfigDiagnostics,
  SCENE_PROFILES,
  STYLE_PACKS,
} from './overlayConfigTools';
import {
  applyVisualAssetPack,
  getBubbleSkinStyle,
  getChatFrameDecorationStyle,
  getChatFrameDecorationUrl,
  getMessageDecorationStyle,
  getMessageDecorationUrl,
  VISUAL_ASSET_PACKS,
} from './chatSkinAssets';
import { applyMessageStylePreset, MESSAGE_STYLE_PRESETS, resolveMessageStyle } from './messageStyleEngine';

const sampleMessage: ChatMessage = {
  id: 'compat_msg',
  username: 'viewer',
  displayName: 'Viewer',
  color: '#38bdf8',
  message: 'A long compatibility message with https://example.com and @streamerName',
  badges: [],
  emotes: [],
  timestamp: 1_700_000_000_000,
  isSubscriber: true,
  isMod: false,
  isVip: false,
  isBroadcaster: false,
  isAction: false,
};

it('applies the published Kiku palette only where the URL has no override', () => {
  expect(parseConfigFromSearch('?theme=kiku')).toMatchObject(readable);
  const overrides = {
    mentionColor: '#012345', timestampColor: '#888888', timestampOpacity: 83,
    repeatBadgeBg: '#abcdef', repeatBadgeBgOpacity: 35, repeatBadgeColor: '#098765',
    textColor: '#ffffff', customUsernameColor: '#ffffff', usernameFontSize: 7.75, kikuNameplateWidth: 78,
  };
  const query = new URLSearchParams({ theme: 'kiku' });
  for (const [key, value] of Object.entries(overrides)) query.set(key, String(value));
  expect(parseConfigFromSearch('?' + query)).toMatchObject(overrides);
});

function expectFiniteNumber(value: unknown, key: string) {
  expect(typeof value, key).toBe('number');
  expect(Number.isFinite(value), key).toBe(true);
}

function expectRenderableConfig(config: OverlayConfig) {
  const messageStyle = resolveMessageStyle(config, sampleMessage);
  const messageDecorationStyle = getMessageDecorationStyle(config);
  const bubbleSkinStyle = getBubbleSkinStyle(config);
  const frameDecorationStyle = getChatFrameDecorationStyle(config);

  expect(messageStyle.bubbleStyle).toBeTruthy();
  expect(messageStyle.usernameStyle).toBeTruthy();
  expect(messageStyle.bodyStyle).toBeTruthy();
  expect(messageDecorationStyle.position).toBe('absolute');
  expect(bubbleSkinStyle.position).toBe('absolute');
  expect(frameDecorationStyle.position).toBe('absolute');
  expect(() => getMessageDecorationUrl(config)).not.toThrow();
  expect(() => getChatFrameDecorationUrl(config)).not.toThrow();
  expect(() => buildConfigDiagnostics(config)).not.toThrow();

  ([
    'fontSize',
    'messagePadding',
    'messageBorderRadius',
    'messageBgOpacity',
    'messageDecorationSize',
    'bubbleSkinOpacity',
    'chatFrameDecorationSize',
    'previewCanvasWidth',
    'previewCanvasHeight',
  ] as Array<keyof OverlayConfig>).forEach(key => {
    expectFiniteNumber(config[key], key);
  });
}

describe('config compatibility matrix', () => {
  it('keeps exported high-level option catalogs aligned with typed preset maps', () => {
    expect(Object.keys(THEMES).sort()).toEqual(['dark', 'glass', 'kawaii', 'kiku', 'light', 'minimal', 'neon', 'retro']);
    expect(Object.keys(STYLE_PACKS).sort()).toEqual(['botanicalGlass', 'cozyCafe', 'editorialInk', 'lofiDusk', 'pastelCloud', 'softStudio', 'sterileBroadcast']);
    expect(Object.keys(SCENE_PROFILES).sort()).toEqual(['brb', 'chatting', 'gameplay', 'horizontal']);
    expect(Object.keys(VISUAL_ASSET_PACKS).sort()).toEqual([
      'auroraLoft',
      'botanical',
      'cozy',
      'moonlitLinen',
      'neutral',
      'porcelainTea',
      'sageGlass',
      'sterileBroadcast',
      'velvetPearl',
      'vibe',
    ]);
    expect(Object.keys(MESSAGE_STYLE_PRESETS).sort()).toEqual([
      'classic',
      'glassRibbon',
      'minimalInk',
      'neonFrame',
      'softPill',
      'terminal',
    ]);
  });

  it('renders every major preset family independently without invalid values', () => {
    Object.keys(THEMES).forEach(theme => {
      expectRenderableConfig(parseConfigFromSearch(`?theme=${theme}`));
    });

    (Object.keys(STYLE_PACKS) as Array<OverlayConfig['stylePack']>).forEach(pack => {
      expectRenderableConfig(applyStylePack(DEFAULT_CONFIG, pack));
    });

    (Object.keys(SCENE_PROFILES) as Array<OverlayConfig['sceneProfile']>).forEach(profile => {
      expectRenderableConfig(applySceneProfile(DEFAULT_CONFIG, profile));
    });

    (Object.keys(VISUAL_ASSET_PACKS) as Array<OverlayConfig['visualAssetPack']>).forEach(pack => {
      expectRenderableConfig(applyVisualAssetPack(DEFAULT_CONFIG, pack));
    });

    (Object.keys(MESSAGE_STYLE_PRESETS) as Array<OverlayConfig['messageStylePreset']>).forEach(preset => {
      expectRenderableConfig(applyMessageStylePreset(DEFAULT_CONFIG, preset));
    });
  });

  it('renders representative combined settings without throwing or leaking invalid state', () => {
    const combinations = [
      '?theme=glass&sceneProfile=chatting&stylePack=botanicalGlass&visualAssetPack=sageGlass&layoutTemplate=streamerCard&layoutStyle=vertical&readabilityMode=safe',
      '?theme=dark&sceneProfile=gameplay&stylePack=editorialInk&visualAssetPack=neutral&layoutTemplate=compactLine&layoutStyle=inline&messageMaxLines=2',
      '?theme=kawaii&sceneProfile=brb&stylePack=pastelCloud&visualAssetPack=porcelainTea&layoutTemplate=smsBubble&enableMessageTilt=true&direction=top-to-bottom',
      '?theme=neon&sceneProfile=horizontal&stylePack=lofiDusk&visualAssetPack=auroraLoft&layoutTemplate=eventFirst&layoutStyle=inline&particleMode=events&reducedMotion=true',
      '?theme=light&sceneProfile=chatting&stylePack=softStudio&visualAssetPack=moonlitLinen&chatFrameStyle=glass&messageDecorationOffsetX=16&bubbleSkinOffsetY=-8',
      '?theme=dark&sceneProfile=gameplay&stylePack=sterileBroadcast&visualAssetPack=sterileBroadcast&layoutTemplate=compactLine&enableShimmer=false',
    ];

    combinations.forEach(search => {
      expectRenderableConfig(parseConfigFromSearch(search));
    });
  });

  it.each(Object.keys(THEMES))('renders the full high-level preset matrix for theme %s without invalid numeric state', theme => {
    const stylePacks = ['none', ...Object.keys(STYLE_PACKS)];
    const sceneProfiles = ['custom', ...Object.keys(SCENE_PROFILES)];
    const visualAssetPacks = ['none', ...Object.keys(VISUAL_ASSET_PACKS)];
    const layouts: Array<OverlayConfig['layoutTemplate']> = [
      'classicBubble',
      'streamerCard',
      'compactLine',
      'eventFirst',
      'bentoPriority',
      'smsBubble',
      'kikuChat',
      'catBubble',
    ];

    for (const stylePack of stylePacks) {
      for (const sceneProfile of sceneProfiles) {
        for (const visualAssetPack of visualAssetPacks) {
          for (const layoutTemplate of layouts) {
            const search = `?theme=${theme}&stylePack=${stylePack}&sceneProfile=${sceneProfile}&visualAssetPack=${visualAssetPack}&layoutTemplate=${layoutTemplate}`;
            expectRenderableConfig(parseConfigFromSearch(search));
          }
        }
      }
    }
  }, 30_000);

  it('keeps draggable chat frame decorations below the message layer in preview mode', () => {
    const source = readFileSync(new URL('../components/ChatOverlay.tsx', import.meta.url), 'utf8');

    expect(source).toContain("className=\"chat-frame-decoration-asset\"");
    expect(source).toContain('zIndex: 1');
    expect(source).not.toContain("pointerEvents: 'auto', cursor: 'grab', zIndex: 8");
  });
});

it('keeps each published partial preset: own keys, order and values for URL/JSON consumers', () => {
  const families = { THEMES, MESSAGE_STYLE_PRESETS, STYLE_PACKS, SCENE_PROFILES };
  const wire = Object.fromEntries(Object.entries(families).map(([kind, rows]) =>
    [kind, Object.entries(rows).map(([name, patch]) => [name, Object.entries(patch)])]));
  expect(createHash('sha256').update(JSON.stringify(wire)).digest('hex')).toBe('8320e63e5fd6e623e87771aa026feac657448f560f6c440302e163698bf8cefb');
});
