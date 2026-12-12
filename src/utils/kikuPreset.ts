import type { OverlayConfig } from '../types/chat';
import { CONFIG_ENUMS } from '../types/configEnums';
import { fill, outline, viewport } from '../types/presetFields';
import { normalizeCssColor } from './cssColor';
import { KIKU_EDIT_TARGETS, boundKikuOffset } from './kikuComposition';

const KIKU_VIEWPORTS = {
  transparent: viewport(950, 790),
  room: viewport(1920, 1080),
  bubbles: viewport(500, 790),
};

const readable = {
  textColor: '#383653', customUsernameColor: '#642D49', usernameFontSize: 10.5, kikuNameplateWidth: 136,
  nicknameGradient: false, mentionColor: '#72316A', textGlowIntensity: 0,
  messageTextOpacity: 100, messageTextStrokeWidth: 0, timestampColor: '#504C6D', timestampOpacity: 100,
  repeatBadgeBg: '#62435E', repeatBadgeBgOpacity: 100, repeatBadgeColor: '#FFFFFF',
} satisfies Partial<OverlayConfig>;

export const KIKU_TEXT_PRESETS = {
  readable,
  original: {
    ...readable,
    textColor: '#ffffff', customUsernameColor: '#ffffff', usernameFontSize: 7.75, kikuNameplateWidth: 78,
    mentionColor: '#ffeb3b', textGlowIntensity: 1, timestampColor: '#888888', timestampOpacity: 85,
    repeatBadgeBg: '#9146ff', repeatBadgeColor: '#ffffff',
  },
};

const textFields = Object.keys(readable) as (keyof typeof readable)[];

export function activeKikuTextPreset(config: OverlayConfig) {
  return (['readable', 'original'] as const).find(id => textFields.every(key => {
    const value = config[key], expected = KIKU_TEXT_PRESETS[id][key];
    return value === expected || (typeof value === 'string' && typeof expected === 'string' &&
      value.toLowerCase() === expected.toLowerCase());
  })) ?? null;
}

export const KIKU_THEME_VALUES: Partial<OverlayConfig> = {
  direction: 'top-to-bottom',
  layoutTemplate: 'kikuChat',
  layoutStyle: 'vertical',
  density: 'relaxed',
  stylePack: 'none',
  visualAssetPack: 'none',
  chatAnchor: 'top-left',
  ...KIKU_VIEWPORTS.transparent,
  kikuSceneMode: 'transparent',
  kikuFrameOpacity: 100,
  kikuDecorationOpacity: 100,
  ...readable,
  fontFamily: 'Comfortaa',
  fontSize: 14.5,
  fontWeight: '700',
  lineHeight: 1.2,
  letterSpacing: 0.7,
  usernameColor: 'custom',
  usernameFontWeight: '700',
  usernameLetterSpacing: 0.45,
  messageStylePreset: 'custom',
  ...fill('solid', '#d8dcf2', 94),
  ...outline('#ffffff', 2, false),
  messageBorderRadius: 24,
  messagePadding: 15,
  messageGap: 0,
  maxMessageWidth: 100,
  messageShadow: 'whiteGlow',
  textShadow: 'none',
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

// Theme defaults are applied on entry. These remain editable afterwards; all
// other preset fields are fixed by the Kiku artwork and renderer.
const editableKikuDefaults = new Set<keyof OverlayConfig>([
  'direction', 'density', 'chatAnchor', 'previewCanvasWidth', 'previewCanvasHeight', 'kikuSceneMode',
  ...textFields, 'kikuFrameOpacity', 'kikuDecorationOpacity', 'fontSize', 'emoteSize',
  'animationIn', 'animationOut', 'animationSpeed',
  'textAlign', 'enableShimmer', 'enableSubStyles', 'enableBitsStyles',
]);
const KIKU_LOCKED_VISUALS = Object.fromEntries(
  Object.entries(KIKU_THEME_VALUES).filter(([key]) => !editableKikuDefaults.has(key as keyof OverlayConfig)),
);

function clampKikuNumber(value: number, min: number, max: number, fallback: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function resolveKikuColor(value: string, fallback: string): string {
  return typeof value === 'string' ? normalizeCssColor(value) ?? fallback : fallback;
}

export function resolveEffectiveOverlayConfig(config: OverlayConfig): OverlayConfig {
  if (config.theme !== 'kiku') return config;

  const emoteSize = clampKikuNumber(config.emoteSize, 14, 24, 18);
  const effective: OverlayConfig = {
    ...config,
    ...KIKU_LOCKED_VISUALS,
    ...kikuSceneDimensions(config.kikuSceneMode),
    direction: config.direction === 'bottom-to-top' ? 'bottom-to-top' : 'top-to-bottom',
    chatAnchor: CONFIG_ENUMS.chatAnchor.includes(config.chatAnchor) ? config.chatAnchor : 'top-left',
    safeAreaX: clampKikuNumber(config.safeAreaX, 0, 80, 4),
    safeAreaY: clampKikuNumber(config.safeAreaY, 0, 80, 4),
    maxMessages: Math.round(clampKikuNumber(config.maxMessages, 3, 50, 15)),
    hideAfter: clampKikuNumber(config.hideAfter, 0, 120, 30),
    animationSpeed: clampKikuNumber(config.animationSpeed, 100, 1000, 320),
    kikuFrameOpacity: clampKikuNumber(config.kikuFrameOpacity, 20, 100, 100),
    kikuDecorationOpacity: clampKikuNumber(config.kikuDecorationOpacity, 20, 100, 100),
    kikuNameplateWidth: clampKikuNumber(config.kikuNameplateWidth, 60, 180, readable.kikuNameplateWidth),
    fontSize: clampKikuNumber(config.fontSize, 10, 18, 14.5),
    usernameFontSize: clampKikuNumber(config.usernameFontSize, 6, 18, readable.usernameFontSize),
    emoteSize,
    emoteOnlyScale: clampKikuNumber(config.emoteOnlyScale, 1, 42 / emoteSize, 1.4),
    textColor: resolveKikuColor(config.textColor, readable.textColor),
    customUsernameColor: resolveKikuColor(config.customUsernameColor, readable.customUsernameColor),
    usernameGradientEnd: resolveKikuColor(config.usernameGradientEnd, '#ff007f'),
    messageTextStrokeColor: resolveKikuColor(config.messageTextStrokeColor, '#000000'),
    textGlowIntensity: clampKikuNumber(config.textGlowIntensity, 0, 3, readable.textGlowIntensity),
    messageTextOpacity: clampKikuNumber(config.messageTextOpacity, 20, 100, 100),
    messageTextStrokeWidth: clampKikuNumber(config.messageTextStrokeWidth, 0, 2, 0),
    eventLabelFontSize: clampKikuNumber(config.eventLabelFontSize, 8, 16, 12),
    eventLabelPaddingX: clampKikuNumber(config.eventLabelPaddingX, 0, 8, 6),
    eventLabelPaddingY: clampKikuNumber(config.eventLabelPaddingY, 0, 4, 2),
  };
  for (const { xKey, yKey, limit } of KIKU_EDIT_TARGETS) {
    effective[xKey] = boundKikuOffset(config[xKey], limit);
    effective[yKey] = boundKikuOffset(config[yKey], limit);
  }
  return effective;
}

function kikuSceneDimensions(mode: OverlayConfig['kikuSceneMode']) {
  const kikuSceneMode = CONFIG_ENUMS.kikuSceneMode.includes(mode) ? mode : 'transparent';
  return { kikuSceneMode, ...KIKU_VIEWPORTS[kikuSceneMode] };
}

export function applyKikuSceneMode(config: OverlayConfig, mode: OverlayConfig['kikuSceneMode']): OverlayConfig {
  return { ...config, ...kikuSceneDimensions(mode) };
}
