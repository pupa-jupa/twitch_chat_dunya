import * as preset from './presetFields';
import type { CONFIG_ENUMS } from './configEnums';
import { KIKU_THEME_VALUES } from '../utils/kikuPreset';
import { DEFAULT_KIKU_CARD_LAYER_ORDER, DEFAULT_KIKU_SCENE_LAYER_ORDER } from '../utils/kikuLayers';

export type SystemEventType =
  | 'sub'
  | 'resub'
  | 'giftsub'
  | 'massgift'
  | 'bits'
  | 'raid'
  | null;

export interface ChatMessage {
  id: string;
  username: string;
  displayName: string;
  color: string;
  message: string;
  badges: Badge[];
  emotes: EmoteData[];
  timestamp: number;
  /** IRC provenance only. Local display timestamps must never order moderator actions. */
  serverTimed?: true;
  userId?: string;
  isSubscriber: boolean;
  isMod: boolean;
  isVip: boolean;
  isBroadcaster: boolean;
  isAction: boolean;
  systemEvent?: SystemEventType;
  subTier?: 1 | 2 | 3;
  subMonths?: number;
  bitsAmount?: number;
  giftCount?: number;
}

export interface Badge {
  type: string;
  version: string;
}

export interface EmoteData {
  id: string;
  positions: Array<{ start: number; end: number }>;
}

type EnumFields = { [K in keyof typeof CONFIG_ENUMS]: typeof CONFIG_ENUMS[K][number] };
type Primitive = string | number | boolean;
type Widen<V> = V extends string ? string : V extends number ? number : V extends boolean ? boolean : never;

export const ASSET_OFFSET_LIMIT = 10_000;
export const MAX_MESSAGES = 200;

const defaults = {
  channel: '',
  direction: 'bottom-to-top',
  maxMessages: 15,
  hideAfter: 30,
  maxMessageWidth: 100,
  layoutTemplate: 'classicBubble',
  catSide: 'alternate',
  catTheme: 'pearl',
  catSize: 96,
  catOpacity: 95,
  catFloat: true,
  catBlink: true,
  catBlinkInterval: 7,
  catBlinkDuration: 280,
  catGaze: true,
  catHeadAmplitude: 100,
  catHeadSpeed: 100,
  catBubbleAmplitude: 100,
  catBubbleSpeed: 100,
  density: 'normal',
  sceneProfile: 'custom',
  stylePack: 'none',
  visualAssetPack: 'none',
  chatAnchor: 'bottom-left',
  safeAreaX: 4,
  safeAreaY: 4,
  chatFrameStyle: 'none',
  chatFrameBg: '#000000',
  chatFrameOpacity: 0,
  chatFrameBorderColor: 'rgba(255,255,255,0.16)',
  chatFrameRadius: 12,
  chatFramePadding: 4,
  previewCanvasWidth: 400,
  previewCanvasHeight: 600,
  kikuSceneMode: 'transparent',
  kikuFrameOpacity: 100,
  kikuDecorationOpacity: 100,
  kikuNameplateWidth: 78,
  kikuCardLayerOrder: DEFAULT_KIKU_CARD_LAYER_ORDER satisfies string,
  kikuSceneLayerOrder: DEFAULT_KIKU_SCENE_LAYER_ORDER satisfies string,
  kikuFrameOffsetX: 0,
  kikuFrameOffsetY: 0,
  kikuChatOffsetX: 0,
  kikuChatOffsetY: 0,
  kikuNameplateOffsetX: 0,
  kikuNameplateOffsetY: 0,
  kikuBodyOffsetX: 0,
  kikuBodyOffsetY: 0,
  kikuRoleMarkerOffsetX: 0,
  kikuRoleMarkerOffsetY: 0,
  kikuPawOffsetX: 0,
  kikuPawOffsetY: 0,
  kikuFlowerOffsetX: 0,
  kikuFlowerOffsetY: 0,

  fontSize: 16,
  fontFamily: 'Inter',
  fontWeight: '500',
  lineHeight: 1.4,
  letterSpacing: 0,
  textAlign: 'left',

  usernameOnSeparateLine: false,
  usernameFontSize: 0,
  usernameFontWeight: '700',
  usernameTextTransform: 'none',
  usernameLetterSpacing: 0,
  usernamePill: false,
  usernamePillBg: '#000000',
  usernamePillOpacity: 28,
  usernameColorCorrection: 'none',
  usernameGradientEnd: '#ff007f',

  textColor: '#ffffff',
  usernameColor: 'twitch',
  customUsernameColor: '#9146ff',
  timestampColor: '#888888',
  timestampFontSize: 10,
  timestampOpacity: 85,
  repeatBadgeFontSize: 10,
  repeatBadgeColor: '#ffffff',
  repeatBadgeBg: '#9146ff',
  repeatBadgeBgOpacity: 100,
  showTimestamp: false,

  messageStylePreset: 'classic',
  bubbleBackgroundMode: 'solid',
  messageBg: '#1a1a2e',
  messageBgOpacity: 80,
  messageGradientStart: '#1a1a2e',
  messageGradientEnd: '#0e0e10',
  messageGradientAngle: 135,
  messageGradientSpeed: 12,
  messageBackgroundNoise: false,
  messagePattern: 'none',
  animatedGradient: false,
  messageShadow: 'none',
  enableMessageTilt: false,
  messagePadding: 10,
  messageBorderRadius: 8,
  messageGap: 6,
  messageBorderColor: '#9146ff',
  messageBorderWidth: 0,
  messageBorderLeft: false,
  accentVariant: 'solid',
  accentColorSource: 'custom',
  cornerAccent: false,
  underlineUsername: false,
  backdropBlur: 0,

  messageDecorationPreset: 'none',
  messageDecorationCustomUrl: '',
  messageDecorationPosition: 'left',
  messageDecorationSize: 56,
  messageDecorationOpacity: 86,
  messageDecorationOffsetX: 0,
  messageDecorationOffsetY: 0,
  bubbleSkinPreset: 'none',
  bubbleSkinCustomUrl: '',
  bubbleSkinOpacity: 82,
  bubbleSkinOutset: 7,
  bubbleSkinOffsetX: 0,
  bubbleSkinOffsetY: 0,
  chatFrameDecorationPreset: 'none',
  chatFrameDecorationCustomUrl: '',
  chatFrameDecorationPosition: 'top-left',
  chatFrameDecorationSize: 150,
  chatFrameDecorationOpacity: 62,
  chatFrameDecorationOffsetX: 0,
  chatFrameDecorationOffsetY: 0,

  textShadow: 'dark',
  glowColor: '#9146ff',
  messageTextStrokeWidth: 0,
  messageTextStrokeColor: '#000000',
  messageMaxLines: 0,
  messageTextOpacity: 100,
  bodyEmphasis: 'none',
  readabilityMode: 'off',
  contrastGuard: true,
  minReadableFontSize: 14,
  longWordMode: 'break',

  highlightSubs: false,
  subHighlightColor: '#1a0a3a',
  highlightMods: false,
  modHighlightColor: '#001f0d',
  broadcasterHighlightColor: '#ff682e',
  highlightVips: false,
  vipHighlightColor: '#1a0a1a',
  roleStyleIntensity: 'medium',

  showBadges: true,
  badgeSize: 18,
  badgeStyle: 'native',
  badgePosition: 'beforeName',
  badgeOpacity: 100,

  animationIn: 'slideLeft',
  animationOut: 'fadeOut',
  animationSpeed: 300,
  motionPreset: 'soft',
  revealSequence: 'whole',
  reducedMotion: false,
  particleMode: 'roles',

  showEmotes: true,
  emoteSize: 28,
  emoteOnlyScale: 1.4,

  hideBots: true,
  hideCommands: true,
  linkHandling: 'show',
  linkReplacement: '[link]',
  highlightMentions: false,
  mentionColor: '#ffeb3b',
  streamerName: '',
  collapseSameUser: false,
  priorityMode: false,

  theme: 'dark',

  layoutStyle: 'vertical',
  enableSpamCollapse: true,
  enableRainbowBorder: false,
  enableParticles: false,
  nicknameGradient: false,
  textGlowIntensity: 1,

  enableSubStyles: true,
  enableModStyles: true,
  enableBroadcasterStyle: true,
  enableBitsStyles: true,
  enableShimmer: true,
  eventCardTemplate: 'compact',
  heroEvents: true,
  eventLabelMode: 'iconText',
  eventLabelFontSize: 12,
  eventLabelFontWeight: 800,
  eventLabelColor: '#ffffff',
  eventLabelOpacity: 100,
  eventLabelBg: '#21182b',
  eventLabelBgOpacity: 90,
  eventLabelBorderColor: '#b794d6',
  eventLabelBorderWidth: 1,
  eventLabelTextStrokeWidth: 0,
  eventLabelTextStrokeColor: '#000000',
  eventLabelGlowIntensity: 0,
  eventLabelGlowColor: '#ffd166',
  eventLabelPaddingX: 6,
  eventLabelPaddingY: 2,
  eventLabelRadius: 6,
  eventDurationMultiplier: 1.5,

  showDiagnostics: false,
  configVersion: 3,
} satisfies EnumFields & Record<string, Primitive>;

// Preserve mutable, widened primitives for callers; only enum fields take a fixed union.
type ConfigFields = { [K in keyof typeof defaults]: K extends keyof EnumFields ? EnumFields[K] : Widen<typeof defaults[K]> };
export interface OverlayConfig extends ConfigFields {}
export const DEFAULT_CONFIG: OverlayConfig = defaults;

export const THEMES: Record<string, Partial<OverlayConfig>> = {
  kiku: KIKU_THEME_VALUES,
  kawaii: {
    layoutTemplate: 'smsBubble',
    messageStylePreset: 'custom',
    ...preset.fill('solid', '#ffffff', 100),
    ...preset.bubbleGeometry(24, 12, 0, false),
    textColor: '#1a1a1a',
    usernameColor: 'twitch',
    textShadow: 'none',
    animationIn: 'popIn',
    ...preset.typeface('Nunito', '700'),
    messageShadow: 'whiteGlow',
    enableMessageTilt: true,
    backdropBlur: 0,
    usernameOnSeparateLine: false,
    usernameFontWeight: '800',
    messageDecorationPreset: 'bunnyEars',
    messageDecorationSize: 52,
    messageDecorationOpacity: 100,
    messageDecorationPosition: 'top-left',
    messageGap: 20,
  },
  dark: {
    ...preset.themeSurface('classic', 'solid', '#ffffff', '#0e0e10'),
    ...preset.themeEdge(90, 8, 0),
    messageBorderLeft: false,
    textShadow: 'dark',
    animationIn: 'slideLeft',
    ...preset.typeface('Inter', '500'),
    backdropBlur: 0,
    messageShadow: 'soft',
    messageBackgroundNoise: false,
  },
  glass: {
    ...preset.themeSurface('glassRibbon', 'glass', '#ffffff', '#ffffff'),
    ...preset.themeEdge(10, 12, 1),
    messageBorderColor: 'rgba(255,255,255,0.2)',
    messageBorderLeft: false,
    textShadow: 'dark',
    animationIn: 'fadeIn',
    ...preset.typeface('Inter', '400'),
    backdropBlur: 8,
    messageShadow: 'soft',
    messageBackgroundNoise: true,
  },
  neon: {
    ...preset.themeSurface('neonFrame', 'gradient', '#00ffff', '#0a0a1a'),
    ...preset.gradient('#0a0a1a', '#101033', 135),
    ...preset.themeEdge(95, 4, 1),
    messageBorderColor: '#00ffff',
    messageBorderLeft: true,
    textShadow: 'glow',
    glowColor: '#00ffff',
    animationIn: 'fadeIn',
    ...preset.typeface('Orbitron', '700'),
    backdropBlur: 0,
    messageShadow: 'glow',
    usernameTextTransform: 'uppercase',
    usernameLetterSpacing: 0.8,
  },
  minimal: {
    ...preset.themeSurface('minimalInk', 'none', '#cccccc', '#000000'),
    ...preset.themeEdge(0, 0, 0),
    messageBorderLeft: true,
    messageBorderColor: '#9146ff',
    textShadow: 'dark',
    animationIn: 'slideLeft',
    ...preset.typeface('Inter', '400'),
    backdropBlur: 0,
    messageShadow: 'none',
  },
  retro: {
    ...preset.themeSurface('terminal', 'solid', '#33ff33', '#001100'),
    ...preset.themeEdge(95, 0, 1),
    messageBorderColor: '#33ff33',
    messageBorderLeft: false,
    textShadow: 'glow',
    glowColor: '#33ff33',
    animationIn: 'slideUp',
    ...preset.typeface('"Courier New"', '700'),
    backdropBlur: 0,
    messageTextStrokeWidth: 0,
    usernameTextTransform: 'uppercase',
    usernameLetterSpacing: 0.5,
  },
  light: {
    ...preset.themeSurface('softPill', 'solid', '#1a1a1a', '#ffffff'),
    ...preset.themeEdge(90, 8, 0),
    messageBorderLeft: false,
    textShadow: 'none',
    animationIn: 'fadeIn',
    ...preset.typeface('Inter', '400'),
    backdropBlur: 0,
    messageShadow: 'soft',
  },
};

export const BOTS = [
  'nightbot', 'streamlabs', 'streamelements', 'moobot', 'fossabot',
  'wizebot', 'botisimo', 'supibot', 'sery_bot', 'commanderroot',
  'electricallongboard', 'kofistreambot', 'soundalerts',
];
