import { commonSelectChoices } from './commonSelectChoices';
import { bindConfigFields } from './boundConfigFields';
import type { ColorKey } from '../utils/normalizeOverlayConfig';
import type { OverlayConfig } from '../types/chat';
import { Field, InputColor, Section } from './ConfiguratorControls';

export type QuickSettingsView = 'palette' | 'effects';
interface Props {
  view: QuickSettingsView;
  config: OverlayConfig;
  onUpdate: (key: keyof OverlayConfig, value: OverlayConfig[keyof OverlayConfig]) => void;
}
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

/** Alternate views of the same configuration; the original category controls stay available. */
export function QuickSettingsPanel({ view, config, onUpdate }: Props) {
  const isKiku = config.theme === 'kiku';
  const { rangeField: number, selectField, toggleField } = bindConfigFields(config, onUpdate);
  return <div data-quick-settings={view}>
    <p className="px-4 py-3 text-[11px] leading-relaxed text-white/55">
      {view === 'palette' ? 'Все доступные цвета в одном месте. Эти же настройки остаются в исходных разделах. Цвета выключенных эффектов сохраняются до их включения.'
        : 'Блик, свечение, обводки и анимации в одном месте. Изменения сразу видны в превью и исходных разделах.'}
      {isKiku && view === 'palette' && ' Цвета исходного рисунка Kiku сохраняются; здесь меняются текст, имя и подписи.'}
    </p>
    {view === 'palette' ? COLOR_GROUPS.map(group => {
      const fields = group.fields.filter(field => !isKiku || !field.normalOnly);
      return fields.length > 0 && <Section key={group.title} title={group.title}>
        {group.title === 'Текст и имя' && !isKiku && selectField('usernameColor', 'Источник цвета имени', commonSelectChoices.usernameColor)}
        {fields.map(field => <Field key={field.key} label={field.label}>
          <InputColor value={config[field.key]} onChange={value => onUpdate(field.key, value)} />
        </Field>)}
      </Section>;
    }) : <>
      <Section title="Текст и имя">
        {!isKiku && selectField('textShadow', 'Тень текста', commonSelectChoices.textShadow)}
        {number('textGlowIntensity', 'Сила свечения', 0, isKiku ? 3 : 4, 0.1)}
        {number('messageTextStrokeWidth', 'Обводка текста', 0, isKiku ? 2 : 3, 0.1, 'px')}
        {toggleField('nicknameGradient', 'Градиент имени')}
      </Section>
      <Section title="Карточки">
        {toggleField('enableShimmer', 'Блик на карточках')}
        {isKiku ? <p className="text-[11px] leading-relaxed text-white/45">Блик проходит по рисунку сообщения, плашке имени и значку. Прозрачные промежутки остаются прозрачными.</p> : <>
          {toggleField('enableRainbowBorder', 'Радужная рамка')}
          {toggleField('enableParticles', 'Частицы при появлении')}
          {selectField('messageShadow', 'Тень пузыря', commonSelectChoices.messageShadow)}
          {toggleField('enableMessageTilt', 'Наклон сообщений')}
          {toggleField('messageBackgroundNoise', 'Зернистая текстура')}
          {selectField('messagePattern', 'Паттерн', commonSelectChoices.messagePattern)}
          {toggleField('animatedGradient', 'Анимировать градиент')}
          {config.animatedGradient && number('messageGradientSpeed', 'Длительность цикла', 4, 40, 1, 'с')}
        </>}
      </Section>
      <Section title="Эффекты подписей событий">
        {number('eventLabelTextStrokeWidth', 'Обводка подписи', 0, 2, 0.1, 'px')}
        {number('eventLabelGlowIntensity', 'Свечение подписи', 0, 3, 0.1)}
      </Section>
      <Section title="Движение">
        {!isKiku && <>
          {selectField('motionPreset', 'Motion preset', commonSelectChoices.motionPreset)}
          {selectField('revealSequence', 'Reveal sequence', commonSelectChoices.revealSequence)}
        </>}
        {selectField('animationIn', 'Появление', [
          { value: 'none', label: 'Нет' }, { value: 'fadeIn', label: 'Проявление' }, { value: 'slideLeft', label: 'Слева' },
          { value: 'slideRight', label: 'Справа' }, { value: 'slideUp', label: isKiku ? 'По направлению потока' : 'Снизу' }, { value: 'popIn', label: 'Увеличение' }, { value: 'bounceIn', label: 'Пружина' },
        ])}
        {selectField('animationOut', 'Исчезновение', commonSelectChoices.animationOut)}
        {number('animationSpeed', 'Длительность анимации', 100, 1000, 20, 'мс')}
        {!isKiku && selectField('particleMode', 'Частицы', commonSelectChoices.particleMode)}
        {toggleField('reducedMotion', 'Уменьшить движение')}
      </Section>
    </>}
  </div>;
}
