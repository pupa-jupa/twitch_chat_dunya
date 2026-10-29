import { useEffect, useState } from 'react';
import type { OverlayConfig } from '../types/chat';
import {
  KIKU_EDIT_TARGETS, getKikuResetPatch, getKikuTargetAvailability, getKikuTargetOffsets,
  getKikuTargetPatch, type KikuEditTarget,
} from '../utils/kikuComposition';
import { ButtonGrid, Field, InputColor, InputRange, InputText, RowToggle, Section, Select } from './ConfiguratorControls';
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
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const number = draft.trim() ? Number(draft) : value;
    const bounded = Number.isFinite(number) ? Math.round(Math.max(-limit, Math.min(limit, number))) : value;
    setDraft(String(bounded));
    onChange(bounded);
  };
  return (
    <label className="kiku-coordinate">
      <span>{axis}</span>
      <input type="number" aria-label={`${label}: ${axis}`} min={-limit} max={limit} step={1}
        value={draft} onChange={event => {
          setDraft(event.target.value);
          if (event.target.value.trim() && Number.isFinite(event.target.valueAsNumber)) onChange(event.target.valueAsNumber);
        }} onBlur={commit} onKeyDown={event => { if (event.key === 'Enter') { commit(); event.currentTarget.blur(); } }} />
      <span>px</span>
    </label>
  );
}

export function KikuSettingsPanel({
  config, onUpdate, onSceneModeChange, onPatch, editing = false, onEditingChange,
  selectedTarget = 'chat', onSelectTarget, onExit, onCopyUrl, onOpen, onExportJson, onImportJson,
}: Props) {
  const [quickView, setQuickView] = useState<QuickSettingsView | null>(null);
  const patch = (values: Partial<OverlayConfig>) => {
    if (onPatch) onPatch(values);
    else for (const [key, value] of Object.entries(values)) onUpdate(key as keyof OverlayConfig, value);
  };
  const targets = KIKU_EDIT_TARGETS.filter(target => getKikuTargetAvailability(target.id, config.kikuSceneMode));
  const currentTarget = targets.find(target => target.id === selectedTarget) ?? targets[0];
  const offsets = getKikuTargetOffsets(config, currentTarget.id);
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
        <Field label="Twitch канал" hint="без #">
          <InputText value={config.channel} onChange={value => onUpdate('channel', value.toLowerCase().replace(/[^a-z0-9_]/gu, '').slice(0, 25))} placeholder="например: xqc" />
        </Field>
        <Field label="Режим сцены">
          <ButtonGrid value={config.kikuSceneMode} onChange={onSceneModeChange} options={[
            { value: 'transparent', label: 'Прозрачный чат' },
            { value: 'room', label: 'Комната 1920×1080' },
            { value: 'bubbles', label: 'Только баблы' },
          ]} />
        </Field>
        <p className="kiku-canvas-readout">Холст OBS <strong>{config.previewCanvasWidth} × {config.previewCanvasHeight}</strong></p>
        {config.kikuSceneMode === 'transparent' && <Field label="Прозрачность рамки">
          <InputRange value={config.kikuFrameOpacity} onChange={value => onUpdate('kikuFrameOpacity', value)} min={20} max={100} unit="%" />
        </Field>}
        <Field label="Прозрачность оформления карточек" hint="текст отдельно">
          <InputRange value={config.kikuDecorationOpacity} onChange={value => onUpdate('kikuDecorationOpacity', value)} min={20} max={100} unit="%" />
        </Field>
      </Section>

      <Section title="Композиция" id="kiku-section-composition">
        <RowToggle label="Редактировать композицию" value={editing} onChange={value => onEditingChange?.(value)} />
        <p className="kiku-control-hint">Выберите элемент, затем перетащите его за контур в превью или задайте координаты. Стрелки двигают выделенный элемент, Shift ускоряет шаг.</p>
        <Field label="Элемент">
          <ButtonGrid value={currentTarget.id} onChange={target => onSelectTarget?.(target)} options={targets.map(target => ({ value: target.id, label: target.label }))} />
        </Field>
        <div className="kiku-coordinate-row">
          <Coordinate label={currentTarget.label} axis="X" value={offsets.x} limit={currentTarget.limit}
            onChange={x => patch(getKikuTargetPatch(config, currentTarget.id, x, offsets.y))} />
          <Coordinate label={currentTarget.label} axis="Y" value={offsets.y} limit={currentTarget.limit}
            onChange={y => patch(getKikuTargetPatch(config, currentTarget.id, offsets.x, y))} />
        </div>
        <div className="kiku-actions-row">
          <button type="button" onClick={() => patch(getKikuResetPatch(currentTarget.id))}>Сбросить элемент</button>
          <button type="button" onClick={() => patch(Object.assign({}, ...KIKU_EDIT_TARGETS.map(target => getKikuResetPatch(target.id))))}>Сбросить композицию</button>
        </div>
        <p className="kiku-control-hint">Плашки имени и сообщения, значок, лапка и цветочек меняются во всех карточках. Цветочек следует за плашкой сообщения; его собственные X/Y задают дополнительное смещение. Во время перетаскивания остальные контуры скрываются. {config.kikuSceneMode === 'room' ? 'Рамка комнаты встроена в фон; область чата можно двигать отдельно.' : 'Рисунок и пропорции исходных элементов сохраняются.'}</p>
        {modeHasAnchor && <>
          <Field label="Якорь чата"><Select value={config.chatAnchor} onChange={value => onUpdate('chatAnchor', value)} options={[
            { value: 'top-left', label: 'Слева сверху' }, { value: 'top-right', label: 'Справа сверху' },
            { value: 'bottom-left', label: 'Слева снизу' }, { value: 'bottom-right', label: 'Справа снизу' },
            { value: 'center-left', label: 'Слева по центру' }, { value: 'center-right', label: 'Справа по центру' },
          ]} /></Field>
          <Field label="Отступ по горизонтали"><InputRange value={config.safeAreaX} onChange={value => onUpdate('safeAreaX', value)} min={0} max={80} unit="px" /></Field>
          <Field label="Отступ по вертикали"><InputRange value={config.safeAreaY} onChange={value => onUpdate('safeAreaY', value)} min={0} max={80} unit="px" /></Field>
        </>}
      </Section>

      <Section title="Порядок слоёв" id="kiku-section-layers">
        <KikuLayerPanel scope="card" config={config} onUpdate={onUpdate} selectedTarget={currentTarget.id}
          editing={editing} onSelectTarget={onSelectTarget} onEditingChange={onEditingChange} />
        {config.kikuSceneMode === 'transparent' && <KikuLayerPanel scope="scene" config={config} onUpdate={onUpdate}
          selectedTarget={currentTarget.id} editing={editing} onSelectTarget={onSelectTarget} onEditingChange={onEditingChange} />}
      </Section>

      <Section title="Текст и имя" id="kiku-section-text">
        <Field label="Размер текста"><InputRange value={config.fontSize} onChange={value => onUpdate('fontSize', value)} min={10} max={18} step={0.5} unit="px" /></Field>
        <Field label="Размер имени"><InputRange value={config.usernameFontSize} onChange={value => onUpdate('usernameFontSize', value)} min={6} max={18} step={0.25} unit="px" /></Field>
        <Field label="Ширина плашки имени"><InputRange value={config.kikuNameplateWidth} onChange={value => onUpdate('kikuNameplateWidth', value)} min={60} max={180} unit="px" /></Field>
        <div className="kiku-paired-fields">
          <Field label="Цвет текста"><InputColor value={config.textColor} onChange={value => onUpdate('textColor', value)} /></Field>
          <Field label="Цвет имени"><InputColor value={config.customUsernameColor} onChange={value => onUpdate('customUsernameColor', value)} /></Field>
        </div>
        <Field label="Выравнивание текста"><Select value={config.textAlign} onChange={value => onUpdate('textAlign', value)} options={[
          { value: 'left', label: 'Слева' }, { value: 'center', label: 'По центру' }, { value: 'right', label: 'Справа' },
        ]} /></Field>
        <Field label="Акцент в тексте"><Select value={config.bodyEmphasis} onChange={value => onUpdate('bodyEmphasis', value)} options={[
          { value: 'none', label: 'Без акцента' }, { value: 'firstWord', label: 'Первое слово' }, { value: 'mentions', label: 'Упоминания' },
        ]} /></Field>
      </Section>

      <Section title="Эмоуты">
        <RowToggle label="Показывать эмоуты" value={config.showEmotes} onChange={value => onUpdate('showEmotes', value)} />
        <Field label="Размер эмоутов"><InputRange value={config.emoteSize} onChange={value => onUpdate('emoteSize', value)} min={14} max={24} unit="px" /></Field>
        <Field label="Множитель emote-only" hint="сообщение из эмоутов, до 42 px"><InputRange value={config.emoteOnlyScale} onChange={value => onUpdate('emoteOnlyScale', value)} min={1} max={42 / config.emoteSize} step={0.05} /></Field>
        <p className="kiku-control-hint">Если изображение недоступно, остаётся название эмоута. Его можно безопасно включать и выключать.</p>
      </Section>

      <Section title="Поток сообщений" id="kiku-section-flow">
        <Field label="Направление"><Select value={config.direction} onChange={value => onUpdate('direction', value)} options={[
          { value: 'top-to-bottom', label: 'Сверху вниз' }, { value: 'bottom-to-top', label: 'Снизу вверх' },
        ]} /></Field>
        <Field label="Макс. сообщений"><InputRange value={config.maxMessages} onChange={value => onUpdate('maxMessages', value)} min={3} max={50} /></Field>
        <Field label="Скрывать через" hint="0 = никогда"><InputRange value={config.hideAfter} onChange={value => onUpdate('hideAfter', value)} min={0} max={120} unit="с" /></Field>
        <RowToggle label="Показывать время" value={config.showTimestamp} onChange={value => onUpdate('showTimestamp', value)} />
        {config.showTimestamp && <TimestampControls config={config} onUpdate={onUpdate} />}
        <RowToggle label="Сжатие повторов" value={config.enableSpamCollapse} onChange={value => onUpdate('enableSpamCollapse', value)} />
        {config.enableSpamCollapse && <RepeatBadgeControls config={config} onUpdate={onUpdate} />}
        <RowToggle label="Объединять сообщения автора" value={config.collapseSameUser} onChange={value => onUpdate('collapseSameUser', value)} />
        <RowToggle label="Приоритет событий и ролей" value={config.priorityMode} onChange={value => onUpdate('priorityMode', value)} />
      </Section>

      <Section title="Эффекты текста и карточки" id="kiku-section-effects">
        <Field label="Сила свечения" hint="0 = выключено"><InputRange value={config.textGlowIntensity} onChange={value => onUpdate('textGlowIntensity', value)} min={0} max={3} step={0.1} /></Field>
        <Field label="Прозрачность текста"><InputRange value={config.messageTextOpacity} onChange={value => onUpdate('messageTextOpacity', value)} min={20} max={100} unit="%" /></Field>
        <Field label="Обводка текста"><InputRange value={config.messageTextStrokeWidth} onChange={value => onUpdate('messageTextStrokeWidth', value)} min={0} max={2} step={0.1} unit="px" /></Field>
        <Field label="Цвет обводки"><InputColor value={config.messageTextStrokeColor} onChange={value => onUpdate('messageTextStrokeColor', value)} /></Field>
        <RowToggle label="Градиент имени" value={config.nicknameGradient} onChange={value => onUpdate('nicknameGradient', value)} />
        <Field label="Второй цвет имени"><InputColor value={config.usernameGradientEnd} onChange={value => onUpdate('usernameGradientEnd', value)} /></Field>
        <RowToggle label="Блик на карточках" value={config.enableShimmer} onChange={value => onUpdate('enableShimmer', value)} />
      </Section>

      <Section title="Подписи событий" id="kiku-section-events">
        <p className="kiku-control-hint">Оформление подписей Bits, подписок, подарков и рейдов. Цвет, размер и эффекты подписи задаются отдельно от текста сообщения.</p>
        <RowToggle label="Подписи подписок и подарков" value={config.enableSubStyles} onChange={value => onUpdate('enableSubStyles', value)} />
        <RowToggle label="Подписи Bits" value={config.enableBitsStyles} onChange={value => onUpdate('enableBitsStyles', value)} />
        <Field label="Вид подписи события"><Select value={config.eventLabelMode} onChange={value => onUpdate('eventLabelMode', value)} options={[
          { value: 'iconText', label: 'Значок и текст' }, { value: 'text', label: 'Только текст' }, { value: 'icon', label: 'Только значок' },
        ]} /></Field>
        <EventLabelControls config={config} onUpdate={onUpdate} />
        <Field label="Время показа событий" hint="множитель"><InputRange value={config.eventDurationMultiplier} onChange={value => onUpdate('eventDurationMultiplier', value)} min={1} max={3} step={0.1} /></Field>
      </Section>

      <Section title="Движение">
        <Field label="Появление"><Select value={config.animationIn} onChange={value => onUpdate('animationIn', value)} options={[
          { value: 'none', label: 'Нет' }, { value: 'fadeIn', label: 'Проявление' }, { value: 'slideLeft', label: 'Слева' },
          { value: 'slideRight', label: 'Справа' }, { value: 'slideUp', label: 'По направлению потока' }, { value: 'popIn', label: 'Увеличение' }, { value: 'bounceIn', label: 'Пружина' },
        ]} /></Field>
        <Field label="Исчезновение"><Select value={config.animationOut} onChange={value => onUpdate('animationOut', value)} options={[
          { value: 'none', label: 'Нет' }, { value: 'fadeOut', label: 'Затухание' }, { value: 'slideOutLeft', label: 'Влево' },
          { value: 'slideOutRight', label: 'Вправо' }, { value: 'shrinkOut', label: 'Сжатие' },
        ]} /></Field>
        <Field label="Длительность анимации"><InputRange value={config.animationSpeed} onChange={value => onUpdate('animationSpeed', value)} min={100} max={1000} step={20} unit="мс" /></Field>
        <RowToggle label="Уменьшить движение" value={config.reducedMotion} onChange={value => onUpdate('reducedMotion', value)} />
        <p className="kiku-control-hint">Уменьшение движения отключает декоративный блик и сводит анимации сообщений к минимуму.</p>
      </Section>

      <Section title="Фильтры и упоминания">
        <RowToggle label="Скрывать ботов" value={config.hideBots} onChange={value => onUpdate('hideBots', value)} />
        <RowToggle label="Скрывать команды (!)" value={config.hideCommands} onChange={value => onUpdate('hideCommands', value)} />
        <Field label="Ссылки"><Select value={config.linkHandling} onChange={value => onUpdate('linkHandling', value)} options={[
          { value: 'show', label: 'Показывать' }, { value: 'hide', label: 'Скрывать' }, { value: 'replace', label: 'Заменять' },
        ]} /></Field>
        <Field label="Текст замены ссылки"><InputText value={config.linkReplacement} onChange={value => onUpdate('linkReplacement', value)} /></Field>
        <RowToggle label="Подсвечивать упоминания" value={config.highlightMentions} onChange={value => onUpdate('highlightMentions', value)} />
        <Field label="Ник для упоминаний"><InputText value={config.streamerName} onChange={value => onUpdate('streamerName', value.toLowerCase().replace(/[^a-z0-9_]/gu, '').slice(0, 25))} placeholder="имя канала" /></Field>
        <Field label="Цвет упоминания"><InputColor value={config.mentionColor} onChange={value => onUpdate('mentionColor', value)} /></Field>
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
