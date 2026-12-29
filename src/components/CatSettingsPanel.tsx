import type { ChatMessage, OverlayConfig } from '../types/chat';
import { makePreviewMessage } from './DemoMessages';
import { catInsetLimits } from '../utils/configuratorModel';
import type { usePreviewAssetUrls, PreviewAssetUrlKey } from '../hooks/usePreviewAssetUrls';
import { editorMenus } from './editorEnumMenus';
import { bindConfigFields } from './boundConfigFields';
import {
  BUBBLE_SKIN_OPTIONS,
  CHAT_FRAME_DECORATION_OPTIONS,
  MESSAGE_DECORATION_OPTIONS,
} from '../utils/chatSkinAssets';
import { Section, Field, InputText, InputColor, Toggle, AssetUrlInput, AssetFileInput, OffsetReset } from './ConfiguratorControls';
import { CatSides, ChatPosition, TextAlignment, type Page } from './StudioArt';
import { QuickSettingsPanel } from './QuickSettingsPanel';
import { EventLabelControls, RepeatBadgeControls, TimestampControls } from './MessageMetaControls';

const decorations = MESSAGE_DECORATION_OPTIONS.filter(option => option.value !== 'bunnyEars');

interface Props extends Pick<ReturnType<typeof usePreviewAssetUrls>, 'delayAssetUrl' | 'flushAssetUrl'> {
  page: Page;
  config: OverlayConfig;
  update: Parameters<typeof bindConfigFields>[1];
  patch: (values: Partial<OverlayConfig>) => void;
  onExample?: (message: ChatMessage) => void;
}

const roles = [
  ['broadcaster', 'Стример', 'Выделять стримера', 'Фон стримера', 'enableBroadcasterStyle', 'broadcasterHighlightColor', 'isBroadcaster'],
  ['moderator', 'Модератор', 'Подсветка модераторов', 'Фон модератора', 'highlightMods', 'modHighlightColor', 'isMod'],
  ['vip', 'VIP', 'Подсветка VIP', 'Фон VIP', 'highlightVips', 'vipHighlightColor', 'isVip'],
  ['subscriber', 'Подписчик', 'Подсветка подписчиков', 'Фон подписчика', 'highlightSubs', 'subHighlightColor', 'isSubscriber'],
] as const;

function RoleSettings({ page, config, patch, onExample, update }: Pick<Props, 'page' | 'config' | 'patch' | 'onExample' | 'update'>) {
  const { selectField } = bindConfigFields(config, update);
  const off = config.roleStyleIntensity === 'off';
  const noFill = config.bubbleBackgroundMode === 'none' || config.messageBgOpacity === 0;
  return <Section title="Подсветка ролей" defaultOpen={page === 'palette'}>
    {selectField('roleStyleIntensity', 'Интенсивность ролей', editorMenus.roleStyleIntensity)}
    <p className="studio-color-note">
      {off ? 'Подсветка выключена. Выбор цвета включит её.' : 'Выберите цвет, чтобы подсветить оба облачка роли.'}
      {noFill && ' Фон сообщения скрыт в разделе «Вид».'}
      {config.usernamePillOpacity === 0 && ' Фон ника скрыт в разделе «Вид».'}
    </p>
    {roles.map(([badge, name, label, title, flag, color, tag]) => {
      const mod = tag === 'isMod';
      const enabled = config[flag] || (mod && config.enableModStyles);
      const setRole = (active: boolean, value?: string) => patch({
        [flag]: active,
        ...(value && { [color]: value }),
        ...(mod && { enableModStyles: active }),
        ...(active && off && { roleStyleIntensity: 'medium' }),
      });
      return <div className="studio-role" key={badge}>
        {enabled || page === 'palette' ? <Field label={title}>
          <InputColor value={config[color]} onChange={value => setRole(true, value)} />
        </Field> : <span className="studio-label">{title}</span>}
        {onExample && <button type="button" className="role-example" aria-label={`Пример: ${name}`}
          title={`Показать роль «${name}» и приостановить демо`}
          onClick={() => onExample(makePreviewMessage('Привет, чат!', {
            username: badge, displayName: name, [tag]: true, badges: [{ type: badge, version: '1' }],
          }))}>Пример</button>}
        <Toggle label={label} value={enabled} onChange={setRole} />
      </div>;
    })}
  </Section>;
}

export function CatSettingsPanel({ page, config, update, patch, onExample, delayAssetUrl, flushAssetUrl }: Props) {
  const { rangeField, colorField, selectField, toggleField, mentionField } = bindConfigFields(config, update);
  const limits = catInsetLimits(config);
  const applyAssetUrl = (key: PreviewAssetUrlKey, value: string, deferPreview = false) => {
    if (!deferPreview) flushAssetUrl(key);
    else if (config[key] !== value) delayAssetUrl(key, config[key], value);
    update(key, value);
  };
  const assetInputs = (key: PreviewAssetUrlKey, urlLabel: string, fileLabel: string) => <>
    <Field label={urlLabel}>
      <AssetUrlInput value={config[key]} onChange={(value, defer) => applyAssetUrl(key, value, defer)}
        onCommit={() => flushAssetUrl(key)} placeholder="https://... или data:image/..." />
    </Field>
    <Field label={fileLabel}>
      <AssetFileInput assetUrl={config[key]} onLoad={value => applyAssetUrl(key, value)} />
    </Field>
  </>;
  const assetOffset = (kind: 'bubbleSkin' | 'messageDecoration' | 'chatFrameDecoration') => {
    const x = `${kind}OffsetX` as const, y = `${kind}OffsetY` as const;
    return <Field label="Смещение"><OffsetReset x={config[x]} y={config[y]}
      onReset={() => { update(x, 0); update(y, 0); }} /></Field>;
  };

  const roleSettings = <RoleSettings {...{ page, config, patch, onExample, update }} />;
  if (page === 'palette' || page === 'effects') return <>
    {page === 'palette' && roleSettings}
    <QuickSettingsPanel view={page} config={config} onUpdate={update} />
  </>;
  if (page === 'text') return <>
    <Section title="Текст и ник">
      {selectField('fontFamily', 'Шрифт', [
        { value: 'Comfortaa', label: 'Comfortaa' },
        { value: 'Inter', label: 'Inter' },
        { value: 'Roboto', label: 'Roboto' },
        { value: 'Open Sans', label: 'Open Sans' },
        { value: 'Nunito', label: 'Nunito' },
        { value: 'Poppins', label: 'Poppins' },
        { value: 'Georgia', label: 'Georgia' },
        { value: 'Exo 2', label: 'Exo 2' },
        { value: 'Orbitron', label: 'Orbitron' },
        { value: 'Press Start 2P', label: 'Press Start 2P' },
        { value: '"Courier New"', label: 'Courier New' },
      ])}
      {rangeField('fontSize', 'Размер текста', 10, 32, 1, 'px')}
      {selectField('fontWeight', 'Жирность', [
        { value: '300', label: 'Тонкий' },
        { value: '400', label: 'Обычный' },
        { value: '500', label: 'Средний' },
        { value: '600', label: 'Полужирный' },
        { value: '700', label: 'Жирный' },
        { value: '800', label: 'Очень жирный' },
      ])}
      {rangeField('lineHeight', 'Межстрочный интервал', 1, 2.5, 0.1)}
      {rangeField('letterSpacing', 'Межбуквенный интервал', 0, 5, 0.5, 'px')}
      <TextAlignment value={config.textAlign} onChange={value => update('textAlign', value)} />
      {rangeField('usernameFontSize', 'Размер имени', 0, 34, 1, 'px', '0 = как текст')}
      {selectField('usernameFontWeight', 'Жирность имени', [
        { value: '400', label: 'Обычный' },
        { value: '500', label: 'Средний' },
        { value: '600', label: 'Полужирный' },
        { value: '700', label: 'Жирный' },
        { value: '800', label: 'Очень жирный' },
        { value: '900', label: 'Сверхжирный' },
      ])}
      {selectField('usernameTextTransform', 'Регистр имени', editorMenus.usernameTextTransform)}
      {rangeField('usernameLetterSpacing', 'Трекинг имени', 0, 4, 0.1, 'px')}
      {rangeField('messageMaxLines', 'Макс. строк', 0, 8, 1, '', '0 = без лимита')}
      {selectField('bodyEmphasis', 'Акцент текста', editorMenus.bodyEmphasis)}
      {toggleField('underlineUsername', 'Подчёркивать имя')}
    </Section>
    <Section title="Цвет и тень">
      {colorField('textColor', 'Цвет текста')}
      {selectField('usernameColor', 'Цвет имён', editorMenus.usernameColor)}
      {config.usernameColor === 'custom' && (
        colorField('customUsernameColor', 'Свой цвет имён')
      )}
      {selectField('usernameColorCorrection', 'Коррекция имени', editorMenus.usernameColorCorrection)}
      {selectField('textShadow', 'Тень текста', editorMenus.textShadow)}
      {config.textShadow === 'glow' && colorField('glowColor', 'Цвет свечения')}
    </Section>
    <Section title="Читаемость" defaultOpen={false}>
      {selectField('readabilityMode', 'Режим читаемости', editorMenus.readabilityMode)}
      {toggleField('contrastGuard', 'Защита контраста')}
      {rangeField('minReadableFontSize', 'Мин. размер шрифта', 10, 24, 1, 'px')}
      {selectField('longWordMode', 'Длинные слова', editorMenus.longWordMode)}
    </Section>
  </>;
  if (page === 'chat') return <>
    <Section title="Поток сообщений">
      {selectField('direction', 'Направление', editorMenus.direction)}
      {rangeField('maxMessages', 'Макс. сообщений', 3, 50)}
      {rangeField('hideAfter', 'Скрывать через', 0, 120, 1, 'с', '0 = никогда')}
      {rangeField('messageGap', 'Расстояние', 0, 48, 1, 'px')}
      {rangeField('maxMessageWidth', 'Макс. ширина', 40, 100, 1, '%')}
      {toggleField('enableSpamCollapse', 'Сжатие спама эмоутов')}
      {config.enableSpamCollapse && <RepeatBadgeControls config={config} onUpdate={update} />}
      {toggleField('collapseSameUser', 'Объединять сообщения автора')}
      {toggleField('priorityMode', 'Приоритет событий/ролей')}
      {toggleField('showTimestamp', 'Показывать время')}
      {config.showTimestamp && <TimestampControls config={config} onUpdate={update} />}
    </Section>
    <Section title="Фильтры и упоминания">
      {toggleField('hideBots', 'Скрывать ботов')}
      {toggleField('hideCommands', 'Скрывать команды (!)')}
      {selectField('linkHandling', 'Ссылки', editorMenus.linkHandling)}
      {config.linkHandling === 'replace' && <Field label="Текст замены"><InputText value={config.linkReplacement} onChange={value => update('linkReplacement', value)} /></Field>}
      {toggleField('highlightMentions', 'Подсвечивать упоминания')}
      {config.highlightMentions && (
        <>
          {mentionField()}
          {colorField('mentionColor', 'Цвет упоминания')}
        </>
      )}
    </Section>
    <Section title="Эмоуты и бейджи" defaultOpen={false}>
      {toggleField('showEmotes', 'Показывать эмоуты')}
      {config.showEmotes && rangeField('emoteSize', 'Размер эмоутов', 16, 56, 1, 'px')}
      {rangeField('emoteOnlyScale', 'Увеличение одиночных эмоутов', 1, 3, 0.1)}
      {toggleField('showBadges', 'Показывать бейджи')}
      {selectField('badgeStyle', 'Стиль бейджей', editorMenus.badgeStyle)}
      {selectField('badgePosition', 'Позиция бейджей', editorMenus.badgePosition)}
      {config.showBadges && rangeField('badgeSize', 'Размер бейджей', 12, 28, 1, 'px')}
      {rangeField('badgeOpacity', 'Непрозрачность бейджей', 20, 100, 1, '%')}
    </Section>
    <Section title="События" defaultOpen={false}>
      {selectField('eventCardTemplate', 'Шаблон события', editorMenus.eventCardTemplate)}
      {selectField('eventLabelMode', 'Вид подписи события', editorMenus.eventLabelMode)}
      <EventLabelControls config={config} onUpdate={update} />
      {rangeField('eventDurationMultiplier', 'Множитель времени', 1, 4, 0.25)}
      {toggleField('heroEvents', 'Выделять важные события')}
      {toggleField('enableSubStyles', 'Выделять подписки')}
      {toggleField('enableBitsStyles', 'Карточки Bits')}
    </Section>
    {roleSettings}
  </>;
  if (page === 'layout') return <>
    <Section title="Размер холста">
      {rangeField('previewCanvasWidth', 'Ширина', 240, 2000, 20, 'px')}
      {rangeField('previewCanvasHeight', 'Высота', 160, 1200, 20, 'px')}
      <ChatPosition value={config.chatAnchor} onChange={value => update('chatAnchor', value)} />
      {rangeField('safeAreaX', 'Отступ по горизонтали', 0, limits.x, 1, 'px')}
      {rangeField('safeAreaY', 'Отступ по вертикали', 0, limits.y, 1, 'px')}
      {selectField('density', 'Плотность', editorMenus.density)}
    </Section>
    <Section title="Контейнер чата" defaultOpen={false}>
      {selectField('chatFrameStyle', 'Стиль рамки', editorMenus.chatFrameStyle)}
      {colorField('chatFrameBg', 'Фон контейнера')}
      {rangeField('chatFrameOpacity', 'Непрозрачность контейнера', 0, 100, 1, '%')}
      {rangeField('chatFramePadding', 'Внутренний отступ', 0, limits.padding, 1, 'px')}
      {rangeField('chatFrameRadius', 'Скругление', 0, 36, 1, 'px')}
      {colorField('chatFrameBorderColor', 'Цвет рамки контейнера')}
    </Section>
    <Section title="Украшение рамки" defaultOpen={false}>
      {selectField('chatFrameDecorationPreset', 'Рисунок', CHAT_FRAME_DECORATION_OPTIONS)}
      {config.chatFrameDecorationPreset === 'custom' && assetInputs('chatFrameDecorationCustomUrl', 'Ссылка на рамку', 'Файл рамки')}
      {config.chatFrameDecorationPreset !== 'none' && (
        <>
          {selectField('chatFrameDecorationPosition', 'Позиция', editorMenus.chatFrameDecorationPosition)}
          {assetOffset('chatFrameDecoration')}
          {rangeField('chatFrameDecorationSize', 'Размер', 60, 260, 1, 'px')}
          {rangeField('chatFrameDecorationOpacity', 'Непрозрачность', 0, 100, 1, '%')}
        </>
      )}
    </Section>
  </>;
  return <>
    <Section title="Оформление чата">
      {selectField('catTheme', 'Персонажи и облачка', editorMenus.catTheme)}
    </Section>
    <Section title="Положение котиков">
      <CatSides value={config.catSide} onChange={side => update('catSide', side)} />
      {rangeField('catSize', 'Размер котика', 32, 128, 1, 'px')}
      {rangeField('catOpacity', 'Непрозрачность котика', 0, 100, 1, '%')}
      {toggleField('enableMessageTilt', 'Наклон облачков')}
    </Section>
    <Section title="Движение котиков">
      {toggleField('catFloat', 'Покачивание и моргание')}
      {config.catFloat && config.reducedMotion && (
        <p className="text-[11px] text-amber-200">Для анимации выключите «Уменьшить движение» в разделе «Эффекты».</p>
      )}
      {config.catFloat && <>
        {toggleField('catBlink', 'Моргание')}
        {config.catBlink && <>
          {rangeField('catBlinkInterval', 'Интервал моргания', 1, 30, 0.5, ' с')}
          {rangeField('catBlinkDuration', 'Длительность моргания', 100, 400, 10, ' мс')}
        </>}
        {toggleField('catGaze', 'Движение взгляда')}
        {rangeField('catHeadAmplitude', 'Размах покачивания головы', 0, 200, 5, '%', '0 = без движения')}
        {config.catHeadAmplitude > 0 && rangeField('catHeadSpeed', 'Скорость покачивания головы', 25, 300, 5, '%')}
        {rangeField('catBubbleAmplitude', 'Размах покачивания облачков', 0, 200, 5, '%', '0 = без движения')}
        {config.catBubbleAmplitude > 0 && rangeField('catBubbleSpeed', 'Скорость покачивания облачков', 25, 300, 5, '%')}
      </>}
    </Section>
    <Section title="Облачка">
      {rangeField('usernamePillOpacity', 'Непрозрачность облачка ника', 0, 100, 1, '%')}
      {rangeField('messageBgOpacity', 'Непрозрачность облачка сообщения', 0, 100, 1, '%')}
      <div className="studio-pair">
        {colorField('usernamePillBg', 'Фон ника')}
        {colorField('messageBg', 'Фон сообщения')}
      </div>
    </Section>
    <Section title="Форма и заливка" defaultOpen={false}>
      {selectField('bubbleBackgroundMode', 'Тип фона', editorMenus.bubbleBackgroundMode)}
      {config.bubbleBackgroundMode === 'gradient' && <>
          {colorField('messageGradientStart', 'Градиент: начало')}
          {colorField('messageGradientEnd', 'Градиент: конец')}
          {rangeField('messageGradientAngle', 'Угол градиента', 0, 360, 1, '°')}
      </>}
      {rangeField('backdropBlur', 'Размытие', 0, 20, 1, 'px')}
      {rangeField('messageBorderRadius', 'Скругление', 0, 30, 1, 'px')}
      {rangeField('messagePadding', 'Отступы', 4, 24, 1, 'px')}
    </Section>
    <Section title="Рамки" defaultOpen={false}>
      {toggleField('messageBorderLeft', 'Акцент-рамка слева')}
      {selectField('accentVariant', 'Тип акцента', editorMenus.accentVariant)}
      {selectField('accentColorSource', 'Источник акцента', editorMenus.accentColorSource)}
      {toggleField('cornerAccent', 'Уголок-акцент')}
      {rangeField('messageBorderWidth', 'Толщина рамки', 0, 6, 1, 'px')}
      {(config.messageBorderLeft || config.messageBorderWidth > 0) && (
        colorField('messageBorderColor', 'Цвет рамки')
      )}
    </Section>
    <Section title="Подложка сообщения" defaultOpen={false}>
      {selectField('bubbleSkinPreset', 'Рисунок подложки', BUBBLE_SKIN_OPTIONS)}
      {config.bubbleSkinPreset === 'custom' && assetInputs('bubbleSkinCustomUrl', 'Ссылка на подложку', 'Файл подложки')}
      {config.bubbleSkinPreset !== 'none' && (
        <>
          {rangeField('bubbleSkinOpacity', 'Непрозрачность', 0, 100, 1, '%')}
          {rangeField('bubbleSkinOutset', 'Выступ', 0, 24, 1, 'px')}
          {assetOffset('bubbleSkin')}
        </>
      )}
    </Section>
    <Section title="Украшение сообщения" defaultOpen={false}>
      {selectField('messageDecorationPreset', 'Рисунок', decorations)}
      {config.messageDecorationPreset === 'custom' && assetInputs('messageDecorationCustomUrl', 'Ссылка на украшение', 'Файл украшения')}
      {config.messageDecorationPreset !== 'none' && (
        <>
          {selectField('messageDecorationPosition', 'Позиция', editorMenus.messageDecorationPosition)}
          {assetOffset('messageDecoration')}
          {rangeField('messageDecorationSize', 'Размер', 24, 120, 1, 'px')}
          {rangeField('messageDecorationOpacity', 'Непрозрачность', 0, 100, 1, '%')}
        </>
      )}
    </Section>
  </>;
}
