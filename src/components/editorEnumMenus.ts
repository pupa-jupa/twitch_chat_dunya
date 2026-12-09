import { enumMenu } from '../types/configEnums';

/** Created once for the editor; the standalone overlay only consumes legal config values. */
const used = [
  'messageShadow', 'messagePattern', 'usernameColor', 'textShadow', 'motionPreset', 'revealSequence',
  'particleMode', 'linkHandling', 'animationOut', 'bubbleBackgroundMode', 'textAlign',
  'usernameTextTransform', 'bodyEmphasis', 'usernameColorCorrection', 'accentVariant',
  'accentColorSource', 'roleStyleIntensity', 'messageDecorationPosition', 'chatFrameDecorationPosition',
  'eventCardTemplate', 'eventLabelMode', 'animationIn', 'badgeStyle', 'badgePosition', 'density',
  'layoutStyle', 'direction', 'chatAnchor', 'chatFrameStyle', 'readabilityMode', 'longWordMode',
  'kikuSceneMode', 'sceneProfile',
] as const;
type Visible = typeof used[number];
export const editorMenus = {
  ...Object.fromEntries(used.map(key => [key, enumMenu(key)])) as { [K in Visible]: ReturnType<typeof enumMenu<K>> },
  standardAnimationOut: enumMenu('animationOut', { 'fadeOut': 'Fade', 'slideOutLeft': 'Left', 'slideOutRight': 'Right', 'shrinkOut': 'Shrink' }),
  kikuTextAlign: enumMenu('textAlign', { 'left': 'Слева', 'center': 'По центру', 'right': 'Справа' }),
  kikuBodyEmphasis: enumMenu('bodyEmphasis', { 'none': 'Без акцента' }),
  kikuEventLabelMode: enumMenu('eventLabelMode', { 'iconText': 'Значок и текст', 'text': 'Только текст', 'icon': 'Только значок' }),
  kikuAnimationIn: enumMenu('animationIn', { 'fadeIn': 'Проявление', 'slideLeft': 'Слева', 'slideRight': 'Справа', 'slideUp': 'По направлению потока', 'popIn': 'Увеличение', 'bounceIn': 'Пружина' }),
};
