import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { ConfiguratorEditStore } from '../utils/configuratorEditStore';
import { useFrameCoalescer } from '../hooks/useFrameCoalescer';
import { normalizeAssetUrl, normalizeCssColor } from '../utils/normalizeOverlayConfig';

export const ConfiguratorRangeContext = createContext<{
  edits: ConfiguratorEditStore;
  snapshot: ReturnType<ConfiguratorEditStore['getSnapshot']>;
} | null>(null);

const FieldLabelContext = createContext<string | undefined>(undefined);
const Sections = createContext<Map<string, boolean> | null>(null);

export function InspectorBody({ scope, children }: { scope: string; children: React.ReactNode }) {
  const area = useRef<HTMLDivElement>(null);
  const [history] = useState(() => new Map<string, { top: number; expanded: Map<string, boolean> }>());
  const view = useMemo(() => history.get(scope) ?? { top: 0, expanded: new Map<string, boolean>() }, [history, scope]);
  useLayoutEffect(() => {
    history.set(scope, view);
    if (area.current) area.current.scrollTop = view.top;
  }, [history, scope, view]);
  return <div key={scope} ref={area} className="configurator-scroll-area inspector-body"
    onScroll={event => { view.top = event.currentTarget.scrollTop; }}>
    <Sections.Provider value={view.expanded}>{children}</Sections.Provider>
  </div>;
}

export function Section({ title, children, defaultOpen = true, id }: { title: string; children: React.ReactNode; defaultOpen?: boolean; id?: string }) {
  const sections = useContext(Sections);
  const [open, setOpen] = useState(() => sections?.get(title) ?? defaultOpen);
  const titleId = useId();
  const contentId = useId();

  return (
    <div id={id} className="studio-section">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => { sections?.set(title, !open); setOpen(!open); }}
        className="section-title"
      >
        <span id={titleId}>{title}</span>
        <span aria-hidden="true" className="section-chevron"/>
      </button>
      {open && <FieldLabelContext.Provider value={titleId}><div id={contentId} className="section-controls">{children}</div></FieldLabelContext.Provider>}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  const labelId = useId();
  return (
    <FieldLabelContext.Provider value={labelId}><div className="studio-field">
      <span id={labelId} className="studio-label">
        {label}
        {hint && <span className="ml-1">({hint})</span>}
      </span>
      {children}
    </div></FieldLabelContext.Provider>
  );
}

export function InputText({ value, onChange, placeholder, onBlur }: { value: string; onChange: (value: string, event: Event) => void; placeholder?: string; onBlur?: () => void }) {
  const labelId = useContext(FieldLabelContext);
  return (
    <input
      type="text"
      aria-labelledby={labelId}
      value={value}
      onChange={event => onChange(event.target.value, event.nativeEvent)}
      onBlur={onBlur}
      placeholder={placeholder}
      className="w-full rounded-md border border-white/12 bg-white/[0.06] px-2.5 py-2 text-xs text-white placeholder-white/25 outline-none transition-colors focus:border-violet-400"
    />
  );
}

export function AssetUrlInput({ value, onChange, onCommit, placeholder }: {
  value: string;
  onChange: (value: string, deferPreview: boolean) => void;
  onCommit: () => void;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return <InputText value={draft} placeholder={placeholder} onChange={(next, event) => {
    setDraft(next);
    const url = normalizeAssetUrl(next);
    if (url !== null) onChange(url, Boolean(url) && (event as InputEvent).inputType !== 'insertFromPaste');
  }} onBlur={() => { setDraft(value); onCommit(); }} />;
}

/** Editor actions own validated values immediately; other consumers keep the frame-coalesced contract. */
function useDraftEdit<T>(value: T, onChange: (next: T) => void) {
  const editor = useContext(ConfiguratorRangeContext);
  const lastCommittedValueRef = useRef(value);
  const { schedule: queue, flush: flushQueued } = useFrameCoalescer((pending: { next: T; sourceValue: T }) => {
    if (pending.sourceValue !== value) return;
    lastCommittedValueRef.current = pending.next;
    onChange(pending.next);
  });
  const schedule = (next: T) => {
    if (!editor) return queue({ next, sourceValue: value });
    lastCommittedValueRef.current = next;
    editor.edits.range(() => onChange(next));
  };
  const flush = () => {
    if (!editor) flushQueued();
    else if (editor.edits.current() !== editor.edits.getSnapshot()) flushSync(editor.edits.publish);
  };
  return { editor, lastCommittedValueRef, schedule, flush };
}

export function InputRange({
  value,
  onChange,
  min,
  max,
  step = 1,
  unit = '',
}: {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
}) {
  const labelId = useContext(FieldLabelContext);
  const { editor, lastCommittedValueRef, schedule, flush } = useDraftEdit(value, onChange);
  const [draft, setDraft] = useState(value);
  const isInteractingRef = useRef(false);
  useLayoutEffect(() => {
    if (editor || !isInteractingRef.current || value !== lastCommittedValueRef.current) setDraft(value);
    lastCommittedValueRef.current = value;
  }, [value, editor]);

  const finishInteraction = () => {
    flush();
    isInteractingRef.current = false;
  };
  const lower = Math.min(min, draft), upper = Math.max(max, draft);
  const readout = Number(draft.toFixed(2)) + unit;

  return (
    <div className="studio-range">
      <input
        type="range"
        aria-labelledby={labelId}
        min={lower}
        max={upper}
        disabled={lower === upper}
        aria-valuetext={readout}
        step={step}
        value={draft}
        onPointerDown={() => { isInteractingRef.current = true; }}
        onChange={event => {
          const next = Number(event.target.value);
          setDraft(next);
          schedule(next);
        }}
        onPointerUp={finishInteraction}
        onPointerCancel={finishInteraction}
        onKeyUp={finishInteraction}
        onBlur={finishInteraction}
        style={{ '--fill': `${(draft - lower) * 100 / (upper - lower || 1)}%` } as React.CSSProperties}
      />
      <span>{readout}</span>
    </div>
  );
}

function pickerHex(value: string): string {
  if (value.startsWith('#')) return value;
  if (typeof document === 'undefined') return '#000000';
  const probe = document.createElement('span');
  probe.style.color = value;
  let css = probe.style.color;
  if (!css.startsWith('rgb')) {
    const context = typeof OffscreenCanvas !== 'undefined' && new OffscreenCanvas(1, 1).getContext('2d');
    if (context) {
      context.fillStyle = value;
      css = context.fillStyle;
    } else css = getComputedStyle(probe).color;
  }
  if (css.startsWith('#')) return css;
  const rgb = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/u.exec(css);
  return rgb ? '#' + rgb.slice(1).map(n => Number(n).toString(16).padStart(2, '0')).join('') : '#000000';
}

export function InputColor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const labelId = useContext(FieldLabelContext);
  const { editor, lastCommittedValueRef, schedule, flush } = useDraftEdit(value, onChange);
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value;
  const isEditingRef = useRef(false);

  useEffect(() => {
    if (!isEditingRef.current || value !== lastCommittedValueRef.current) setDraft(null);
    lastCommittedValueRef.current = value;
  }, [value]);

  const scheduleTextValue = (next: string) => {
    setDraft(next);
    const color = normalizeCssColor(next);
    if (color) schedule(color);
  };
  const flushTextValue = (next: string) => {
    if (editor) {
      // Input already submitted every valid value. Never replay an old draft over a newer import.
      isEditingRef.current = false;
      flush();
      setDraft(null);
      return;
    }
    const color = normalizeCssColor(next);
    if (color) { schedule(color); setDraft(color); }
    else setDraft(value);
    flush();
    isEditingRef.current = false;
  };
  const pickerValue = useMemo(() => pickerHex(normalizeCssColor(shown) ?? value), [shown, value]);

  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        aria-labelledby={labelId}
        value={pickerValue}
        onFocus={() => { isEditingRef.current = true; }}
        onInput={event => {
          const next = event.currentTarget.value;
          setDraft(next);
          schedule(next);
        }}
        onChange={event => {
          const next = event.currentTarget.value;
          setDraft(next);
          schedule(next);
        }}
        onPointerUp={() => flush()}
        onBlur={() => { flush(); isEditingRef.current = false; }}
        className="h-8 w-8 shrink-0 cursor-pointer rounded-md border border-white/15 bg-transparent"
      />
      <input
        type="text"
        aria-labelledby={labelId}
        value={shown}
        onFocus={() => { isEditingRef.current = true; }}
        onChange={event => scheduleTextValue(event.target.value)}
        onBlur={event => flushTextValue(event.currentTarget.value)}
        onKeyDown={event => {
          if (event.key === 'Enter') {
            flushTextValue(event.currentTarget.value);
            event.currentTarget.blur();
          }
        }}
        className="min-w-0 flex-1 rounded-md border border-white/12 bg-white/[0.06] px-2 py-1.5 font-mono text-[11px] text-white outline-none focus:border-violet-400"
      />
    </div>
  );
}

export function Select<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (value: T) => void;
  options: ReadonlyArray<{ value: T; label: string }>;
}) {
  const labelId = useContext(FieldLabelContext);
  return (
    <select
      aria-labelledby={labelId}
      value={value}
      onChange={event => onChange(event.target.value as T)}
      className="w-full rounded-md border border-white/12 bg-white/[0.06] px-2.5 py-2 text-xs text-white outline-none focus:border-violet-400"
    >
      {options.map(option => (
        <option key={option.value} value={option.value} className="bg-slate-950">
          {option.label}
        </option>
      ))}
    </select>
  );
}

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={value}
      onClick={() => onChange(!value)}
      className="configurator-switch"
    >
      <span
        aria-hidden="true"
        className="configurator-switch-thumb"
      />
    </button>
  );
}

export function RowToggle({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <div className="studio-toggle">
      <span className="studio-label">{label}</span>
      <Toggle value={value} onChange={onChange} label={label} />
    </div>
  );
}

export function ButtonGrid<T extends string>({
  value,
  options,
  onChange,
  columns = 2,
}: {
  value: T | null;
  options: Array<{ value: T; label: React.ReactNode }>;
  onChange: (value: T) => void;
  columns?: 2 | 3;
}) {
  const labelId = useContext(FieldLabelContext);
  return (
    <div role="group" aria-labelledby={labelId} className={`grid gap-1.5 ${columns === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {options.map(option => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className="grid-option"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function AssetFileInput({ onLoad, assetUrl }: { onLoad: (dataUrl: string) => void; assetUrl?: string }) {
  const labelId = useContext(FieldLabelContext);
  const [error, setError] = useState('');
  const errorId = useId();
  const active = useRef<(() => void) | null>(null);
  const assetUrlRef = useRef(assetUrl);
  assetUrlRef.current = assetUrl;
  const cancel = () => {
    const previous = active.current;
    active.current = null;
    previous?.();
  };
  useLayoutEffect(() => {
    setError('');
    window.addEventListener('pagehide', cancel);
    return () => { window.removeEventListener('pagehide', cancel); cancel(); };
  }, [assetUrl]);
  return <>
    <input
      type="file"
      aria-labelledby={labelId}
      aria-describedby={error ? errorId : undefined}
      accept="image/png,image/webp,image/jpeg,image/gif"
      onChange={event => {
        const file = event.currentTarget.files?.[0];
        if (!file) return;
        event.currentTarget.value = '';
        cancel();
        setError('');
        const invalid = 'Не удалось открыть изображение. Выберите другой файл.';
        const unreadable = 'Не удалось прочитать файл. Выберите его ещё раз.';
        if (!file.size) { setError(invalid); return; }
        const reader = new FileReader();
        let probe: HTMLImageElement | undefined;
        const startingUrl = assetUrlRef.current;
        const stop = () => {
          reader.abort();
          if (probe) { probe.onload = probe.onerror = null; probe.removeAttribute('src'); }
        };
        active.current = stop;
        const owns = () => active.current === stop && assetUrlRef.current === startingUrl;
        const finish = (url: string | null, message = '') => {
          if (!owns()) return;
          active.current = null;
          if (url !== null) onLoad(url);
          else setError(message);
        };
        reader.onerror = () => finish(null, unreadable);
        reader.onload = () => {
          if (!owns()) return;
          const url = reader.result;
          if (typeof url !== 'string' || !url.startsWith('data:') || !normalizeAssetUrl(url)) {
            finish(null, invalid);
            return;
          }
          probe = new Image();
          probe.onload = () => finish(url);
          probe.onerror = () => finish(null, invalid);
          probe.src = url; // Validate locally, never fetch a remote image to validate it.
        };
        reader.onloadend = () => { if (!probe) finish(null); };
        try { reader.readAsDataURL(file); }
        catch { finish(null, unreadable); }
      }}
      className="block w-full text-[10px] text-white/50 file:mr-2 file:rounded-md file:border-0 file:bg-white/10 file:px-2 file:py-1.5 file:text-[10px] file:text-white/75 hover:file:bg-white/15"
    />
    {error && <p id={errorId} role="status" className="mt-1 text-xs text-amber-200">{error}</p>}
  </>;
}

export function OffsetReset({
  x,
  y,
  onReset,
}: {
  x: number;
  y: number;
  onReset: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-md border border-white/[0.06] bg-white/[0.03] px-2.5 py-2">
      <span className="text-[11px] text-white/55">X: {x}px, Y: {y}px</span>
      <button
        type="button"
        onClick={onReset}
        className="rounded-md border border-white/12 px-2 py-1 text-[10px] text-white/66 hover:border-white/28 hover:text-white"
      >
        Сбросить
      </button>
    </div>
  );
}
