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
import { QuickSettingsPanel } from './QuickSettingsPanel';
import { ChatPosition, KikuScenes, TextAlignment, type Page } from './StudioArt';

interface Props {
  config: OverlayConfig;
  onUpdate: (key: keyof OverlayConfig, value: OverlayConfig[keyof OverlayConfig]) => void;
  onSceneModeChange: (mode: OverlayConfig['kikuSceneMode']) => void;
  onPatch?: (patch: Partial<OverlayConfig>) => void;
  editing?: boolean;
  onEditingChange?: (enabled: boolean) => void;
  selectedTarget?: KikuEditTarget;
  onSelectTarget?: (target: KikuEditTarget) => void;
  page?: Page;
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
  selectedTarget = 'chat', onSelectTarget, page = 'appearance',
}: Props) {
  const { rangeField, colorField, selectField, toggleField, mentionField } = bindConfigFields(config, onUpdate);
  const patch = (values: Partial<OverlayConfig>) => {
    if (onPatch) onPatch(values);
    else for (const [key, value] of Object.entries(values)) onUpdate(key as keyof OverlayConfig, value);
  };
  const targets = KIKU_EDIT_TARGETS.filter(target => getKikuTargetAvailability(target.id, config.kikuSceneMode));
  const currentTarget = targets.find(target => target.id === selectedTarget) ?? targets[0];
  const modeHasAnchor = config.kikuSceneMode !== 'room';

  if (page === 'palette' || page === 'effects') {
    return <QuickSettingsPanel view={page} config={config} onUpdate={onUpdate} />;
  }
  if (page === 'layout') return (
    <Section title="Порядок слоёв" id="kiku-section-layers">
      <KikuLayerPanel scope="card" config={config} onUpdate={onUpdate} selectedTarget={currentTarget.id}
        editing={editing} onSelectTarget={onSelectTarget} onEditingChange={onEditingChange} />
      {config.kikuSceneMode === 'transparent' && <KikuLayerPanel scope="scene" config={config} onUpdate={onUpdate}
        selectedTarget={currentTarget.id} editing={editing} onSelectTarget={onSelectTarget} onEditingChange={onEditingChange} />}
    </Section>
  );
  if (page === 'text') return <>
    <Section title="Текст и имя" id="kiku-section-text">
      <Field label="Оформление текста">
        <ButtonGrid value={activeKikuTextPreset(config)} onChange={id => patch(KIKU_TEXT_PRESETS[id])} options={[
          { value: 'readable', label: 'Тёмный текст' }, { value: 'original', label: 'Оригинал' },
        ]} />
      </Field>
      {rangeField('fontSize', 'Размер текста', 10, 18, 0.5, 'px')}
      {rangeField('usernameFontSize', 'Размер имени', 6, 18, 0.25, 'px')}
      {rangeField('kikuNameplateWidth', 'Ширина плашки имени', 60, 180, 1, 'px')}
      <div className="kiku-paired-fields">
        {colorField('textColor', 'Цвет текста')}
        {colorField('customUsernameColor', 'Цвет имени')}
      </div>
      <TextAlignment value={config.textAlign} onChange={value => onUpdate('textAlign', value)} />
      {selectField('bodyEmphasis', 'Акцент в тексте', editorMenus.bodyEmphasis)}
    </Section>

    <Section title="Эмоуты">
      {toggleField('showEmotes', 'Показывать эмоуты')}
      {rangeField('emoteSize', 'Размер эмоутов', 14, 24, 1, 'px')}
      {rangeField('emoteOnlyScale', 'Увеличение одиночных эмоутов', 1, 42 / config.emoteSize, 0.05, '', 'сообщение из эмоутов, до 42 px')}
    </Section>
  </>;
  if (page === 'chat') return <>
    <Section title="Поток сообщений" id="kiku-section-flow">
      {selectField('direction', 'Направление', editorMenus.direction)}
      {rangeField('maxMessages', 'Макс. сообщений', 3, 50)}
      {rangeField('hideAfter', 'Скрывать через', 0, 120, 1, 'с', '0 = никогда')}
      {toggleField('showTimestamp', 'Показывать время')}
      {config.showTimestamp && <TimestampControls config={config} onUpdate={onUpdate} />}
      {toggleField('enableSpamCollapse', 'Сжатие повторов')}
      {config.enableSpamCollapse && <RepeatBadgeControls config={config} onUpdate={onUpdate} />}
      {toggleField('collapseSameUser', 'Объединять сообщения автора')}
      {toggleField('priorityMode', 'Приоритет событий и ролей')}
    </Section>
    <Section title="Фильтры и упоминания">
      {toggleField('hideBots', 'Скрывать ботов')}
      {toggleField('hideCommands', 'Скрывать команды (!)')}
      {selectField('linkHandling', 'Ссылки', editorMenus.linkHandling)}
      {config.linkHandling === 'replace' && <Field label="Текст замены ссылки"><InputText value={config.linkReplacement} onChange={value => onUpdate('linkReplacement', value)} /></Field>}
      {toggleField('highlightMentions', 'Подсвечивать упоминания')}
      {mentionField()}
      {colorField('mentionColor', 'Цвет упоминания')}
    </Section>
    <Section title="Подписи событий" id="kiku-section-events">
      {toggleField('enableSubStyles', 'Подписи подписок и подарков')}
      {toggleField('enableBitsStyles', 'Подписи Bits')}
      {selectField('eventLabelMode', 'Вид подписи события', editorMenus.eventLabelMode)}
      <EventLabelControls config={config} onUpdate={onUpdate} />
      {rangeField('eventDurationMultiplier', 'Время показа событий', 1, 3, 0.1, '', 'множитель')}
    </Section>
  </>;
  return <>
    <Section title="Сцена Kiku" id="kiku-section-scene">
      <KikuScenes value={config.kikuSceneMode} onChange={onSceneModeChange} />
      {config.kikuSceneMode === 'transparent' && rangeField('kikuFrameOpacity', 'Непрозрачность рамки', 20, 100, 1, '%')}
      {rangeField('kikuDecorationOpacity', 'Непрозрачность карточек', 20, 100, 1, '%', 'текст отдельно')}
    </Section>

    <Section title="Композиция" id="kiku-section-composition">
      <RowToggle label="Редактировать композицию" value={editing} onChange={value => onEditingChange?.(value)} />
      {editing && <p className="kiku-control-hint">Перетащите за контур или нажмите стрелки. С Shift шаг больше.</p>}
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
      {modeHasAnchor && <>
        <ChatPosition value={config.chatAnchor} onChange={value => onUpdate('chatAnchor', value)} />
        {rangeField('safeAreaX', 'Отступ по горизонтали', 0, 80, 1, 'px')}
        {rangeField('safeAreaY', 'Отступ по вертикали', 0, 80, 1, 'px')}
      </>}
    </Section>
  </>;
}
