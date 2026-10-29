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

export interface OverlayConfig {
  // Connection
  channel: string;

  // Layout
  direction: 'bottom-to-top' | 'top-to-bottom';
  maxMessages: number;
  hideAfter: number; // seconds, 0 = never
  maxMessageWidth: number; // % of container width, 100 = full width
  layoutTemplate: 'classicBubble' | 'streamerCard' | 'compactLine' | 'eventFirst' | 'bentoPriority' | 'smsBubble' | 'kikuChat';
  density: 'compact' | 'normal' | 'relaxed';
  sceneProfile: 'custom' | 'gameplay' | 'chatting' | 'brb' | 'horizontal';
  stylePack: 'none' | 'softStudio' | 'cozyCafe' | 'lofiDusk' | 'botanicalGlass' | 'editorialInk' | 'pastelCloud' | 'sterileBroadcast';
  visualAssetPack: 'none' | 'cozy' | 'neutral' | 'vibe' | 'botanical' | 'porcelainTea' | 'moonlitLinen' | 'sageGlass' | 'velvetPearl' | 'auroraLoft' | 'sterileBroadcast';
  chatAnchor: 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right' | 'center-left' | 'center-right';
  safeAreaX: number;
  safeAreaY: number;
  chatFrameStyle: 'none' | 'subtle' | 'glass' | 'solid';
  chatFrameBg: string;
  chatFrameOpacity: number;
  chatFrameBorderColor: string;
  chatFrameRadius: number;
  chatFramePadding: number;
  previewCanvasWidth: number;
  previewCanvasHeight: number;
  kikuSceneMode: 'transparent' | 'room' | 'bubbles';
  kikuFrameOpacity: number;
  kikuDecorationOpacity: number;
  kikuNameplateWidth: number;
  // Comma-separated layer IDs, foreground first within each scope.
  kikuCardLayerOrder: string;
  kikuSceneLayerOrder: string;
  // Composition coordinates: frame/chat source canvas units, card parts SVG units.
  kikuFrameOffsetX: number;
  kikuFrameOffsetY: number;
  kikuChatOffsetX: number;
  kikuChatOffsetY: number;
  kikuNameplateOffsetX: number;
  kikuNameplateOffsetY: number;
  kikuBodyOffsetX: number;
  kikuBodyOffsetY: number;
  kikuRoleMarkerOffsetX: number;
  kikuRoleMarkerOffsetY: number;
  kikuPawOffsetX: number;
  kikuPawOffsetY: number;
  kikuFlowerOffsetX: number;
  kikuFlowerOffsetY: number;

  // Typography
  fontSize: number;
  fontFamily: string;
  fontWeight: string;
  lineHeight: number;
  letterSpacing: number;
  textAlign: 'left' | 'center' | 'right';

  // Username display
  usernameOnSeparateLine: boolean;
  usernameFontSize: number; // 0 = same as message font size
  usernameFontWeight: string;
  usernameTextTransform: 'none' | 'uppercase' | 'lowercase' | 'capitalize';
  usernameLetterSpacing: number;
  usernamePill: boolean;
  usernamePillBg: string;
  usernamePillOpacity: number;
  usernameColorCorrection: 'none' | 'boost' | 'soften';
  usernameGradientEnd: string;

  // Colors
  textColor: string;
  usernameColor: 'twitch' | 'custom';
  customUsernameColor: string;
  timestampColor: string;
  timestampFontSize: number;
  timestampOpacity: number;
  repeatBadgeFontSize: number;
  repeatBadgeColor: string;
  repeatBadgeBg: string;
  repeatBadgeBgOpacity: number;
  showTimestamp: boolean;

  // Background / bubble
  messageStylePreset: 'custom' | 'classic' | 'glassRibbon' | 'neonFrame' | 'softPill' | 'minimalInk' | 'terminal';
  bubbleBackgroundMode: 'solid' | 'gradient' | 'glass' | 'none';
  messageBg: string;
  messageBgOpacity: number;
  messageGradientStart: string;
  messageGradientEnd: string;
  messageGradientAngle: number;
  messageGradientSpeed: number; // seconds per animated-gradient cycle
  messageBackgroundNoise: boolean;
  messagePattern: 'none' | 'dots' | 'scanlines' | 'diagonal';
  animatedGradient: boolean;
  messageShadow: 'none' | 'soft' | 'deep' | 'glow' | 'whiteGlow';
  messagePadding: number;
  messageBorderRadius: number;
  messageGap: number;
  messageBorderColor: string;
  messageBorderWidth: number;
  messageBorderLeft: boolean;
  accentVariant: 'solid' | 'gradient' | 'animated' | 'corner' | 'underline';
  accentColorSource: 'custom' | 'username' | 'role';
  cornerAccent: boolean;
  underlineUsername: boolean;
  backdropBlur: number; // px, glass blur behind message

  // Image assets / bubble skins
  messageDecorationPreset: 'none' | 'cozyMug' | 'neutralTape' | 'vibeWave' | 'botanicalSprig' | 'paperFlower' | 'bunnyEars' | 'custom';
  messageDecorationCustomUrl: string;
  messageDecorationPosition: 'left' | 'right' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  messageDecorationSize: number;
  messageDecorationOpacity: number;
  messageDecorationOffsetX: number; // free-drag offset in px
  messageDecorationOffsetY: number; // free-drag offset in px
  bubbleSkinPreset: 'none' | 'cozyMug' | 'neutralLinen' | 'vibeWave' | 'botanicalLeaf' | 'custom';
  bubbleSkinCustomUrl: string;
  bubbleSkinOpacity: number;
  bubbleSkinOutset: number;
  bubbleSkinOffsetX: number; // free-drag offset in px
  bubbleSkinOffsetY: number; // free-drag offset in px
  chatFrameDecorationPreset: 'none' | 'botanicalVine' | 'neutralArch' | 'pearlDots' | 'vibeRibbon' | 'custom';
  chatFrameDecorationCustomUrl: string;
  chatFrameDecorationPosition: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center-left' | 'center-right';
  chatFrameDecorationSize: number;
  chatFrameDecorationOpacity: number;
  chatFrameDecorationOffsetX: number; // free-drag offset in px
  chatFrameDecorationOffsetY: number; // free-drag offset in px

  // Text shadow / glow
  textShadow: 'none' | 'dark' | 'glow';
  glowColor: string;
  messageTextStrokeWidth: number;
  messageTextStrokeColor: string;
  messageMaxLines: number; // 0 = unlimited
  messageTextOpacity: number;
  bodyEmphasis: 'none' | 'firstWord' | 'mentions';
  readabilityMode: 'off' | 'safe' | 'highContrast';
  contrastGuard: boolean;
  minReadableFontSize: number;
  longWordMode: 'wrap' | 'break' | 'truncate';

  // Highlights — sub / mod / vip backgrounds
  highlightSubs: boolean;
  subHighlightColor: string;    // rgba/hex bg for sub messages
  highlightMods: boolean;
  modHighlightColor: string;    // rgba/hex bg for mod messages
  highlightVips: boolean;
  vipHighlightColor: string;
  roleStyleIntensity: 'off' | 'low' | 'medium' | 'high';

  // Badges
  showBadges: boolean;
  badgeSize: number;
  badgeStyle: 'native' | 'mono' | 'hidden' | 'grouped';
  badgePosition: 'beforeName' | 'aboveName' | 'right';
  badgeOpacity: number;

  // Animations
  animationIn: 'none' | 'fadeIn' | 'slideLeft' | 'slideRight' | 'slideUp' | 'popIn' | 'bounceIn';
  animationOut: 'none' | 'fadeOut' | 'slideOutLeft' | 'slideOutRight' | 'shrinkOut';
  animationSpeed: number;
  motionPreset: 'soft' | 'snap' | 'arcade';
  revealSequence: 'whole' | 'staggered';
  reducedMotion: boolean;
  particleMode: 'off' | 'roles' | 'events' | 'all';

  // Emotes
  showEmotes: boolean;
  emoteSize: number;
  emoteOnlyScale: number;

  // Filters
  hideBots: boolean;
  hideCommands: boolean;
  linkHandling: 'show' | 'hide' | 'replace';
  linkReplacement: string;
  highlightMentions: boolean;
  mentionColor: string;
  streamerName: string;
  collapseSameUser: boolean;
  priorityMode: boolean;

  // Preset theme
  theme: 'custom' | 'minimal' | 'glass' | 'neon' | 'retro' | 'dark' | 'light' | 'kawaii' | 'kiku';

  // New visual enhancements
  layoutStyle: 'vertical' | 'inline' | 'bento';
  enableSpamCollapse: boolean;
  enableRainbowBorder: boolean;
  enableParticles: boolean;
  nicknameGradient: boolean;
  textGlowIntensity: number;
  enableMessageTilt: boolean;  // наклон пузырей в SMS-лейауте

  // Premium special-event card styles
  enableSubStyles: boolean;         // стили для сабов/ресабов
  enableModStyles: boolean;         // акцентная рамка для модераторов
  enableBroadcasterStyle: boolean;  // премиум-стиль для стримера
  enableBitsStyles: boolean;        // тирированные карточки для bits
  enableShimmer: boolean;           // световая волна на особых карточках
  eventCardTemplate: 'compact' | 'banner' | 'hero';
  heroEvents: boolean;
  eventLabelMode: 'iconText' | 'text' | 'icon';
  eventLabelFontSize: number;
  eventLabelFontWeight: number;
  eventLabelColor: string;
  eventLabelOpacity: number;
  eventLabelBg: string;
  eventLabelBgOpacity: number;
  eventLabelBorderColor: string;
  eventLabelBorderWidth: number;
  eventLabelTextStrokeWidth: number;
  eventLabelTextStrokeColor: string;
  eventLabelGlowIntensity: number;
  eventLabelGlowColor: string;
  eventLabelPaddingX: number;
  eventLabelPaddingY: number;
  eventLabelRadius: number;
  eventDurationMultiplier: number;

  // Power-user / diagnostics
  showDiagnostics: boolean;
  configVersion: number;
}

export const DEFAULT_CONFIG: OverlayConfig = {
  channel: '',
  direction: 'bottom-to-top',
  maxMessages: 15,
  hideAfter: 30,
  maxMessageWidth: 100,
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
  kikuCardLayerOrder: DEFAULT_KIKU_CARD_LAYER_ORDER,
  kikuSceneLayerOrder: DEFAULT_KIKU_SCENE_LAYER_ORDER,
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

  // New visual enhancements defaults
  layoutStyle: 'vertical',
  enableSpamCollapse: true,
  enableRainbowBorder: false,
  enableParticles: false,
  nicknameGradient: false,
  textGlowIntensity: 1,

  // Premium special-event defaults (enabled by default — looks great out of the box)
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
};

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
