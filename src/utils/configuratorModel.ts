import { DEFAULT_CONFIG, type OverlayConfig } from '../types/chat';
import { applyVisualAssetPack } from './chatSkinAssets';
import { applySceneProfile, applyStylePack, applyThemePreset } from './overlayConfigTools';
import { isConfigEnumValue, normalizeOverlayConfig } from './normalizeOverlayConfig';

export type ConfiguratorMode = 'focused' | 'full';

export type StarterRecipeId = 'clean' | 'cozy' | 'minimal' | 'ticker' | 'broadcast';

export type ConfiguratorTabId =
  | 'start'
  | 'style'
  | 'assets'
  | 'behavior'
  | 'obs'
  | 'palette'
  | 'effects'
  | 'advanced';

export interface ConfiguratorTab {
  id: ConfiguratorTabId;
  label: string;
  sectionIds: string[];
  advanced?: boolean;
  quickAccess?: boolean;
}

export interface StarterRecipe {
  id: StarterRecipeId;
  label: string;
  scene: OverlayConfig['sceneProfile'];
  style: OverlayConfig['stylePack'];
  assets: OverlayConfig['visualAssetPack'];
  layout?: OverlayConfig['layoutTemplate'];
  layoutStyle?: OverlayConfig['layoutStyle'];
  overrides?: Partial<OverlayConfig>;
}

export interface ConfiguratorThemeTransition {
  config: OverlayConfig;
  savedBeforeKiku: OverlayConfig | null;
}

export type ConfiguratorConfigAction =
  | { type: 'theme'; theme: OverlayConfig['theme'] }
  | { type: 'recipe'; recipeId: StarterRecipeId }
  | { type: 'replace'; config: OverlayConfig }
  | { type: 'import'; input: Record<string, unknown> }
  | { type: 'update'; update: OverlayConfig | ((config: OverlayConfig) => OverlayConfig) };

export function configuratorConfigReducer(
  state: ConfiguratorThemeTransition,
  action: ConfiguratorConfigAction,
): ConfiguratorThemeTransition {
  if (action.type === 'theme') {
    return transitionConfiguratorTheme(state.config, action.theme, state.savedBeforeKiku);
  }
  if (action.type === 'recipe') {
    const restored = state.config.theme === 'kiku' && state.savedBeforeKiku
      ? restoreOperationalValues(state.savedBeforeKiku, state.config)
      : state.config;
    return {
      config: { ...applyStarterRecipeConfig(restored, action.recipeId), theme: 'custom' },
      savedBeforeKiku: null,
    };
  }
  if (action.type === 'replace') return { config: action.config, savedBeforeKiku: null };
  if (action.type === 'import') {
    const replacesWorkspace = Object.prototype.hasOwnProperty.call(action.input, 'theme')
      && isConfigEnumValue('theme', action.input.theme);
    const leavingKiku = replacesWorkspace && state.config.theme === 'kiku' && action.input.theme !== 'kiku';
    const base = leavingKiku && state.config.layoutTemplate === 'kikuChat'
      ? { ...state.config, layoutTemplate: DEFAULT_CONFIG.layoutTemplate } : state.config;
    return {
      config: normalizeOverlayConfig(action.input, base),
      savedBeforeKiku: replacesWorkspace ? null : state.savedBeforeKiku,
    };
  }
  const config = typeof action.update === 'function' ? action.update(state.config) : action.update;
  return config === state.config ? state : { ...state, config };
}

const KIKU_OPERATIONAL_KEYS = [
  'channel', 'maxMessages', 'hideAfter', 'eventDurationMultiplier', 'showTimestamp',
  'showEmotes', 'emoteOnlyScale', 'hideBots', 'hideCommands', 'linkHandling', 'linkReplacement',
  'highlightMentions', 'streamerName', 'collapseSameUser', 'priorityMode',
  'enableSpamCollapse', 'reducedMotion', 'showDiagnostics',
] as const satisfies readonly (keyof OverlayConfig)[];

function restoreOperationalValues(saved: OverlayConfig, current: OverlayConfig): OverlayConfig {
  return { ...saved, ...Object.fromEntries(KIKU_OPERATIONAL_KEYS.map(key => [key, current[key]])) };
}

export function transitionConfiguratorTheme(
  config: OverlayConfig,
  theme: OverlayConfig['theme'],
  savedBeforeKiku: OverlayConfig | null,
): ConfiguratorThemeTransition {
  if (theme === 'kiku') {
    if (config.theme === 'kiku') return { config, savedBeforeKiku };
    return {
      config: applyThemePreset(config, 'kiku'),
      savedBeforeKiku: config,
    };
  }

  if (config.theme === 'kiku' && savedBeforeKiku) {
    const restored = restoreOperationalValues(savedBeforeKiku, config);
    return {
      config: theme === savedBeforeKiku.theme ? restored : applyThemePreset(restored, theme),
      savedBeforeKiku: null,
    };
  }

  return {
    config: applyThemePreset(config, theme),
    savedBeforeKiku,
  };
}

export const STARTER_RECIPES: StarterRecipe[] = [
  { id: 'clean', label: 'Clean OBS', scene: 'gameplay', style: 'softStudio', assets: 'none', layout: 'classicBubble' },
  {
    id: 'broadcast',
    label: 'Broadcast',
    scene: 'gameplay',
    style: 'sterileBroadcast',
    assets: 'sterileBroadcast',
    layout: 'compactLine',
    overrides: {
      enableParticles: false,
      enableRainbowBorder: false,
      enableShimmer: false,
      priorityMode: false,
    },
  },
  {
    id: 'cozy',
    label: 'Cozy art',
    scene: 'chatting',
    style: 'pastelCloud',
    assets: 'porcelainTea',
    layout: 'smsBubble',
    overrides: {
      bubbleBackgroundMode: 'solid',
      messageBg: '#ffffff',
      messageBgOpacity: 96,
      textColor: '#1a1a1a',
      textShadow: 'none',
      messageShadow: 'whiteGlow',
      messageBorderRadius: 24,
      messagePadding: 12,
      usernameColorCorrection: 'soften',
    },
  },
  { id: 'minimal', label: 'Minimal', scene: 'gameplay', style: 'editorialInk', assets: 'neutral', layout: 'compactLine' },
  { id: 'ticker', label: 'Ticker', scene: 'horizontal', style: 'lofiDusk', assets: 'vibe', layout: 'compactLine', layoutStyle: 'inline' },
];

export const CONFIGURATOR_TABS: ConfiguratorTab[] = [
  {
    id: 'start',
    label: 'Старт',
    sectionIds: ['connection', 'recipes', 'scene', 'asset-pack'],
  },
  {
    id: 'style',
    label: 'Стиль',
    sectionIds: ['theme', 'message-preset', 'bubble-background', 'typography', 'colors', 'bubble-frame', 'roles'],
  },
  {
    id: 'assets',
    label: 'Ассеты',
    sectionIds: ['bubble-skin', 'message-decoration', 'frame-decoration'],
  },
  {
    id: 'behavior',
    label: 'Поведение',
    sectionIds: ['events', 'motion', 'filters', 'badges-emotes'],
  },
  {
    id: 'obs',
    label: 'OBS',
    sectionIds: ['layout', 'chat-frame', 'readability', 'export'],
  },
  {
    id: 'advanced',
    label: 'Точно',
    sectionIds: ['diagnostics'],
    advanced: true,
  },
  { id: 'palette', label: 'Все цвета', sectionIds: ['palette'], quickAccess: true },
  { id: 'effects', label: 'Эффекты и движение', sectionIds: ['effects'], quickAccess: true },
];

export function getDefaultConfiguratorTab(): ConfiguratorTab {
  return CONFIGURATOR_TABS[0];
}

export function getVisibleConfiguratorTabs(mode: ConfiguratorMode = 'focused'): ConfiguratorTab[] {
  if (mode === 'full') return CONFIGURATOR_TABS;
  return CONFIGURATOR_TABS.filter(tab => !tab.advanced);
}

export function applyStarterRecipeConfig(config: OverlayConfig, recipeId: StarterRecipeId): OverlayConfig {
  const recipe = STARTER_RECIPES.find(item => item.id === recipeId);
  if (!recipe) return config;

  const source = config.theme === 'kiku' ? applyThemePreset(config, 'custom') : config;
  let next = applySceneProfile(source, recipe.scene);
  next = applyStylePack(next, recipe.style);
  next = applyVisualAssetPack(next, recipe.assets);

  return {
    ...next,
    ...(recipe.layout ? { layoutTemplate: recipe.layout } : {}),
    layoutStyle: recipe.layoutStyle ?? 'vertical',
    ...recipe.overrides,
  };
}
