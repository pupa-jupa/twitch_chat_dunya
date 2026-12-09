import type { CONFIG_ENUMS } from './configEnums';
import { KIKU_THEME_VALUES } from '../utils/kikuPreset';
import { DEFAULT_KIKU_CARD_LAYER_ORDER, DEFAULT_KIKU_SCENE_LAYER_ORDER } from '../utils/kikuLayers';

/** Специальный тип системного события чата */
export type SystemEventType =
  | 'sub'       // новая подписка Tier 1/2/3
  | 'resub'     // продление подписки
  | 'giftsub'   // подарок 1 подписки
  | 'massgift'  // массовый подарок (2+ сабов)
  | 'bits'      // донат битами
  | 'raid'      // рейд
  | null;       // обычное сообщение

export interface ChatMessage {
  id: string;
  username: string;
  displayName: string;
  color: string;
  message: string;
  badges: Badge[];
  emotes: EmoteData[];
  timestamp: number;
  isSubscriber: boolean;
  isMod: boolean;
  isVip: boolean;
  isBroadcaster: boolean;
  isAction: boolean; // /me message
  // Premium event metadata (optional — null/undefined for regular chat)
  systemEvent?: SystemEventType;
  subTier?: 1 | 2 | 3;       // тир подписки (1000, 2000, 3000)
  subMonths?: number;         // сколько месяцев подряд (для resub)
  bitsAmount?: number;        // количество битов
  giftCount?: number;         // количество подаренных сабов (massgift)
}

export interface Badge {
  type: string;
  version: string;
}

export interface EmoteData {
  id: string;
  /** Inclusive positions in Unicode code points, after stripping the ACTION prefix. */
  positions: Array<{ start: number; end: number }>;
}

type EnumFields = { [K in keyof typeof CONFIG_ENUMS]: typeof CONFIG_ENUMS[K][number] };
type Primitive = string | number | boolean;
type Widen<V> = V extends string ? string : V extends number ? number : V extends boolean ? boolean : never;

const defaults = {
  // Connection
  channel: '',
  // Layout
  direction: 'bottom-to-top',
  maxMessages: 15,
  hideAfter: 30, // seconds, 0 = never
  maxMessageWidth: 100, // % of container width, 100 = full width
  layoutTemplate: 'classicBubble',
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
  // Comma-separated layer IDs, foreground first within each scope.
  kikuCardLayerOrder: DEFAULT_KIKU_CARD_LAYER_ORDER satisfies string,
  kikuSceneLayerOrder: DEFAULT_KIKU_SCENE_LAYER_ORDER satisfies string,
  // Composition coordinates: frame/chat source canvas units, card parts SVG units.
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

  // Typography
  fontSize: 16,
  fontFamily: 'Inter',
  fontWeight: '500',
  lineHeight: 1.4,
  letterSpacing: 0,
  textAlign: 'left',

  // Username display
  usernameOnSeparateLine: false,
  usernameFontSize: 0, // 0 = same as message font size
  usernameFontWeight: '700',
  usernameTextTransform: 'none',
  usernameLetterSpacing: 0,
  usernamePill: false,
  usernamePillBg: '#000000',
  usernamePillOpacity: 28,
  usernameColorCorrection: 'none',
  usernameGradientEnd: '#ff007f',

  // Colors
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

  // Background / bubble
  messageStylePreset: 'classic',
  bubbleBackgroundMode: 'solid',
  messageBg: '#1a1a2e',
  messageBgOpacity: 80,
  messageGradientStart: '#1a1a2e',
  messageGradientEnd: '#0e0e10',
  messageGradientAngle: 135,
  messageGradientSpeed: 12, // seconds per animated-gradient cycle
  messageBackgroundNoise: false,
  messagePattern: 'none',
  animatedGradient: false,
  messageShadow: 'none',
  enableMessageTilt: false, // наклон пузырей в SMS-лейауте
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
  backdropBlur: 0, // px, glass blur behind message

  // Image assets / bubble skins
  messageDecorationPreset: 'none',
  messageDecorationCustomUrl: '',
  messageDecorationPosition: 'left',
  messageDecorationSize: 56,
  messageDecorationOpacity: 86,
  messageDecorationOffsetX: 0, // free-drag offset in px
  messageDecorationOffsetY: 0, // free-drag offset in px
  bubbleSkinPreset: 'none',
  bubbleSkinCustomUrl: '',
  bubbleSkinOpacity: 82,
  bubbleSkinOutset: 7,
  bubbleSkinOffsetX: 0, // free-drag offset in px
  bubbleSkinOffsetY: 0, // free-drag offset in px
  chatFrameDecorationPreset: 'none',
  chatFrameDecorationCustomUrl: '',
  chatFrameDecorationPosition: 'top-left',
  chatFrameDecorationSize: 150,
  chatFrameDecorationOpacity: 62,
  chatFrameDecorationOffsetX: 0, // free-drag offset in px
  chatFrameDecorationOffsetY: 0, // free-drag offset in px

  // Text shadow / glow
  textShadow: 'dark',
  glowColor: '#9146ff',
  messageTextStrokeWidth: 0,
  messageTextStrokeColor: '#000000',
  messageMaxLines: 0, // 0 = unlimited
  messageTextOpacity: 100,
  bodyEmphasis: 'none',
  readabilityMode: 'off',
  contrastGuard: true,
  minReadableFontSize: 14,
  longWordMode: 'break',

  // Highlights — sub / mod / vip backgrounds
  highlightSubs: false,
  subHighlightColor: '#1a0a3a', // rgba/hex bg for sub messages
  highlightMods: false,
  modHighlightColor: '#001f0d', // rgba/hex bg for mod messages
  highlightVips: false,
  vipHighlightColor: '#1a0a1a',
  roleStyleIntensity: 'medium',

  // Badges
  showBadges: true,
  badgeSize: 18,
  badgeStyle: 'native',
  badgePosition: 'beforeName',
  badgeOpacity: 100,

  // Animations
  animationIn: 'slideLeft',
  animationOut: 'fadeOut',
  animationSpeed: 300,
  motionPreset: 'soft',
  revealSequence: 'whole',
  reducedMotion: false,
  particleMode: 'roles',

  // Emotes
  showEmotes: true,
  emoteSize: 28,
  emoteOnlyScale: 1.4,

  // Filters
  hideBots: true,
  hideCommands: true,
  linkHandling: 'show',
  linkReplacement: '[link]',
  highlightMentions: false,
  mentionColor: '#ffeb3b',
  streamerName: '',
  collapseSameUser: false,
  priorityMode: false,

  // Preset theme
  theme: 'dark',

  // New visual enhancements defaults
  // New visual enhancements
  layoutStyle: 'vertical',
  enableSpamCollapse: true,
  enableRainbowBorder: false,
  enableParticles: false,
  nicknameGradient: false,
  textGlowIntensity: 1,

  // Premium special-event defaults (enabled by default — looks great out of the box)
  // Premium special-event card styles
  enableSubStyles: true, // стили для сабов/ресабов
  enableModStyles: true, // акцентная рамка для модераторов
  enableBroadcasterStyle: true, // премиум-стиль для стримера
  enableBitsStyles: true, // тирированные карточки для bits
  enableShimmer: true, // световая волна на особых карточках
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

  // Power-user / diagnostics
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
    bubbleBackgroundMode: 'solid',
    messageBg: '#ffffff',
    messageBgOpacity: 100,
    messageBorderRadius: 24,
    messagePadding: 12,
    messageBorderWidth: 0,
    messageBorderLeft: false,
    textColor: '#1a1a1a',
    usernameColor: 'twitch',
    textShadow: 'none',
    animationIn: 'popIn',
    fontFamily: 'Nunito',
    fontWeight: '700',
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
    messageStylePreset: 'classic',
    bubbleBackgroundMode: 'solid',
    textColor: '#ffffff',
    messageBg: '#0e0e10',
    messageBgOpacity: 90,
    messageBorderRadius: 8,
    messageBorderWidth: 0,
    messageBorderLeft: false,
    textShadow: 'dark',
    animationIn: 'slideLeft',
    fontFamily: 'Inter',
    fontWeight: '500',
    backdropBlur: 0,
    messageShadow: 'soft',
    messageBackgroundNoise: false,
  },
  glass: {
    messageStylePreset: 'glassRibbon',
    bubbleBackgroundMode: 'glass',
    textColor: '#ffffff',
    messageBg: '#ffffff',
    messageBgOpacity: 10,
    messageBorderRadius: 12,
    messageBorderWidth: 1,
    messageBorderColor: 'rgba(255,255,255,0.2)',
    messageBorderLeft: false,
    textShadow: 'dark',
    animationIn: 'fadeIn',
    fontFamily: 'Inter',
    fontWeight: '400',
    backdropBlur: 8,
    messageShadow: 'soft',
    messageBackgroundNoise: true,
  },
  neon: {
    messageStylePreset: 'neonFrame',
    bubbleBackgroundMode: 'gradient',
    textColor: '#00ffff',
    messageBg: '#0a0a1a',
    messageGradientStart: '#0a0a1a',
    messageGradientEnd: '#101033',
    messageGradientAngle: 135,
    messageBgOpacity: 95,
    messageBorderRadius: 4,
    messageBorderWidth: 1,
    messageBorderColor: '#00ffff',
    messageBorderLeft: true,
    textShadow: 'glow',
    glowColor: '#00ffff',
    animationIn: 'fadeIn',
    fontFamily: 'Orbitron',
    fontWeight: '700',
    backdropBlur: 0,
    messageShadow: 'glow',
    usernameTextTransform: 'uppercase',
    usernameLetterSpacing: 0.8,
  },
  minimal: {
    messageStylePreset: 'minimalInk',
    bubbleBackgroundMode: 'none',
    textColor: '#cccccc',
    messageBg: '#000000',
    messageBgOpacity: 0,
    messageBorderRadius: 0,
    messageBorderWidth: 0,
    messageBorderLeft: true,
    messageBorderColor: '#9146ff',
    textShadow: 'dark',
    animationIn: 'slideLeft',
    fontFamily: 'Inter',
    fontWeight: '400',
    backdropBlur: 0,
    messageShadow: 'none',
  },
  retro: {
    messageStylePreset: 'terminal',
    bubbleBackgroundMode: 'solid',
    textColor: '#33ff33',
    messageBg: '#001100',
    messageBgOpacity: 95,
    messageBorderRadius: 0,
    messageBorderWidth: 1,
    messageBorderColor: '#33ff33',
    messageBorderLeft: false,
    textShadow: 'glow',
    glowColor: '#33ff33',
    animationIn: 'slideUp',
    fontFamily: '"Courier New"',
    fontWeight: '700',
    backdropBlur: 0,
    messageTextStrokeWidth: 0,
    usernameTextTransform: 'uppercase',
    usernameLetterSpacing: 0.5,
  },
  light: {
    messageStylePreset: 'softPill',
    bubbleBackgroundMode: 'solid',
    textColor: '#1a1a1a',
    messageBg: '#ffffff',
    messageBgOpacity: 90,
    messageBorderRadius: 8,
    messageBorderWidth: 0,
    messageBorderLeft: false,
    textShadow: 'none',
    animationIn: 'fadeIn',
    fontFamily: 'Inter',
    fontWeight: '400',
    backdropBlur: 0,
    messageShadow: 'soft',
  },
};

export const BOTS = [
  'nightbot', 'streamlabs', 'streamelements', 'moobot', 'fossabot',
  'wizebot', 'botisimo', 'supibot', 'sery_bot', 'commanderroot',
  'electricallongboard', 'kofistreambot', 'soundalerts',
];
