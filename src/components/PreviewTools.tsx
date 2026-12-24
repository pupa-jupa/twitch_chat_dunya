import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ChatMessage } from '../types/chat';
import type { Design } from '../utils/configuratorModel';
import { makePreviewMessage, makeSpecialEvent } from './DemoMessages';
import { Icon } from './StudioArt';

export function StudioMenu({ label, icon, children }: { label: string; icon: 'gift' | 'more' | PreviewBg; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const dismiss = (e: Event) => { if (!host.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
    };
  }, [open]);
  const close = () => { setOpen(false); trigger.current?.focus(); };
  const swatches = icon !== 'more' && icon !== 'gift';
  return <div className={swatches ? 'studio-menu preview-swatches' : 'studio-menu'} ref={host}
    onKeyDown={e => { if (open && e.key === 'Escape') close(); }}>
    {swatches && <span>Фон</span>}
    <button className="icon-button" ref={trigger} type="button" aria-label={label} title={label}
      aria-expanded={open} onClick={() => setOpen(!open)}>
      {swatches ? <i data-backdrop={icon}/> : <Icon name={icon} size={20}/>}
    </button>
    {(open || swatches) && <div className={swatches ? 'swatches-list' : 'studio-popover'}
      role="group" aria-label={label} onClick={open ? close : undefined}>{children}</div>}
  </div>;
}

const backgrounds = {
  game: 'Закат', checker: 'Прозрачность', dark: 'Тёмный фон', bright: 'Светлая сцена', chroma: 'Хромакей', noise: 'Шумная сцена',
};
export type PreviewBg = keyof typeof backgrounds;
export type PreviewMode = 'demo' | 'live';

interface Tools {
  mode: PreviewMode;
  onMode: (value: PreviewMode) => void;
  bg: PreviewBg;
  onBg: (value: PreviewBg) => void;
  zoom: number;
  onZoom: (value: number) => void;
  room: boolean;
  onDone?: () => void;
}

export function PreviewTools({ mode, onMode, bg, onBg, zoom, onZoom, room, onDone }: Tools) {
  return <div className="preview-tools">
    {onDone ? <button type="button" className="done-editing" onClick={onDone}><Icon name="check"/>Готово</button> :
    <div role="group" aria-label="Источник сообщений" className="preview-source">
      <button type="button" aria-pressed={mode === 'demo'} onClick={() => onMode('demo')}><Icon name="play" size={14}/>Демо</button>
      <button type="button" aria-pressed={mode === 'live'} onClick={() => onMode('live')}><Icon name="broadcast" size={16}/>Живой</button>
    </div>}
    {!room && <StudioMenu label="Фон предпросмотра" icon={bg}>
      {(Object.keys(backgrounds) as PreviewBg[]).map(id =>
        <button key={id} type="button" title={backgrounds[id]} aria-label={backgrounds[id]} aria-pressed={bg === id}
          onClick={() => onBg(id)}><i data-backdrop={id} /></button>)}
    </StudioMenu>}
    <div className="preview-zoom" role="group" aria-label="Масштаб">
      <button type="button" disabled={zoom <= 75} aria-label="Уменьшить предпросмотр" title="Уменьшить" onClick={() => onZoom(zoom - (zoom > 200 ? 100 : 25))}><Icon name="minus" size={16}/></button>
      <button type="button" title="Вписать предпросмотр" aria-label="Вписать предпросмотр" onClick={() => onZoom(100)}>{zoom === 100 ? 'Вписать' : zoom + '%'}</button>
      <button type="button" disabled={zoom >= (room ? 500 : 200)} aria-label="Увеличить предпросмотр" title="Увеличить" onClick={() => onZoom(zoom + (zoom >= 200 ? 100 : 25))}><Icon name="plus" size={16}/></button>
    </div>
  </div>;
}

interface DemoProps {
  design: Design;
  visible: boolean;
  running: boolean;
  editing: boolean;
  onPause: () => void;
  onClear: () => void;
  onAppend: (message: ChatMessage) => void;
}

export function DemoControls({ design, visible, running, editing, onPause, onClear, onAppend }: DemoProps) {
  const [drafts, setDrafts] = useState({ cats: '', kiku: '' });
  if (!visible) return null;
  const draft = drafts[design];
  const setDraft = (value: string) => setDrafts(prev => ({ ...prev, [design]: value }));
  const submit = () => {
    if (!draft.trim()) return;
    onAppend(makePreviewMessage(draft.trim()));
    setDraft('');
  };
  const action = running ? 'Пауза' : 'Старт';
  return <div className="demo-controls">
    <button type="button" className="icon-button" disabled={editing} title={editing ? 'Пауза для редактирования композиции' : action}
      aria-label={action} onClick={onPause}><Icon name={running ? 'pause' : 'play'}/></button>
    <div className="demo-input">
      <input type="text" aria-label="Тестовое сообщение" placeholder="Тестовое сообщение…" value={draft}
        onChange={e => setDraft(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) submit(); }} />
      <button type="button" disabled={!draft.trim()} aria-label="Отправить" title="Отправить" onClick={submit}><Icon name="send"/></button>
    </div>
    <StudioMenu icon="gift" label="Тестовые события">
      {([
        ['sub', 'Подписка'], ['resub', 'Продление подписки'], ['giftsub', 'Подарок'], ['massgift', '10 подарков'],
        ['bits', 'Bits'], ['raid', 'Рейд'],
      ] as const).map(([event, label]) =>
        <button type="button" key={event} onClick={() => onAppend(makeSpecialEvent(event))}>{label}</button>)}
      <button type="button" onClick={() => onAppend(makePreviewMessage('Следите за правилами чата! HeyGuys', {
        username: 'moderator', displayName: 'Moderator', isMod: true, badges: [{ type: 'moderator', version: '1' }],
      }))}>Модератор</button>
      <button type="button" onClick={() => onAppend(makePreviewMessage('LUL LUL LUL LUL LUL', { username: 'spambot', displayName: 'SpamBot' }))}>Спам</button>
    </StudioMenu>
    <button type="button" className="icon-button" title="Очистить" aria-label="Очистить" onClick={onClear}><Icon name="trash"/></button>
  </div>;
}
