import { DEFAULT_CONFIG, type OverlayConfig } from '../types/chat';
import * as preset from '../types/presetFields';
import { isConfigEnumValue, normalizeOverlayConfig } from './normalizeOverlayConfig';
import { applyThemePreset } from './overlayConfigTools';
import { PEARL_CLOUD_COLOR, PEARL_NAME_COLOR } from './catChat';

export type Design = 'cats' | 'kiku';

export interface EditorState {
  config: OverlayConfig;
  other: OverlayConfig;
}

const CATS: OverlayConfig = {
  ...DEFAULT_CONFIG, theme: 'custom', layoutTemplate: 'catBubble', layoutStyle: 'vertical',
  sceneProfile: 'custom', stylePack: 'none', visualAssetPack: 'none',
  catSide: 'alternate', catSize: DEFAULT_CONFIG.catSize, catOpacity: DEFAULT_CONFIG.catOpacity, catFloat: true,
  ...preset.viewport(400, 640), ...preset.sceneAnchor('bottom-left', 12, 30),
  direction: 'bottom-to-top', chatFrameStyle: 'none', chatFramePadding: 0,
  maxMessages: 4, maxMessageWidth: 100, density: 'normal', messageGap: 30,
  enableSpamCollapse: false, collapseSameUser: false, priorityMode: false,
  messageStylePreset: 'custom', ...preset.fill('solid', PEARL_CLOUD_COLOR, 58), ...preset.bubbleSpacing(26, 19),
  ...preset.gradient('#ffe0f1', '#c7efff', 135), ...preset.ink('#1c1a30', PEARL_NAME_COLOR),
  usernamePill: true, usernamePillBg: PEARL_CLOUD_COLOR, usernamePillOpacity: 56,
  ...preset.typefaces('Comfortaa', '700', '700'), fontSize: 17, lineHeight: 1.3, letterSpacing: 0,
  usernameFontSize: 14, usernameColor: 'custom', textAlign: 'center', textShadow: 'none', textGlowIntensity: 0,
  readabilityMode: 'off', minReadableFontSize: 14, enableBroadcasterStyle: true, enableModStyles: true,
  highlightSubs: false, highlightMods: false, highlightVips: false, showBadges: false,
  modHighlightColor: '#ff682e', subHighlightColor: '#c7abff', vipHighlightColor: '#ffaad9',
  enableMessageTilt: true, enableShimmer: false, enableParticles: false, enableRainbowBorder: false,
  animationIn: 'slideUp', animationOut: 'fadeOut', animationSpeed: 380,
  timestampColor: '#342e50', mentionColor: '#793485',
};

const KIKU = applyThemePreset(DEFAULT_CONFIG, 'kiku');

export function initialConfig(design: Design, channel = ''): OverlayConfig {
  return { ...(design === 'cats' ? CATS : KIKU), channel };
}

export function designOf(config: OverlayConfig): Design {
  return config.theme === 'kiku' ? 'kiku' : 'cats';
}

export function designFromInput(input: Partial<Record<keyof OverlayConfig, unknown>>): Design | 'legacy' | undefined {
  if (input.theme === 'kiku' || input.layoutTemplate === 'kikuChat') return 'kiku';
  if (input.layoutTemplate === 'catBubble') return 'cats';
  if (isConfigEnumValue('layoutTemplate', input.layoutTemplate)) return 'legacy';
  if (input.theme === 'custom') return 'cats';
  if (isConfigEnumValue('theme', input.theme)) return 'legacy';
}

export function acceptsEditorFields(input: object) {
  if ('layoutTemplate' in input && input.layoutTemplate === 'catBubble'
    && 'theme' in input && input.theme !== 'kiku' && isConfigEnumValue('theme', input.theme)) return true;
  return hasValidDesignFields(input);
}

export function hasValidDesignFields(input: object) {
  if (!('theme' in input) && !('layoutTemplate' in input)) return true;
  return [CATS, KIKU].some(design =>
    (!('theme' in input) || input.theme === design.theme)
    && (!('layoutTemplate' in input) || input.layoutTemplate === design.layoutTemplate));
}

export function createEditorState(design: Design = 'cats'): EditorState {
  return { config: initialConfig(design), other: initialConfig(design === 'cats' ? 'kiku' : 'cats') };
}

export type ConfiguratorConfigAction =
  | { type: 'select'; design: Design }
  | { type: 'reset' }
  | { type: 'import'; input: Record<string, unknown> }
  | { type: 'update'; update: OverlayConfig | ((config: OverlayConfig) => OverlayConfig) };

function select(state: EditorState, design: Design): EditorState {
  return designOf(state.config) === design ? state : { config: state.other, other: state.config };
}

export function catInsetLimits(config: OverlayConfig) {
  const border = config.chatFrameStyle === 'none' ? 0 : 1;
  const horizontal = Math.max(0, Math.floor((config.previewCanvasWidth - 144) / 2) - border);
  const vertical = Math.max(0, Math.floor((config.previewCanvasHeight - 100) / 2) - border);
  const padding = Math.min(32, horizontal, vertical);
  const inset = Math.min(padding, config.chatFramePadding);
  return { padding, x: Math.min(80, horizontal - inset), y: Math.min(80, vertical - inset) };
}

function fitCats(next: OverlayConfig): OverlayConfig {
  const { padding, x, y } = catInsetLimits(next);
  if (next.safeAreaX <= x && next.safeAreaY <= y && next.chatFramePadding <= padding
    && next.usernamePill && next.layoutStyle === 'vertical' && next.messageDecorationPreset !== 'bunnyEars') return next;
  return {
    ...next, layoutStyle: 'vertical',
    usernamePill: true, usernamePillBg: next.usernamePill ? next.usernamePillBg : next.messageBg,
    messageDecorationPreset: next.messageDecorationPreset === 'bunnyEars' ? 'none' : next.messageDecorationPreset,
    safeAreaX: Math.min(x, next.safeAreaX), safeAreaY: Math.min(y, next.safeAreaY),
    chatFramePadding: Math.min(padding, next.chatFramePadding),
  };
}

function edited(state: EditorState, next: OverlayConfig): EditorState {
  if (next === state.config) return state;
  const { theme, layoutTemplate } = state.config;
  if (layoutTemplate === 'catBubble') next = fitCats(next);
  const config = next.theme === theme && next.layoutTemplate === layoutTemplate
    ? next : { ...next, theme, layoutTemplate };
  const other = state.other.channel === config.channel ? state.other : { ...state.other, channel: config.channel };
  return { config, other };
}

export function configuratorConfigReducer(state: EditorState, action: ConfiguratorConfigAction): EditorState {
  switch (action.type) {
    case 'select':
      return select(state, action.design);
    case 'reset':
      return edited(state, initialConfig(designOf(state.config), state.config.channel));
    case 'import': {
      const target = designFromInput(action.input);
      if (target === 'legacy') return state;
      const selected = target ? select(state, target) : state;
      return edited(selected, normalizeOverlayConfig(action.input, selected.config));
    }
    case 'update':
      return edited(state, typeof action.update === 'function' ? action.update(state.config) : action.update);
  }
}
