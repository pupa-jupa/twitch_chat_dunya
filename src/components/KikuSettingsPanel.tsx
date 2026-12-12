import { editorMenus } from './editorEnumMenus';
import { bindConfigFields } from './boundConfigFields';
import { useState } from 'react';
import type { OverlayConfig } from '../types/chat';
import { activeKikuTextPreset, KIKU_TEXT_PRESETS } from '../utils/kikuPreset';
import {
  KIKU_EDIT_TARGETS, boundKikuOffset, getKikuResetPatch, getKikuTargetAvailability, type KikuEditTarget,
} from '../utils/kikuComposition';
import { ButtonGrid, Field, InputText, RowToggle, Section } from './ConfiguratorControls';
import { KikuLayerPanel } from './KikuLayerPanel';
import { EventLabelControls, RepeatBadgeControls, TimestampControls } from './MessageMetaControls';
import { QuickSettingsPanel, type QuickSettingsView } from './QuickSettingsPanel';

interface Props {
  config: OverlayConfig;
  onUpdate: (key: keyof OverlayConfig, value: OverlayConfig[keyof OverlayConfig]) => void;
  onSceneModeChange: (mode: OverlayConfig['kikuSceneMode']) => void;
  onPatch?: (patch: Partial<OverlayConfig>) => void;
  editing?: boolean;
  onEditingChange?: (enabled: boolean) => void;
  selectedTarget?: KikuEditTarget;
  onSelectTarget?: (target: KikuEditTarget) => void;
  onExit?: () => void;
  onCopyUrl?: () => void;
  onOpen?: () => void;
  onExportJson?: () => void;
  onImportJson?: () => void;
}

function Coordinate({ label, axis, value, limit, onChange }: {
  label: string; axis: 'X' | 'Y'; value: number; limit: number; onChange: (value: number) => void;
}) {
  const [clearedAt, setClearedAt] = useState<number | null>(null);
  return (
    <label className="kiku-coordinate">
      <span>{axis}</span>
      <input type="number" aria-label={`${label}: ${axis}`} min={-limit} max={limit} step={1}
        value={clearedAt === value ? '' : value} onChange={event => {
          const next = event.target.valueAsNumber;
          if (!Number.isFinite(next)) return setClearedAt(value);
          setClearedAt(null);
          onChange(boundKikuOffset(next, limit));
        }} onBlur={() => setClearedAt(null)} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
      <span>px</span>
    </label>
  );
}

export function KikuSettingsPanel({
  config, onUpdate, onSceneModeChange, onPatch, editing = false, onEditingChange,
  selectedTarget = 'chat', onSelectTarget, onExit, onCopyUrl, onOpen, onExportJson, onImportJson,
}: Props) {
  const [quickView, setQuickView] = useState<QuickSettingsView | null>(null);
  const { rangeField, colorField, selectField, toggleField, loginField } = bindConfigFields(config, onUpdate);
  const patch = (values: Partial<OverlayConfig>) => {
    if (onPatch) onPatch(values);
    else for (const [key, value] of Object.entries(values)) onUpdate(key as keyof OverlayConfig, value);
  };
  const targets = KIKU_EDIT_TARGETS.filter(target => getKikuTargetAvailability(target.id, config.kikuSceneMode));
  const currentTarget = targets.find(target => target.id === selectedTarget) ?? targets[0];
  const modeHasAnchor = config.kikuSceneMode !== 'room';

  return (
    <div className="kiku-settings-panel" aria-label="Настройки Kiku">
      <div className="kiku-workspace-intro">
        <div><h2>Настройки Kiku</h2><p>Соберите сцену, настройте сообщения и проверьте результат в превью.</p></div>
        {onExit && <button type="button" className="kiku-text-action" onClick={onExit}>Другие темы</button>}
      </div>
      <div className="kiku-navigation">
      <div className="kiku-quick-nav" aria-label="Быстрый доступ к настройкам Kiku">
        <button type="button" aria-pressed={quickView === 'palette'} onClick={() => setQuickView('palette')}>Все цвета</button>
        <button type="button" aria-pressed={quickView === 'effects'} onClick={() => setQuickView('effects')}>Эффекты и движение</button>
        {quickView && <button type="button" onClick={() => setQuickView(null)}>Все настройки Kiku</button>}
      </div>
      {!quickView && <nav className="kiku-section-nav" aria-label="Разделы настроек Kiku">
        {[
          ['scene', 'Сцена'], ['composition', 'Композиция'], ['layers', 'Слои'], ['text', 'Текст'],
          ['flow', 'Сообщения'], ['effects', 'Эффекты'], ['events', 'События'], ['export', 'OBS'],
        ].map(([id, label]) => <button key={id} type="button" onClick={() => document.getElementById(`kiku-section-${id}`)?.scrollIntoView({ block: 'start' })}>{label}</button>)}
      </nav>}
      </div>
      {quickView ? <QuickSettingsPanel key={quickView} view={quickView} config={config} onUpdate={onUpdate} /> : <>

      <Section title="Канал и сцена" id="kiku-section-scene">
        {loginField('channel')}
        <Field label="Режим сцены">
          <ButtonGrid value={config.kikuSceneMode} onChange={onSceneModeChange} options={editorMenus.kikuSceneMode} />
        </Field>
        <p className="kiku-canvas-readout">Холст OBS <strong>{config.previewCanvasWidth} × {config.previewCanvasHeight}</strong></p>
        {config.kikuSceneMode === 'transparent' && rangeField('kikuFrameOpacity', 'Прозрачность рамки', 20, 100, 1, '%')}
        {rangeField('kikuDecorationOpacity', 'Прозрачность оформления карточек', 20, 100, 1, '%', 'текст отдельно')}
      </Section>

      <Section title="Композиция" id="kiku-section-composition">
        <RowToggle label="Редактировать композицию" value={editing} onChange={value => onEditingChange?.(value)} />
        <p className="kiku-control-hint">Выберите элемент, затем перетащите его за контур в превью или задайте координаты. Стрелки двигают выделенный элемент, Shift ускоряет шаг.</p>
        <Field label="Элемент">
          <ButtonGrid value={currentTarget.id} onChange={target => onSelectTarget?.(target)} options={targets.map(target => ({ value: target.id, label: target.label }))} />
        </Field>
        <div className="kiku-coordinate-row" key={currentTarget.id}>
          <Coordinate label={currentTarget.label} axis="X" value={config[currentTarget.xKey]} limit={currentTarget.limit}
            onChange={x => onUpdate(currentTarget.xKey, x)} />
          <Coordinate label={currentTarget.label} axis="Y" value={config[currentTarget.yKey]} limit={currentTarget.limit}
            onChange={y => onUpdate(currentTarget.yKey, y)} />
        </div>
        <div className="kiku-actions-row">
          <button type="button" onClick={() => patch(getKikuResetPatch(currentTarget.id))}>Сбросить элемент</button>
          <button type="button" onClick={() => patch(Object.assign({}, ...KIKU_EDIT_TARGETS.map(target => getKikuResetPatch(target.id))))}>Сбросить композицию</button>
        </div>
        <p className="kiku-control-hint">Плашки имени и сообщения, значок, лапка и цветочек меняются во всех карточках. Цветочек следует за плашкой сообщения; его собственные X/Y задают дополнительное смещение. Во время перетаскивания остальные контуры скрываются. {config.kikuSceneMode === 'room' ? 'Рамка комнаты встроена в фон; область чата можно двигать отдельно.' : 'Рисунок и пропорции исходных элементов сохраняются.'}</p>
        {modeHasAnchor && <>
          {selectField('chatAnchor', 'Якорь чата', [
            { value: 'top-left', label: 'Слева сверху' }, { value: 'top-right', label: 'Справа сверху' },
            { value: 'bottom-left', label: 'Слева снизу' }, { value: 'bottom-right', label: 'Справа снизу' },
            { value: 'center-left', label: 'Слева по центру' }, { value: 'center-right', label: 'Справа по центру' },
          ])}
          {rangeField('safeAreaX', 'Отступ по горизонтали', 0, 80, 1, 'px')}
          {rangeField('safeAreaY', 'Отступ по вертикали', 0, 80, 1, 'px')}
        </>}
      </Section>

      <Section title="Порядок слоёв" id="kiku-section-layers">
        <KikuLayerPanel scope="card" config={config} onUpdate={onUpdate} selectedTarget={currentTarget.id}
          editing={editing} onSelectTarget={onSelectTarget} onEditingChange={onEditingChange} />
        {config.kikuSceneMode === 'transparent' && <KikuLayerPanel scope="scene" config={config} onUpdate={onUpdate}
          selectedTarget={currentTarget.id} editing={editing} onSelectTarget={onSelectTarget} onEditingChange={onEditingChange} />}
      </Section>

      <Section title="Текст и имя" id="kiku-section-text">
        <Field label="Оформление текста">
          <ButtonGrid value={activeKikuTextPreset(config)} onChange={id => patch(KIKU_TEXT_PRESETS[id])} options={[
            { value: 'readable', label: 'Тёмный текст' }, { value: 'original', label: 'Оригинал' },
          ]} />
        </Field>
        <p className="kiku-control-hint">По умолчанию текст тёмный. В оригинале буквы белые, со свечением и узкой плашкой имени.</p>
        {rangeField('fontSize', 'Размер текста', 10, 18, 0.5, 'px')}
        {rangeField('usernameFontSize', 'Размер имени', 6, 18, 0.25, 'px')}
        {rangeField('kikuNameplateWidth', 'Ширина плашки имени', 60, 180, 1, 'px')}
        <div className="kiku-paired-fields">
          {colorField('textColor', 'Цвет текста')}
          {colorField('customUsernameColor', 'Цвет имени')}
        </div>
        {selectField('textAlign', 'Выравнивание текста', editorMenus.kikuTextAlign)}
        {selectField('bodyEmphasis', 'Акцент в тексте', editorMenus.kikuBodyEmphasis)}
      </Section>

      <Section title="Эмоуты">
        {toggleField('showEmotes', 'Показывать эмоуты')}
        {rangeField('emoteSize', 'Размер эмоутов', 14, 24, 1, 'px')}
        {rangeField('emoteOnlyScale', 'Множитель emote-only', 1, 42 / config.emoteSize, 0.05, '', 'сообщение из эмоутов, до 42 px')}
        <p className="kiku-control-hint">Если изображение недоступно, остаётся название эмоута. Его можно безопасно включать и выключать.</p>
      </Section>

      <Section title="Поток сообщений" id="kiku-section-flow">
        {selectField('direction', 'Направление', [
          { value: 'top-to-bottom', label: 'Сверху вниз' }, { value: 'bottom-to-top', label: 'Снизу вверх' },
        ])}
        {rangeField('maxMessages', 'Макс. сообщений', 3, 50)}
        {rangeField('hideAfter', 'Скрывать через', 0, 120, 1, 'с', '0 = никогда')}
        {toggleField('showTimestamp', 'Показывать время')}
        {config.showTimestamp && <TimestampControls config={config} onUpdate={onUpdate} />}
        {toggleField('enableSpamCollapse', 'Сжатие повторов')}
        {config.enableSpamCollapse && <RepeatBadgeControls config={config} onUpdate={onUpdate} />}
        {toggleField('collapseSameUser', 'Объединять сообщения автора')}
        {toggleField('priorityMode', 'Приоритет событий и ролей')}
      </Section>

      <Section title="Эффекты текста и карточки" id="kiku-section-effects">
        {rangeField('textGlowIntensity', 'Сила свечения', 0, 3, 0.1, '', '0 = выключено')}
        {rangeField('messageTextOpacity', 'Прозрачность текста', 20, 100, 1, '%')}
        {rangeField('messageTextStrokeWidth', 'Обводка текста', 0, 2, 0.1, 'px')}
        {colorField('messageTextStrokeColor', 'Цвет обводки')}
        {toggleField('nicknameGradient', 'Градиент имени')}
        {colorField('usernameGradientEnd', 'Второй цвет имени')}
        {toggleField('enableShimmer', 'Блик на карточках')}
      </Section>

      <Section title="Подписи событий" id="kiku-section-events">
        <p className="kiku-control-hint">Оформление подписей Bits, подписок, подарков и рейдов. Цвет, размер и эффекты подписи задаются отдельно от текста сообщения.</p>
        {toggleField('enableSubStyles', 'Подписи подписок и подарков')}
        {toggleField('enableBitsStyles', 'Подписи Bits')}
        {selectField('eventLabelMode', 'Вид подписи события', editorMenus.kikuEventLabelMode)}
        <EventLabelControls config={config} onUpdate={onUpdate} />
        {rangeField('eventDurationMultiplier', 'Время показа событий', 1, 3, 0.1, '', 'множитель')}
      </Section>

      <Section title="Движение">
        {selectField('animationIn', 'Появление', editorMenus.kikuAnimationIn)}
        {selectField('animationOut', 'Исчезновение', editorMenus.animationOut)}
        {rangeField('animationSpeed', 'Длительность анимации', 100, 1000, 20, 'мс')}
        {toggleField('reducedMotion', 'Уменьшить движение')}
        <p className="kiku-control-hint">Уменьшение движения отключает декоративный блик и сводит анимации сообщений к минимуму.</p>
      </Section>

      <Section title="Фильтры и упоминания">
        {toggleField('hideBots', 'Скрывать ботов')}
        {toggleField('hideCommands', 'Скрывать команды (!)')}
        {selectField('linkHandling', 'Ссылки', editorMenus.linkHandling)}
        <Field label="Текст замены ссылки"><InputText value={config.linkReplacement} onChange={value => onUpdate('linkReplacement', value)} /></Field>
        {toggleField('highlightMentions', 'Подсвечивать упоминания')}
        {loginField('streamerName')}
        {colorField('mentionColor', 'Цвет упоминания')}
      </Section>

      <Section title="Сохранение и OBS" id="kiku-section-export">
        <p className="kiku-control-hint">Настройки сохраняются в браузере автоматически. Обновите URL источника OBS после изменений; JSON переносит настройки между устройствами.</p>
        <div className="kiku-actions-row">
          {onCopyUrl && <button type="button" onClick={onCopyUrl}>Copy URL</button>}
          {onOpen && <button type="button" onClick={onOpen}>Открыть</button>}
          {onExportJson && <button type="button" onClick={onExportJson}>Export JSON</button>}
          {onImportJson && <button type="button" onClick={onImportJson}>Import JSON</button>}
        </div>
      </Section>
      </>}
    </div>
  );
}
