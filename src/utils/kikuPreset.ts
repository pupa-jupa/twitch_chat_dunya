import type { OverlayConfig } from '../types/chat';
import { normalizeCssColor } from './cssColor';
import { KIKU_EDIT_TARGETS, getKikuTargetOffsets, getKikuTargetPatch } from './kikuComposition';

export const KIKU_THEME_VALUES: Partial<OverlayConfig> = {
  direction: 'top-to-bottom',
  layoutTemplate: 'kikuChat',
  layoutStyle: 'vertical',
  density: 'relaxed',
  stylePack: 'none',
  visualAssetPack: 'none',
  chatAnchor: 'top-left',
  previewCanvasWidth: 950,
  previewCanvasHeight: 790,
  kikuSceneMode: 'transparent',
  kikuFrameOpacity: 100,
  kikuDecorationOpacity: 100,
  kikuNameplateWidth: 78,
  fontFamily: 'Comfortaa',
  fontSize: 14.5,
  fontWeight: '700',
  lineHeight: 1.2,
  letterSpacing: 0.7,
  textColor: '#ffffff',
  usernameColor: 'custom',
  customUsernameColor: '#ffffff',
  usernameFontSize: 7.75,
  usernameFontWeight: '700',
  usernameLetterSpacing: 0.45,
  messageStylePreset: 'custom',
  bubbleBackgroundMode: 'solid',
  messageBg: '#d8dcf2',
  messageBgOpacity: 94,
  messageBorderColor: '#ffffff',
  messageBorderWidth: 2,
  messageBorderLeft: false,
  messageBorderRadius: 24,
  messagePadding: 15,
  messageGap: 0,
  maxMessageWidth: 100,
  messageShadow: 'whiteGlow',
  textShadow: 'none',
  textGlowIntensity: 1,
  messageTextOpacity: 100,
  messageTextStrokeWidth: 0,
  animationIn: 'slideUp',
  animationOut: 'fadeOut',
  animationSpeed: 320,
  motionPreset: 'soft',
  roleStyleIntensity: 'low',
  messageDecorationPreset: 'none',
  messageDecorationCustomUrl: '',
  bubbleSkinPreset: 'none',
  bubbleSkinCustomUrl: '',
  chatFrameDecorationPreset: 'none',
  chatFrameDecorationCustomUrl: '',
  messageBackgroundNoise: false,
  messagePattern: 'none',
  animatedGradient: false,
  nicknameGradient: false,
  enableMessageTilt: false,
  enableParticles: false,
  enableRainbowBorder: false,
  enableShimmer: false,
  enableSubStyles: false,
  enableModStyles: false,
  enableBroadcasterStyle: false,
  enableBitsStyles: false,
  heroEvents: false,
  backdropBlur: 0,
  showBadges: false,
  badgeStyle: 'hidden',
  badgeSize: 8,
  emoteSize: 18,
  messageMaxLines: 3,
  textAlign: 'center',
};

const KIKU_LOCKED_VISUALS: Partial<OverlayConfig> = {
  ...KIKU_THEME_VALUES,
  direction: undefined,
  density: undefined,
  chatAnchor: undefined,
  previewCanvasWidth: undefined,
  previewCanvasHeight: undefined,
  kikuSceneMode: undefined,
  kikuFrameOpacity: undefined,
  kikuDecorationOpacity: undefined,
  kikuNameplateWidth: undefined,
  fontSize: undefined,
  textColor: undefined,
  customUsernameColor: undefined,
  usernameFontSize: undefined,
  emoteSize: undefined,
  animationIn: undefined,
  animationOut: undefined,
  animationSpeed: undefined,
  reducedMotion: undefined,
  safeAreaX: undefined,
  safeAreaY: undefined,
  textGlowIntensity: undefined,
  messageTextOpacity: undefined,
  messageTextStrokeWidth: undefined,
  textAlign: undefined,
  nicknameGradient: undefined,
  enableShimmer: undefined,
  enableSubStyles: undefined,
  enableBitsStyles: undefined,
  messageDecorationPreset: 'none',
  messageDecorationCustomUrl: '',
  bubbleSkinPreset: 'none',
  bubbleSkinCustomUrl: '',
  chatFrameDecorationPreset: 'none',
  chatFrameDecorationCustomUrl: '',
};

const LOCKED_KIKU_ENTRIES = Object.entries(KIKU_LOCKED_VISUALS).filter(([, value]) => value !== undefined);

function clampKikuNumber(value: number, min: number, max: number, fallback: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function resolveKikuColor(value: string, fallback: string): string {
  return typeof value === 'string' ? normalizeCssColor(value) ?? fallback : fallback;
}

const KIKU_CHAT_ANCHORS: ReadonlyArray<OverlayConfig['chatAnchor']> = [
  'bottom-left',
  'bottom-right',
  'top-left',
  'top-right',
  'center-left',
  'center-right',
];

export function resolveEffectiveOverlayConfig(config: OverlayConfig): OverlayConfig {
  if (config.theme !== 'kiku') return config;

  const mode = config.kikuSceneMode === 'room' || config.kikuSceneMode === 'bubbles'
    ? config.kikuSceneMode
    : 'transparent';

  return {
    ...config,
    ...Object.fromEntries(LOCKED_KIKU_ENTRIES),
    kikuSceneMode: mode,
    direction: config.direction === 'bottom-to-top' ? 'bottom-to-top' : 'top-to-bottom',
    chatAnchor: KIKU_CHAT_ANCHORS.includes(config.chatAnchor) ? config.chatAnchor : 'top-left',
    safeAreaX: clampKikuNumber(config.safeAreaX, 0, 80, 4),
    safeAreaY: clampKikuNumber(config.safeAreaY, 0, 80, 4),
    maxMessages: Math.round(clampKikuNumber(config.maxMessages, 3, 50, 15)),
    hideAfter: clampKikuNumber(config.hideAfter, 0, 120, 30),
    animationSpeed: clampKikuNumber(config.animationSpeed, 100, 1000, 320),
    kikuFrameOpacity: clampKikuNumber(config.kikuFrameOpacity, 20, 100, 100),
    kikuDecorationOpacity: clampKikuNumber(config.kikuDecorationOpacity, 20, 100, 100),
    kikuNameplateWidth: clampKikuNumber(config.kikuNameplateWidth, 60, 180, 78),
    previewCanvasWidth: mode === 'room' ? 1920 : mode === 'bubbles' ? 500 : 950,
    previewCanvasHeight: mode === 'room' ? 1080 : 790,
    fontSize: clampKikuNumber(config.fontSize, 10, 18, 14.5),
    usernameFontSize: clampKikuNumber(config.usernameFontSize, 6, 18, 7.75),
    emoteSize: clampKikuNumber(config.emoteSize, 14, 24, 18),
    emoteOnlyScale: clampKikuNumber(config.emoteOnlyScale, 1, 42 / clampKikuNumber(config.emoteSize, 14, 24, 18), 1.4),
    textColor: resolveKikuColor(config.textColor, '#ffffff'),
    customUsernameColor: resolveKikuColor(config.customUsernameColor, '#ffffff'),
    usernameGradientEnd: resolveKikuColor(config.usernameGradientEnd, '#ff007f'),
    messageTextStrokeColor: resolveKikuColor(config.messageTextStrokeColor, '#000000'),
    textGlowIntensity: clampKikuNumber(config.textGlowIntensity, 0, 3, 1),
    messageTextOpacity: clampKikuNumber(config.messageTextOpacity, 20, 100, 100),
    messageTextStrokeWidth: clampKikuNumber(config.messageTextStrokeWidth, 0, 2, 0),
    eventLabelFontSize: clampKikuNumber(config.eventLabelFontSize, 8, 16, 12),
    eventLabelPaddingX: clampKikuNumber(config.eventLabelPaddingX, 0, 8, 6),
    eventLabelPaddingY: clampKikuNumber(config.eventLabelPaddingY, 0, 4, 2),
    ...Object.assign({}, ...KIKU_EDIT_TARGETS.map(target => {
      const { x, y } = getKikuTargetOffsets(config, target.id);
      return getKikuTargetPatch(config, target.id, x, y);
    })),
  } as OverlayConfig;
}

export function applyKikuSceneMode(
  config: OverlayConfig,
  mode: OverlayConfig['kikuSceneMode'],
): OverlayConfig {
  return {
    ...config,
    kikuSceneMode: mode,
    previewCanvasWidth: mode === 'room' ? 1920 : mode === 'bubbles' ? 500 : 950,
    previewCanvasHeight: mode === 'room' ? 1080 : 790,
  };
}
