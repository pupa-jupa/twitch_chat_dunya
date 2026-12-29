import { enumMenu } from '../types/configEnums';

export const positions = {
  'top-left': 'Слева сверху', 'top-right': 'Справа сверху', 'center-left': 'Слева по центру',
  'center-right': 'Справа по центру', 'bottom-left': 'Слева снизу', 'bottom-right': 'Справа снизу',
};

export const editorMenus = {
  catTheme: enumMenu('catTheme'),
  messageShadow: enumMenu('messageShadow'),
  messagePattern: enumMenu('messagePattern', { scanlines: 'Полосы' }),
  usernameColor: enumMenu('usernameColor'),
  textShadow: enumMenu('textShadow'),
  motionPreset: enumMenu('motionPreset', { soft: 'Плавное', snap: 'Быстрое', arcade: 'Пружинистое' }),
  revealSequence: enumMenu('revealSequence'),
  particleMode: enumMenu('particleMode', { off: 'Нет' }),
  linkHandling: enumMenu('linkHandling'),
  animationOut: enumMenu('animationOut'),
  bubbleBackgroundMode: enumMenu('bubbleBackgroundMode'),
  textAlign: enumMenu('textAlign', { left: 'Слева', center: 'По центру', right: 'Справа' }),
  usernameTextTransform: enumMenu('usernameTextTransform', { uppercase: 'ПРОПИСНЫЕ', lowercase: 'строчные', capitalize: 'С Заглавной' }),
  bodyEmphasis: enumMenu('bodyEmphasis', { none: 'Без акцента' }),
  usernameColorCorrection: enumMenu('usernameColorCorrection'),
  accentVariant: enumMenu('accentVariant', { solid: 'Сплошной', gradient: 'Градиент', animated: 'С анимацией', corner: 'Уголок', underline: 'Подчёркивание' }),
  accentColorSource: enumMenu('accentColorSource'),
  roleStyleIntensity: enumMenu('roleStyleIntensity', { off: 'Нет', low: 'Низкая', medium: 'Средняя', high: 'Высокая' }),
  messageDecorationPosition: enumMenu('messageDecorationPosition', { ...positions, left: 'Слева', right: 'Справа' }),
  chatFrameDecorationPosition: enumMenu('chatFrameDecorationPosition', positions),
  eventCardTemplate: enumMenu('eventCardTemplate', { compact: 'Компактный', banner: 'Баннер', hero: 'Крупный акцент' }),
  eventLabelMode: enumMenu('eventLabelMode', { iconText: 'Значок и текст', text: 'Только текст', icon: 'Только значок' }),
  animationIn: enumMenu('animationIn', { fadeIn: 'Проявление', slideLeft: 'Слева', slideRight: 'Справа', slideUp: 'По направлению потока', popIn: 'Увеличение', bounceIn: 'Пружина' }),
  badgeStyle: enumMenu('badgeStyle', { native: 'Обычные', mono: 'Одноцветные', hidden: 'Скрытые', grouped: 'Группой' }),
  badgePosition: enumMenu('badgePosition'),
  density: enumMenu('density', { compact: 'Компактная', normal: 'Обычная', relaxed: 'Свободная' }),
  direction: enumMenu('direction'),
  chatFrameStyle: enumMenu('chatFrameStyle', { none: 'Без рамки', subtle: 'Тонкая', glass: 'Стекло', solid: 'Заливка' }),
  readabilityMode: enumMenu('readabilityMode', { off: 'Нет', safe: 'Для OBS', highContrast: 'Высокий контраст' }),
  longWordMode: enumMenu('longWordMode', { wrap: 'Переносить', break: 'Разбивать', truncate: 'Обрезать' }),
};
