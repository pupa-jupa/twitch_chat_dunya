import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, type ChatMessage, type OverlayConfig } from '../types/chat';
import { parseConfigFromSearch } from '../components/OverlayPage';
import * as overlayConfigTools from './overlayConfigTools';
import {
  applyThemePreset,
  applySceneProfile,
  applyStylePack,
  buildConfigDiagnostics,
  getMessageDisplayFlags,
  sanitizeMessageText,
} from './overlayConfigTools';

const baseMessage: ChatMessage = {
  id: 'msg_test',
  username: 'viewer',
  displayName: 'Viewer',
  color: '#00adee',
  message: 'hello https://example.com @streamer PogChamp',
  badges: [],
  emotes: [],
  timestamp: 1_700_000_000_000,
  isSubscriber: false,
  isMod: false,
  isVip: false,
  isBroadcaster: false,
  isAction: false,
};

function makeConfig(overrides: Partial<OverlayConfig> = {}): OverlayConfig {
  return { ...DEFAULT_CONFIG, ...overrides };
}

describe('overlay config tools', () => {
  it('applies gameplay scene profile with safe-area and compact defaults', () => {
    const next = applySceneProfile(makeConfig(), 'gameplay');

    expect(next.sceneProfile).toBe('gameplay');
    expect(next.chatAnchor).toBe('bottom-left');
    expect(next.density).toBe('compact');
    expect(next.safeAreaX).toBeGreaterThan(0);
    expect(next.chatFrameStyle).toBe('none');
  });

  it('applies a vibe style pack across typography, background, and soft accents', () => {
    const next = applyStylePack(makeConfig({ theme: 'glass' }), 'lofiDusk');

    expect(next.stylePack).toBe('lofiDusk');
    expect(next.theme).toBe('glass');
    expect(next.bubbleBackgroundMode).toBe('gradient');
    expect(next.accentVariant).toBe('underline');
    expect(next.motionPreset).toBe('soft');
    expect(next.roleStyleIntensity).toBe('low');
    expect(next.animatedGradient).toBe(false);
  });

  it('resets style pack visual params when switching style pack to none', () => {
    const themed = applyThemePreset(makeConfig(), 'glass');
    const packed = applyStylePack(themed, 'lofiDusk');

    const next = applyStylePack(packed, 'none');

    expect(next.theme).toBe('glass');
    expect(next.stylePack).toBe('none');
    expect(next.messageStylePreset).toBe('glassRibbon');
    expect(next.bubbleBackgroundMode).toBe('glass');
    expect(next.messagePattern).toBe('none');
    expect(next.animatedGradient).toBe(false);
    expect(next.accentVariant).toBe('solid');
    expect(next.accentColorSource).toBe('custom');
    expect(next.usernameTextTransform).toBe('none');
    expect(next.textShadow).toBe('dark');
  });

  it('applies a theme from clean visual defaults instead of leaking previous style params', () => {
    const previous = applyStylePack(makeConfig({
      channel: 'streamer',
      layoutStyle: 'inline',
      sceneProfile: 'horizontal',
      previewCanvasWidth: 760,
      previewCanvasHeight: 180,
      theme: 'dark',
    }), 'lofiDusk');

    const next = applyThemePreset(previous, 'glass');

    expect(next.theme).toBe('glass');
    expect(next.stylePack).toBe('none');
    expect(next.channel).toBe('streamer');
    expect(next.layoutStyle).toBe('inline');
    expect(next.sceneProfile).toBe('horizontal');
    expect(next.previewCanvasWidth).toBe(760);
    expect(next.previewCanvasHeight).toBe(180);
    expect(next.messageStylePreset).toBe('glassRibbon');
    expect(next.bubbleBackgroundMode).toBe('glass');
    expect(next.messagePattern).toBe(DEFAULT_CONFIG.messagePattern);
    expect(next.animatedGradient).toBe(DEFAULT_CONFIG.animatedGradient);
    expect(next.accentVariant).toBe(DEFAULT_CONFIG.accentVariant);
    expect(next.accentColorSource).toBe(DEFAULT_CONFIG.accentColorSource);
    expect(next.usernameTextTransform).toBe(DEFAULT_CONFIG.usernameTextTransform);
    expect(next.particleMode).toBe(DEFAULT_CONFIG.particleMode);
  });

  it('resets previous style pack details before applying a different vibe pack', () => {
    const packed = applyStylePack(makeConfig(), 'lofiDusk');
    const next = applyStylePack(packed, 'softStudio');

    expect(next.stylePack).toBe('softStudio');
    expect(next.bubbleBackgroundMode).toBe('solid');
    expect(next.messagePattern).toBe('none');
    expect(next.animatedGradient).toBe(false);
    expect(next.nicknameGradient).toBe(false);
    expect(next.textShadow).toBe('none');
  });

  it('applies sterile broadcast as a restrained OBS-safe style pack', () => {
    const next = applyStylePack(makeConfig({
      animatedGradient: true,
      enableParticles: true,
      enableRainbowBorder: true,
      enableShimmer: true,
      nicknameGradient: true,
    }), 'sterileBroadcast');

    expect(next.stylePack).toBe('sterileBroadcast');
    expect(next.bubbleBackgroundMode).toBe('solid');
    expect(next.messageBg).toBe('#090b0f');
    expect(next.messageBorderRadius).toBe(7);
    expect(next.animatedGradient).toBe(false);
    expect(next.enableParticles).toBe(false);
    expect(next.enableRainbowBorder).toBe(false);
    expect(next.enableShimmer).toBe(false);
    expect(next.nicknameGradient).toBe(false);
    expect(next.roleStyleIntensity).toBe('low');
  });

  it('applies Kiku as a separate faithful chat preset', () => {
    const next = applyThemePreset(
      makeConfig({ channel: 'streamer' }),
      'kiku' as OverlayConfig['theme'],
    );

    expect(next).toMatchObject({
      theme: 'kiku',
      layoutTemplate: 'kikuChat',
      layoutStyle: 'vertical',
      stylePack: 'none',
      visualAssetPack: 'none',
      kikuSceneMode: 'transparent',
      kikuFrameOpacity: 100,
      kikuDecorationOpacity: 100,
      enableMessageTilt: false,
      enableParticles: false,
      enableShimmer: false,
    });
    expect(next.channel).toBe('streamer');
  });

  it('exits Kiku without leaking its layout into an existing theme', () => {
    const kiku = applyThemePreset(makeConfig({ channel: 'streamer' }), 'kiku');
    const next = applyThemePreset(kiku, 'dark');

    expect(next).toMatchObject({
      theme: 'dark',
      channel: 'streamer',
      layoutTemplate: DEFAULT_CONFIG.layoutTemplate,
      layoutStyle: DEFAULT_CONFIG.layoutStyle,
      direction: DEFAULT_CONFIG.direction,
      density: DEFAULT_CONFIG.density,
      chatAnchor: DEFAULT_CONFIG.chatAnchor,
      previewCanvasWidth: DEFAULT_CONFIG.previewCanvasWidth,
      previewCanvasHeight: DEFAULT_CONFIG.previewCanvasHeight,
      messageGap: DEFAULT_CONFIG.messageGap,
      enableSubStyles: DEFAULT_CONFIG.enableSubStyles,
      enableModStyles: DEFAULT_CONFIG.enableModStyles,
      enableBroadcasterStyle: DEFAULT_CONFIG.enableBroadcasterStyle,
      enableBitsStyles: DEFAULT_CONFIG.enableBitsStyles,
      enableShimmer: DEFAULT_CONFIG.enableShimmer,
      heroEvents: DEFAULT_CONFIG.heroEvents,
    });
  });

  it('isolates Kiku from conflicting visual settings', () => {
    const resolver = (overlayConfigTools as unknown as {
      resolveEffectiveOverlayConfig?: (config: OverlayConfig) => OverlayConfig;
    }).resolveEffectiveOverlayConfig;

    expect(typeof resolver).toBe('function');

    const next = resolver!(makeConfig({
      theme: 'kiku' as OverlayConfig['theme'],
      layoutTemplate: 'bentoPriority',
      layoutStyle: 'bento',
      stylePack: 'lofiDusk',
      visualAssetPack: 'auroraLoft',
      bubbleSkinPreset: 'custom',
      bubbleSkinCustomUrl: 'foreign-bubble.png',
      messageDecorationPreset: 'custom',
      messageDecorationCustomUrl: 'foreign-message.png',
      chatFrameDecorationPreset: 'custom',
      chatFrameDecorationCustomUrl: 'foreign-frame.png',
      messageBackgroundNoise: true,
      messagePattern: 'scanlines',
      animatedGradient: true,
      nicknameGradient: true,
      enableMessageTilt: true,
      enableParticles: true,
      enableRainbowBorder: true,
      enableShimmer: true,
      enableSubStyles: true,
      enableModStyles: true,
      enableBroadcasterStyle: true,
      enableBitsStyles: true,
      heroEvents: true,
      fontFamily: 'Georgia',
      fontSize: 29,
      fontWeight: '300',
      lineHeight: 2.4,
      letterSpacing: 4,
      textColor: '#345678',
      customUsernameColor: '#876543',
      usernameFontSize: 19,
      messageGap: 24,
      maxMessageWidth: 42,
      badgeSize: 28,
      emoteSize: 56,
    }));

    expect(next).toMatchObject({
      layoutTemplate: 'kikuChat',
      layoutStyle: 'vertical',
      stylePack: 'none',
      visualAssetPack: 'none',
      bubbleSkinPreset: 'none',
      bubbleSkinCustomUrl: '',
      messageDecorationPreset: 'none',
      messageDecorationCustomUrl: '',
      chatFrameDecorationPreset: 'none',
      chatFrameDecorationCustomUrl: '',
      messageBackgroundNoise: false,
      messagePattern: 'none',
      animatedGradient: false,
      nicknameGradient: true,
      enableMessageTilt: false,
      enableParticles: false,
      enableRainbowBorder: false,
      enableShimmer: true,
      enableSubStyles: true,
      enableModStyles: false,
      enableBroadcasterStyle: false,
      enableBitsStyles: true,
      heroEvents: false,
      fontFamily: 'Comfortaa',
      fontSize: 18,
      fontWeight: '700',
      lineHeight: 1.2,
      letterSpacing: 0.7,
      textColor: '#345678',
      customUsernameColor: '#876543',
      usernameFontSize: 18,
      messageGap: 0,
      maxMessageWidth: 100,
      badgeSize: 8,
      emoteSize: 24,
    });
  });

  it('bounds external Kiku placement and timing values to the configurator ranges', () => {
    const resolver = (overlayConfigTools as unknown as {
      resolveEffectiveOverlayConfig?: (config: OverlayConfig) => OverlayConfig;
    }).resolveEffectiveOverlayConfig;

    expect(typeof resolver).toBe('function');

    const next = resolver!(makeConfig({
      theme: 'kiku',
      direction: 'sideways' as OverlayConfig['direction'],
      chatAnchor: 'outside' as OverlayConfig['chatAnchor'],
      safeAreaX: 50_000,
      safeAreaY: -200,
      maxMessages: -5,
      hideAfter: -10,
      animationSpeed: 50_000,
      kikuFrameOpacity: -20,
      kikuDecorationOpacity: 900,
    }));

    expect(next).toMatchObject({
      direction: 'top-to-bottom',
      chatAnchor: 'top-left',
      safeAreaX: 80,
      safeAreaY: 0,
      maxMessages: 3,
      hideAfter: 0,
      animationSpeed: 1000,
      kikuFrameOpacity: 20,
      kikuDecorationOpacity: 100,
    });
  });

  it('sanitizes links and exposes mention/emote-only flags', () => {
    const config = makeConfig({
      linkHandling: 'replace',
      linkReplacement: '[link hidden]',
      highlightMentions: true,
      streamerName: 'streamer',
      emoteOnlyScale: 1.8,
    });

    expect(sanitizeMessageText(baseMessage.message, config)).toBe('hello [link hidden] @streamer PogChamp');
    expect(getMessageDisplayFlags(baseMessage, config)).toMatchObject({
      hasMention: true,
      isEmoteOnly: false,
    });
  });

  it('treats link replacement as literal text even for replacement patterns', () => {
    const config = makeConfig({ linkHandling: 'replace', linkReplacement: "$& $'" });
    expect(sanitizeMessageText('one https://chat.test two', config)).toBe("one $& $' two");
  });

  it('reports readability risks for tiny transparent text', () => {
    const diagnostics = buildConfigDiagnostics(makeConfig({
      fontSize: 10,
      messageBgOpacity: 0,
      bubbleBackgroundMode: 'none',
      textShadow: 'none',
      messageTextStrokeWidth: 0,
      contrastGuard: true,
    }));

    expect(diagnostics.some(item => item.type === 'readability')).toBe(true);
    expect(diagnostics.some(item => item.type === 'contrast')).toBe(true);
  });
});

describe('expanded URL parsing', () => {
  it('normalizes conflicting Kiku URL params after preserving supported controls', () => {
    const config = parseConfigFromSearch(
      '?theme=kiku' +
        '&kikuSceneMode=room' +
        '&kikuFrameOpacity=72' +
        '&kikuDecorationOpacity=64' +
        '&fontFamily=Georgia' +
        '&fontSize=19' +
        '&messageGap=28' +
        '&maxMessageWidth=82' +
        '&stylePack=lofiDusk' +
        '&visualAssetPack=auroraLoft' +
        '&layoutTemplate=bentoPriority' +
        '&layoutStyle=bento' +
        '&bubbleSkinPreset=custom' +
        '&messageDecorationPreset=custom' +
        '&chatFrameDecorationPreset=custom' +
        '&enableParticles=true' +
        '&enableShimmer=true',
    );

    expect(config).toMatchObject({
      theme: 'kiku',
      kikuSceneMode: 'room',
      kikuFrameOpacity: 72,
      kikuDecorationOpacity: 64,
      fontFamily: 'Comfortaa',
      fontSize: 18,
      messageGap: 0,
      maxMessageWidth: 100,
      stylePack: 'none',
      visualAssetPack: 'none',
      layoutTemplate: 'kikuChat',
      layoutStyle: 'vertical',
      bubbleSkinPreset: 'none',
      messageDecorationPreset: 'none',
      chatFrameDecorationPreset: 'none',
      enableParticles: false,
      enableShimmer: true,
    });
  });

  it('falls back to transparent mode for an invalid Kiku scene value', () => {
    const config = parseConfigFromSearch('?theme=kiku&kikuSceneMode=unexpected');

    expect(config.kikuSceneMode).toBe('transparent');
  });

  it('parses the bubbles scene and clamps the adjustable Kiku nameplate width', () => {
    const narrow = parseConfigFromSearch('?theme=kiku&kikuSceneMode=bubbles&kikuNameplateWidth=60');
    const wide = parseConfigFromSearch('?theme=kiku&kikuSceneMode=bubbles&kikuNameplateWidth=180');
    const tooNarrow = parseConfigFromSearch('?theme=kiku&kikuNameplateWidth=20');
    const tooWide = parseConfigFromSearch('?theme=kiku&kikuNameplateWidth=240');

    expect(narrow).toMatchObject({
      kikuSceneMode: 'bubbles',
      previewCanvasWidth: 500,
      previewCanvasHeight: 790,
      kikuNameplateWidth: 60,
    });
    expect(wide.kikuNameplateWidth).toBe(180);
    expect(tooNarrow.kikuNameplateWidth).toBe(60);
    expect(tooWide.kikuNameplateWidth).toBe(180);
  });

  it('parses layout, frame, readability, badge, event, and filter params', () => {
    const config = parseConfigFromSearch(
      '?layoutTemplate=eventFirst' +
        '&sceneProfile=chatting' +
        '&stylePack=softStudio' +
        '&visualAssetPack=cozy' +
        '&messageDecorationPreset=cozyMug' +
        '&messageDecorationPosition=top-right' +
        '&messageDecorationSize=88' +
        '&messageDecorationOffsetX=12' +
        '&messageDecorationOffsetY=-8' +
        '&bubbleSkinPreset=cozyMug' +
        '&bubbleSkinOpacity=77' +
        '&bubbleSkinOffsetX=-14' +
        '&bubbleSkinOffsetY=6' +
        '&chatFrameDecorationPreset=pearlDots' +
        '&chatFrameDecorationPosition=bottom-right' +
        '&chatFrameDecorationSize=180' +
        '&chatFrameDecorationOffsetX=22' +
        '&chatFrameDecorationOffsetY=-11' +
        '&chatAnchor=top-right' +
        '&safeAreaX=18' +
        '&safeAreaY=24' +
        '&chatFrameStyle=glass' +
        '&chatFramePadding=12' +
        '&density=relaxed' +
        '&usernamePill=true' +
        '&usernamePillBg=%23000000' +
        '&usernameColorCorrection=boost' +
        '&messagePattern=scanlines' +
        '&accentVariant=corner' +
        '&accentColorSource=username' +
        '&eventCardTemplate=hero' +
        '&heroEvents=true' +
        '&eventDurationMultiplier=2' +
        '&revealSequence=staggered' +
        '&reducedMotion=true' +
        '&particleMode=events' +
        '&badgeStyle=mono' +
        '&badgePosition=aboveName' +
        '&emoteOnlyScale=2' +
        '&readabilityMode=highContrast' +
        '&contrastGuard=true' +
        '&linkHandling=replace' +
        '&highlightMentions=true' +
        '&streamerName=mychannel' +
        '&collapseSameUser=true' +
        '&showDiagnostics=true',
    );

    expect(config.layoutTemplate).toBe('eventFirst');
    expect(config.sceneProfile).toBe('chatting');
    expect(config.stylePack).toBe('softStudio');
    expect(config.visualAssetPack).toBe('cozy');
    expect(config.messageDecorationPreset).toBe('cozyMug');
    expect(config.messageDecorationPosition).toBe('top-right');
    expect(config.messageDecorationSize).toBe(88);
    expect(config.messageDecorationOffsetX).toBe(12);
    expect(config.messageDecorationOffsetY).toBe(-8);
    expect(config.bubbleSkinPreset).toBe('cozyMug');
    expect(config.bubbleSkinOpacity).toBe(77);
    expect(config.bubbleSkinOffsetX).toBe(-14);
    expect(config.bubbleSkinOffsetY).toBe(6);
    expect(config.chatFrameDecorationPreset).toBe('pearlDots');
    expect(config.chatFrameDecorationPosition).toBe('bottom-right');
    expect(config.chatFrameDecorationSize).toBe(180);
    expect(config.chatFrameDecorationOffsetX).toBe(22);
    expect(config.chatFrameDecorationOffsetY).toBe(-11);
    expect(config.chatAnchor).toBe('top-right');
    expect(config.chatFrameStyle).toBe('glass');
    expect(config.usernamePill).toBe(true);
    expect(config.messagePattern).toBe('scanlines');
    expect(config.accentColorSource).toBe('username');
    expect(config.eventCardTemplate).toBe('hero');
    expect(config.revealSequence).toBe('staggered');
    expect(config.badgeStyle).toBe('mono');
    expect(config.readabilityMode).toBe('highContrast');
    expect(config.linkHandling).toBe('replace');
    expect(config.showDiagnostics).toBe(true);
  });

  it('materializes sparse high-level preset params into their dependent settings', () => {
    const config = parseConfigFromSearch(
      '?theme=light&sceneProfile=horizontal&stylePack=softStudio&visualAssetPack=porcelainTea&messageStylePreset=glassRibbon',
    );

    expect(config.theme).toBe('light');
    expect(config.sceneProfile).toBe('horizontal');
    expect(config.stylePack).toBe('softStudio');
    expect(config.visualAssetPack).toBe('porcelainTea');
    expect(config.messageStylePreset).toBe('glassRibbon');
    expect(config.layoutStyle).toBe('inline');
    expect(config.previewCanvasWidth).toBe(760);
    expect(config.textColor).toBe('#17201b');
    expect(config.bubbleBackgroundMode).toBe('glass');
    expect(config.bubbleSkinPreset).toBe('custom');
    expect(config.bubbleSkinCustomUrl).toContain('porcelain-tea/bubble-skin');
  });

  it('parses sterile broadcast style and asset packs from sparse URL params', () => {
    const config = parseConfigFromSearch('?stylePack=sterileBroadcast&visualAssetPack=sterileBroadcast');

    expect(config.stylePack).toBe('sterileBroadcast');
    expect(config.visualAssetPack).toBe('sterileBroadcast');
    expect(config.messageBg).toBe('#090b0f');
    expect(config.messageDecorationPreset).toBe('custom');
    expect(config.messageDecorationCustomUrl).toContain('sterile-broadcast/message-ornament');
    expect(config.chatFrameDecorationCustomUrl).toContain('sterile-broadcast/corner-cluster');
  });

  it('ignores invalid numeric params instead of producing NaN config values', () => {
    const config = parseConfigFromSearch('?fontSize=abc&messagePadding=&previewCanvasWidth=wide');

    expect(config.fontSize).toBe(DEFAULT_CONFIG.fontSize);
    expect(config.messagePadding).toBe(DEFAULT_CONFIG.messagePadding);
    expect(config.previewCanvasWidth).toBe(DEFAULT_CONFIG.previewCanvasWidth);
  });
});
