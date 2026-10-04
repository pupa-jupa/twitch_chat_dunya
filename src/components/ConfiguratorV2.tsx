import { createContext, useCallback, useContext, useEffect, useId, useMemo, useReducer, useRef, useState, type SetStateAction } from 'react';
import { ChatMessage, DEFAULT_CONFIG, OverlayConfig } from '../types/chat';
import { ChatOverlay } from './ChatOverlay';
import { applyDemoMessageOverrides, DEMO_MESSAGES, getRandomDemoMessage, makeSpecialEvent, parseDemoEmotes } from './DemoMessages';
import { useTwitchChat } from '../hooks/useTwitchChat';
import {
  applyVisualAssetPack,
  BUBBLE_SKIN_OPTIONS,
  CHAT_FRAME_DECORATION_OPTIONS,
  MESSAGE_DECORATION_OPTIONS,
  VISUAL_ASSET_PACK_OPTIONS,
} from '../utils/chatSkinAssets';
import {
  configuratorConfigReducer,
  getDefaultConfiguratorTab,
  getVisibleConfiguratorTabs,
  STARTER_RECIPES,
  type ConfiguratorTabId,
  type StarterRecipeId,
} from '../utils/configuratorModel';
import { applyMessageStylePreset } from '../utils/messageStyleEngine';
import { applySceneProfile, applyStylePack, buildConfigDiagnostics } from '../utils/overlayConfigTools';
import { applyKikuSceneMode, resolveEffectiveOverlayConfig } from '../utils/kikuPreset';
import { KikuStage } from './KikuStage';
import { useFrameCoalescer } from '../hooks/useFrameCoalescer';
import { buildOverlayUrl } from '../utils/overlayUrl';
import { normalizeCssColor } from '../utils/normalizeOverlayConfig';
import { getBrowserStorage, readSavedConfiguratorState, saveOverlayConfig, startConfiguratorAutosave, tryCopyText } from '../utils/configuratorPersistence';
import { parseConfigFromSearch } from './OverlayPage';

interface Props {
  onLaunchOverlay: (config: OverlayConfig) => void;
}

type PreviewBg = 'checker' | 'dark' | 'bright' | 'chroma' | 'game' | 'noise';
const FieldLabelContext = createContext<string | undefined>(undefined);

export const CONFIGURATOR_THEME_OPTIONS: Array<{ value: OverlayConfig['theme']; label: string }> = [
  { value: 'dark', label: 'Dark' },
  { value: 'glass', label: 'Glass' },
  { value: 'neon', label: 'Neon' },
  { value: 'minimal', label: 'Minimal' },
  { value: 'retro', label: 'Retro' },
  { value: 'light', label: 'Light' },
  { value: 'kawaii', label: 'Kawaii' },
  { value: 'kiku', label: 'Kiku' },
];

const PREVIEW_BG_STYLES: Record<PreviewBg, React.CSSProperties> = {
  checker: {},
  dark: { background: '#0d0d12' },
  bright: { background: 'linear-gradient(145deg,#f8fafc 0%,#c7d2fe 45%,#fef3c7 100%)' },
  chroma: { background: '#00b140' },
  game: { background: 'linear-gradient(160deg,#0b1022 0%,#26113a 38%,#0f2d38 72%,#090b14 100%)' },
  noise: {
    backgroundColor: '#334155',
    backgroundImage: 'radial-gradient(circle at 20% 30%, rgba(255,255,255,0.35) 0 1px, transparent 1px), radial-gradient(circle at 70% 60%, rgba(255,255,255,0.25) 0 1px, transparent 1px)',
    backgroundSize: '9px 9px, 14px 14px',
  },
};

function Section({ title, children, defaultOpen = true }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const titleId = useId();
  const contentId = useId();

  return (
    <div className="border-b border-white/10 last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen(value => !value)}
        className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-white/90 hover:bg-white/[0.04]"
      >
        <span id={titleId}>{title}</span>
        <span aria-hidden="true" className="text-white/35">{open ? '▲' : '▼'}</span>
      </button>
      {open && <FieldLabelContext.Provider value={titleId}><div id={contentId} className="space-y-3 px-4 pb-4">{children}</div></FieldLabelContext.Provider>}
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  const labelId = useId();
  return (
    <FieldLabelContext.Provider value={labelId}><div>
      <span id={labelId} className="mb-1.5 block text-[11px] font-medium text-white/58">
        {label}
        {hint && <span className="ml-1 text-white/32">({hint})</span>}
      </span>
      {children}
    </div></FieldLabelContext.Provider>
  );
}

function InputText({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  const labelId = useContext(FieldLabelContext);
  return (
    <input
      type="text"
      aria-labelledby={labelId}
      value={value}
      onChange={event => onChange(event.target.value)}
      placeholder={placeholder}
      className="w-full rounded-md border border-white/12 bg-white/[0.06] px-2.5 py-2 text-xs text-white placeholder-white/25 outline-none transition-colors focus:border-violet-400"
    />
  );
}

function InputRange({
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
  const [draft, setDraft] = useState(value);
  const isInteractingRef = useRef(false);
  const { schedule, flush } = useFrameCoalescer(onChange);

  useEffect(() => {
    if (!isInteractingRef.current) setDraft(value);
  }, [value]);

  const flushValue = (next: number) => {
    setDraft(next);
    schedule(next);
    flush();
    isInteractingRef.current = false;
  };

  return (
    <div className="flex items-center gap-2">
      <input
        type="range"
        aria-labelledby={labelId}
        min={min}
        max={max}
        step={step}
        value={draft}
        onPointerDown={() => { isInteractingRef.current = true; }}
        onChange={event => {
          const next = Number(event.target.value);
          setDraft(next);
          schedule(next);
        }}
        onPointerUp={event => flushValue(Number(event.currentTarget.value))}
        onPointerCancel={event => flushValue(Number(event.currentTarget.value))}
        onKeyUp={event => flushValue(Number(event.currentTarget.value))}
        onBlur={event => flushValue(Number(event.currentTarget.value))}
        className="min-w-0 flex-1 accent-violet-500"
      />
      <span className="w-14 shrink-0 text-right text-[11px] text-white/60">{draft}{unit}</span>
    </div>
  );
}

function isValidHexColor(value: string): boolean {
  return /^#[\da-f]{6}$/iu.test(value);
}

function InputColor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const labelId = useContext(FieldLabelContext);
  const [draft, setDraft] = useState(value);
  const isEditingRef = useRef(false);
  const { schedule, flush } = useFrameCoalescer(onChange);

  useEffect(() => {
    if (!isEditingRef.current) setDraft(value);
  }, [value]);

  const scheduleTextValue = (next: string) => {
    setDraft(next);
    const color = normalizeCssColor(next);
    if (color) schedule(color);
  };
  const flushTextValue = (next: string) => {
    const color = normalizeCssColor(next);
    if (color) { schedule(color); setDraft(color); }
    else setDraft(value);
    flush();
    isEditingRef.current = false;
  };
  const pickerValue = isValidHexColor(draft)
    ? draft
    : isValidHexColor(value) ? value : '#000000';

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
        value={draft}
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

function Select<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: string }>;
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

function Toggle({ value, onChange, label }: { value: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={value}
      onClick={() => onChange(!value)}
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${value ? 'bg-violet-500' : 'bg-white/18'}`}
    >
      <span
        className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${value ? 'translate-x-4' : 'translate-x-0.5'}`}
      />
    </button>
  );
}

function RowToggle({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-md border border-white/[0.06] bg-white/[0.03] px-2.5 py-2">
      <span className="text-[11px] text-white/72">{label}</span>
      <Toggle value={value} onChange={onChange} label={label} />
    </div>
  );
}

function ButtonGrid<T extends string>({
  value,
  options,
  onChange,
  columns = 2,
}: {
  value: T | null;
  options: Array<{ value: T; label: string }>;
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
          className={`min-h-8 rounded-md border px-2 text-[11px] font-medium transition-colors ${
            value === option.value
              ? 'border-violet-300 bg-violet-500/25 text-white'
              : 'border-white/10 bg-white/[0.03] text-white/62 hover:border-white/25 hover:text-white'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function AssetFileInput({ onLoad }: { onLoad: (dataUrl: string) => void }) {
  const labelId = useContext(FieldLabelContext);
  return (
    <input
      type="file"
      aria-labelledby={labelId}
      accept="image/png,image/webp,image/jpeg,image/gif"
      onChange={event => {
        const file = event.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') onLoad(reader.result);
        };
        reader.readAsDataURL(file);
        event.target.value = '';
      }}
      className="block w-full text-[10px] text-white/50 file:mr-2 file:rounded-md file:border-0 file:bg-white/10 file:px-2 file:py-1.5 file:text-[10px] file:text-white/75 hover:file:bg-white/15"
    />
  );
}

function OffsetReset({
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
        Reset
      </button>
    </div>
  );
}

function usePreviewScale(containerRef: React.RefObject<HTMLDivElement | null>, width: number, height: number) {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    if (!containerRef.current) return;
    const observe = new ResizeObserver(entries => {
      const { width: containerWidth, height: containerHeight } = entries[0].contentRect;
      setScale(Math.min(containerWidth / width, containerHeight / height, 1));
    });
    observe.observe(containerRef.current);
    return () => observe.disconnect();
  }, [containerRef, width, height]);

  return scale;
}

export function getPreviewDisplayDimensions(
  width: number,
  height: number,
  fitScale: number,
  zoomPercent: number,
) {
  const scale = fitScale * (zoomPercent / 100);
  return {
    width: width * scale,
    height: height * scale,
    scale,
  };
}

function ConfiguratorDialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={onClose}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      className="m-auto max-h-[88vh] w-[calc(100%_-_2rem)] max-w-2xl overflow-y-auto rounded-lg border border-white/15 bg-slate-950 p-5 text-white backdrop:bg-black/80"
    >
      <div onClick={event => event.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id={titleId} className="text-base font-bold">{title}</h2>
          <button type="button" aria-label="Закрыть окно" className="text-xl text-white/65 hover:text-white" onClick={onClose}>×</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

interface KikuSettingsProps {
  config: OverlayConfig;
  onUpdate: (key: keyof OverlayConfig, value: OverlayConfig[keyof OverlayConfig]) => void;
  onSceneModeChange: (mode: OverlayConfig['kikuSceneMode']) => void;
}

export function KikuSettings({ config, onUpdate, onSceneModeChange }: KikuSettingsProps) {
  return (
    <Section title="Настройки Kiku">
      <Field label="Режим сцены">
        <ButtonGrid
          value={config.kikuSceneMode}
          columns={2}
          onChange={onSceneModeChange}
          options={[
            { value: 'transparent', label: 'Прозрачный чат' },
            { value: 'room', label: 'Комната 1920×1080' },
            { value: 'bubbles', label: 'Только баблы' },
          ]}
        />
      </Field>
      <div className="rounded-md border border-white/10 bg-black/10 px-3 py-2 text-[10px] text-white/55">
        Предпросмотр: {config.previewCanvasWidth}×{config.previewCanvasHeight}
      </div>
      {config.kikuSceneMode === 'transparent' && (
        <Field label="Прозрачность рамки">
          <InputRange value={config.kikuFrameOpacity} onChange={value => onUpdate('kikuFrameOpacity', value)} min={20} max={100} unit="%" />
        </Field>
      )}
      <Field label="Прозрачность карточек">
        <InputRange value={config.kikuDecorationOpacity} onChange={value => onUpdate('kikuDecorationOpacity', value)} min={20} max={100} unit="%" />
      </Field>
      <Field label="Размер текста">
        <InputRange value={config.fontSize} onChange={value => onUpdate('fontSize', value)} min={10} max={18} step={0.5} unit="px" />
      </Field>
      <Field label="Размер имени">
        <InputRange value={config.usernameFontSize} onChange={value => onUpdate('usernameFontSize', value)} min={6} max={18} step={0.25} unit="px" />
      </Field>
      <Field label="Ширина плашки имени">
        <InputRange value={config.kikuNameplateWidth} onChange={value => onUpdate('kikuNameplateWidth', value)} min={60} max={180} unit="px" />
      </Field>
      <Field label="Размер эмодзи">
        <InputRange value={config.emoteSize} onChange={value => onUpdate('emoteSize', value)} min={14} max={24} unit="px" />
      </Field>
      <Field label="Цвет текста">
        <InputColor value={config.textColor} onChange={value => onUpdate('textColor', value)} />
      </Field>
      <Field label="Цвет имени">
        <InputColor value={config.customUsernameColor} onChange={value => onUpdate('customUsernameColor', value)} />
      </Field>
      <p className="rounded-md border border-white/10 bg-black/10 px-3 py-2 text-[10px] leading-relaxed text-white/48">
        Рамка и карточки сохраняют исходную геометрию Illustrator. Размеры текста ограничены безопасным диапазоном, чтобы содержимое не пересекало CHAT, лапы и хвост.
      </p>
    </Section>
  );
}

export function ConfiguratorV2({ onLaunchOverlay }: Props) {
  const [configState, dispatchConfig] = useReducer(configuratorConfigReducer, undefined, () => {
    const params = new URLSearchParams(window.location.search);
    const hasUrlConfig = Object.keys(DEFAULT_CONFIG).some(key => params.has(key));
    return hasUrlConfig
      ? { config: parseConfigFromSearch(window.location.search), savedBeforeKiku: null }
      : readSavedConfiguratorState(getBrowserStorage(window));
  });
  const { config } = configState;
  const [activeTab, setActiveTab] = useState<ConfiguratorTabId>(getDefaultConfiguratorTab().id);
  const [activeRecipe, setActiveRecipe] = useState<StarterRecipeId | null>(null);
  const [previewMode, setPreviewMode] = useState<'live' | 'demo'>('demo');
  const [previewBg, setPreviewBg] = useState<PreviewBg>('checker');
  const [previewZoom, setPreviewZoom] = useState(100);
  const [demoMessages, setDemoMessages] = useState<ChatMessage[]>(DEMO_MESSAGES);
  const [simRunning, setSimRunning] = useState(true);
  const [chatInput, setChatInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [copyNotice, setCopyNotice] = useState('');
  const [showReadme, setShowReadme] = useState(false);
  const [storageWarning, setStorageWarning] = useState(false);
  const [transfer, setTransfer] = useState<{ kind: 'copy' | 'import'; title: string } | null>(null);
  const [transferText, setTransferText] = useState('');
  const [transferError, setTransferError] = useState('');
  const [documentVisible, setDocumentVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState === 'visible',
  );
  const simIntervalRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);

  const setConfig = useCallback((update: SetStateAction<OverlayConfig>) => {
    setActiveRecipe(null);
    dispatchConfig({ type: 'update', update });
  }, []);

  useEffect(() => {
    return startConfiguratorAutosave(() => {
      setStorageWarning(!saveOverlayConfig(getBrowserStorage(window), config, configState.savedBeforeKiku));
    }, window, document);
  }, [config, configState.savedBeforeKiku]);

  const update = useCallback(<K extends keyof OverlayConfig>(key: K, value: OverlayConfig[K]) => {
    setConfig(prev => ({ ...prev, [key]: value }));
  }, []);

  const handlePreviewConfigUpdate = useCallback((patch: Partial<OverlayConfig>) => {
    setConfig(prev => ({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      setDocumentVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  useEffect(() => {
    if (previewMode !== 'demo' || !simRunning || !documentVisible) return;

    let stopped = false;
    const scheduleNext = () => {
      const delay = 1500 + Math.random() * 2500;
      simIntervalRef.current = setTimeout(() => {
        if (stopped) return;
        setDemoMessages(prev => [...prev, getRandomDemoMessage()].slice(-config.maxMessages));
        scheduleNext();
      }, delay);
    };
    scheduleNext();

    return () => {
      stopped = true;
      if (simIntervalRef.current) clearTimeout(simIntervalRef.current);
      simIntervalRef.current = null;
    };
  }, [config.maxMessages, documentVisible, previewMode, simRunning]);

  const { messages: liveMessages, status } = useTwitchChat({
    channel: previewMode === 'live' ? config.channel : '',
    maxMessages: config.maxMessages,
    hideBots: config.hideBots,
    hideCommands: config.hideCommands,
  });

  const effectiveConfig = useMemo(() => resolveEffectiveOverlayConfig(config), [config]);
  const isKiku = config.theme === 'kiku';
  const scale = usePreviewScale(previewContainerRef, effectiveConfig.previewCanvasWidth, effectiveConfig.previewCanvasHeight);
  const previewDisplay = getPreviewDisplayDimensions(
    effectiveConfig.previewCanvasWidth,
    effectiveConfig.previewCanvasHeight,
    scale,
    previewZoom,
  );
  const diagnostics = useMemo(() => buildConfigDiagnostics(effectiveConfig), [effectiveConfig]);
  const allTabs = getVisibleConfiguratorTabs('full');
  const focusedTabs = getVisibleConfiguratorTabs('focused');
  const activeTabMeta = allTabs.find(tab => tab.id === activeTab) ?? getDefaultConfiguratorTab();
  const activeSections = new Set(activeTabMeta.sectionIds);
  const has = (sectionId: string) => activeSections.has(sectionId);

  const applyTheme = useCallback((theme: OverlayConfig['theme']) => {
    setActiveRecipe(null);
    dispatchConfig({ type: 'theme', theme });
  }, []);

  const applyPack = useCallback((pack: OverlayConfig['stylePack']) => {
    setConfig(prev => applyStylePack(prev, pack));
  }, []);

  const applyScene = useCallback((profile: OverlayConfig['sceneProfile']) => {
    setConfig(prev => applySceneProfile(prev, profile));
  }, []);

  const applyVisualAssets = useCallback((pack: OverlayConfig['visualAssetPack']) => {
    setConfig(prev => applyVisualAssetPack(prev, pack));
  }, []);

  const applyMessagePreset = useCallback((preset: OverlayConfig['messageStylePreset']) => {
    setConfig(prev => applyMessageStylePreset(prev, preset));
  }, []);

  const applyStarterRecipe = useCallback((recipeId: StarterRecipeId) => {
    setActiveRecipe(recipeId);
    dispatchConfig({ type: 'recipe', recipeId });
  }, []);

  const overlayUrl = useMemo(
    () => buildOverlayUrl(window.location.href, effectiveConfig),
    [effectiveConfig],
  );

  const showCopiedState = useCallback((title: string) => {
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    setCopied(title === 'URL для OBS');
    setCopyNotice(`${title} скопирован.`);
    copiedTimerRef.current = setTimeout(() => {
      setCopied(false);
      setCopyNotice('');
      copiedTimerRef.current = null;
    }, 1800);
  }, []);

  useEffect(() => () => {
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
  }, []);

  const copyText = useCallback(async (text: string, title: string) => {
    if (await tryCopyText(text, navigator.clipboard)) {
      showCopiedState(title);
      return;
    }
    setTransferText(text);
    setTransferError('Автоматическое копирование недоступно. Выделите текст и нажмите Ctrl+C или ⌘C.');
    setTransfer({ kind: 'copy', title });
  }, [showCopiedState]);

  const copyUrl = useCallback(() => copyText(overlayUrl, 'URL для OBS'), [overlayUrl, copyText]);

  const exportJson = useCallback(async () => {
    await copyText(JSON.stringify(config, null, 2), 'Экспорт JSON');
  }, [config, copyText]);

  const importJson = useCallback(async () => {
    setTransferText('');
    setTransferError('');
    setTransfer({ kind: 'import', title: 'Импорт JSON' });
    try { setTransferText(await navigator.clipboard.readText()); }
    catch { setTransferError('Вставьте JSON вручную с помощью Ctrl+V или ⌘V.'); }
  }, []);

  const applyImportedJson = () => {
    try {
      const parsed: unknown = JSON.parse(transferText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('JSON должен содержать объект с настройками оверлея.');
      }
      dispatchConfig({ type: 'import', input: parsed as Record<string, unknown> });
      setActiveRecipe(null);
      setTransfer(null);
    } catch (error) {
      setTransferError(error instanceof SyntaxError ? 'Не удалось прочитать JSON. Проверьте скобки, кавычки и запятые.' : (error as Error).message);
    }
  };

  const submitChatInput = useCallback(() => {
    const text = chatInput.trim();
    if (!text) return;
    const msg: ChatMessage = {
      id: `custom_${Date.now()}`,
      username: 'you',
      displayName: 'You',
      color: '#9146ff',
      message: text,
      badges: [],
      emotes: parseDemoEmotes(text),
      timestamp: Date.now(),
      isSubscriber: false,
      isMod: false,
      isVip: false,
      isBroadcaster: false,
      isAction: false,
    };
    setDemoMessages(prev => [...prev, msg].slice(-config.maxMessages));
    setChatInput('');
  }, [chatInput, config.maxMessages]);

  const injectMessage = useCallback((overrides: Partial<ChatMessage>) => {
    const base = getRandomDemoMessage();
    const injected = applyDemoMessageOverrides(base, { ...overrides, id: `inject_${Date.now()}` });
    setDemoMessages(prev => [...prev, injected].slice(-config.maxMessages));
  }, [config.maxMessages]);

  return (
    <div className="configurator-app flex min-h-screen w-screen min-w-0 flex-col bg-slate-950 text-white sm:h-screen">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-black/35 px-5 py-3">
        <div className="min-w-0">
          <h1 className="text-sm font-bold leading-none text-white">TwitchChatOverlay</h1>
          <p className="mt-1 text-[10px] text-white/42">Конфигуратор оверлея для OBS</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowReadme(true)}
            className="rounded-md border border-white/15 px-3 py-2 text-xs text-white/72 hover:border-white/30 hover:text-white"
          >
            README
          </button>
          <button
            type="button"
            onClick={() => onLaunchOverlay(effectiveConfig)}
            className="rounded-md bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-500"
          >
            Открыть оверлей
          </button>
        </div>
      </header>

      <div className="configurator-workspace configurator-scroll-area min-h-0 flex-1 overflow-hidden">
        <main className="flex min-w-0 flex-col overflow-hidden">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-black/18 px-3 py-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-white/38">Превью</span>
              <button
                type="button"
                aria-pressed={previewMode === 'demo'}
                onClick={() => setPreviewMode('demo')}
                className={`rounded-md px-2 py-1 text-[11px] ${previewMode === 'demo' ? 'bg-violet-600 text-white' : 'text-white/55 hover:bg-white/8 hover:text-white'}`}
              >
                Демо
              </button>
              <button
                type="button"
                aria-pressed={previewMode === 'live'}
                onClick={() => setPreviewMode('live')}
                className={`rounded-md px-2 py-1 text-[11px] ${previewMode === 'live' ? 'bg-violet-600 text-white' : 'text-white/55 hover:bg-white/8 hover:text-white'}`}
              >
                Живой
              </button>
              {previewMode === 'live' && (
                <span className={`rounded px-1.5 py-0.5 text-[10px] ${status === 'connected' ? 'bg-emerald-500/18 text-emerald-300' : status === 'connecting' ? 'bg-amber-500/18 text-amber-300' : 'bg-red-500/18 text-red-300'}`}>
                  {status === 'connected' ? 'OK' : status === 'connecting' ? '...' : 'Off'}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-1">
              <span className="mr-1 text-[10px] text-white/30">Фон</span>
              {([
                { id: 'checker', label: '□', title: 'Прозрачность' },
                { id: 'dark', label: '■', title: 'Тёмный фон' },
                { id: 'bright', label: '☼', title: 'Светлая сцена' },
                { id: 'chroma', label: '▣', title: 'Хромакей' },
                { id: 'game', label: '◆', title: 'Игровой фон' },
                { id: 'noise', label: '▦', title: 'Шумная сцена' },
              ] as Array<{ id: PreviewBg; label: string; title: string }>).map(bg => (
                <button
                  key={bg.id}
                  type="button"
                  title={bg.title}
                  aria-label={bg.title}
                  aria-pressed={previewBg === bg.id}
                  onClick={() => setPreviewBg(bg.id)}
                  className={`h-7 w-7 rounded-md border text-xs ${previewBg === bg.id ? 'border-violet-300 bg-violet-500/25 text-white' : 'border-white/12 text-white/58 hover:border-white/30'}`}
                >
                  {bg.label}
                </button>
              ))}
              <span className="ml-1 text-[10px] text-white/22">{effectiveConfig.previewCanvasWidth}×{effectiveConfig.previewCanvasHeight}</span>
              <span className="mx-1 h-4 w-px bg-white/10" />
              <button
                type="button"
                aria-label="Уменьшить предпросмотр"
                onClick={() => setPreviewZoom(value => Math.max(75, value - 25))}
                className="h-7 w-7 rounded-md border border-white/12 text-xs text-white/58 hover:border-white/30 hover:text-white"
              >
                −
              </button>
              <button
                type="button"
                title="Вписать предпросмотр"
                aria-label="Вписать предпросмотр"
                onClick={() => setPreviewZoom(100)}
                className="h-7 min-w-12 rounded-md border border-white/12 px-1.5 text-[10px] text-white/65 hover:border-white/30 hover:text-white"
              >
                {previewZoom}%
              </button>
              <button
                type="button"
                aria-label="Увеличить предпросмотр"
                onClick={() => setPreviewZoom(value => Math.min(200, value + 25))}
                className="h-7 w-7 rounded-md border border-white/12 text-xs text-white/58 hover:border-white/30 hover:text-white"
              >
                +
              </button>
            </div>
          </div>

          {previewMode === 'demo' && (
            <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-white/[0.06] bg-black/12 px-3 py-2">
              <button
                type="button"
                onClick={() => setSimRunning(value => !value)}
                aria-pressed={simRunning}
                className={`rounded-md border px-2 py-1 text-[11px] ${simRunning ? 'border-amber-400/35 bg-amber-400/12 text-amber-300' : 'border-emerald-400/35 bg-emerald-400/12 text-emerald-300'}`}
              >
                {simRunning ? 'Пауза' : 'Старт'}
              </button>
              <button type="button" onClick={() => setDemoMessages([])} className="rounded-md border border-white/10 px-2 py-1 text-[11px] text-white/55 hover:text-white">
                Очистить
              </button>
              <span className="ml-1 text-[10px] text-white/28">Событие</span>
              {([
                ['sub', 'Саб'],
                ['resub', 'Ресаб'],
                ['massgift', 'Гифт×10'],
                ['bits', 'Bits'],
              ] as const).map(([event, label]) => (
                <button
                  key={event}
                  type="button"
                  onClick={() => setDemoMessages(prev => [...prev, makeSpecialEvent(event)].slice(-config.maxMessages))}
                  className="rounded-md border border-violet-300/24 px-2 py-1 text-[10px] text-violet-200 hover:bg-violet-500/12"
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => injectMessage({ isMod: true, badges: [{ type: 'moderator', version: '1' }], message: 'Следите за правилами чата! HeyGuys', displayName: 'Moderator' })}
                className="rounded-md border border-emerald-300/24 px-2 py-1 text-[10px] text-emerald-200 hover:bg-emerald-500/12"
              >
                Мод
              </button>
              <button
                type="button"
                onClick={() => injectMessage({ message: 'LUL LUL LUL LUL LUL', displayName: 'SpamBot' })}
                className="rounded-md border border-red-300/24 px-2 py-1 text-[10px] text-red-200 hover:bg-red-500/12"
              >
                Спам
              </button>
            </div>
          )}

          <div ref={previewContainerRef} className="configurator-preview configurator-scroll-area min-h-[360px] flex-1 overflow-auto sm:min-h-0">
            <div className="grid min-h-full min-w-full place-items-center">
              <div
                style={{
                  width: previewDisplay.width,
                  height: previewDisplay.height,
                  flexShrink: 0,
                  position: 'relative',
                  borderRadius: 8,
                  overflow: 'hidden',
                  boxShadow: '0 0 0 1px rgba(255,255,255,0.1), 0 20px 60px rgba(0,0,0,0.5)',
                }}
              >
                <div
                  style={{
                    width: effectiveConfig.previewCanvasWidth,
                    height: effectiveConfig.previewCanvasHeight,
                    transform: `scale(${previewDisplay.scale})`,
                    transformOrigin: 'top left',
                    position: 'relative',
                  }}
                >
                  {previewBg === 'checker' ? (
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        zIndex: 0,
                        backgroundImage: 'linear-gradient(45deg,#333 25%,transparent 25%),linear-gradient(-45deg,#333 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#333 75%),linear-gradient(-45deg,transparent 75%,#333 75%)',
                        backgroundSize: '16px 16px',
                        backgroundPosition: '0 0,0 8px,8px -8px,-8px 0',
                        opacity: 0.4,
                      }}
                    />
                  ) : (
                    <div style={{ position: 'absolute', inset: 0, zIndex: 0, ...PREVIEW_BG_STYLES[previewBg] }} />
                  )}
                  <div style={{ position: 'absolute', inset: 0, zIndex: 1 }}>
                    <KikuStage config={effectiveConfig}>
                      <ChatOverlay
                        config={effectiveConfig}
                        isPreview
                        previewScale={previewDisplay.scale}
                        externalMessages={previewMode === 'live' ? liveMessages : demoMessages}
                        onUpdateConfig={handlePreviewConfigUpdate}
                      />
                    </KikuStage>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {previewMode === 'demo' && (
            <div className="flex shrink-0 gap-2 border-t border-white/[0.06] bg-black/20 px-3 py-2">
              <input
                type="text"
                aria-label="Тестовое сообщение"
                value={chatInput}
                onChange={event => setChatInput(event.target.value)}
                onKeyDown={event => { if (event.key === 'Enter') submitChatInput(); }}
                placeholder="Тест-сообщение..."
                className="min-w-0 flex-1 rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-2 text-xs text-white outline-none placeholder-white/22 focus:border-violet-400"
              />
              <button
                type="button"
                onClick={submitChatInput}
                disabled={!chatInput.trim()}
                className="rounded-md bg-violet-600 px-3 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-35"
              >
                Enter
              </button>
            </div>
          )}

          <div className="shrink-0 border-t border-white/10 bg-black/30 px-3 py-3">
            <p className="mb-1.5 text-[10px] font-semibold uppercase text-white/38">URL для OBS Browser Source</p>
            <div className="flex gap-2">
              <input
                readOnly
                aria-label="URL для OBS Browser Source"
                value={overlayUrl}
                onClick={event => event.currentTarget.select()}
                className="min-w-0 flex-1 rounded-md border border-white/10 bg-black/35 px-2.5 py-2 font-mono text-[11px] text-white/55 outline-none"
              />
              <button
                type="button"
                onClick={copyUrl}
                className={`rounded-md px-3 py-2 text-xs font-semibold ${copied ? 'bg-emerald-600 text-white' : 'bg-violet-600 text-white hover:bg-violet-500'}`}
              >
                {copied ? 'Скопировано' : 'Копировать'}
              </button>
            </div>
            {copyNotice && <p role="status" className="mt-2 text-[11px] text-emerald-300">{copyNotice}</p>}
            {storageWarning && <p role="status" className="mt-2 text-[11px] text-amber-200">Автосохранение недоступно. Текущие настройки работают; сохраните их через Export JSON.</p>}
          </div>
        </main>

        <aside className="configurator-inspector flex min-h-0 flex-col border-l border-white/10 bg-slate-900/72">
          <div className="shrink-0 border-b border-white/10 p-3">
            <div className="mb-2 grid grid-cols-5 gap-1">
              {focusedTabs.map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-md border px-1.5 py-2 text-[10px] font-semibold ${activeTab === tab.id ? 'border-violet-300 bg-violet-500/25 text-white' : 'border-white/10 bg-white/[0.03] text-white/58 hover:border-white/24 hover:text-white'}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-pressed={activeTab === 'advanced'}
              onClick={() => setActiveTab('advanced')}
              className={`w-full rounded-md border px-2 py-1.5 text-[10px] ${activeTab === 'advanced' ? 'border-violet-300 bg-violet-500/20 text-white' : 'border-white/10 text-white/46 hover:border-white/24 hover:text-white'}`}
            >
              Точная настройка и диагностика
            </button>
          </div>

          <div className="configurator-scroll-area min-h-0 flex-1 overflow-y-auto">
            <div className="border-b border-white/10 px-4 py-3">
              <p className="text-xs font-semibold text-white">{activeTabMeta.label}</p>
              <p className="mt-1 text-[10px] text-white/36">{activeTabMeta.sectionIds.length} блока</p>
            </div>

            {isKiku && (
              <div className="border-b border-rose-200/15 bg-rose-200/[0.05] px-4 py-3">
                <p className="text-[11px] font-semibold text-rose-100">Kiku защищает авторский стиль</p>
                <p className="mt-1 text-[10px] leading-relaxed text-rose-100/55">
                  Несовместимые скины и эффекты отключены. Ниже доступны только параметры, которые корректно работают с этим пресетом.
                </p>
              </div>
            )}

            {isKiku && (
              <KikuSettings
                config={effectiveConfig}
                onUpdate={(key, value) => setConfig(prev => ({ ...prev, [key]: value }))}
                onSceneModeChange={mode => setConfig(prev => applyKikuSceneMode(prev, mode))}
              />
            )}

            {has('connection') && (
              <Section title="Подключение">
                <Field label="Twitch канал" hint="без #">
                  <InputText
                    value={config.channel}
                    onChange={value => update('channel', value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                    placeholder="например: xqc"
                  />
                </Field>
              </Section>
            )}

            {has('recipes') && (
              <Section title="Готовые сочетания">
                <ButtonGrid
                  value={activeRecipe}
                  options={STARTER_RECIPES.map(recipe => ({ value: recipe.id, label: recipe.label }))}
                  onChange={applyStarterRecipe}
                  columns={2}
                />
              </Section>
            )}

            {has('scene') && !isKiku && (
              <Section title="Сцена">
                <ButtonGrid
                  value={config.sceneProfile}
                  onChange={applyScene}
                  options={[
                    { value: 'custom', label: 'Custom' },
                    { value: 'gameplay', label: 'Gameplay' },
                    { value: 'chatting', label: 'Chatting' },
                    { value: 'brb', label: 'BRB' },
                    { value: 'horizontal', label: 'Ticker' },
                  ]}
                />
              </Section>
            )}

            {has('asset-pack') && !isKiku && (
              <Section title="Asset pack">
                <ButtonGrid value={config.visualAssetPack} onChange={applyVisualAssets} options={VISUAL_ASSET_PACK_OPTIONS} />
              </Section>
            )}

            {has('theme') && (
              <Section title="Тема">
                <ButtonGrid
                  value={config.theme}
                  onChange={applyTheme}
                  columns={3}
                  options={CONFIGURATOR_THEME_OPTIONS}
                />
              </Section>
            )}

            {has('message-preset') && !isKiku && (
              <Section title="Vibe и пресет пузыря">
                <Field label="Vibe pack">
                  <ButtonGrid
                    value={config.stylePack}
                    onChange={applyPack}
                    options={[
                      { value: 'none', label: 'None' },
                      { value: 'softStudio', label: 'Studio' },
                      { value: 'sterileBroadcast', label: 'Sterile' },
                      { value: 'cozyCafe', label: 'Cafe' },
                      { value: 'lofiDusk', label: 'Lo-fi' },
                      { value: 'botanicalGlass', label: 'Botanic' },
                      { value: 'editorialInk', label: 'Editorial' },
                      { value: 'pastelCloud', label: 'Pastel' },
                    ]}
                  />
                </Field>
                <Field label="Message preset">
                  <ButtonGrid
                    value={config.messageStylePreset}
                    onChange={applyMessagePreset}
                    options={[
                      { value: 'classic', label: 'Classic' },
                      { value: 'glassRibbon', label: 'Glass' },
                      { value: 'neonFrame', label: 'Glow' },
                      { value: 'softPill', label: 'Soft' },
                      { value: 'minimalInk', label: 'Ink' },
                      { value: 'terminal', label: 'Mono' },
                    ]}
                  />
                </Field>
              </Section>
            )}

            {has('bubble-background') && !isKiku && (
              <Section title="Фон сообщения">
                <Field label="Тип фона">
                  <Select
                    value={config.bubbleBackgroundMode}
                    onChange={value => update('bubbleBackgroundMode', value)}
                    options={[
                      { value: 'solid', label: 'Заливка' },
                      { value: 'gradient', label: 'Градиент' },
                      { value: 'glass', label: 'Стекло' },
                      { value: 'none', label: 'Без фона' },
                    ]}
                  />
                </Field>
                {config.bubbleBackgroundMode !== 'gradient' && config.bubbleBackgroundMode !== 'none' && (
                  <Field label="Цвет фона">
                    <InputColor value={config.messageBg} onChange={value => update('messageBg', value)} />
                  </Field>
                )}
                {config.bubbleBackgroundMode === 'gradient' && (
                  <>
                    <Field label="Градиент: начало">
                      <InputColor value={config.messageGradientStart} onChange={value => update('messageGradientStart', value)} />
                    </Field>
                    <Field label="Градиент: конец">
                      <InputColor value={config.messageGradientEnd} onChange={value => update('messageGradientEnd', value)} />
                    </Field>
                    <Field label="Угол градиента">
                      <InputRange value={config.messageGradientAngle} onChange={value => update('messageGradientAngle', value)} min={0} max={360} unit="°" />
                    </Field>
                  </>
                )}
                <Field label="Прозрачность">
                  <InputRange value={config.messageBgOpacity} onChange={value => update('messageBgOpacity', value)} min={0} max={100} unit="%" />
                </Field>
                <Field label="Blur">
                  <InputRange value={config.backdropBlur} onChange={value => update('backdropBlur', value)} min={0} max={20} unit="px" />
                </Field>
                <Field label="Скругление">
                  <InputRange value={config.messageBorderRadius} onChange={value => update('messageBorderRadius', value)} min={0} max={30} unit="px" />
                </Field>
                <Field label="Отступы">
                  <InputRange value={config.messagePadding} onChange={value => update('messagePadding', value)} min={4} max={24} unit="px" />
                </Field>
                <Field label="Расстояние">
                  <InputRange value={config.messageGap} onChange={value => update('messageGap', value)} min={0} max={24} unit="px" />
                </Field>
                <Field label="Макс. ширина">
                  <InputRange value={config.maxMessageWidth} onChange={value => update('maxMessageWidth', value)} min={40} max={100} unit="%" />
                </Field>
                <Field label="Тень пузыря">
                  <Select
                    value={config.messageShadow}
                    onChange={value => update('messageShadow', value)}
                    options={[
                      { value: 'none', label: 'Нет' },
                      { value: 'soft', label: 'Мягкая' },
                      { value: 'deep', label: 'Глубокая' },
                      { value: 'glow', label: 'Свечение' },
                      { value: 'whiteGlow', label: 'Белое свечение' },
                    ]}
                  />
                </Field>
                <RowToggle label="Наклон сообщений" value={config.enableMessageTilt} onChange={value => update('enableMessageTilt', value)} />
                <RowToggle label="Зернистая текстура" value={config.messageBackgroundNoise} onChange={value => update('messageBackgroundNoise', value)} />
                <Field label="Паттерн">
                  <Select
                    value={config.messagePattern}
                    onChange={value => update('messagePattern', value)}
                    options={[
                      { value: 'none', label: 'Нет' },
                      { value: 'dots', label: 'Точки' },
                      { value: 'scanlines', label: 'Scanlines' },
                      { value: 'diagonal', label: 'Диагональ' },
                    ]}
                  />
                </Field>
                <RowToggle label="Анимировать градиент" value={config.animatedGradient} onChange={value => update('animatedGradient', value)} />
                {config.bubbleBackgroundMode === 'gradient' && config.animatedGradient && (
                  <Field label="Длительность цикла">
                    <InputRange value={config.messageGradientSpeed} onChange={value => update('messageGradientSpeed', value)} min={4} max={40} unit="с" />
                  </Field>
                )}
              </Section>
            )}

            {has('typography') && !isKiku && (
              <Section title="Текст и ник" defaultOpen={false}>
                <Field label="Шрифт">
                  <Select
                    value={config.fontFamily}
                    onChange={value => update('fontFamily', value)}
                    options={[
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
                    ]}
                  />
                </Field>
                <Field label="Размер">
                  <InputRange value={config.fontSize} onChange={value => update('fontSize', value)} min={10} max={32} unit="px" />
                </Field>
                <Field label="Жирность">
                  <Select
                    value={config.fontWeight}
                    onChange={value => update('fontWeight', value)}
                    options={[
                      { value: '300', label: 'Light' },
                      { value: '400', label: 'Normal' },
                      { value: '500', label: 'Medium' },
                      { value: '600', label: 'Semibold' },
                      { value: '700', label: 'Bold' },
                      { value: '800', label: 'ExtraBold' },
                    ]}
                  />
                </Field>
                <Field label="Межстрочный интервал">
                  <InputRange value={config.lineHeight} onChange={value => update('lineHeight', value)} min={1} max={2.5} step={0.1} />
                </Field>
                <Field label="Межбуквенный интервал">
                  <InputRange value={config.letterSpacing} onChange={value => update('letterSpacing', value)} min={0} max={5} step={0.5} unit="px" />
                </Field>
                <Field label="Выравнивание">
                  <ButtonGrid
                    value={config.textAlign}
                    onChange={value => update('textAlign', value)}
                    columns={3}
                    options={[
                      { value: 'left', label: 'Left' },
                      { value: 'center', label: 'Center' },
                      { value: 'right', label: 'Right' },
                    ]}
                  />
                </Field>
                <RowToggle label="Имя на отдельной строке" value={config.usernameOnSeparateLine} onChange={value => update('usernameOnSeparateLine', value)} />
                <RowToggle label="Градиент для ников" value={config.nicknameGradient} onChange={value => update('nicknameGradient', value)} />
                <Field label="Размер имени" hint="0 = как текст">
                  <InputRange value={config.usernameFontSize} onChange={value => update('usernameFontSize', value)} min={0} max={34} unit="px" />
                </Field>
                <Field label="Жирность имени">
                  <Select
                    value={config.usernameFontWeight}
                    onChange={value => update('usernameFontWeight', value)}
                    options={[
                      { value: '400', label: 'Normal' },
                      { value: '500', label: 'Medium' },
                      { value: '600', label: 'Semibold' },
                      { value: '700', label: 'Bold' },
                      { value: '800', label: 'ExtraBold' },
                      { value: '900', label: 'Black' },
                    ]}
                  />
                </Field>
                <Field label="Регистр имени">
                  <Select
                    value={config.usernameTextTransform}
                    onChange={value => update('usernameTextTransform', value)}
                    options={[
                      { value: 'none', label: 'Без изменений' },
                      { value: 'uppercase', label: 'UPPERCASE' },
                      { value: 'lowercase', label: 'lowercase' },
                      { value: 'capitalize', label: 'Capitalize' },
                    ]}
                  />
                </Field>
                <Field label="Трекинг имени">
                  <InputRange value={config.usernameLetterSpacing} onChange={value => update('usernameLetterSpacing', value)} min={0} max={4} step={0.1} unit="px" />
                </Field>
                <Field label="Макс. строк" hint="0 = без лимита">
                  <InputRange value={config.messageMaxLines} onChange={value => update('messageMaxLines', value)} min={0} max={8} />
                </Field>
                <Field label="Прозрачность текста">
                  <InputRange value={config.messageTextOpacity} onChange={value => update('messageTextOpacity', value)} min={30} max={100} unit="%" />
                </Field>
                <Field label="Акцент текста">
                  <Select
                    value={config.bodyEmphasis}
                    onChange={value => update('bodyEmphasis', value)}
                    options={[
                      { value: 'none', label: 'Нет' },
                      { value: 'firstWord', label: 'Первое слово' },
                      { value: 'mentions', label: 'Упоминания' },
                    ]}
                  />
                </Field>
                <RowToggle label="Имя в капсуле" value={config.usernamePill} onChange={value => update('usernamePill', value)} />
                {config.usernamePill && (
                  <>
                    <Field label="Фон капсулы">
                      <InputColor value={config.usernamePillBg} onChange={value => update('usernamePillBg', value)} />
                    </Field>
                    <Field label="Прозрачность капсулы">
                      <InputRange value={config.usernamePillOpacity} onChange={value => update('usernamePillOpacity', value)} min={0} max={100} unit="%" />
                    </Field>
                  </>
                )}
              </Section>
            )}

            {has('colors') && !isKiku && (
              <Section title="Цвета" defaultOpen={false}>
                <Field label="Цвет текста">
                  <InputColor value={config.textColor} onChange={value => update('textColor', value)} />
                </Field>
                <Field label="Цвет имён">
                  <Select
                    value={config.usernameColor}
                    onChange={value => update('usernameColor', value)}
                    options={[
                      { value: 'twitch', label: 'Цвет Twitch' },
                      { value: 'custom', label: 'Свой цвет' },
                    ]}
                  />
                </Field>
                {config.usernameColor === 'custom' && (
                  <Field label="Свой цвет имён">
                    <InputColor value={config.customUsernameColor} onChange={value => update('customUsernameColor', value)} />
                  </Field>
                )}
                <Field label="Коррекция имени">
                  <Select
                    value={config.usernameColorCorrection}
                    onChange={value => update('usernameColorCorrection', value)}
                    options={[
                      { value: 'none', label: 'Нет' },
                      { value: 'boost', label: 'Ярче' },
                      { value: 'soften', label: 'Мягче' },
                    ]}
                  />
                </Field>
                <Field label="Второй цвет имени">
                  <InputColor value={config.usernameGradientEnd} onChange={value => update('usernameGradientEnd', value)} />
                </Field>
                <Field label="Тень текста">
                  <Select
                    value={config.textShadow}
                    onChange={value => update('textShadow', value)}
                    options={[
                      { value: 'none', label: 'Нет' },
                      { value: 'dark', label: 'Тёмная' },
                      { value: 'glow', label: 'Свечение' },
                    ]}
                  />
                </Field>
                {config.textShadow !== 'none' && (
                  <Field label="Интенсивность">
                    <InputRange value={config.textGlowIntensity} onChange={value => update('textGlowIntensity', value)} min={1} max={4} step={0.5} />
                  </Field>
                )}
                {config.textShadow === 'glow' && (
                  <Field label="Цвет свечения">
                    <InputColor value={config.glowColor} onChange={value => update('glowColor', value)} />
                  </Field>
                )}
                <Field label="Обводка текста">
                  <InputRange value={config.messageTextStrokeWidth} onChange={value => update('messageTextStrokeWidth', value)} min={0} max={3} step={0.5} unit="px" />
                </Field>
                {config.messageTextStrokeWidth > 0 && (
                  <Field label="Цвет обводки">
                    <InputColor value={config.messageTextStrokeColor} onChange={value => update('messageTextStrokeColor', value)} />
                  </Field>
                )}
              </Section>
            )}

            {has('bubble-frame') && !isKiku && (
              <Section title="Рамки" defaultOpen={false}>
                <RowToggle label="Акцент-рамка слева" value={config.messageBorderLeft} onChange={value => update('messageBorderLeft', value)} />
                <Field label="Тип акцента">
                  <Select
                    value={config.accentVariant}
                    onChange={value => update('accentVariant', value)}
                    options={[
                      { value: 'solid', label: 'Solid' },
                      { value: 'gradient', label: 'Gradient' },
                      { value: 'animated', label: 'Animated' },
                      { value: 'corner', label: 'Corner' },
                      { value: 'underline', label: 'Underline' },
                    ]}
                  />
                </Field>
                <Field label="Источник акцента">
                  <Select
                    value={config.accentColorSource}
                    onChange={value => update('accentColorSource', value)}
                    options={[
                      { value: 'custom', label: 'Свой цвет' },
                      { value: 'username', label: 'Цвет ника' },
                      { value: 'role', label: 'Роль/событие' },
                    ]}
                  />
                </Field>
                <RowToggle label="Уголок-акцент" value={config.cornerAccent} onChange={value => update('cornerAccent', value)} />
                <RowToggle label="Подчёркивать имя" value={config.underlineUsername} onChange={value => update('underlineUsername', value)} />
                <Field label="Толщина рамки">
                  <InputRange value={config.messageBorderWidth} onChange={value => update('messageBorderWidth', value)} min={0} max={6} unit="px" />
                </Field>
                {(config.messageBorderLeft || config.messageBorderWidth > 0) && (
                  <Field label="Цвет рамки">
                    <InputColor value={config.messageBorderColor} onChange={value => update('messageBorderColor', value)} />
                  </Field>
                )}
              </Section>
            )}

            {has('roles') && !isKiku && (
              <Section title="Подсветка ролей" defaultOpen={false}>
                <Field label="Интенсивность ролей">
                  <Select
                    value={config.roleStyleIntensity}
                    onChange={value => update('roleStyleIntensity', value)}
                    options={[
                      { value: 'off', label: 'Off' },
                      { value: 'low', label: 'Low' },
                      { value: 'medium', label: 'Medium' },
                      { value: 'high', label: 'High' },
                    ]}
                  />
                </Field>
                <RowToggle label="Подсветка подписчиков" value={config.highlightSubs} onChange={value => update('highlightSubs', value)} />
                {config.highlightSubs && <Field label="Фон подписчика"><InputColor value={config.subHighlightColor} onChange={value => update('subHighlightColor', value)} /></Field>}
                <RowToggle label="Подсветка модераторов" value={config.highlightMods} onChange={value => update('highlightMods', value)} />
                {config.highlightMods && <Field label="Фон модератора"><InputColor value={config.modHighlightColor} onChange={value => update('modHighlightColor', value)} /></Field>}
                <RowToggle label="Подсветка VIP" value={config.highlightVips} onChange={value => update('highlightVips', value)} />
                {config.highlightVips && <Field label="Фон VIP"><InputColor value={config.vipHighlightColor} onChange={value => update('vipHighlightColor', value)} /></Field>}
              </Section>
            )}

            {has('bubble-skin') && !isKiku && (
              <Section title="Bubble skin">
                <Field label="Asset pack">
                  <ButtonGrid value={config.visualAssetPack} onChange={applyVisualAssets} options={VISUAL_ASSET_PACK_OPTIONS} />
                </Field>
                <Field label="Bubble skin">
                  <Select value={config.bubbleSkinPreset} onChange={value => update('bubbleSkinPreset', value)} options={BUBBLE_SKIN_OPTIONS} />
                </Field>
                {config.bubbleSkinPreset === 'custom' && (
                  <>
                    <Field label="Custom bubble URL">
                      <InputText value={config.bubbleSkinCustomUrl} onChange={value => update('bubbleSkinCustomUrl', value)} placeholder="https://... или data:image/..." />
                    </Field>
                    <Field label="Upload bubble">
                      <AssetFileInput onLoad={value => update('bubbleSkinCustomUrl', value)} />
                    </Field>
                  </>
                )}
                {config.bubbleSkinPreset !== 'none' && (
                  <>
                    <Field label="Прозрачность">
                      <InputRange value={config.bubbleSkinOpacity} onChange={value => update('bubbleSkinOpacity', value)} min={0} max={100} unit="%" />
                    </Field>
                    <Field label="Outset">
                      <InputRange value={config.bubbleSkinOutset} onChange={value => update('bubbleSkinOutset', value)} min={0} max={24} unit="px" />
                    </Field>
                    <Field label="Offset">
                      <OffsetReset
                        x={config.bubbleSkinOffsetX}
                        y={config.bubbleSkinOffsetY}
                        onReset={() => { update('bubbleSkinOffsetX', 0); update('bubbleSkinOffsetY', 0); }}
                      />
                    </Field>
                  </>
                )}
              </Section>
            )}

            {has('message-decoration') && !isKiku && (
              <Section title="Message decoration" defaultOpen={false}>
                <Field label="Decoration">
                  <Select value={config.messageDecorationPreset} onChange={value => update('messageDecorationPreset', value)} options={MESSAGE_DECORATION_OPTIONS} />
                </Field>
                {config.messageDecorationPreset === 'custom' && (
                  <>
                    <Field label="Custom asset URL">
                      <InputText value={config.messageDecorationCustomUrl} onChange={value => update('messageDecorationCustomUrl', value)} placeholder="https://... или data:image/..." />
                    </Field>
                    <Field label="Upload asset">
                      <AssetFileInput onLoad={value => update('messageDecorationCustomUrl', value)} />
                    </Field>
                  </>
                )}
                {config.messageDecorationPreset !== 'none' && (
                  <>
                    <Field label="Позиция">
                      <Select
                        value={config.messageDecorationPosition}
                        onChange={value => update('messageDecorationPosition', value)}
                        options={[
                          { value: 'left', label: 'Left' },
                          { value: 'right', label: 'Right' },
                          { value: 'top-left', label: 'Top left' },
                          { value: 'top-right', label: 'Top right' },
                          { value: 'bottom-left', label: 'Bottom left' },
                          { value: 'bottom-right', label: 'Bottom right' },
                        ]}
                      />
                    </Field>
                    <Field label="Offset">
                      <OffsetReset
                        x={config.messageDecorationOffsetX}
                        y={config.messageDecorationOffsetY}
                        onReset={() => { update('messageDecorationOffsetX', 0); update('messageDecorationOffsetY', 0); }}
                      />
                    </Field>
                    <Field label="Размер">
                      <InputRange value={config.messageDecorationSize} onChange={value => update('messageDecorationSize', value)} min={24} max={120} unit="px" />
                    </Field>
                    <Field label="Прозрачность">
                      <InputRange value={config.messageDecorationOpacity} onChange={value => update('messageDecorationOpacity', value)} min={0} max={100} unit="%" />
                    </Field>
                  </>
                )}
              </Section>
            )}

            {has('frame-decoration') && !isKiku && (
              <Section title="Frame decoration" defaultOpen={false}>
                <Field label="Decoration">
                  <Select value={config.chatFrameDecorationPreset} onChange={value => update('chatFrameDecorationPreset', value)} options={CHAT_FRAME_DECORATION_OPTIONS} />
                </Field>
                {config.chatFrameDecorationPreset === 'custom' && (
                  <>
                    <Field label="Custom frame URL">
                      <InputText value={config.chatFrameDecorationCustomUrl} onChange={value => update('chatFrameDecorationCustomUrl', value)} placeholder="https://... или data:image/..." />
                    </Field>
                    <Field label="Upload frame">
                      <AssetFileInput onLoad={value => update('chatFrameDecorationCustomUrl', value)} />
                    </Field>
                  </>
                )}
                {config.chatFrameDecorationPreset !== 'none' && (
                  <>
                    <Field label="Позиция">
                      <Select
                        value={config.chatFrameDecorationPosition}
                        onChange={value => update('chatFrameDecorationPosition', value)}
                        options={[
                          { value: 'top-left', label: 'Top left' },
                          { value: 'top-right', label: 'Top right' },
                          { value: 'bottom-left', label: 'Bottom left' },
                          { value: 'bottom-right', label: 'Bottom right' },
                          { value: 'center-left', label: 'Center left' },
                          { value: 'center-right', label: 'Center right' },
                        ]}
                      />
                    </Field>
                    <Field label="Offset">
                      <OffsetReset
                        x={config.chatFrameDecorationOffsetX}
                        y={config.chatFrameDecorationOffsetY}
                        onReset={() => { update('chatFrameDecorationOffsetX', 0); update('chatFrameDecorationOffsetY', 0); }}
                      />
                    </Field>
                    <Field label="Размер">
                      <InputRange value={config.chatFrameDecorationSize} onChange={value => update('chatFrameDecorationSize', value)} min={60} max={260} unit="px" />
                    </Field>
                    <Field label="Прозрачность">
                      <InputRange value={config.chatFrameDecorationOpacity} onChange={value => update('chatFrameDecorationOpacity', value)} min={0} max={100} unit="%" />
                    </Field>
                  </>
                )}
              </Section>
            )}

            {has('events') && !isKiku && (
              <Section title="События">
                <Field label="Шаблон события">
                  <Select value={config.eventCardTemplate} onChange={value => update('eventCardTemplate', value)} options={[{ value: 'compact', label: 'Compact' }, { value: 'banner', label: 'Banner' }, { value: 'hero', label: 'Hero' }]} />
                </Field>
                <Field label="Event label">
                  <Select value={config.eventLabelMode} onChange={value => update('eventLabelMode', value)} options={[{ value: 'iconText', label: 'Icon + text' }, { value: 'text', label: 'Text only' }, { value: 'icon', label: 'Icon only' }]} />
                </Field>
                <Field label="Множитель времени">
                  <InputRange value={config.eventDurationMultiplier} onChange={value => update('eventDurationMultiplier', value)} min={1} max={4} step={0.25} />
                </Field>
                <RowToggle label="Hero для важных событий" value={config.heroEvents} onChange={value => update('heroEvents', value)} />
                <RowToggle label="Премиум сабы/ресабы" value={config.enableSubStyles} onChange={value => update('enableSubStyles', value)} />
                <RowToggle label="Акцент модераторов" value={config.enableModStyles} onChange={value => update('enableModStyles', value)} />
                <RowToggle label="Премиум стример" value={config.enableBroadcasterStyle} onChange={value => update('enableBroadcasterStyle', value)} />
                <RowToggle label="Карточки Bits" value={config.enableBitsStyles} onChange={value => update('enableBitsStyles', value)} />
                <RowToggle label="Shimmer" value={config.enableShimmer} onChange={value => update('enableShimmer', value)} />
                <RowToggle label="Радужная рамка" value={config.enableRainbowBorder} onChange={value => update('enableRainbowBorder', value)} />
                <RowToggle label="Частицы при появлении" value={config.enableParticles} onChange={value => update('enableParticles', value)} />
              </Section>
            )}

            {has('motion') && (
              <Section title="Анимации" defaultOpen={false}>
                {!isKiku && (
                  <>
                    <Field label="Motion preset">
                      <Select value={config.motionPreset} onChange={value => update('motionPreset', value)} options={[{ value: 'soft', label: 'Soft' }, { value: 'snap', label: 'Snap' }, { value: 'arcade', label: 'Arcade' }]} />
                    </Field>
                    <Field label="Reveal sequence">
                      <Select value={config.revealSequence} onChange={value => update('revealSequence', value)} options={[{ value: 'whole', label: 'Целиком' }, { value: 'staggered', label: 'По частям' }]} />
                    </Field>
                  </>
                )}
                <Field label="Появление">
                  <Select value={config.animationIn} onChange={value => update('animationIn', value)} options={[{ value: 'none', label: 'Нет' }, { value: 'fadeIn', label: 'Fade' }, { value: 'slideLeft', label: 'Slide left' }, { value: 'slideRight', label: 'Slide right' }, { value: 'slideUp', label: 'Slide up' }, { value: 'popIn', label: 'Pop' }, { value: 'bounceIn', label: 'Bounce' }]} />
                </Field>
                <Field label="Исчезновение">
                  <Select value={config.animationOut} onChange={value => update('animationOut', value)} options={[{ value: 'none', label: 'Нет' }, { value: 'fadeOut', label: 'Fade' }, { value: 'slideOutLeft', label: 'Left' }, { value: 'slideOutRight', label: 'Right' }, { value: 'shrinkOut', label: 'Shrink' }]} />
                </Field>
                <Field label="Скорость">
                  <InputRange value={config.animationSpeed} onChange={value => update('animationSpeed', value)} min={100} max={1000} step={20} unit="мс" />
                </Field>
                {!isKiku && (
                  <Field label="Частицы">
                    <Select value={config.particleMode} onChange={value => update('particleMode', value)} options={[{ value: 'off', label: 'Off' }, { value: 'roles', label: 'Роли' }, { value: 'events', label: 'События' }, { value: 'all', label: 'Все' }]} />
                  </Field>
                )}
                <RowToggle label="Reduced motion" value={config.reducedMotion} onChange={value => update('reducedMotion', value)} />
              </Section>
            )}

            {has('filters') && (
              <Section title="Фильтры" defaultOpen={false}>
                <RowToggle label="Сжатие спама эмоутов" value={config.enableSpamCollapse} onChange={value => update('enableSpamCollapse', value)} />
                <RowToggle label="Склеивать автора" value={config.collapseSameUser} onChange={value => update('collapseSameUser', value)} />
                <RowToggle label="Приоритет событий/ролей" value={config.priorityMode} onChange={value => update('priorityMode', value)} />
                <RowToggle label="Скрывать ботов" value={config.hideBots} onChange={value => update('hideBots', value)} />
                <RowToggle label="Скрывать команды (!)" value={config.hideCommands} onChange={value => update('hideCommands', value)} />
                <RowToggle label="Показывать время" value={config.showTimestamp} onChange={value => update('showTimestamp', value)} />
                <Field label="Ссылки">
                  <Select value={config.linkHandling} onChange={value => update('linkHandling', value)} options={[{ value: 'show', label: 'Показывать' }, { value: 'hide', label: 'Скрывать' }, { value: 'replace', label: 'Заменять' }]} />
                </Field>
                {config.linkHandling === 'replace' && <Field label="Текст замены"><InputText value={config.linkReplacement} onChange={value => update('linkReplacement', value)} /></Field>}
                <RowToggle label="Подсвечивать упоминания" value={config.highlightMentions} onChange={value => update('highlightMentions', value)} />
                {config.highlightMentions && (
                  <>
                    <Field label="Ник для упоминаний">
                      <InputText value={config.streamerName} onChange={value => update('streamerName', value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} placeholder="имя канала" />
                    </Field>
                    <Field label="Цвет упоминания">
                      <InputColor value={config.mentionColor} onChange={value => update('mentionColor', value)} />
                    </Field>
                  </>
                )}
              </Section>
            )}

            {has('badges-emotes') && (
              <Section title="Эмоуты и бейджи" defaultOpen={false}>
                <RowToggle label="Показывать эмоуты" value={config.showEmotes} onChange={value => update('showEmotes', value)} />
                {config.showEmotes && <Field label="Размер эмоутов"><InputRange value={config.emoteSize} onChange={value => update('emoteSize', value)} min={16} max={56} unit="px" /></Field>}
                <Field label="Множитель emote-only">
                  <InputRange value={config.emoteOnlyScale} onChange={value => update('emoteOnlyScale', value)} min={1} max={3} step={0.1} />
                </Field>
                {!isKiku && (
                  <>
                    <RowToggle label="Показывать бейджи" value={config.showBadges} onChange={value => update('showBadges', value)} />
                    <Field label="Стиль бейджей">
                      <Select value={config.badgeStyle} onChange={value => update('badgeStyle', value)} options={[{ value: 'native', label: 'Native' }, { value: 'mono', label: 'Mono' }, { value: 'hidden', label: 'Hidden' }, { value: 'grouped', label: 'Grouped' }]} />
                    </Field>
                    <Field label="Позиция бейджей">
                      <Select value={config.badgePosition} onChange={value => update('badgePosition', value)} options={[{ value: 'beforeName', label: 'Перед именем' }, { value: 'aboveName', label: 'Над именем' }, { value: 'right', label: 'Справа' }]} />
                    </Field>
                    {config.showBadges && <Field label="Размер бейджей"><InputRange value={config.badgeSize} onChange={value => update('badgeSize', value)} min={12} max={28} unit="px" /></Field>}
                    <Field label="Прозрачность бейджей">
                      <InputRange value={config.badgeOpacity} onChange={value => update('badgeOpacity', value)} min={20} max={100} unit="%" />
                    </Field>
                  </>
                )}
              </Section>
            )}

            {has('layout') && (
              <Section title="Компоновка">
                {!isKiku && (
                  <>
                    <Field label="Шаблон">
                      <Select value={config.layoutTemplate} onChange={value => update('layoutTemplate', value)} options={[{ value: 'classicBubble', label: 'Classic Bubble' }, { value: 'streamerCard', label: 'Streamer Card' }, { value: 'compactLine', label: 'Compact Line' }, { value: 'eventFirst', label: 'Event First' }, { value: 'bentoPriority', label: 'Bento Priority' }, { value: 'smsBubble', label: 'SMS Bubble' }]} />
                    </Field>
                    <Field label="Плотность">
                      <Select value={config.density} onChange={value => update('density', value)} options={[{ value: 'compact', label: 'Compact' }, { value: 'normal', label: 'Normal' }, { value: 'relaxed', label: 'Relaxed' }]} />
                    </Field>
                    <Field label="Стиль разметки">
                      <Select value={config.layoutStyle} onChange={value => update('layoutStyle', value)} options={[{ value: 'vertical', label: 'Вертикальный' }, { value: 'inline', label: 'Inline' }, { value: 'bento', label: 'Bento' }]} />
                    </Field>
                  </>
                )}
                <Field label="Направление">
                  <Select value={config.direction} onChange={value => update('direction', value)} options={[{ value: 'bottom-to-top', label: 'Снизу вверх' }, { value: 'top-to-bottom', label: 'Сверху вниз' }]} />
                </Field>
                <Field label="Макс. сообщений">
                  <InputRange value={config.maxMessages} onChange={value => update('maxMessages', value)} min={3} max={50} />
                </Field>
                <Field label="Скрывать через" hint="0 = никогда">
                  <InputRange value={config.hideAfter} onChange={value => update('hideAfter', value)} min={0} max={120} unit="с" />
                </Field>
                {(!isKiku || config.kikuSceneMode === 'transparent') && (
                  <>
                    <Field label="Якорь">
                      <Select value={config.chatAnchor} onChange={value => update('chatAnchor', value)} options={[{ value: 'bottom-left', label: 'Bottom left' }, { value: 'bottom-right', label: 'Bottom right' }, { value: 'top-left', label: 'Top left' }, { value: 'top-right', label: 'Top right' }, { value: 'center-left', label: 'Center left' }, { value: 'center-right', label: 'Center right' }]} />
                    </Field>
                    <Field label="Safe area X">
                      <InputRange value={config.safeAreaX} onChange={value => update('safeAreaX', value)} min={0} max={80} unit="px" />
                    </Field>
                    <Field label="Safe area Y">
                      <InputRange value={config.safeAreaY} onChange={value => update('safeAreaY', value)} min={0} max={80} unit="px" />
                    </Field>
                  </>
                )}
                {!isKiku && (
                  <>
                    <Field label="Preview width">
                      <InputRange value={config.previewCanvasWidth} onChange={value => update('previewCanvasWidth', value)} min={240} max={2000} step={20} unit="px" />
                    </Field>
                    <Field label="Preview height">
                      <InputRange value={config.previewCanvasHeight} onChange={value => update('previewCanvasHeight', value)} min={160} max={1200} step={20} unit="px" />
                    </Field>
                  </>
                )}
              </Section>
            )}

            {has('chat-frame') && !isKiku && (
              <Section title="Контейнер чата" defaultOpen={false}>
                <Field label="Frame style">
                  <Select value={config.chatFrameStyle} onChange={value => update('chatFrameStyle', value)} options={[{ value: 'none', label: 'None' }, { value: 'subtle', label: 'Subtle' }, { value: 'glass', label: 'Glass' }, { value: 'solid', label: 'Solid' }]} />
                </Field>
                <Field label="Frame background">
                  <InputColor value={config.chatFrameBg} onChange={value => update('chatFrameBg', value)} />
                </Field>
                <Field label="Frame opacity">
                  <InputRange value={config.chatFrameOpacity} onChange={value => update('chatFrameOpacity', value)} min={0} max={100} unit="%" />
                </Field>
                <Field label="Frame padding">
                  <InputRange value={config.chatFramePadding} onChange={value => update('chatFramePadding', value)} min={0} max={32} unit="px" />
                </Field>
                <Field label="Frame radius">
                  <InputRange value={config.chatFrameRadius} onChange={value => update('chatFrameRadius', value)} min={0} max={36} unit="px" />
                </Field>
                <Field label="Frame border">
                  <InputColor value={config.chatFrameBorderColor} onChange={value => update('chatFrameBorderColor', value)} />
                </Field>
              </Section>
            )}

            {has('readability') && (
              <Section title="Читаемость" defaultOpen={false}>
                <Field label="Readability mode">
                  <Select value={config.readabilityMode} onChange={value => update('readabilityMode', value)} options={[{ value: 'off', label: 'Off' }, { value: 'safe', label: 'OBS Safe' }, { value: 'highContrast', label: 'High contrast' }]} />
                </Field>
                <RowToggle label="Contrast guard" value={config.contrastGuard} onChange={value => update('contrastGuard', value)} />
                <Field label="Мин. размер шрифта">
                  <InputRange value={config.minReadableFontSize} onChange={value => update('minReadableFontSize', value)} min={10} max={24} unit="px" />
                </Field>
                <Field label="Длинные слова">
                  <Select value={config.longWordMode} onChange={value => update('longWordMode', value)} options={[{ value: 'wrap', label: 'Wrap' }, { value: 'break', label: 'Break' }, { value: 'truncate', label: 'Truncate' }]} />
                </Field>
              </Section>
            )}

            {has('export') && (
              <Section title="Экспорт">
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={copyUrl} className="rounded-md bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-500">Copy URL</button>
                  <button type="button" onClick={() => onLaunchOverlay(effectiveConfig)} className="rounded-md border border-white/14 px-3 py-2 text-xs text-white/75 hover:border-white/30 hover:text-white">Open</button>
                  <button type="button" onClick={exportJson} className="rounded-md border border-white/14 px-3 py-2 text-xs text-white/75 hover:border-white/30 hover:text-white">Export JSON</button>
                  <button type="button" onClick={importJson} className="rounded-md border border-white/14 px-3 py-2 text-xs text-white/75 hover:border-white/30 hover:text-white">Import JSON</button>
                </div>
                {diagnostics.length > 0 && (
                  <div className="space-y-1">
                    {diagnostics.map((item, index) => (
                      <p key={`${item.type}_${index}`} className={`text-[10px] leading-snug ${item.severity === 'danger' ? 'text-red-300' : item.severity === 'warning' ? 'text-amber-300' : 'text-white/45'}`}>
                        {item.type}: {item.message}
                      </p>
                    ))}
                  </div>
                )}
              </Section>
            )}

            {has('diagnostics') && (
              <Section title="Diagnostics">
                <RowToggle label="Показывать diagnostics" value={config.showDiagnostics} onChange={value => update('showDiagnostics', value)} />
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={exportJson} className="rounded-md border border-white/14 px-3 py-2 text-xs text-white/75 hover:border-white/30 hover:text-white">Export JSON</button>
                  <button type="button" onClick={importJson} className="rounded-md border border-white/14 px-3 py-2 text-xs text-white/75 hover:border-white/30 hover:text-white">Import JSON</button>
                </div>
                <div className="space-y-1">
                  {diagnostics.length === 0 ? (
                    <p className="text-[10px] text-emerald-300/80">Diagnostics clean</p>
                  ) : diagnostics.map((item, index) => (
                    <p key={`${item.type}_${index}`} className={`text-[10px] leading-snug ${item.severity === 'danger' ? 'text-red-300' : item.severity === 'warning' ? 'text-amber-300' : 'text-white/45'}`}>
                      {item.type}: {item.message}
                    </p>
                  ))}
                </div>
              </Section>
            )}
          </div>
        </aside>
      </div>

      {showReadme && (
        <ConfiguratorDialog title="Как использовать оверлей в OBS" onClose={() => setShowReadme(false)}>
            <div className="space-y-4 text-sm text-white/72">
              <p>Настройте канал, стиль, ассеты и параметры OBS, затем скопируйте URL Browser Source.</p>
              <ol className="list-inside list-decimal space-y-1">
                <li>В OBS добавьте Browser Source.</li>
                <li>Вставьте URL из нижней панели.</li>
                <li>Укажите Width и Height как в превью.</li>
                <li>Включите shutdown source when not visible.</li>
              </ol>
              <p>Канал указывайте без # и без ссылки. «Живой» предпросмотр показывает сообщения этого канала; «Демо» позволяет проверить оформление и события.</p>
              <p>На локальной странице браузер может ограничить доступ к буферу обмена. Если автоматическое копирование не работает, появится текстовое поле: выделите текст и скопируйте его вручную.</p>
              <p>Export JSON сохраняет настройки в буфер обмена или показывает их для ручного копирования. Сохраните JSON в текстовый файл. Import JSON позволяет вставить его обратно; частичный объект меняет только указанные настройки.</p>
              <p>Настройки сохраняются в этом браузере автоматически. При переносе на другой компьютер используйте JSON. После изменения конфигурации обновите URL источника OBS.</p>
            </div>
        </ConfiguratorDialog>
      )}
      {transfer && (
        <ConfiguratorDialog title={transfer.title} onClose={() => setTransfer(null)}>
          <textarea
            autoFocus
            aria-label={transfer.kind === 'import' ? 'JSON для импорта' : 'Текст для ручного копирования'}
            readOnly={transfer.kind === 'copy'}
            value={transferText}
            onFocus={event => { if (transfer.kind === 'copy') event.currentTarget.select(); }}
            onChange={event => { setTransferText(event.target.value); setTransferError(''); }}
            rows={12}
            className="w-full rounded-md border border-white/20 bg-black/30 p-3 font-mono text-xs text-white outline-none focus:border-violet-400"
          />
          {transferError && <p role="status" className="mt-2 text-xs text-amber-200">{transferError}</p>}
          {transfer.kind === 'import' && (
            <button type="button" onClick={applyImportedJson} disabled={!transferText.trim()} className="mt-3 rounded-md bg-violet-600 px-4 py-2 text-sm disabled:opacity-40">Применить настройки</button>
          )}
        </ConfiguratorDialog>
      )}
    </div>
  );
}
