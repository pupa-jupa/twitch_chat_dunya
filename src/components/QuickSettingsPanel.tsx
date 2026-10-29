import type { OverlayConfig } from '../types/chat';
import { Field, InputColor, InputRange, RowToggle, Section, Select } from './ConfiguratorControls';

export type QuickSettingsView = 'palette' | 'effects';
interface Props {
  view: QuickSettingsView;
  config: OverlayConfig;
  onUpdate: (key: keyof OverlayConfig, value: OverlayConfig[keyof OverlayConfig]) => void;
}
type ColorKey = 'textColor' | 'customUsernameColor' | 'usernameGradientEnd' | 'usernamePillBg'
  | 'messageBg' | 'messageGradientStart' | 'messageGradientEnd' | 'messageBorderColor'
  | 'glowColor' | 'messageTextStrokeColor' | 'chatFrameBg' | 'chatFrameBorderColor'
  | 'subHighlightColor' | 'modHighlightColor' | 'vipHighlightColor' | 'mentionColor'
  | 'timestampColor' | 'repeatBadgeColor' | 'repeatBadgeBg' | 'eventLabelColor' | 'eventLabelBg'
  | 'eventLabelBorderColor' | 'eventLabelTextStrokeColor' | 'eventLabelGlowColor';
interface ColorEntry { key: ColorKey; label: string; normalOnly?: boolean }
const COLOR_GROUPS: Array<{ title: string; fields: ColorEntry[] }> = [
  { title: 'Текст и имя', fields: [
    { key: 'textColor', label: 'Цвет текста' }, { key: 'customUsernameColor', label: 'Цвет имени' },
    { key: 'usernameGradientEnd', label: 'Второй цвет имени' }, { key: 'usernamePillBg', label: 'Подложка имени', normalOnly: true },
    { key: 'messageTextStrokeColor', label: 'Цвет обводки' }, { key: 'glowColor', label: 'Цвет свечения', normalOnly: true },
    { key: 'mentionColor', label: 'Цвет упоминания' },
  ] },
  { title: 'Карточка и контейнер', fields: [
    { key: 'messageBg', label: 'Фон сообщения', normalOnly: true },
    { key: 'messageGradientStart', label: 'Первый цвет фона', normalOnly: true },
    { key: 'messageGradientEnd', label: 'Второй цвет фона', normalOnly: true },
    { key: 'messageBorderColor', label: 'Цвет рамки сообщения', normalOnly: true },
    { key: 'chatFrameBg', label: 'Фон контейнера', normalOnly: true },
    { key: 'chatFrameBorderColor', label: 'Цвет рамки контейнера', normalOnly: true },
  ] },
  { title: 'Подсветка ролей', fields: [
    { key: 'subHighlightColor', label: 'Фон подписчика', normalOnly: true },
    { key: 'modHighlightColor', label: 'Фон модератора', normalOnly: true },
    { key: 'vipHighlightColor', label: 'Фон VIP', normalOnly: true },
  ] },
  { title: 'Подписи событий', fields: [
    { key: 'eventLabelColor', label: 'Цвет подписи события' }, { key: 'eventLabelBg', label: 'Подложка события' },
    { key: 'eventLabelBorderColor', label: 'Цвет рамки подписи' },
    { key: 'eventLabelTextStrokeColor', label: 'Цвет обводки подписи' },
    { key: 'eventLabelGlowColor', label: 'Цвет свечения подписи' },
  ] },
  { title: 'Время и повторы', fields: [
    { key: 'timestampColor', label: 'Цвет времени' }, { key: 'repeatBadgeColor', label: 'Цвет счётчика повторов' },
    { key: 'repeatBadgeBg', label: 'Подложка счётчика' },
  ] },
];
type NumberKey = { [K in keyof OverlayConfig]: OverlayConfig[K] extends number ? K : never }[keyof OverlayConfig];

/** Alternate views of the same configuration; the original category controls stay available. */
export function QuickSettingsPanel({ view, config, onUpdate }: Props) {
  const isKiku = config.theme === 'kiku';
  const number = (key: NumberKey, label: string, min: number, max: number, step = 1, unit = '') => (
    <Field label={label}><InputRange value={config[key]} onChange={value => onUpdate(key, value)} min={min} max={max} step={step} unit={unit} /></Field>
  );
  return <div data-quick-settings={view}>
    <p className="px-4 py-3 text-[11px] leading-relaxed text-white/55">
      {view === 'palette' ? 'Все доступные цвета в одном месте. Эти же настройки остаются в исходных разделах. Цвета выключенных эффектов сохраняются до их включения.'
        : 'Блик, свечение, обводки и анимации в одном месте. Изменения сразу видны в превью и исходных разделах.'}
      {isKiku && view === 'palette' && ' Цвета исходного рисунка Kiku сохраняются; здесь меняются текст, имя и подписи.'}
    </p>
    {view === 'palette' ? COLOR_GROUPS.map(group => {
      const fields = group.fields.filter(field => !isKiku || !field.normalOnly);
      return fields.length > 0 && <Section key={group.title} title={group.title}>
        {group.title === 'Текст и имя' && !isKiku && <Field label="Источник цвета имени"><Select value={config.usernameColor}
          onChange={value => onUpdate('usernameColor', value)} options={[{ value: 'twitch', label: 'Цвет Twitch' }, { value: 'custom', label: 'Свой цвет' }]} /></Field>}
        {fields.map(field => <Field key={field.key} label={field.label}>
          <InputColor value={config[field.key]} onChange={value => onUpdate(field.key, value)} />
        </Field>)}
      </Section>;
    }) : <>
      <Section title="Текст и имя">
        {!isKiku && <Field label="Тень текста"><Select value={config.textShadow} onChange={value => onUpdate('textShadow', value)} options={[
          { value: 'none', label: 'Нет' }, { value: 'dark', label: 'Тёмная' }, { value: 'glow', label: 'Свечение' },
        ]} /></Field>}
        {number('textGlowIntensity', 'Сила свечения', 0, isKiku ? 3 : 4, 0.1)}
        {number('messageTextStrokeWidth', 'Обводка текста', 0, isKiku ? 2 : 3, 0.1, 'px')}
        <RowToggle label="Градиент имени" value={config.nicknameGradient} onChange={value => onUpdate('nicknameGradient', value)} />
      </Section>
      <Section title="Карточки">
        <RowToggle label="Блик на карточках" value={config.enableShimmer} onChange={value => onUpdate('enableShimmer', value)} />
        {isKiku ? <p className="text-[11px] leading-relaxed text-white/45">Блик проходит по рисунку сообщения, плашке имени и значку. Прозрачные промежутки остаются прозрачными.</p> : <>
          <RowToggle label="Радужная рамка" value={config.enableRainbowBorder} onChange={value => onUpdate('enableRainbowBorder', value)} />
          <RowToggle label="Частицы при появлении" value={config.enableParticles} onChange={value => onUpdate('enableParticles', value)} />
          <Field label="Тень пузыря"><Select value={config.messageShadow} onChange={value => onUpdate('messageShadow', value)} options={[
            { value: 'none', label: 'Нет' }, { value: 'soft', label: 'Мягкая' }, { value: 'deep', label: 'Глубокая' },
            { value: 'glow', label: 'Свечение' }, { value: 'whiteGlow', label: 'Белое свечение' },
          ]} /></Field>
          <RowToggle label="Наклон сообщений" value={config.enableMessageTilt} onChange={value => onUpdate('enableMessageTilt', value)} />
          <RowToggle label="Зернистая текстура" value={config.messageBackgroundNoise} onChange={value => onUpdate('messageBackgroundNoise', value)} />
          <Field label="Паттерн"><Select value={config.messagePattern} onChange={value => onUpdate('messagePattern', value)} options={[
            { value: 'none', label: 'Нет' }, { value: 'dots', label: 'Точки' }, { value: 'scanlines', label: 'Scanlines' }, { value: 'diagonal', label: 'Диагональ' },
          ]} /></Field>
          <RowToggle label="Анимировать градиент" value={config.animatedGradient} onChange={value => onUpdate('animatedGradient', value)} />
          {config.animatedGradient && number('messageGradientSpeed', 'Длительность цикла', 4, 40, 1, 'с')}
        </>}
      </Section>
      <Section title="Эффекты подписей событий">
        {number('eventLabelTextStrokeWidth', 'Обводка подписи', 0, 2, 0.1, 'px')}
        {number('eventLabelGlowIntensity', 'Свечение подписи', 0, 3, 0.1)}
      </Section>
      <Section title="Движение">
        {!isKiku && <>
          <Field label="Motion preset"><Select value={config.motionPreset} onChange={value => onUpdate('motionPreset', value)} options={[
            { value: 'soft', label: 'Soft' }, { value: 'snap', label: 'Snap' }, { value: 'arcade', label: 'Arcade' },
          ]} /></Field>
          <Field label="Reveal sequence"><Select value={config.revealSequence} onChange={value => onUpdate('revealSequence', value)} options={[
            { value: 'whole', label: 'Целиком' }, { value: 'staggered', label: 'По частям' },
          ]} /></Field>
        </>}
        <Field label="Появление"><Select value={config.animationIn} onChange={value => onUpdate('animationIn', value)} options={[
          { value: 'none', label: 'Нет' }, { value: 'fadeIn', label: 'Проявление' }, { value: 'slideLeft', label: 'Слева' },
          { value: 'slideRight', label: 'Справа' }, { value: 'slideUp', label: isKiku ? 'По направлению потока' : 'Снизу' }, { value: 'popIn', label: 'Увеличение' }, { value: 'bounceIn', label: 'Пружина' },
        ]} /></Field>
        <Field label="Исчезновение"><Select value={config.animationOut} onChange={value => onUpdate('animationOut', value)} options={[
          { value: 'none', label: 'Нет' }, { value: 'fadeOut', label: 'Затухание' }, { value: 'slideOutLeft', label: 'Влево' },
          { value: 'slideOutRight', label: 'Вправо' }, { value: 'shrinkOut', label: 'Сжатие' },
        ]} /></Field>
        {number('animationSpeed', 'Длительность анимации', 100, 1000, 20, 'мс')}
        {!isKiku && <Field label="Частицы"><Select value={config.particleMode} onChange={value => onUpdate('particleMode', value)} options={[
          { value: 'off', label: 'Off' }, { value: 'roles', label: 'Роли' }, { value: 'events', label: 'События' }, { value: 'all', label: 'Все' },
        ]} /></Field>}
        <RowToggle label="Уменьшить движение" value={config.reducedMotion} onChange={value => onUpdate('reducedMotion', value)} />
      </Section>
    </>}
  </div>;
}
