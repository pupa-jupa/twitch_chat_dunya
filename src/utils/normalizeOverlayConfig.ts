import { normalizeCssColor } from './cssColor';
export { normalizeCssColor } from './cssColor';
import { DEFAULT_CONFIG, type OverlayConfig } from '../types/chat';
import { KIKU_LAYER_FIELDS, normalizeKikuLayerOrder } from './kikuLayers';

type StringKey = { [K in keyof OverlayConfig]: OverlayConfig[K] extends string ? K : never }[keyof OverlayConfig];
export type NumberKey = { [K in keyof OverlayConfig]: OverlayConfig[K] extends number ? K : never }[keyof OverlayConfig];

const ENUMS = {
  direction: ['bottom-to-top', 'top-to-bottom'],
  layoutTemplate: ['classicBubble', 'streamerCard', 'compactLine', 'eventFirst', 'bentoPriority', 'smsBubble', 'kikuChat'],
  density: ['compact', 'normal', 'relaxed'],
  sceneProfile: ['custom', 'gameplay', 'chatting', 'brb', 'horizontal'],
  stylePack: ['none', 'softStudio', 'cozyCafe', 'lofiDusk', 'botanicalGlass', 'editorialInk', 'pastelCloud', 'sterileBroadcast'],
  visualAssetPack: ['none', 'cozy', 'neutral', 'vibe', 'botanical', 'porcelainTea', 'moonlitLinen', 'sageGlass', 'velvetPearl', 'auroraLoft', 'sterileBroadcast'],
  chatAnchor: ['bottom-left', 'bottom-right', 'top-left', 'top-right', 'center-left', 'center-right'],
  chatFrameStyle: ['none', 'subtle', 'glass', 'solid'],
  kikuSceneMode: ['transparent', 'room', 'bubbles'],
  textAlign: ['left', 'center', 'right'],
  usernameTextTransform: ['none', 'uppercase', 'lowercase', 'capitalize'],
  usernameColorCorrection: ['none', 'boost', 'soften'],
  usernameColor: ['twitch', 'custom'],
  messageStylePreset: ['custom', 'classic', 'glassRibbon', 'neonFrame', 'softPill', 'minimalInk', 'terminal'],
  bubbleBackgroundMode: ['solid', 'gradient', 'glass', 'none'],
  messagePattern: ['none', 'dots', 'scanlines', 'diagonal'],
  messageShadow: ['none', 'soft', 'deep', 'glow', 'whiteGlow'],
  accentVariant: ['solid', 'gradient', 'animated', 'corner', 'underline'],
  accentColorSource: ['custom', 'username', 'role'],
  messageDecorationPreset: ['none', 'cozyMug', 'neutralTape', 'vibeWave', 'botanicalSprig', 'paperFlower', 'bunnyEars', 'custom'],
  messageDecorationPosition: ['left', 'right', 'top-left', 'top-right', 'bottom-left', 'bottom-right'],
  bubbleSkinPreset: ['none', 'cozyMug', 'neutralLinen', 'vibeWave', 'botanicalLeaf', 'custom'],
  chatFrameDecorationPreset: ['none', 'botanicalVine', 'neutralArch', 'pearlDots', 'vibeRibbon', 'custom'],
  chatFrameDecorationPosition: ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center-left', 'center-right'],
  textShadow: ['none', 'dark', 'glow'],
  bodyEmphasis: ['none', 'firstWord', 'mentions'],
  readabilityMode: ['off', 'safe', 'highContrast'],
  longWordMode: ['wrap', 'break', 'truncate'],
  roleStyleIntensity: ['off', 'low', 'medium', 'high'],
  badgeStyle: ['native', 'mono', 'hidden', 'grouped'],
  badgePosition: ['beforeName', 'aboveName', 'right'],
  animationIn: ['none', 'fadeIn', 'slideLeft', 'slideRight', 'slideUp', 'popIn', 'bounceIn'],
  animationOut: ['none', 'fadeOut', 'slideOutLeft', 'slideOutRight', 'shrinkOut'],
  motionPreset: ['soft', 'snap', 'arcade'],
  revealSequence: ['whole', 'staggered'],
  particleMode: ['off', 'roles', 'events', 'all'],
  linkHandling: ['show', 'hide', 'replace'],
  theme: ['custom', 'minimal', 'glass', 'neon', 'retro', 'dark', 'light', 'kawaii', 'kiku'],
  layoutStyle: ['vertical', 'inline', 'bento'],
  eventCardTemplate: ['compact', 'banner', 'hero'],
  eventLabelMode: ['iconText', 'text', 'icon'],
} satisfies Partial<{ [K in StringKey]: readonly OverlayConfig[K][] }>;

const NUMBER_LIMITS: Partial<Record<NumberKey, readonly [number, number, boolean?]>> = {
  maxMessages: [1, 200, true], hideAfter: [0, 86400], maxMessageWidth: [1, 100],
  previewCanvasWidth: [16, 7680, true], previewCanvasHeight: [16, 4320, true],
  fontSize: [1, 256], usernameFontSize: [0, 256], lineHeight: [0.5, 5],
  letterSpacing: [-20, 100], usernameLetterSpacing: [-20, 100],
  animationSpeed: [0, 10000], messageGradientAngle: [-360, 360], messageGradientSpeed: [2, 300],
  messageMaxLines: [0, 100, true], emoteOnlyScale: [0.1, 10], eventDurationMultiplier: [0.1, 10],
  textGlowIntensity: [0, 10], kikuNameplateWidth: [60, 180],
  eventLabelFontSize: [8, 24], eventLabelFontWeight: [400, 900, true],
  eventLabelOpacity: [0, 100], eventLabelBgOpacity: [0, 100], eventLabelBorderWidth: [0, 3],
  eventLabelTextStrokeWidth: [0, 2], eventLabelGlowIntensity: [0, 3],
  eventLabelPaddingX: [0, 20], eventLabelPaddingY: [0, 12], eventLabelRadius: [0, 24],
  timestampFontSize: [8, 20], timestampOpacity: [0, 100],
  repeatBadgeFontSize: [8, 20], repeatBadgeBgOpacity: [0, 100],
  kikuFrameOffsetX: [-2000, 2000], kikuFrameOffsetY: [-2000, 2000],
  kikuChatOffsetX: [-1000, 1000], kikuChatOffsetY: [-1000, 1000],
  kikuNameplateOffsetX: [-200, 200], kikuNameplateOffsetY: [-200, 200],
  kikuBodyOffsetX: [-200, 200], kikuBodyOffsetY: [-200, 200],
  kikuRoleMarkerOffsetX: [-200, 200], kikuRoleMarkerOffsetY: [-200, 200],
  kikuPawOffsetX: [-200, 200], kikuPawOffsetY: [-200, 200],
  kikuFlowerOffsetX: [-200, 200], kikuFlowerOffsetY: [-200, 200],
};

const colorKeys = [
  'textColor', 'customUsernameColor', 'timestampColor', 'messageBg', 'messageGradientStart',
  'messageGradientEnd', 'messageBorderColor', 'usernamePillBg', 'usernameGradientEnd',
  'chatFrameBg', 'chatFrameBorderColor', 'glowColor', 'messageTextStrokeColor',
  'subHighlightColor', 'modHighlightColor', 'vipHighlightColor', 'mentionColor',
  'eventLabelColor', 'eventLabelBg', 'eventLabelBorderColor', 'eventLabelTextStrokeColor', 'eventLabelGlowColor',
  'repeatBadgeColor', 'repeatBadgeBg',
] as const satisfies readonly StringKey[];
export type ColorKey = typeof colorKeys[number];
const COLOR_KEYS = new Set<StringKey>(colorKeys);

export function normalizeAssetUrl(value: string): string | null {
  const url = value.trim();
  if (!url) return '';
  if (/[\u0000-\u001f"\\]/u.test(url)) return null;
  if (/^data:/iu.test(url)) return /^data:image\/(?:png|jpeg|gif|webp|avif|svg\+xml)[;,]/iu.test(url) ? url : null;
  if (/^[a-z][a-z\d+.-]*:/iu.test(url) && !/^(?:https?|file):/iu.test(url)) return null;
  return url;
}

export function isConfigEnumValue(key: keyof OverlayConfig, value: unknown): boolean {
  const options = (ENUMS as Partial<Record<keyof OverlayConfig, readonly string[]>>)[key];
  return typeof value === 'string' && Boolean(options?.includes(value));
}

function normalizeRecord(input: unknown, base: OverlayConfig): OverlayConfig {
  const output = { ...base };
  if (!input || typeof input !== 'object' || Array.isArray(input)) return output;
  const record = input as Record<string, unknown>;
  const target = output as unknown as Record<string, unknown>;

  for (const key of Object.keys(DEFAULT_CONFIG) as Array<keyof OverlayConfig>) {
    if (!Object.prototype.hasOwnProperty.call(record, key)) continue;
    const value = record[key];
    const defaultValue = DEFAULT_CONFIG[key];
    if (key === KIKU_LAYER_FIELDS.card || key === KIKU_LAYER_FIELDS.scene) {
      target[key] = normalizeKikuLayerOrder(key === KIKU_LAYER_FIELDS.card ? 'card' : 'scene', value);
      continue;
    }
    if (typeof value !== typeof defaultValue) continue;
    if (typeof value === 'boolean') {
      target[key] = value;
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      const numericKey = key as NumberKey;
      const limits = NUMBER_LIMITS[numericKey]
        ?? (key.endsWith('Opacity') ? [0, 100] : key.endsWith('OffsetX') || key.endsWith('OffsetY') ? [-10000, 10000] : [0, 1000]);
      const bounded = Math.min(limits[1], Math.max(limits[0], value));
      target[key] = limits[2] ? Math.round(bounded) : bounded;
    } else if (typeof value === 'string') {
      const stringKey = key as StringKey;
      if (Object.prototype.hasOwnProperty.call(ENUMS, key)) {
        if (isConfigEnumValue(key, value)) target[key] = value;
      } else if (COLOR_KEYS.has(stringKey)) {
        const color = normalizeCssColor(value);
        if (color !== null) target[key] = color;
      } else if (key.endsWith('CustomUrl')) {
        const url = normalizeAssetUrl(value);
        if (url !== null) target[key] = url;
      } else if (key === 'channel' || key === 'streamerName') {
        const login = value.trim().replace(/^#|^@/u, '').toLowerCase();
        if (!login || /^[a-z\d_]{1,25}$/u.test(login)) target[key] = login;
      } else if (key === 'fontWeight' || key === 'usernameFontWeight') {
        if (/^[1-9]00$/u.test(value)) target[key] = value;
      } else {
        target[key] = value.slice(0, key === 'fontFamily' ? 200 : 1000);
      }
    }
  }
  output.configVersion = DEFAULT_CONFIG.configVersion;
  return output;
}

/** Shared boundary for URL, JSON import, and browser storage. Unknown keys are discarded. */
export function normalizeOverlayConfig(input: unknown, base: OverlayConfig = DEFAULT_CONFIG): OverlayConfig {
  return normalizeRecord(input, normalizeRecord(base, DEFAULT_CONFIG));
}
