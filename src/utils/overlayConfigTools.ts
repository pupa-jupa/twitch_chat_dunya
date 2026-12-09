import * as preset from '../types/presetFields';
import type { CSSProperties } from 'react';
import { DEFAULT_CONFIG, THEMES, type ChatMessage, type OverlayConfig } from '../types/chat';
import { applyMessageStylePreset, hexToRgba } from './messageStyleEngine';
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

function defaultsFor(keys: ReadonlyArray<keyof OverlayConfig>): Partial<OverlayConfig> {
  return Object.fromEntries(keys.map(key => [key, DEFAULT_CONFIG[key]]));
}
const THEME_VISUAL_DEFAULTS = defaultsFor(THEME_VISUAL_RESET_KEYS);
const KIKU_MANAGED_DEFAULTS = defaultsFor(Object.keys(KIKU_THEME_VALUES) as Array<keyof OverlayConfig>);

export const STYLE_PACKS: Record<Exclude<StylePack, 'none'>, Partial<OverlayConfig>> = {
  softStudio: {
    stylePack: 'softStudio',
    messageStylePreset: 'softPill',
    ...preset.fill('solid', '#f7f8f3', 92),
    ...preset.ink('#17201b', '#5f7f68'),
    ...preset.outline('#9fb3a6', 1, false),
    ...preset.bubbleSpacing(14, 11),
    messageShadow: 'soft',
    ...preset.accent('underline', 'custom'),
    ...preset.typefaces('Open Sans', '500', '700'),
    ...preset.softHierarchy,
    textShadow: 'none',
    ...preset.quietPattern,
  },
  cozyCafe: {
    stylePack: 'cozyCafe',
    messageStylePreset: 'softPill',
    ...preset.fill('solid', '#2a2026', 88),
    ...preset.ink('#fff3e4', '#e3b978'),
    ...preset.outline('#b88962', 1, false),
    ...preset.bubbleSpacing(18, 12),
    messageShadow: 'soft',
    ...preset.accent('corner', 'custom'),
    cornerAccent: true,
    ...preset.typefaces('Nunito', '600', '800'),
    ...preset.softHierarchy,
    textShadow: 'dark',
    ...preset.quietPattern,
  },
  lofiDusk: {
    stylePack: 'lofiDusk',
    messageStylePreset: 'glassRibbon',
    bubbleBackgroundMode: 'gradient',
    ...preset.gradient('#211b2d', '#31483f', 145),
    messageBgOpacity: 86,
    ...preset.ink('#f8eef2', '#b9d8c2'),
    usernameGradientEnd: '#eab7a8',
    ...preset.outline('#d7a59b', 1, false),
    ...preset.bubbleSpacing(16, 11),
    backdropBlur: 6,
    messageShadow: 'soft',
    ...preset.accent('underline', 'custom'),
    ...preset.typefaces('Poppins', '500', '700'),
    usernameColorCorrection: 'soften',
    nicknameGradient: true,
    motionPreset: 'soft',
    animationIn: 'slideUp',
    roleStyleIntensity: 'low',
    textShadow: 'dark',
    ...preset.quietPattern,
  },
  botanicalGlass: {
    stylePack: 'botanicalGlass',
    messageStylePreset: 'glassRibbon',
    ...preset.fill('glass', '#dfe8de', 18),
    ...preset.ink('#edf8ef', '#9fd1ac'),
    ...preset.outline('#9fc6a5', 1, false),
    ...preset.bubbleSpacing(16, 11),
    backdropBlur: 10,
    messageShadow: 'soft',
    ...preset.accent('corner', 'custom'),
    cornerAccent: true,
    ...preset.typefaces('Nunito', '600', '800'),
    ...preset.softHierarchy,
    textShadow: 'dark',
    messageBackgroundNoise: true,
    ...preset.quietPattern,
  },
  editorialInk: {
    stylePack: 'editorialInk',
    messageStylePreset: 'minimalInk',
    ...preset.fill('solid', '#f5f1e8', 94),
    ...preset.ink('#1f2320', '#6d5a3f'),
    ...preset.outline('#756f64', 0, true),
    ...preset.bubbleSpacing(4, 9),
    textShadow: 'none',
    messageTextStrokeWidth: 0,
    messageShadow: 'soft',
    ...preset.accent('solid', 'custom'),
    ...preset.typefaces('Georgia', '500', '700'),
    ...preset.softHierarchy,
    reducedMotion: true,
    ...preset.quietPattern,
  },
  pastelCloud: {
    stylePack: 'pastelCloud',
    messageStylePreset: 'softPill',
    bubbleBackgroundMode: 'gradient',
    ...preset.gradient('#f8fbff', '#e8f5ef', 120),
    messageBgOpacity: 94,
    ...preset.ink('#24302b', '#6f8fb0'),
    ...preset.outline('#b7d5c9', 1, false),
    ...preset.bubbleSpacing(18, 12),
    messageShadow: 'soft',
    ...preset.accent('underline', 'custom'),
    ...preset.typefaces('Poppins', '500', '700'),
    ...preset.softHierarchy,
    textShadow: 'none',
    ...preset.quietPattern,
  },
  sterileBroadcast: {
    stylePack: 'sterileBroadcast',
    messageStylePreset: 'classic',
    ...preset.fill('solid', '#090b0f', 72),
    ...preset.ink('#f4f6f8', '#9ac7d8'),
    timestampColor: '#aeb7c2',
    ...preset.outline('rgba(174,183,194,0.22)', 1, false),
    ...preset.bubbleSpacing(7, 9),
    messageShadow: 'none',
    ...preset.accent('solid', 'role'),
    ...preset.typefaces('Inter', '500', '700'),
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
    layoutStyle: 'vertical',
    ...preset.sceneAnchor('bottom-left', 18, 18),
    ...preset.sceneLayout('compact', 'compactLine'),
    maxMessages: 12,
    chatFrameStyle: 'none',
    ...preset.viewport(400, 600),
    readabilityMode: 'safe',
    contrastGuard: true,
  },
  chatting: {
    sceneProfile: 'chatting',
    layoutStyle: 'vertical',
    ...preset.sceneAnchor('bottom-right', 24, 24),
    ...preset.sceneLayout('normal', 'streamerCard'),
    maxMessages: 18,
    ...preset.sceneFrame('glass', 18, 10),
    ...preset.viewport(430, 720),
  },
  brb: {
    sceneProfile: 'brb',
    layoutStyle: 'vertical',
    ...preset.sceneAnchor('center-right', 28, 28),
    ...preset.sceneLayout('relaxed', 'classicBubble'),
    maxMessages: 10,
    ...preset.sceneFrame('subtle', 32, 14),
    ...preset.viewport(500, 500),
  },
  horizontal: {
    sceneProfile: 'horizontal',
    ...preset.sceneAnchor('bottom-left', 18, 12),
    ...preset.sceneLayout('compact', 'compactLine'),
    layoutStyle: 'inline',
    maxMessages: 8,
    maxMessageWidth: 100,
    ...preset.sceneFrame('solid', 26, 8),
    ...preset.viewport(760, 180),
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

export function getMessageDisplayFlags(
  message: ChatMessage, config: OverlayConfig, sanitized = sanitizeMessageText(message.message, config),
): MessageDisplayFlags {
  const streamer = config.streamerName.trim().toLowerCase();
  const tokens = sanitized.trim().split(/\s+/).filter(Boolean);
  const characters = message.emotes.length > 0 ? [...message.message] : [];
  const emoteNames = message.emotes.flatMap(emote =>
    emote.positions.map(pos => characters.slice(pos.start, pos.end + 1).join('')),
  );
  const uniqueEmoteNames = new Set(emoteNames);

  return {
    hasMention: Boolean(
      (config.highlightMentions || config.bodyEmphasis === 'mentions') &&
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
  if (config.roleStyleIntensity !== 'off') {
    if (message.isBroadcaster) return '#c45cf6';
    if (message.isMod) return '#00ff66';
    if (message.isVip) return '#ff69b4';
    if (message.isSubscriber) return '#9146ff';
  }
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
  return hexToRgba(color, alpha);
}
