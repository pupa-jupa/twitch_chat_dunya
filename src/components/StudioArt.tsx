import type { ReactNode } from 'react';
import type { Design } from '../utils/configuratorModel';
import type { OverlayConfig } from '../types/chat';
import { ButtonGrid, Field } from './ConfiguratorControls';
import { editorMenus, positions } from './editorEnumMenus';
import room from '../assets/kiku/kiku-room.webp';
import frame from '../assets/kiku/kiku-overlay-vectors.svg';

const paths = {
  chat: 'M20 14a4 4 0 0 1-4 4h-6l-6 3V7a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4z M8 9h8m-8 4h5',
  palette: 'M12 3a9 9 0 1 0 0 18c3 0 4-2 3-4-1-2 0-3 2-3h2c5 0 2-11-7-11ZM7 11h.1M11 7.5h.1M16 9h.1M9 15h.1',
  appearance: 'M3 6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z M3 17l5-5 4 4 5-6 4 5 M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
  text: 'M4 8V4h16v4M12 5v15M8 20h8',
  effects: 'M9 5Q10 13 17 14 10 15 9 22 8 15 1 14 8 13 9 5ZM18 2q.6 4.3 4 5-3.5.7-4 5-.6-4.3-4-5 3.5-.7 4-5Z',
  layers: 'M12 3 2 8l10 5 10-5z M2 12l10 5 10-5M2 16l10 5 10-5',
  layout: 'M7 3v18M17 3v18M3 7h18M3 17h18',
  twitch: 'M5 3h16v12l-5 5h-4l-3 3v-3H5zM11 8v5m5-5v5',
  copy: 'M8 10a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2zM15 4a2 2 0 0 0-2-2H5a3 3 0 0 0-3 3v8a2 2 0 0 0 2 2',
  open: 'M14 3h7v7M11 13 21 3 M10 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-5',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 4 3c-1 .4-1 1-1 2M12 17h.01',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  send: 'M3 3l19 9-19 9 3-9zm3 9h16',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13M10 10v7m4-7v7',
  play: 'M6 4v16l14-8z',
  pause: 'M8 5v14 M16 5v14',
  plus: 'M5 12h14M12 5v14', minus: 'M5 12h14', check: 'M4 12l5 5L20 6',
  import: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  gift: 'M3 8h18v4H3zM5 12v9h14v-9m-7-4v13M12 8C0 8 7-3 12 8c5-11 12 0 0 0Z',
  broadcast: 'M8 8a6 6 0 0 0 0 8m-3 3a10 10 0 0 1 0-14m11 3a6 6 0 0 1 0 8m3 3a10 10 0 0 0 0-14M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
};

export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" focusable="false"
    strokeWidth={name === 'more' ? 3.5 : name === 'pause' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]} />
  </svg>;
}

function Kitten({ color = '#ffc1aa' }: { color?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 32 30" width="28" height="28">
    <path fill={color} d="M2 12C.6 6 1 1 3 1Q6 1 11 6q5-1.6 10 0 5-5 8-5c2 0 2.4 5 1 11 5 11-5 16-14 16S-3 23 2 12"/>
    <path fill="#fff" opacity=".72" d="M3 16Q10 11 16 20Q24 11 29 16C31 30 2 31 3 16"/>
    <path d="m8 15 4 2m12-2-4 2m-7 4q2 2 3-1 1 3 3 1" fill="none" stroke="#432842" strokeWidth="2.1" strokeLinecap="round"/>
    <ellipse cx="16" cy="19" rx="1.7" ry="1.3" fill="#432842"/>
  </svg>;
}

function Paw() {
  return <svg aria-hidden="true" width="26" height="26" viewBox="0 0 32 32" fill="#f5aaca">
    <g transform="rotate(12 16 16)">
      <ellipse cx="4.8" cy="14" rx="3.4" ry="4.5"/><ellipse cx="11.8" cy="7" rx="3.4" ry="4.5"/>
      <ellipse cx="20.2" cy="7" rx="3.4" ry="4.5"/><ellipse cx="27.2" cy="14" rx="3.4" ry="4.5"/>
      <path d="M6 24c0-4 6-11 10-11s10 7 10 11c0 9-7 4-10 4S6 33 6 24"/>
    </g>
  </svg>;
}

export function DesignPicker({ design, onChange }: { design: Design; onChange: (value: Design) => void }) {
  return <div role="group" aria-label="Оформление чата" className="design-picker">
    <button type="button" aria-pressed={design === 'cats'} onClick={() => onChange('cats')}><Kitten />Котики</button>
    <button type="button" aria-pressed={design === 'kiku'} onClick={() => onChange('kiku')}><Paw />Kiku</button>
  </div>;
}

export type Page = 'appearance' | 'text' | 'palette' | 'chat' | 'effects' | 'layout';

export function PagePicker({ kiku, page, onChange }: { kiku: boolean; page: Page; onChange: (value: Page) => void }) {
  return <nav aria-label="Разделы настроек" className="studio-pages">
    {([
      ['appearance', kiku ? 'Сцена' : 'Вид'], ['text', 'Текст'], ['palette', 'Цвета'], ['chat', 'Чат'], ['effects', 'Эффекты'], ['layout', kiku ? 'Слои' : 'Холст'],
    ] as const).map(([id, label]) =>
      <button key={id} type="button" aria-pressed={page === id} onClick={() => onChange(id)}>
        <Icon name={kiku && id === 'layout' ? 'layers' : id} size={20}/>{label}
      </button>
    )}
  </nav>;
}

function Choice({ label, selected, onSelect, children }: { label: string; selected: boolean; onSelect: () => void; children: ReactNode }) {
  return <button type="button" aria-pressed={selected} onClick={onSelect}>
    <span className="choice-image" aria-hidden="true">{children}</span>
    <span>{label}</span>
    {selected && <i><Icon name="check" size={11}/></i>}
  </button>;
}

type Picker<T> = { value: T; onChange: (value: T) => void };

const alignmentOptions = editorMenus.textAlign.map(({ value, label }) => {
  const x = value === 'left' ? 2 : value === 'center' ? 5 : 8;
  return { value, label: <>
    <svg viewBox="0 0 22 16" width="22" height="16" aria-hidden="true" className="mx-auto mb-1">
      <path d={`M2 2h18M${x} 6h12M2 10h18M${x} 14h12`} stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
    </svg>{label}
  </> };
});

export function TextAlignment({ value, onChange }: Picker<OverlayConfig['textAlign']>) {
  return <Field label="Выравнивание">
    <ButtonGrid value={value} onChange={onChange} columns={3} options={alignmentOptions}/>
  </Field>;
}

const anchors = Object.keys(positions) as OverlayConfig['chatAnchor'][];

export function ChatPosition({ value, onChange }: Picker<OverlayConfig['chatAnchor']>) {
  return <Field label="Положение чата">
    <div className="chat-position" role="group" aria-label="Положение чата">
      {anchors.map(point => <button key={point} type="button" aria-label={positions[point]} title={positions[point]}
        aria-pressed={point === value} onClick={() => onChange(point)}>
        <svg width="32" height="22" viewBox="0 0 32 22" aria-hidden="true">
          <rect x="2" y="2" width="19" height="5" rx="2.5" fill="currentColor" opacity=".7"/>
          <path d="M2 10h23c6 0 6 9 0 9H9q-5 0-5-5z" fill="currentColor"/>
        </svg>
      </button>)}
      <span aria-hidden="true">{positions[value]}</span>
    </div>
  </Field>;
}

type Side = OverlayConfig['catSide'];
export function CatSides({ value, onChange }: { value: Side; onChange: (value: Side) => void }) {
  return <div className="studio-choices" role="group" aria-label="Положение котиков">
    {([['left', 'Слева'], ['alternate', 'По очереди'], ['right', 'Справа']] as const).map(([side, label]) =>
      <Choice key={side} label={label} selected={side === value} onSelect={() => onChange(side)}>
        <span className="mini-row" dir={side === 'right' ? 'rtl' : 'ltr'}><Kitten /><i /></span>
        <span className="mini-row" dir={side === 'left' ? 'ltr' : 'rtl'}><Kitten color="#a4eadf" /><i /></span>
      </Choice>
    )}
  </div>;
}

type Scene = OverlayConfig['kikuSceneMode'];
export function KikuScenes({ value, onChange }: { value: Scene; onChange: (value: Scene) => void }) {
  return <div className="studio-choices" role="group" aria-label="Режим сцены">
    <Choice label="С рамкой" selected={value === 'transparent'} onSelect={() => onChange('transparent')}>
      <svg viewBox="110 160 950 790"><image href={frame} width="1920" height="1080"/></svg>
    </Choice>
    <Choice label="Комната" selected={value === 'room'} onSelect={() => onChange('room')}><img alt="" src={room} /></Choice>
    <Choice label="Только облачка" selected={value === 'bubbles'} onSelect={() => onChange('bubbles')}>
      <span className="mini-kiku"><Paw /></span><span className="mini-kiku"><Paw /></span>
    </Choice>
  </div>;
}
