import type { CSSProperties } from 'react';
import { DEFAULT_CONFIG, THEMES, type ChatMessage, type OverlayConfig } from '../types/chat';
import { applyMessageStylePreset } from './messageStyleEngine';
import { KIKU_THEME_VALUES } from './kikuPreset';
export { resolveEffectiveOverlayConfig } from './kikuPreset';

export interface ConfigDiagnostic {
  type: 'readability' | 'contrast' | 'performance' | 'url' | 'layout';
  severity: 'info' | 'warning' | 'danger';
  message: string;
}

export interface MessageDisplayFlags {
  hasMention: boolean;
  isEmoteOnly: boolean;
  isLinkOnly: boolean;
  isEvent: boolean;
}

type SceneProfile = OverlayConfig['sceneProfile'];
type StylePack = OverlayConfig['stylePack'];
type Theme = OverlayConfig['theme'];

const URL_PATTERN = /https?:\/\/[^\s]+/gi;

const THEME_VISUAL_RESET_KEYS: Array<keyof OverlayConfig> = [
  'fontFamily',
  'fontWeight',
  'usernameFontWeight',
  'usernameTextTransform',
  'usernameLetterSpacing',
  'usernamePill',
  'usernamePillBg',
  'usernamePillOpacity',
  'usernameColorCorrection',
  'usernameGradientEnd',
  'textColor',
  'customUsernameColor',
  'timestampColor',
  'messageStylePreset',
  'bubbleBackgroundMode',
  'messageBg',
  'messageBgOpacity',
  'messageGradientStart',
  'messageGradientEnd',
  'messageGradientAngle',
  'messageGradientSpeed',
  'messageBackgroundNoise',
  'messagePattern',
  'animatedGradient',
  'messageShadow',
  'messagePadding',
  'messageBorderRadius',
  'messageBorderColor',
  'messageBorderWidth',
  'messageBorderLeft',
  'accentVariant',
  'accentColorSource',
  'cornerAccent',
  'underlineUsername',
  'backdropBlur',
  'textShadow',
  'glowColor',
  'messageTextStrokeWidth',
  'messageTextStrokeColor',
  'messageMaxLines',
  'messageTextOpacity',
  'bodyEmphasis',
  'roleStyleIntensity',
  'animationIn',
  'motionPreset',
  'revealSequence',
  'reducedMotion',
  'particleMode',
  'nicknameGradient',
  'textGlowIntensity',
];

const THEME_VISUAL_DEFAULTS = THEME_VISUAL_RESET_KEYS.reduce<Partial<OverlayConfig>>((acc, key) => {
  return {
    ...acc,
    [key]: DEFAULT_CONFIG[key],
  };
}, {});

const KIKU_MANAGED_DEFAULTS = (Object.keys(KIKU_THEME_VALUES) as Array<keyof OverlayConfig>)
  .reduce<Partial<OverlayConfig>>((acc, key) => ({
    ...acc,
    [key]: DEFAULT_CONFIG[key],
  }), {});

export const STYLE_PACKS: Record<Exclude<StylePack, 'none'>, Partial<OverlayConfig>> = {
  softStudio: {
    stylePack: 'softStudio',
    messageStylePreset: 'softPill',
    bubbleBackgroundMode: 'solid',
    messageBg: '#f7f8f3',
    messageBgOpacity: 92,
    textColor: '#17201b',
    customUsernameColor: '#5f7f68',
    messageBorderColor: '#9fb3a6',
    messageBorderWidth: 1,
    messageBorderLeft: false,
    messageBorderRadius: 14,
    messagePadding: 11,
    messageShadow: 'soft',
    accentVariant: 'underline',
    accentColorSource: 'custom',
    fontFamily: 'Open Sans',
    fontWeight: '500',
    usernameFontWeight: '700',
    usernameColorCorrection: 'soften',
    motionPreset: 'soft',
    roleStyleIntensity: 'low',
    textShadow: 'none',
    messagePattern: 'none',
    animatedGradient: false,
    particleMode: 'off',
  },
  cozyCafe: {
    stylePack: 'cozyCafe',
    messageStylePreset: 'softPill',
    bubbleBackgroundMode: 'solid',
    messageBg: '#2a2026',
    messageBgOpacity: 88,
    textColor: '#fff3e4',
    customUsernameColor: '#e3b978',
    messageBorderColor: '#b88962',
    messageBorderWidth: 1,
    messageBorderLeft: false,
    messageBorderRadius: 18,
    messagePadding: 12,
    messageShadow: 'soft',
    accentVariant: 'corner',
    accentColorSource: 'custom',
    cornerAccent: true,
    fontFamily: 'Nunito',
    fontWeight: '600',
    usernameFontWeight: '800',
    usernameColorCorrection: 'soften',
    motionPreset: 'soft',
    roleStyleIntensity: 'low',
    textShadow: 'dark',
    messagePattern: 'none',
    animatedGradient: false,
    particleMode: 'off',
  },
  lofiDusk: {
    stylePack: 'lofiDusk',
    messageStylePreset: 'glassRibbon',
    bubbleBackgroundMode: 'gradient',
    messageGradientStart: '#211b2d',
    messageGradientEnd: '#31483f',
    messageGradientAngle: 145,
    messageBgOpacity: 86,
    textColor: '#f8eef2',
    customUsernameColor: '#b9d8c2',
    usernameGradientEnd: '#eab7a8',
    messageBorderColor: '#d7a59b',
    messageBorderWidth: 1,
    messageBorderLeft: false,
    messageBorderRadius: 16,
    messagePadding: 11,
    backdropBlur: 6,
    messageShadow: 'soft',
    accentVariant: 'underline',
    accentColorSource: 'custom',
    fontFamily: 'Poppins',
    fontWeight: '500',
    usernameFontWeight: '700',
    usernameColorCorrection: 'soften',
    nicknameGradient: true,
    motionPreset: 'soft',
    animationIn: 'slideUp',
    roleStyleIntensity: 'low',
    textShadow: 'dark',
    messagePattern: 'none',
    animatedGradient: false,
    particleMode: 'off',
  },
  botanicalGlass: {
    stylePack: 'botanicalGlass',
    messageStylePreset: 'glassRibbon',
    bubbleBackgroundMode: 'glass',
    messageBg: '#dfe8de',
    messageBgOpacity: 18,
    textColor: '#edf8ef',
    customUsernameColor: '#9fd1ac',
    messageBorderColor: '#9fc6a5',
    messageBorderWidth: 1,
    messageBorderLeft: false,
    messageBorderRadius: 16,
    messagePadding: 11,
    backdropBlur: 10,
    messageShadow: 'soft',
    accentVariant: 'corner',
    accentColorSource: 'custom',
    cornerAccent: true,
    fontFamily: 'Nunito',
    fontWeight: '600',
    usernameFontWeight: '800',
    usernameColorCorrection: 'soften',
    motionPreset: 'soft',
    roleStyleIntensity: 'low',
    textShadow: 'dark',
    messageBackgroundNoise: true,
    messagePattern: 'none',
    animatedGradient: false,
    particleMode: 'off',
  },
  editorialInk: {
    stylePack: 'editorialInk',
    messageStylePreset: 'minimalInk',
    bubbleBackgroundMode: 'solid',
    messageBg: '#f5f1e8',
    messageBgOpacity: 94,
    textColor: '#1f2320',
    customUsernameColor: '#6d5a3f',
    messageBorderColor: '#756f64',
    messageBorderWidth: 0,
    messageBorderLeft: true,
    messageBorderRadius: 4,
    messagePadding: 9,
    textShadow: 'none',
    messageTextStrokeWidth: 0,
    messageShadow: 'soft',
    accentVariant: 'solid',
    accentColorSource: 'custom',
    fontFamily: 'Georgia',
    fontWeight: '500',
    usernameFontWeight: '700',
    usernameColorCorrection: 'soften',
    motionPreset: 'soft',
    roleStyleIntensity: 'low',
    reducedMotion: true,
    messagePattern: 'none',
    animatedGradient: false,
    particleMode: 'off',
  },
  pastelCloud: {
    stylePack: 'pastelCloud',
    messageStylePreset: 'softPill',
    bubbleBackgroundMode: 'gradient',
    messageGradientStart: '#f8fbff',
    messageGradientEnd: '#e8f5ef',
    messageGradientAngle: 120,
    messageBgOpacity: 94,
    textColor: '#24302b',
    customUsernameColor: '#6f8fb0',
    messageBorderColor: '#b7d5c9',
    messageBorderWidth: 1,
    messageBorderLeft: false,
    messageBorderRadius: 18,
    messagePadding: 12,
    messageShadow: 'soft',
    accentVariant: 'underline',
    accentColorSource: 'custom',
    fontFamily: 'Poppins',
    fontWeight: '500',
    usernameFontWeight: '700',
    usernameColorCorrection: 'soften',
    motionPreset: 'soft',
    roleStyleIntensity: 'low',
    textShadow: 'none',
    messagePattern: 'none',
    animatedGradient: false,
    particleMode: 'off',
  },
  sterileBroadcast: {
    stylePack: 'sterileBroadcast',
    messageStylePreset: 'classic',
    bubbleBackgroundMode: 'solid',
    messageBg: '#090b0f',
    messageBgOpacity: 72,
    textColor: '#f4f6f8',
    customUsernameColor: '#9ac7d8',
    timestampColor: '#aeb7c2',
    messageBorderColor: 'rgba(174,183,194,0.22)',
    messageBorderWidth: 1,
    messageBorderLeft: false,
    messageBorderRadius: 7,
    messagePadding: 9,
    messageShadow: 'none',
    accentVariant: 'solid',
    accentColorSource: 'role',
    fontFamily: 'Inter',
    fontWeight: '500',
    usernameFontWeight: '700',
    usernameTextTransform: 'none',
    usernameLetterSpacing: 0,
    usernamePill: false,
    usernameColorCorrection: 'soften',
    textShadow: 'dark',
    textGlowIntensity: 0.55,
    messageTextStrokeWidth: 0,
    messageBackgroundNoise: false,
    messagePattern: 'none',
    animatedGradient: false,
    nicknameGradient: false,
    enableParticles: false,
    enableRainbowBorder: false,
    enableShimmer: false,
    motionPreset: 'soft',
    animationIn: 'fadeIn',
    animationSpeed: 220,
    particleMode: 'off',
    roleStyleIntensity: 'low',
    readabilityMode: 'safe',
    contrastGuard: true,
  },
};

export const SCENE_PROFILES: Record<Exclude<SceneProfile, 'custom'>, Partial<OverlayConfig>> = {
  gameplay: {
    sceneProfile: 'gameplay',
    chatAnchor: 'bottom-left',
    safeAreaX: 18,
    safeAreaY: 18,
    density: 'compact',
    layoutTemplate: 'compactLine',
    maxMessages: 12,
    chatFrameStyle: 'none',
    previewCanvasWidth: 400,
    previewCanvasHeight: 600,
    readabilityMode: 'safe',
    contrastGuard: true,
  },
  chatting: {
    sceneProfile: 'chatting',
    chatAnchor: 'bottom-right',
    safeAreaX: 24,
    safeAreaY: 24,
    density: 'normal',
    layoutTemplate: 'streamerCard',
    maxMessages: 18,
    chatFrameStyle: 'glass',
    chatFrameOpacity: 18,
    chatFramePadding: 10,
    previewCanvasWidth: 430,
    previewCanvasHeight: 720,
  },
  brb: {
    sceneProfile: 'brb',
    chatAnchor: 'center-right',
    safeAreaX: 28,
    safeAreaY: 28,
    density: 'relaxed',
    layoutTemplate: 'classicBubble',
    maxMessages: 10,
    chatFrameStyle: 'subtle',
    chatFrameOpacity: 32,
    chatFramePadding: 14,
    previewCanvasWidth: 500,
    previewCanvasHeight: 500,
  },
  horizontal: {
    sceneProfile: 'horizontal',
    chatAnchor: 'bottom-left',
    safeAreaX: 18,
    safeAreaY: 12,
    density: 'compact',
    layoutTemplate: 'compactLine',
    layoutStyle: 'inline',
    maxMessages: 8,
    maxMessageWidth: 100,
    chatFrameStyle: 'solid',
    chatFrameOpacity: 26,
    chatFramePadding: 8,
    previewCanvasWidth: 760,
    previewCanvasHeight: 180,
  },
};

export function applyStylePack(config: OverlayConfig, pack: StylePack): OverlayConfig {
  if (pack === 'none') {
    if (config.theme !== 'custom') {
      return applyThemePreset(config, config.theme);
    }
    return {
      ...config,
      ...THEME_VISUAL_DEFAULTS,
      stylePack: 'none',
    };
  }
  const packValues = STYLE_PACKS[pack];
  const preset = packValues.messageStylePreset ?? DEFAULT_CONFIG.messageStylePreset;
  const resetConfig: OverlayConfig = {
    ...config,
    ...THEME_VISUAL_DEFAULTS,
  };
  const presetConfig = preset !== 'custom'
    ? applyMessageStylePreset(resetConfig, preset)
    : resetConfig;
  return {
    ...presetConfig,
    ...packValues,
    stylePack: pack,
  };
}

export function applyThemePreset(config: OverlayConfig, theme: Theme): OverlayConfig {
  const sourceConfig = config.theme === 'kiku' && theme !== 'kiku'
    ? { ...config, ...KIKU_MANAGED_DEFAULTS }
    : config;

  if (theme === 'custom') return { ...sourceConfig, theme };

  const themeValues = THEMES[theme] ?? {};
  const preset = themeValues.messageStylePreset ?? DEFAULT_CONFIG.messageStylePreset;
  const resetConfig: OverlayConfig = {
    ...sourceConfig,
    ...THEME_VISUAL_DEFAULTS,
    theme,
    stylePack: 'none',
  };

  const presetConfig = preset !== 'custom'
    ? applyMessageStylePreset(resetConfig, preset)
    : resetConfig;

  return {
    ...presetConfig,
    ...themeValues,
    theme,
    stylePack: 'none',
  };
}

export function applySceneProfile(config: OverlayConfig, profile: SceneProfile): OverlayConfig {
  if (profile === 'custom') return { ...config, sceneProfile: 'custom' };
  return {
    ...config,
    ...SCENE_PROFILES[profile],
    sceneProfile: profile,
  };
}

export function sanitizeMessageText(text: string, config: OverlayConfig): string {
  if (config.linkHandling === 'show') return text;
  if (config.linkHandling === 'hide') {
    return text.replace(URL_PATTERN, '').replace(/\s{2,}/g, ' ').trim();
  }
  return text.replace(URL_PATTERN, config.linkReplacement);
}

export function getMessageDisplayFlags(message: ChatMessage, config: OverlayConfig): MessageDisplayFlags {
  const sanitized = sanitizeMessageText(message.message, config);
  const streamer = config.streamerName.trim().toLowerCase();
  const tokens = sanitized.trim().split(/\s+/).filter(Boolean);
  const emoteNames = message.emotes.flatMap(emote =>
    emote.positions.map(pos => message.message.slice(pos.start, pos.end + 1)),
  );
  const uniqueEmoteNames = new Set(emoteNames);

  return {
    hasMention: Boolean(
      config.highlightMentions &&
      streamer &&
      sanitized.toLowerCase().includes(`@${streamer}`),
    ),
    isEmoteOnly: tokens.length > 0 && uniqueEmoteNames.size > 0 && tokens.every(token => uniqueEmoteNames.has(token)),
    isLinkOnly: tokens.length > 0 && tokens.every(token => /^https?:\/\//i.test(token)),
    isEvent: Boolean(message.systemEvent),
  };
}

export function buildConfigDiagnostics(config: OverlayConfig): ConfigDiagnostic[] {
  const diagnostics: ConfigDiagnostic[] = [];

  if (config.contrastGuard && config.fontSize < config.minReadableFontSize) {
    diagnostics.push({
      type: 'readability',
      severity: 'warning',
      message: `Font size ${config.fontSize}px is below the readable minimum ${config.minReadableFontSize}px.`,
    });
  }

  const transparentNoAssist =
    config.bubbleBackgroundMode === 'none' &&
    config.messageBgOpacity < 10 &&
    config.textShadow === 'none' &&
    config.messageTextStrokeWidth === 0;
  if (config.contrastGuard && transparentNoAssist) {
    diagnostics.push({
      type: 'contrast',
      severity: 'danger',
      message: 'Transparent messages need shadow or text outline for noisy OBS scenes.',
    });
  }

  if ((config.backdropBlur > 12 || config.enableParticles || config.animatedGradient) && !config.reducedMotion) {
    diagnostics.push({
      type: 'performance',
      severity: 'info',
      message: 'Blur, animated gradients, and particles can cost more in OBS Browser Source.',
    });
  }

  if (config.previewCanvasWidth > 700 && config.layoutStyle !== 'inline') {
    diagnostics.push({
      type: 'layout',
      severity: 'info',
      message: 'Wide preview sizes usually work best with compact inline layout.',
    });
  }

  const embeddedAssetBytes =
    (config.messageDecorationPreset === 'custom' && config.messageDecorationCustomUrl.startsWith('data:') ? config.messageDecorationCustomUrl.length : 0) +
    (config.bubbleSkinPreset === 'custom' && config.bubbleSkinCustomUrl.startsWith('data:') ? config.bubbleSkinCustomUrl.length : 0) +
    (config.chatFrameDecorationPreset === 'custom' && config.chatFrameDecorationCustomUrl.startsWith('data:') ? config.chatFrameDecorationCustomUrl.length : 0);
  if (embeddedAssetBytes > 180_000) {
    diagnostics.push({
      type: 'url',
      severity: 'warning',
      message: 'Large uploaded assets are embedded in the OBS URL. Prefer small WebP files or hosted URLs for production scenes.',
    });
  }

  return diagnostics;
}

export function getDensityScale(config: OverlayConfig): number {
  if (config.density === 'compact') return 0.76;
  if (config.density === 'relaxed') return 1.22;
  return 1;
}

export function getRoleAccentColor(message: ChatMessage, config: OverlayConfig): string {
  if (message.isBroadcaster) return '#c45cf6';
  if (message.isMod) return '#00ff66';
  if (message.isVip) return '#ff69b4';
  if (message.isSubscriber) return '#9146ff';
  if (message.systemEvent === 'bits') return '#ffb900';
  return config.messageBorderColor;
}

export function getAnchorStyle(config: OverlayConfig): CSSProperties {
  const horizontal = config.chatAnchor.endsWith('right') ? 'flex-end' : 'flex-start';
  const vertical = config.chatAnchor.startsWith('top')
    ? 'flex-start'
    : config.chatAnchor.startsWith('center')
      ? 'center'
      : 'flex-end';

  return {
    alignItems: horizontal,
    justifyContent: vertical,
  };
}

export function getFrameStyle(config: OverlayConfig): CSSProperties {
  const base: CSSProperties = {
    width: '100%',
    maxWidth: '100%',
    height: '100%',
    padding: config.chatFramePadding,
    borderRadius: config.chatFrameRadius,
    overflow: 'hidden',
  };

  if (config.chatFrameStyle === 'none') {
    return {
      ...base,
      padding: config.chatFramePadding,
      background: 'transparent',
    };
  }

  const bg = hexOrRgba(config.chatFrameBg, config.chatFrameOpacity / 100);
  if (config.chatFrameStyle === 'glass') {
    return {
      ...base,
      background: bg,
      border: `1px solid ${config.chatFrameBorderColor}`,
      backdropFilter: 'blur(10px)',
      WebkitBackdropFilter: 'blur(10px)',
    };
  }
  if (config.chatFrameStyle === 'solid') {
    return {
      ...base,
      background: bg,
      border: `1px solid ${config.chatFrameBorderColor}`,
    };
  }
  return {
    ...base,
    background: bg,
    border: `1px solid ${config.chatFrameBorderColor}`,
  };
}

function hexOrRgba(color: string, alpha: number): string {
  if (color.startsWith('rgb')) return color;
  const clean = color.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return `rgba(0,0,0,${alpha})`;
  return `rgba(${r},${g},${b},${alpha})`;
}
