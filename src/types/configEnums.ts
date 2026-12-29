/** Ordered wire values; the optional second string is the editor's default label, not another value. */
const DEFINITIONS = {
  direction: [['bottom-to-top', 'Снизу вверх'], ['top-to-bottom', 'Сверху вниз']],
  layoutTemplate: ['classicBubble', 'streamerCard', 'compactLine', 'eventFirst', 'bentoPriority', 'smsBubble', 'kikuChat', 'catBubble'],
  catSide: [['alternate', 'По очереди'], ['left', 'Слева'], ['right', 'Справа']],
  catTheme: [['pearl', 'Перламутр'], ['newyear', 'Новый год']],
  density: [['compact', 'Compact'], ['normal', 'Normal'], ['relaxed', 'Relaxed']],
  sceneProfile: [['custom', 'Custom'], ['gameplay', 'Gameplay'], ['chatting', 'Chatting'], ['brb', 'BRB'], ['horizontal', 'Ticker']],
  stylePack: ['none', 'softStudio', 'cozyCafe', 'lofiDusk', 'botanicalGlass', 'editorialInk', 'pastelCloud', 'sterileBroadcast'],
  visualAssetPack: [
    'none', 'cozy', 'neutral', 'vibe', 'botanical', 'porcelainTea', 'moonlitLinen', 'sageGlass', 'velvetPearl',
    'auroraLoft', 'sterileBroadcast',
  ],
  chatAnchor: [
    ['bottom-left', 'Bottom left'], ['bottom-right', 'Bottom right'], ['top-left', 'Top left'],
    ['top-right', 'Top right'], ['center-left', 'Center left'], ['center-right', 'Center right'],
  ],
  chatFrameStyle: [['none', 'None'], ['subtle', 'Subtle'], ['glass', 'Glass'], ['solid', 'Solid']],
  kikuSceneMode: [['transparent', 'Прозрачный чат'], ['room', 'Комната 1920×1080'], ['bubbles', 'Только баблы']],
  textAlign: [['left', 'Left'], ['center', 'Center'], ['right', 'Right']],
  usernameTextTransform: [['none', 'Без изменений'], ['uppercase', 'UPPERCASE'], 'lowercase', ['capitalize', 'Capitalize']],
  usernameColorCorrection: [['none', 'Нет'], ['boost', 'Ярче'], ['soften', 'Мягче']],
  usernameColor: [['twitch', 'Цвет Twitch'], ['custom', 'Свой цвет']],
  messageStylePreset: ['custom', 'classic', 'glassRibbon', 'neonFrame', 'softPill', 'minimalInk', 'terminal'],
  bubbleBackgroundMode: [['solid', 'Заливка'], ['gradient', 'Градиент'], ['glass', 'Стекло'], ['none', 'Без фона']],
  messagePattern: [['none', 'Нет'], ['dots', 'Точки'], ['scanlines', 'Scanlines'], ['diagonal', 'Диагональ']],
  messageShadow: [['none', 'Нет'], ['soft', 'Мягкая'], ['deep', 'Глубокая'], ['glow', 'Свечение'], ['whiteGlow', 'Белое свечение']],
  accentVariant: [['solid', 'Solid'], ['gradient', 'Gradient'], ['animated', 'Animated'], ['corner', 'Corner'], ['underline', 'Underline']],
  accentColorSource: [['custom', 'Свой цвет'], ['username', 'Цвет ника'], ['role', 'Роль/событие']],
  messageDecorationPreset: ['none', 'cozyMug', 'neutralTape', 'vibeWave', 'botanicalSprig', 'paperFlower', 'bunnyEars', 'custom'],
  messageDecorationPosition: [
    ['left', 'Left'], ['right', 'Right'], ['top-left', 'Top left'], ['top-right', 'Top right'],
    ['bottom-left', 'Bottom left'], ['bottom-right', 'Bottom right'],
  ],
  bubbleSkinPreset: ['none', 'cozyMug', 'neutralLinen', 'vibeWave', 'botanicalLeaf', 'custom'],
  chatFrameDecorationPreset: ['none', 'botanicalVine', 'neutralArch', 'pearlDots', 'vibeRibbon', 'custom'],
  chatFrameDecorationPosition: [
    ['top-left', 'Top left'], ['top-right', 'Top right'], ['bottom-left', 'Bottom left'],
    ['bottom-right', 'Bottom right'], ['center-left', 'Center left'], ['center-right', 'Center right'],
  ],
  textShadow: [['none', 'Нет'], ['dark', 'Тёмная'], ['glow', 'Свечение']],
  bodyEmphasis: [['none', 'Нет'], ['firstWord', 'Первое слово'], ['mentions', 'Упоминания']],
  readabilityMode: [['off', 'Off'], ['safe', 'OBS Safe'], ['highContrast', 'High contrast']],
  longWordMode: [['wrap', 'Wrap'], ['break', 'Break'], ['truncate', 'Truncate']],
  roleStyleIntensity: [['off', 'Off'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']],
  badgeStyle: [['native', 'Native'], ['mono', 'Mono'], ['hidden', 'Hidden'], ['grouped', 'Grouped']],
  badgePosition: [['beforeName', 'Перед именем'], ['aboveName', 'Над именем'], ['right', 'Справа']],
  animationIn: [
    ['none', 'Нет'], ['fadeIn', 'Fade'], ['slideLeft', 'Slide left'], ['slideRight', 'Slide right'],
    ['slideUp', 'Slide up'], ['popIn', 'Pop'], ['bounceIn', 'Bounce'],
  ],
  animationOut: [['none', 'Нет'], ['fadeOut', 'Затухание'], ['slideOutLeft', 'Влево'], ['slideOutRight', 'Вправо'], ['shrinkOut', 'Сжатие']],
  motionPreset: [['soft', 'Soft'], ['snap', 'Snap'], ['arcade', 'Arcade']],
  revealSequence: [['whole', 'Целиком'], ['staggered', 'По частям']],
  particleMode: [['off', 'Off'], ['roles', 'Роли'], ['events', 'События'], ['all', 'Все']],
  linkHandling: [['show', 'Показывать'], ['hide', 'Скрывать'], ['replace', 'Заменять']],
  theme: ['custom', 'minimal', 'glass', 'neon', 'retro', 'dark', 'light', 'kawaii', 'kiku'],
  layoutStyle: [['vertical', 'Вертикальный'], ['inline', 'Inline'], ['bento', 'Bento']],
  eventCardTemplate: [['compact', 'Compact'], ['banner', 'Banner'], ['hero', 'Hero']],
  eventLabelMode: [['iconText', 'Icon + text'], ['text', 'Text only'], ['icon', 'Icon only']],
} as const;

type Option = string | readonly [string, string];
type Id<T> = T extends string ? T : T extends readonly [infer V extends string, string] ? V : never;
type Values<T extends readonly Option[]> = { readonly [I in keyof T]: Id<T[I]> };
type Key = keyof typeof DEFINITIONS;
function id<T extends Option>(v: T): Id<T> { return (typeof v === 'string' ? v : v[0]) as Id<T>; }
/** Exact historical tuple type and insertion order remain public for the validator and documents. */
export const CONFIG_ENUMS = Object.fromEntries<readonly string[]>(Object.entries(DEFINITIONS).map(([key, defs]) => [key, defs.map(id)])) as {
  readonly [K in Key]: Values<typeof DEFINITIONS[K]>;
};

export function enumMenu<K extends Key>(key: K, labels?: Partial<Record<Id<typeof DEFINITIONS[K][number]>, string>>) {
  return DEFINITIONS[key].map(entry => {
    const value = id(entry) as Id<typeof DEFINITIONS[K][number]>;
    return { value, label: labels?.[value] ?? (typeof entry === 'string' ? entry : entry[1]) };
  });
}
