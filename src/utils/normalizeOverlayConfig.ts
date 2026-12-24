import { CONFIG_ENUMS } from '../types/configEnums';
import { normalizeCssColor } from './cssColor';
export { normalizeCssColor } from './cssColor';
import { ASSET_OFFSET_LIMIT, DEFAULT_CONFIG, MAX_MESSAGES, type OverlayConfig } from '../types/chat';
import { KIKU_LAYER_FIELDS, normalizeKikuLayerOrder } from './kikuLayers';
import { KIKU_EDIT_TARGETS } from './kikuComposition';

type StringKey = { [K in keyof OverlayConfig]: OverlayConfig[K] extends string ? K : never }[keyof OverlayConfig];
export type NumberKey = { [K in keyof OverlayConfig]: OverlayConfig[K] extends number ? K : never }[keyof OverlayConfig];

const NUMBER_LIMITS: Partial<Record<NumberKey, readonly [number, number, boolean?]>> = {
  maxMessages: [1, MAX_MESSAGES, true], hideAfter: [0, 86400], maxMessageWidth: [1, 100],
  previewCanvasWidth: [16, 7680, true], previewCanvasHeight: [16, 4320, true],
  fontSize: [1, 256], usernameFontSize: [0, 256], lineHeight: [0.5, 5],
  letterSpacing: [-20, 100], usernameLetterSpacing: [-20, 100],
  animationSpeed: [0, 10000], messageGradientAngle: [-360, 360], messageGradientSpeed: [2, 300],
  messageMaxLines: [0, 100, true], emoteOnlyScale: [0.1, 10], eventDurationMultiplier: [0.1, 10],
  textGlowIntensity: [0, 10], kikuNameplateWidth: [60, 180], catSize: [32, 128],
  catBlinkInterval: [1, 30], catBlinkDuration: [100, 400],
  catHeadAmplitude: [0, 200], catHeadSpeed: [25, 300],
  catBubbleAmplitude: [0, 200], catBubbleSpeed: [25, 300],
  eventLabelFontSize: [8, 24], eventLabelFontWeight: [400, 900, true],
  eventLabelOpacity: [0, 100], eventLabelBgOpacity: [0, 100], eventLabelBorderWidth: [0, 3],
  eventLabelTextStrokeWidth: [0, 2], eventLabelGlowIntensity: [0, 3],
  eventLabelPaddingX: [0, 20], eventLabelPaddingY: [0, 12], eventLabelRadius: [0, 24],
  timestampFontSize: [8, 20], timestampOpacity: [0, 100],
  repeatBadgeFontSize: [8, 20], repeatBadgeBgOpacity: [0, 100],
};
for (const { xKey, yKey, limit } of KIKU_EDIT_TARGETS) {
  NUMBER_LIMITS[xKey] = NUMBER_LIMITS[yKey] = [-limit, limit];
}

const colorKeys = [
  'textColor', 'customUsernameColor', 'timestampColor', 'messageBg', 'messageGradientStart',
  'messageGradientEnd', 'messageBorderColor', 'usernamePillBg', 'usernameGradientEnd',
  'chatFrameBg', 'chatFrameBorderColor', 'glowColor', 'messageTextStrokeColor',
  'subHighlightColor', 'modHighlightColor', 'broadcasterHighlightColor', 'vipHighlightColor', 'mentionColor',
  'eventLabelColor', 'eventLabelBg', 'eventLabelBorderColor', 'eventLabelTextStrokeColor', 'eventLabelGlowColor',
  'repeatBadgeColor', 'repeatBadgeBg',
] as const satisfies readonly StringKey[];
export type ColorKey = typeof colorKeys[number];
const COLOR_KEYS = new Set<StringKey>(colorKeys);

export function normalizeConfigText(value: string, limit = 1000): string {
  return value.slice(0, limit).replace(/[\uD800-\uDBFF]$/u, '').replace(/[\uD800-\uDFFF]/gu, '\uFFFD');
}

export function normalizeAssetUrl(value: string): string | null {
  const url = value.trim();
  if (!url) return '';
  if (/[\u0000-\u001f"\\\uD800-\uDFFF]/u.test(url)) return null;
  if (/^data:/iu.test(url)) return /^data:image\/(?:png|jpeg|gif|webp|avif|svg\+xml)[;,]/iu.test(url) ? url : null;
  if (/^[a-z][a-z\d+.-]*:/iu.test(url) && !/^(?:https?|file):/iu.test(url)) return null;
  return url;
}

export function isConfigEnumValue(key: keyof OverlayConfig, value: unknown): boolean {
  const options = (CONFIG_ENUMS as Partial<Record<keyof OverlayConfig, readonly string[]>>)[key];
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
    if (typeof value !== typeof defaultValue) continue;
    if (key === KIKU_LAYER_FIELDS.card || key === KIKU_LAYER_FIELDS.scene) {
      target[key] = normalizeKikuLayerOrder(key === KIKU_LAYER_FIELDS.card ? 'card' : 'scene', value);
      continue;
    }
    if (typeof value === 'boolean') {
      target[key] = value;
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      const numericKey = key as NumberKey;
      const limits = NUMBER_LIMITS[numericKey]
        ?? (key.endsWith('Opacity') ? [0, 100] : key.endsWith('OffsetX') || key.endsWith('OffsetY') ? [-ASSET_OFFSET_LIMIT, ASSET_OFFSET_LIMIT] : [0, 1000]);
      const bounded = Math.min(limits[1], Math.max(limits[0], value));
      target[key] = limits[2] ? Math.round(bounded) : bounded;
    } else if (typeof value === 'string') {
      const stringKey = key as StringKey;
      if (Object.prototype.hasOwnProperty.call(CONFIG_ENUMS, key)) {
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
        target[key] = normalizeConfigText(value, key === 'fontFamily' ? 200 : 1000);
      }
    }
  }
  if (record.layoutTemplate === 'catBubble' && record.enableModStyles === true && record.highlightMods === false
    && record.modHighlightColor === DEFAULT_CONFIG.modHighlightColor && !('broadcasterHighlightColor' in record)) {
    output.modHighlightColor = DEFAULT_CONFIG.broadcasterHighlightColor;
  }
  output.configVersion = DEFAULT_CONFIG.configVersion;
  return output;
}

export function normalizeOverlayConfig(input: unknown, base: OverlayConfig = DEFAULT_CONFIG): OverlayConfig {
  return normalizeRecord(input, base === DEFAULT_CONFIG ? base : normalizeRecord(base, DEFAULT_CONFIG));
}
