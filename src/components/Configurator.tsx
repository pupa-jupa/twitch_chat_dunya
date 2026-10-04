import { useState, useCallback, useRef, useEffect } from 'react';
import { ChatMessage, OverlayConfig, DEFAULT_CONFIG } from '../types/chat';
import { ChatOverlay } from './ChatOverlay';
import { useTwitchChat } from '../hooks/useTwitchChat';
import { applyDemoMessageOverrides, DEMO_MESSAGES, getRandomDemoMessage, parseDemoEmotes, makeSpecialEvent } from './DemoMessages';
import {
  applyVisualAssetPack,
  BUBBLE_SKIN_OPTIONS,
  CHAT_FRAME_DECORATION_OPTIONS,
  MESSAGE_DECORATION_OPTIONS,
  VISUAL_ASSET_PACK_OPTIONS,
} from '../utils/chatSkinAssets';
import { applyMessageStylePreset } from '../utils/messageStyleEngine';
import { applySceneProfile, applyStylePack, applyThemePreset, buildConfigDiagnostics } from '../utils/overlayConfigTools';

// ─── Small UI components ────────────────────────────────────────────────────

interface SectionProps {
  title: string;
  icon: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}

function Section({ title, icon, children, defaultOpen = true }: SectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border border-white/10 rounded-lg overflow-hidden mb-2">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-3 py-2 bg-white/5 hover:bg-white/10 transition-colors text-left"
      >
        <span className="flex items-center gap-1.5 font-semibold text-white text-[11px]">
          <span>{icon}</span> {title}
        </span>
        <span className="text-white/40 text-[10px]">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="px-3 py-2.5 space-y-2.5 bg-black/20">
          {children}
        </div>
      )}
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-[11px] text-white/55 mb-1">
        {label}
        {hint && <span className="ml-1 text-white/30 text-[10px]">({hint})</span>}
      </label>
      {children}
    </div>
  );
}

function CategoryLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[9px] text-white/30 uppercase tracking-widest mb-2 mt-3 px-1 first:mt-0">
      {children}
    </p>
  );
}

function InputText({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <input
      type="text"
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full bg-white/10 border border-white/20 rounded px-2.5 py-1.5 text-xs text-white placeholder-white/30 focus:outline-none focus:border-purple-400 transition-colors"
    />
  );
}

function InputRange({ value, onChange, min, max, step = 1, unit = '' }: {
  value: number; onChange: (v: number) => void; min: number; max: number; step?: number; unit?: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="flex-1 accent-purple-500"
      />
      <span className="text-[11px] text-white/60 w-12 text-right shrink-0">{value}{unit}</span>
    </div>
  );
}

function InputColor({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-7 h-7 rounded cursor-pointer border border-white/20 shrink-0"
      />
      <input
        type="text"
        value={value}
        onChange={e => onChange(e.target.value)}
        className="flex-1 bg-white/10 border border-white/20 rounded px-2 py-1 text-[11px] text-white font-mono focus:outline-none focus:border-purple-400 min-w-0"
      />
    </div>
  );
}

function Select<T extends string>({ value, onChange, options }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: string }[];
}) {
  return (
    <select
      value={value}
      onChange={e => onChange(e.target.value as T)}
      className="w-full bg-white/10 border border-white/20 rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-purple-400"
    >
      {options.map(o => (
        <option key={o.value} value={o.value} className="bg-gray-900">{o.label}</option>
      ))}
    </select>
  );
}

function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer">
      <div
        onClick={() => onChange(!value)}
        style={{ width: 32, height: 16, position: 'relative' }}
        className={`rounded-full transition-colors shrink-0 ${value ? 'bg-purple-500' : 'bg-white/20'}`}
      >
        <div
          style={{ width: 12, height: 12, top: 2, position: 'absolute', transition: 'transform 0.15s' }}
          className={`bg-white rounded-full shadow ${value ? 'translate-x-[18px]' : 'translate-x-[2px]'}`}
        />
      </div>
      {label && <span className="text-[11px] text-white/70">{label}</span>}
    </label>
  );
}

function RowToggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[11px] text-white/70">{label}</span>
      <Toggle value={value} onChange={onChange} />
    </div>
  );
}

function AssetFileInput({ onLoad }: { onLoad: (dataUrl: string) => void }) {
  return (
    <input
      type="file"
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
      className="block w-full text-[10px] text-white/50 file:mr-2 file:rounded file:border-0 file:bg-white/10 file:px-2 file:py-1 file:text-[10px] file:text-white/70 hover:file:bg-white/15"
    />
  );
}

// ─── Scale-to-fit preview hook ──────────────────────────────────────────────

/** Returns a CSS transform scale so the preview canvas fits inside the container */
function usePreviewScale(containerRef: React.RefObject<HTMLDivElement | null>, width: number, height: number) {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    if (!containerRef.current) return;
    const observe = new ResizeObserver(entries => {
      const { width: containerWidth, height: containerHeight } = entries[0].contentRect;
      const sx = containerWidth / width;
      const sy = containerHeight / height;
      setScale(Math.min(sx, sy, 1)); // never scale UP
    });
    observe.observe(containerRef.current);
    return () => observe.disconnect();
  }, [containerRef, width, height]);

  return scale;
}

// ─── Main Configurator ──────────────────────────────────────────────────────

interface Props {
  onLaunchOverlay: (config: OverlayConfig) => void;
}

// Preview background presets
type PreviewBg = 'checker' | 'dark' | 'bright' | 'chroma' | 'game' | 'noise';

const PREVIEW_BG_STYLES: Record<PreviewBg, React.CSSProperties> = {
  checker: {},  // handled by checkerboard div
  dark: { background: '#0d0d12' },
  bright: { background: 'linear-gradient(145deg,#f8fafc 0%,#c7d2fe 45%,#fef3c7 100%)' },
  chroma: { background: '#00b140' },
  game: {
    background: 'linear-gradient(160deg,#0a0a1a 0%,#1a0a2e 30%,#0a1a2e 60%,#0a0a1a 100%)',
  },
  noise: {
    backgroundColor: '#334155',
    backgroundImage: 'radial-gradient(circle at 20% 30%, rgba(255,255,255,0.35) 0 1px, transparent 1px), radial-gradient(circle at 70% 60%, rgba(255,255,255,0.25) 0 1px, transparent 1px)',
    backgroundSize: '9px 9px, 14px 14px',
  },
};

export function Configurator({ onLaunchOverlay }: Props) {
  const [config, setConfig] = useState<OverlayConfig>(DEFAULT_CONFIG);
  const [previewMode, setPreviewMode] = useState<'live' | 'demo'>('demo');
  const [copied, setCopied] = useState(false);
  const [showReadme, setShowReadme] = useState(false);

  // ─── Demo simulation engine ─────────────────────────────────────────────────
  const [demoMessages, setDemoMessages] = useState<ChatMessage[]>(DEMO_MESSAGES);
  const [simRunning, setSimRunning] = useState(true);
  const simIntervalRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Background preset for the preview canvas
  const [previewBg, setPreviewBg] = useState<PreviewBg>('checker');

  // Chat input state for custom test messages
  const [chatInput, setChatInput] = useState('');

  // Schedule the next simulated message at a random interval
  const scheduleNext = useCallback(() => {
    const delay = 1500 + Math.random() * 2500; // 1.5s – 4.0s
    simIntervalRef.current = setTimeout(() => {
      if (simRunning) {
        setDemoMessages(prev => {
          const next = [...prev, getRandomDemoMessage()];
          return next.slice(-config.maxMessages);
        });
        scheduleNext();
      }
    }, delay);
  }, [simRunning, config.maxMessages]);

  useEffect(() => {
    if (previewMode !== 'demo') return;
    if (simRunning) {
      scheduleNext();
    }
    return () => {
      if (simIntervalRef.current) clearTimeout(simIntervalRef.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simRunning, previewMode]);

  const clearDemo = useCallback(() => {
    setDemoMessages([]);
  }, []);

  const injectMessage = useCallback((overrides: Partial<ChatMessage>) => {
    const base = getRandomDemoMessage();
    setDemoMessages(prev => {
      const injected = applyDemoMessageOverrides(base, { ...overrides, id: `inject_${Date.now()}` });
      const next = [...prev, injected];
      return next.slice(-config.maxMessages);
    });
  }, [config.maxMessages]);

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

  // ────────────────────────────────────────────────────────────────────────────

  // Single WebSocket connection for live preview — shared with ChatOverlay via externalMessages
  const { messages: liveMessages, status } = useTwitchChat({
    channel: previewMode === 'live' ? config.channel : '',
    maxMessages: config.maxMessages,
    hideBots: config.hideBots,
    hideCommands: config.hideCommands,
  });

  const previewContainerRef = useRef<HTMLDivElement>(null);
  const scale = usePreviewScale(previewContainerRef, config.previewCanvasWidth, config.previewCanvasHeight);
  const diagnostics = buildConfigDiagnostics(config);

  const update = useCallback(<K extends keyof OverlayConfig>(key: K, value: OverlayConfig[K]) => {
    setConfig(prev => ({ ...prev, [key]: value }));
  }, []);

  const applyTheme = useCallback((theme: OverlayConfig['theme']) => {
    setConfig(prev => applyThemePreset(prev, theme));
  }, []);

  const applyMessagePreset = useCallback((preset: OverlayConfig['messageStylePreset']) => {
    setConfig(prev => applyMessageStylePreset(prev, preset));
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

  const exportJson = useCallback(async () => {
    await navigator.clipboard.writeText(JSON.stringify(config, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [config]);

  const importJson = useCallback(async () => {
    const raw = await navigator.clipboard.readText();
    const parsed = JSON.parse(raw) as Partial<OverlayConfig>;
    setConfig(prev => ({ ...prev, ...parsed }));
  }, []);

  const buildOverlayUrl = () => {
    const params = new URLSearchParams();
    Object.entries(config).forEach(([k, v]) => {
      if (v !== undefined && v !== null) params.set(k, String(v));
    });
    params.set('mode', 'overlay');
    return `${window.location.origin}${window.location.pathname}?${params.toString()}`;
  };

  const copyUrl = async () => {
    await navigator.clipboard.writeText(buildOverlayUrl());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="bg-gray-950 text-white flex flex-col" style={{ height: '100vh', overflow: 'hidden' }}>

      {/* ── Header ── */}
      <header className="bg-black/40 border-b border-white/10 px-5 py-2.5 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 bg-purple-600 rounded-lg flex items-center justify-center text-base">💬</div>
          <div>
            <h1 className="text-sm font-bold text-white leading-none">TwitchChatOverlay</h1>
            <p className="text-[10px] text-white/40 mt-0.5">Конфигуратор оверлея для OBS</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowReadme(true)}
            className="px-2.5 py-1.5 text-xs border border-white/20 rounded hover:bg-white/10 transition-colors text-white/70"
          >
            📖 README
          </button>
          <button
            onClick={() => onLaunchOverlay(config)}
            className="px-3 py-1.5 text-xs bg-purple-600 hover:bg-purple-500 rounded font-semibold transition-colors"
          >
            🚀 Открыть оверлей
          </button>
        </div>
      </header>

      {/* ── 3-Column Body ── */}
      <div className="flex flex-1 overflow-hidden">

        {/* ── LEFT PANEL ── */}
        <div className="w-60 flex-shrink-0 overflow-y-auto border-r border-white/10 p-2.5 bg-gray-900/50">
          <CategoryLabel>1. Быстрый старт</CategoryLabel>

          <Section title="Подключение" icon="🔗">
            <Field label="Twitch канал" hint="без #">
              <InputText
                value={config.channel}
                onChange={v => update('channel', v.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                placeholder="например: xqc"
              />
            </Field>
          </Section>

          <Section title="Тема" icon="🎨">
            <div className="grid grid-cols-3 gap-1">
              {(['dark', 'glass', 'neon', 'minimal', 'retro', 'light', 'kawaii'] as const).map(t => (
                <button
                  key={t}
                  onClick={() => applyTheme(t)}
                  className={`py-1.5 px-1 text-[10px] rounded border transition-all ${config.theme === t
                    ? 'border-purple-400 bg-purple-600/30 text-white'
                    : 'border-white/10 hover:border-white/30 text-white/60'
                    }`}
                >
                  {{ dark: '🌑 Dark', glass: '🔮 Glass', neon: '⚡ Neon', minimal: '✏️ Min', retro: '👾 Retro', light: '☀️ Light', kawaii: '🐰 Kawaii' }[t]}
                </button>
              ))}
            </div>
          </Section>

          <CategoryLabel>2. Частые правки</CategoryLabel>

          <Section title="Главное оформление" icon="⚡">
            <Field label="Тип фона">
              <Select
                value={config.bubbleBackgroundMode}
                onChange={v => update('bubbleBackgroundMode', v)}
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
                <InputColor value={config.messageBg} onChange={v => update('messageBg', v)} />
              </Field>
            )}
            {config.bubbleBackgroundMode === 'gradient' && (
              <>
                <Field label="Градиент: начало">
                  <InputColor value={config.messageGradientStart} onChange={v => update('messageGradientStart', v)} />
                </Field>
                <Field label="Градиент: конец">
                  <InputColor value={config.messageGradientEnd} onChange={v => update('messageGradientEnd', v)} />
                </Field>
                <RowToggle label="Анимировать градиент" value={config.animatedGradient} onChange={v => update('animatedGradient', v)} />
                {config.animatedGradient && (
                  <Field label="Длительность цикла">
                    <InputRange value={config.messageGradientSpeed} onChange={v => update('messageGradientSpeed', v)} min={4} max={40} unit="с" />
                  </Field>
                )}
              </>
            )}
            <Field label="Прозрачность фона">
              <InputRange value={config.messageBgOpacity} onChange={v => update('messageBgOpacity', v)} min={0} max={100} unit="%" />
            </Field>
            <Field label="Цвет текста">
              <InputColor value={config.textColor} onChange={v => update('textColor', v)} />
            </Field>
            <Field label="Размер текста">
              <InputRange value={config.fontSize} onChange={v => update('fontSize', v)} min={10} max={32} unit="px" />
            </Field>
            <Field label="Скругление">
              <InputRange value={config.messageBorderRadius} onChange={v => update('messageBorderRadius', v)} min={0} max={30} unit="px" />
            </Field>
            <Field label="Отступы">
              <InputRange value={config.messagePadding} onChange={v => update('messagePadding', v)} min={4} max={24} unit="px" />
            </Field>
            <Field label="Readability mode">
              <Select
                value={config.readabilityMode}
                onChange={v => update('readabilityMode', v)}
                options={[
                  { value: 'off', label: 'Off' },
                  { value: 'safe', label: 'OBS Safe' },
                  { value: 'highContrast', label: 'High contrast' },
                ]}
              />
            </Field>
            <RowToggle label="Подчёркивать имя" value={config.underlineUsername} onChange={v => update('underlineUsername', v)} />
          </Section>

          <CategoryLabel>3. Пресеты</CategoryLabel>

          <Section title="Готовые пресеты" icon="🧭">
            <Field label="Vibe pack">
              <div className="grid grid-cols-2 gap-1">
                {([
                  ['none', 'None'],
                  ['softStudio', 'Studio'],
                  ['sterileBroadcast', 'Sterile'],
                  ['cozyCafe', 'Cafe'],
                  ['lofiDusk', 'Lo-fi'],
                  ['botanicalGlass', 'Botanic'],
                  ['editorialInk', 'Editorial'],
                  ['pastelCloud', 'Pastel'],
                ] as const).map(([pack, label]) => (
                  <button
                    key={pack}
                    onClick={() => applyPack(pack)}
                    className={`py-1 px-1 text-[10px] rounded border transition-all ${config.stylePack === pack
                      ? 'border-purple-400 bg-purple-600/30 text-white'
                      : 'border-white/10 hover:border-white/30 text-white/60'
                      }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Scene profile">
              <div className="grid grid-cols-2 gap-1">
                {([
                  ['custom', 'Custom'],
                  ['gameplay', 'Gameplay'],
                  ['chatting', 'Chatting'],
                  ['brb', 'BRB'],
                  ['horizontal', 'Ticker'],
                ] as const).map(([profile, label]) => (
                  <button
                    key={profile}
                    onClick={() => applyScene(profile)}
                    className={`py-1 px-1 text-[10px] rounded border transition-all ${config.sceneProfile === profile
                      ? 'border-purple-400 bg-purple-600/30 text-white'
                      : 'border-white/10 hover:border-white/30 text-white/60'
                      }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </Field>
          </Section>

          <Section title="Ассеты и баблы" icon="🖼️">
            <Field label="Asset pack">
              <div className="grid grid-cols-2 gap-1">
                {VISUAL_ASSET_PACK_OPTIONS.map(({ value, label }) => (
                  <button
                    key={value}
                    onClick={() => applyVisualAssets(value)}
                    className={`py-1 px-1 text-[10px] rounded border transition-all ${config.visualAssetPack === value
                      ? 'border-purple-400 bg-purple-600/30 text-white'
                      : 'border-white/10 hover:border-white/30 text-white/60'
                      }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </Field>

            <Field label="Bubble skin">
              <Select
                value={config.bubbleSkinPreset}
                onChange={v => update('bubbleSkinPreset', v)}
                options={BUBBLE_SKIN_OPTIONS}
              />
            </Field>
            {config.bubbleSkinPreset === 'custom' && (
              <>
                <Field label="Custom bubble URL">
                  <InputText value={config.bubbleSkinCustomUrl} onChange={v => update('bubbleSkinCustomUrl', v)} placeholder="https://... или data:image/webp;base64,..." />
                </Field>
                <Field label="Upload bubble">
                  <AssetFileInput onLoad={dataUrl => update('bubbleSkinCustomUrl', dataUrl)} />
                </Field>
              </>
            )}
            {config.bubbleSkinPreset !== 'none' && (
              <>
                <Field label="Bubble opacity">
                  <InputRange value={config.bubbleSkinOpacity} onChange={v => update('bubbleSkinOpacity', v)} min={0} max={100} unit="%" />
                </Field>
                <Field label="Bubble outset">
                  <InputRange value={config.bubbleSkinOutset} onChange={v => update('bubbleSkinOutset', v)} min={0} max={24} unit="px" />
                </Field>
                <Field label="Bubble offset">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: 11, minWidth: 80 }}>
                      X: {config.bubbleSkinOffsetX ?? 0}px, Y: {config.bubbleSkinOffsetY ?? 0}px
                    </span>
                    <button
                      onClick={() => { update('bubbleSkinOffsetX', 0); update('bubbleSkinOffsetY', 0); }}
                      style={{
                        padding: '3px 10px',
                        fontSize: 11,
                        borderRadius: 6,
                        background: 'rgba(255,255,255,0.08)',
                        color: 'rgba(255,255,255,0.7)',
                        border: '1px solid rgba(255,255,255,0.12)',
                        cursor: 'pointer',
                      }}
                    >
                      Reset offset
                    </button>
                  </div>
                </Field>
              </>
            )}

            <Field label="Message decoration">
              <Select
                value={config.messageDecorationPreset}
                onChange={v => update('messageDecorationPreset', v)}
                options={MESSAGE_DECORATION_OPTIONS}
              />
            </Field>
            {config.messageDecorationPreset === 'custom' && (
              <>
                <Field label="Custom message asset URL">
                  <InputText value={config.messageDecorationCustomUrl} onChange={v => update('messageDecorationCustomUrl', v)} placeholder="https://... или data:image/webp;base64,..." />
                </Field>
                <Field label="Upload message asset">
                  <AssetFileInput onLoad={dataUrl => update('messageDecorationCustomUrl', dataUrl)} />
                </Field>
              </>
            )}
            {config.messageDecorationPreset !== 'none' && (
              <>
                <Field label="Message asset position">
                  <Select
                    value={config.messageDecorationPosition}
                    onChange={v => update('messageDecorationPosition', v)}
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
                <Field label="Fine-tune position (drag in preview)">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: 11, minWidth: 80 }}>
                      X: {config.messageDecorationOffsetX ?? 0}px, Y: {config.messageDecorationOffsetY ?? 0}px
                    </span>
                    <button
                      onClick={() => { update('messageDecorationOffsetX', 0); update('messageDecorationOffsetY', 0); }}
                      style={{
                        padding: '3px 10px',
                        fontSize: 11,
                        borderRadius: 6,
                        background: 'rgba(255,255,255,0.08)',
                        color: 'rgba(255,255,255,0.7)',
                        border: '1px solid rgba(255,255,255,0.12)',
                        cursor: 'pointer',
                      }}
                    >
                      Reset offset
                    </button>
                  </div>
                </Field>
                <Field label="Message asset size">
                  <InputRange value={config.messageDecorationSize} onChange={v => update('messageDecorationSize', v)} min={24} max={120} unit="px" />
                </Field>
                <Field label="Message asset opacity">
                  <InputRange value={config.messageDecorationOpacity} onChange={v => update('messageDecorationOpacity', v)} min={0} max={100} unit="%" />
                </Field>
              </>
            )}

            <Field label="Chat frame decoration">
              <Select
                value={config.chatFrameDecorationPreset}
                onChange={v => update('chatFrameDecorationPreset', v)}
                options={CHAT_FRAME_DECORATION_OPTIONS}
              />
            </Field>
            {config.chatFrameDecorationPreset === 'custom' && (
              <>
                <Field label="Custom frame asset URL">
                  <InputText value={config.chatFrameDecorationCustomUrl} onChange={v => update('chatFrameDecorationCustomUrl', v)} placeholder="https://... или data:image/webp;base64,..." />
                </Field>
                <Field label="Upload frame asset">
                  <AssetFileInput onLoad={dataUrl => update('chatFrameDecorationCustomUrl', dataUrl)} />
                </Field>
              </>
            )}
            {config.chatFrameDecorationPreset !== 'none' && (
              <>
                <Field label="Frame asset position">
                  <Select
                    value={config.chatFrameDecorationPosition}
                    onChange={v => update('chatFrameDecorationPosition', v)}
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
                <Field label="Frame asset offset">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: 11, minWidth: 80 }}>
                      X: {config.chatFrameDecorationOffsetX ?? 0}px, Y: {config.chatFrameDecorationOffsetY ?? 0}px
                    </span>
                    <button
                      onClick={() => { update('chatFrameDecorationOffsetX', 0); update('chatFrameDecorationOffsetY', 0); }}
                      style={{
                        padding: '3px 10px',
                        fontSize: 11,
                        borderRadius: 6,
                        background: 'rgba(255,255,255,0.08)',
                        color: 'rgba(255,255,255,0.7)',
                        border: '1px solid rgba(255,255,255,0.12)',
                        cursor: 'pointer',
                      }}
                    >
                      Reset offset
                    </button>
                  </div>
                </Field>
                <Field label="Frame asset size">
                  <InputRange value={config.chatFrameDecorationSize} onChange={v => update('chatFrameDecorationSize', v)} min={60} max={260} unit="px" />
                </Field>
                <Field label="Frame asset opacity">
                  <InputRange value={config.chatFrameDecorationOpacity} onChange={v => update('chatFrameDecorationOpacity', v)} min={0} max={100} unit="%" />
                </Field>
              </>
            )}
          </Section>

          <Section title="Пресет пузыря" icon="💠">
            <div className="grid grid-cols-2 gap-1">
              {([
                ['classic', 'Classic'],
                ['glassRibbon', 'Glass'],
                ['neonFrame', 'Glow'],
                ['softPill', 'Soft'],
                ['minimalInk', 'Ink'],
                ['terminal', 'Mono'],
              ] as const).map(([preset, label]) => (
                <button
                  key={preset}
                  onClick={() => applyMessagePreset(preset)}
                  className={`py-1.5 px-1 text-[10px] rounded border transition-all ${config.messageStylePreset === preset
                    ? 'border-purple-400 bg-purple-600/30 text-white'
                    : 'border-white/10 hover:border-white/30 text-white/60'
                    }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </Section>

          <CategoryLabel>4. Текст и ник</CategoryLabel>

          <Section title="Шрифт и текст" icon="✍️" defaultOpen={false}>
            <Field label="Шрифт">
              <Select
                value={config.fontFamily}
                onChange={v => update('fontFamily', v)}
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
                  { value: 'Comic Sans MS', label: 'Comic Sans 😅' },
                ]}
              />
            </Field>
            <Field label="Размер">
              <InputRange value={config.fontSize} onChange={v => update('fontSize', v)} min={10} max={32} unit="px" />
            </Field>
            <Field label="Жирность">
              <Select
                value={config.fontWeight}
                onChange={v => update('fontWeight', v)}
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
              <InputRange value={config.lineHeight} onChange={v => update('lineHeight', v)} min={1} max={2.5} step={0.1} />
            </Field>
            <Field label="Межбуквенный интервал">
              <InputRange value={config.letterSpacing} onChange={v => update('letterSpacing', v)} min={-2} max={5} step={0.5} unit="px" />
            </Field>
            <Field label="Выравнивание текста">
              <div className="grid grid-cols-3 gap-1">
                {(['left', 'center', 'right'] as const).map(a => (
                  <button
                    key={a}
                    onClick={() => update('textAlign', a)}
                    className={`py-1 text-[10px] rounded border transition-all ${config.textAlign === a
                      ? 'border-purple-400 bg-purple-600/30 text-white'
                      : 'border-white/10 hover:border-white/30 text-white/60'
                      }`}
                  >
                    {a === 'left' ? '⬅ Лево' : a === 'center' ? '↔ Центр' : 'Право ➡'}
                  </button>
                ))}
              </div>
            </Field>
            <RowToggle label="Имя на отдельной строке" value={config.usernameOnSeparateLine} onChange={v => update('usernameOnSeparateLine', v)} />
            <RowToggle label="Градиент для ников" value={config.nicknameGradient} onChange={v => update('nicknameGradient', v)} />
            <Field label="Размер имени" hint="0 = как текст">
              <InputRange value={config.usernameFontSize} onChange={v => update('usernameFontSize', v)} min={0} max={34} unit="px" />
            </Field>
            <Field label="Жирность имени">
              <Select
                value={config.usernameFontWeight}
                onChange={v => update('usernameFontWeight', v)}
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
                onChange={v => update('usernameTextTransform', v)}
                options={[
                  { value: 'none', label: 'Без изменений' },
                  { value: 'uppercase', label: 'UPPERCASE' },
                  { value: 'lowercase', label: 'lowercase' },
                  { value: 'capitalize', label: 'Capitalize' },
                ]}
              />
            </Field>
            <Field label="Трекинг имени">
              <InputRange value={config.usernameLetterSpacing} onChange={v => update('usernameLetterSpacing', v)} min={-1} max={4} step={0.1} unit="px" />
            </Field>
            <Field label="Макс. строк сообщения" hint="0 = без лимита">
              <InputRange value={config.messageMaxLines} onChange={v => update('messageMaxLines', v)} min={0} max={8} />
            </Field>
            <Field label="Прозрачность текста">
              <InputRange value={config.messageTextOpacity} onChange={v => update('messageTextOpacity', v)} min={30} max={100} unit="%" />
            </Field>
            <Field label="Акцент текста">
              <Select
                value={config.bodyEmphasis}
                onChange={v => update('bodyEmphasis', v)}
                options={[
                  { value: 'none', label: 'Нет' },
                  { value: 'firstWord', label: 'Первое слово' },
                  { value: 'mentions', label: 'Упоминания' },
                ]}
              />
            </Field>
            <RowToggle label="Имя в капсуле" value={config.usernamePill} onChange={v => update('usernamePill', v)} />
            {config.usernamePill && (
              <>
                <Field label="Фон капсулы имени">
                  <InputColor value={config.usernamePillBg} onChange={v => update('usernamePillBg', v)} />
                </Field>
                <Field label="Прозрачность капсулы">
                  <InputRange value={config.usernamePillOpacity} onChange={v => update('usernamePillOpacity', v)} min={0} max={100} unit="%" />
                </Field>
              </>
            )}
          </Section>

          <Section title="Цвета" icon="🌈" defaultOpen={false}>
            <Field label="Цвет текста">
              <InputColor value={config.textColor} onChange={v => update('textColor', v)} />
            </Field>
            <Field label="Цвет имён">
              <Select
                value={config.usernameColor}
                onChange={v => update('usernameColor', v)}
                options={[
                  { value: 'twitch', label: '🎨 Цвет Twitch' },
                  { value: 'custom', label: '✏️ Свой цвет' },
                ]}
              />
            </Field>
            {config.usernameColor === 'custom' && (
              <Field label="Свой цвет имён">
                <InputColor value={config.customUsernameColor} onChange={v => update('customUsernameColor', v)} />
              </Field>
            )}
            <Field label="Коррекция цвета имени">
              <Select
                value={config.usernameColorCorrection}
                onChange={v => update('usernameColorCorrection', v)}
                options={[
                  { value: 'none', label: 'Нет' },
                  { value: 'boost', label: 'Ярче' },
                  { value: 'soften', label: 'Мягче' },
                ]}
              />
            </Field>
            <Field label="Второй цвет градиента имени">
              <InputColor value={config.usernameGradientEnd} onChange={v => update('usernameGradientEnd', v)} />
            </Field>
            <Field label="Тень/Свечение">
              <Select
                value={config.textShadow}
                onChange={v => update('textShadow', v)}
                options={[
                  { value: 'none', label: 'Нет' },
                  { value: 'dark', label: '🌑 Тёмная обводка' },
                  { value: 'glow', label: '✨ Неоновое свечение' },
                ]}
              />
            </Field>
            {config.textShadow !== 'none' && (
              <Field label="Интенсивность свечения/тени">
                <InputRange value={config.textGlowIntensity} onChange={v => update('textGlowIntensity', v)} min={1} max={4} step={0.5} />
              </Field>
            )}
            {config.textShadow === 'glow' && (
              <Field label="Цвет свечения">
                <InputColor value={config.glowColor} onChange={v => update('glowColor', v)} />
              </Field>
            )}
            <Field label="Обводка текста" hint="0 = нет">
              <InputRange value={config.messageTextStrokeWidth} onChange={v => update('messageTextStrokeWidth', v)} min={0} max={3} step={0.5} unit="px" />
            </Field>
            {config.messageTextStrokeWidth > 0 && (
              <Field label="Цвет обводки текста">
                <InputColor value={config.messageTextStrokeColor} onChange={v => update('messageTextStrokeColor', v)} />
              </Field>
            )}
          </Section>
        </div>

        {/* ── CENTER: Preview ── */}
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">

          {/* ── Preview header: mode tabs + background picker ── */}
          <div className="flex items-center justify-between px-3 py-1.5 border-b border-white/10 bg-black/20 flex-shrink-0 gap-2">
            {/* Left: mode tabs */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-white/40">Превью:</span>
              <button
                onClick={() => setPreviewMode('demo')}
                className={`px-2 py-0.5 text-[11px] rounded transition-colors ${previewMode === 'demo' ? 'bg-purple-600 text-white' : 'text-white/50 hover:text-white'}`}
              >
                🎭 Демо
              </button>
              <button
                onClick={() => setPreviewMode('live')}
                className={`px-2 py-0.5 text-[11px] rounded transition-colors ${previewMode === 'live' ? 'bg-purple-600 text-white' : 'text-white/50 hover:text-white'}`}
              >
                📡 Живой
              </button>
              {previewMode === 'live' && (
                <span className={`text-[10px] px-1.5 py-0.5 rounded ${status === 'connected' ? 'bg-green-600/30 text-green-400' : status === 'connecting' ? 'bg-yellow-600/30 text-yellow-400' : 'bg-red-600/30 text-red-400'}`}>
                  {status === 'connected' ? '🟢 OK' : status === 'connecting' ? '🟡 ...' : '🔴 Off'}
                </span>
              )}
            </div>

            {/* Right: background picker */}
            <div className="flex items-center gap-1">
              <span className="text-[10px] text-white/30 mr-0.5">Фон:</span>
              {([
                { id: 'checker', label: '⬜', title: 'Шахматка (прозрачность)' },
                { id: 'dark',    label: '⬛', title: 'Тёмный фон' },
                { id: 'bright',  label: '🌤', title: 'Светлая шумная сцена' },
                { id: 'chroma', label: '🟩', title: 'Хромакей (зелёный)' },
                { id: 'game',   label: '🎮', title: 'Игровой фон' },
                { id: 'noise',  label: '▦', title: 'Шумная сцена для проверки читаемости' },
              ] as { id: PreviewBg; label: string; title: string }[]).map(bg => (
                <button
                  key={bg.id}
                  title={bg.title}
                  onClick={() => setPreviewBg(bg.id)}
                  className={`w-6 h-6 text-xs rounded border transition-all ${previewBg === bg.id ? 'border-purple-400 bg-purple-600/30' : 'border-white/15 hover:border-white/40'}`}
                >
                  {bg.label}
                </button>
              ))}
              <span className="text-[10px] text-white/20 ml-1">{config.previewCanvasWidth}×{config.previewCanvasHeight}</span>
            </div>
          </div>

          {/* ── Demo simulation controls (only in demo mode) ── */}
          {previewMode === 'demo' && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 border-b border-white/5 bg-black/10 flex-shrink-0">
              {/* Play / Pause */}
              <button
                onClick={() => setSimRunning(r => !r)}
                title={simRunning ? 'Приостановить поток сообщений' : 'Запустить поток сообщений'}
                className={`flex items-center gap-1 px-2 py-0.5 text-[11px] rounded border transition-all ${
                  simRunning
                    ? 'border-yellow-500/40 bg-yellow-500/15 text-yellow-300 hover:bg-yellow-500/25'
                    : 'border-green-500/40 bg-green-500/15 text-green-300 hover:bg-green-500/25'
                }`}
              >
                {simRunning ? '⏸ Пауза' : '▶ Старт'}
              </button>

              {/* Clear */}
              <button
                onClick={clearDemo}
                title="Очистить чат"
                className="flex items-center gap-1 px-2 py-0.5 text-[11px] rounded border border-white/10 text-white/50 hover:text-white hover:border-white/30 transition-all"
              >
                🗑 Очистить
              </button>

              <div className="w-px h-4 bg-white/10 mx-0.5" />

              {/* Quick-inject special events — uses makeSpecialEvent for premium card styles */}
              <span className="text-[10px] text-white/30">Событие:</span>
              <button
                onClick={() => { const m = makeSpecialEvent('sub'); setDemoMessages(prev => [...prev, m].slice(-config.maxMessages)); }}
                title="Новая подписка Tier 1 (glassmorphic карточка)"
                className="px-2 py-0.5 text-[10px] rounded border border-purple-400/40 text-purple-300 hover:bg-purple-500/15 transition-all"
              >
                ✨ Саб
              </button>
              <button
                onClick={() => { const m = makeSpecialEvent('resub'); setDemoMessages(prev => [...prev, m].slice(-config.maxMessages)); }}
                title="Продление подписки Tier 2 (6 мес.)"
                className="px-2 py-0.5 text-[10px] rounded border border-indigo-400/40 text-indigo-300 hover:bg-indigo-500/15 transition-all"
              >
                🔄 Ресаб
              </button>
              <button
                onClick={() => { const m = makeSpecialEvent('massgift'); setDemoMessages(prev => [...prev, m].slice(-config.maxMessages)); }}
                title="Массовый подарок 10 сабов (легендарная золотая карточка)"
                className="px-2 py-0.5 text-[10px] rounded border border-yellow-400/40 text-yellow-300 hover:bg-yellow-500/15 transition-all"
              >
                🏆 Гифт×10
              </button>
              <button
                onClick={() => { const m = makeSpecialEvent('bits'); setDemoMessages(prev => [...prev, m].slice(-config.maxMessages)); }}
                title="Bits 1000 (золотая карточка + конфетти)"
                className="px-2 py-0.5 text-[10px] rounded border border-amber-400/40 text-amber-300 hover:bg-amber-500/15 transition-all"
              >
                💰 Bits
              </button>
              <button
                onClick={() => injectMessage({ isMod: true, badges: [{ type: 'moderator', version: '1' }], message: 'Следите за правилами чата! HeyGuys', displayName: 'Moderator' })}
                title="Сообщение модератора (зелёная линия)"
                className="px-2 py-0.5 text-[10px] rounded border border-green-500/30 text-green-400 hover:bg-green-500/15 transition-all"
              >
                🛡 Мод
              </button>
              <button
                onClick={() => injectMessage({ message: 'LUL LUL LUL LUL LUL', displayName: 'SpamBot' })}
                title="Спам эмоутами"
                className="px-2 py-0.5 text-[10px] rounded border border-red-500/30 text-red-400 hover:bg-red-500/15 transition-all"
              >
                💬 Спам
              </button>
            </div>
          )}

          {/* Scale-to-fit preview area */}
          <div
            ref={previewContainerRef}
            className="flex-1 flex items-center justify-center"
            style={{
              overflow: 'hidden',
              background: previewBg === 'checker' ? undefined : undefined,
              // The actual bg is on the inner canvas div below
            }}
          >
            <div
              style={{
                width: config.previewCanvasWidth,
                height: config.previewCanvasHeight,
                transform: `scale(${scale})`,
                transformOrigin: 'center center',
                flexShrink: 0,
                position: 'relative',
                borderRadius: 8,
                overflow: 'hidden',
                boxShadow: '0 0 0 1px rgba(255,255,255,0.1), 0 20px 60px rgba(0,0,0,0.5)',
              }}
            >
              {/* Preview background layer */}
              {previewBg === 'checker' ? (
                <div
                  style={{
                    position: 'absolute', inset: 0, zIndex: 0,
                    backgroundImage: 'linear-gradient(45deg,#333 25%,transparent 25%),linear-gradient(-45deg,#333 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#333 75%),linear-gradient(-45deg,transparent 75%,#333 75%)',
                    backgroundSize: '16px 16px',
                    backgroundPosition: '0 0,0 8px,8px -8px,-8px 0',
                    opacity: 0.4,
                  }}
                />
              ) : (
                <div
                  style={{
                    position: 'absolute', inset: 0, zIndex: 0,
                    ...PREVIEW_BG_STYLES[previewBg],
                  }}
                />
              )}

              <div style={{ position: 'absolute', inset: 0, zIndex: 1 }}>
                <ChatOverlay
                  config={config}
                  isPreview={true}
                  externalMessages={previewMode === 'live' ? liveMessages : demoMessages}
                  onUpdateConfig={(patch) => setConfig(prev => ({ ...prev, ...patch }))}
                />
              </div>
            </div>
          </div>

          {/* ── Simulated chat input (demo mode only) ── */}
          {previewMode === 'demo' && (
            <div className="border-t border-white/5 px-3 py-1.5 bg-black/20 flex-shrink-0 flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') submitChatInput(); }}
                placeholder="Напишите тест-сообщение и нажмите Enter…"
                className="flex-1 bg-white/5 border border-white/10 rounded px-2.5 py-1 text-xs text-white placeholder-white/20 focus:outline-none focus:border-purple-400 transition-colors"
              />
              <button
                onClick={submitChatInput}
                disabled={!chatInput.trim()}
                className="px-2.5 py-1 text-xs bg-purple-600 hover:bg-purple-500 disabled:opacity-30 disabled:cursor-not-allowed rounded transition-colors font-semibold flex-shrink-0"
              >
                ↩
              </button>
            </div>
          )}

          {/* ── Export URL ── always visible below preview ── */}
          <div className="border-t border-white/10 px-3 py-2.5 bg-black/30 flex-shrink-0">
            <p className="text-[10px] text-white/40 font-semibold uppercase tracking-wider mb-1.5">URL для OBS Browser Source</p>
            <div className="flex gap-2">
              <input
                readOnly
                value={buildOverlayUrl()}
                className="flex-1 bg-black/40 border border-white/10 rounded px-2.5 py-1.5 text-[11px] text-white/55 font-mono min-w-0"
                onClick={e => (e.target as HTMLInputElement).select()}
              />
              <button
                onClick={copyUrl}
                className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors flex-shrink-0 ${copied ? 'bg-green-600 text-white' : 'bg-purple-600 hover:bg-purple-500 text-white'}`}
              >
                {copied ? '✅ Скопировано!' : '📋 Копировать'}
              </button>
            </div>
            <p className="text-[10px] text-white/25 mt-1">Width: {config.previewCanvasWidth}, Height: {config.previewCanvasHeight}</p>
          </div>
        </div>

        {/* ── RIGHT PANEL ── */}
        <div className="w-60 flex-shrink-0 overflow-y-auto border-l border-white/10 p-2.5 bg-gray-900/50">
          <CategoryLabel>5. Пузырь подробно</CategoryLabel>

          <Section title="Фон сообщений" icon="🪟">
            <Field label="Тип фона">
              <Select
                value={config.bubbleBackgroundMode}
                onChange={v => update('bubbleBackgroundMode', v)}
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
              <InputColor value={config.messageBg} onChange={v => update('messageBg', v)} />
            </Field>
            )}
            {config.bubbleBackgroundMode === 'gradient' && (
              <>
                <Field label="Градиент: начало">
                  <InputColor value={config.messageGradientStart} onChange={v => update('messageGradientStart', v)} />
                </Field>
                <Field label="Градиент: конец">
                  <InputColor value={config.messageGradientEnd} onChange={v => update('messageGradientEnd', v)} />
                </Field>
                <Field label="Угол градиента">
                  <InputRange value={config.messageGradientAngle} onChange={v => update('messageGradientAngle', v)} min={0} max={360} unit="°" />
                </Field>
              </>
            )}
            <Field label="Прозрачность">
              <InputRange value={config.messageBgOpacity} onChange={v => update('messageBgOpacity', v)} min={0} max={100} unit="%" />
            </Field>
            <Field label="Blur-эффект (стекло)" hint="0 = нет">
              <InputRange value={config.backdropBlur} onChange={v => update('backdropBlur', v)} min={0} max={20} unit="px" />
            </Field>
            <Field label="Скругление углов">
              <InputRange value={config.messageBorderRadius} onChange={v => update('messageBorderRadius', v)} min={0} max={30} unit="px" />
            </Field>
            <Field label="Внутренние отступы">
              <InputRange value={config.messagePadding} onChange={v => update('messagePadding', v)} min={4} max={24} unit="px" />
            </Field>
            <Field label="Расстояние между сообщениями">
              <InputRange value={config.messageGap} onChange={v => update('messageGap', v)} min={0} max={24} unit="px" />
            </Field>
            <Field label="Макс. ширина пузыря">
              <InputRange value={config.maxMessageWidth} onChange={v => update('maxMessageWidth', v)} min={40} max={100} unit="%" />
            </Field>
            <Field label="Тень пузыря">
              <Select
                value={config.messageShadow}
                onChange={v => update('messageShadow', v)}
                options={[
                  { value: 'none', label: 'Нет' },
                  { value: 'soft', label: 'Мягкая' },
                  { value: 'deep', label: 'Глубокая' },
                  { value: 'glow', label: 'Свечение' },
                  { value: 'whiteGlow', label: '🐰 Белое свечение (Kawaii)' },
                ]}
              />
            </Field>
            <RowToggle label="Наклон сообщений (Tilt)" value={config.enableMessageTilt} onChange={v => update('enableMessageTilt', v)} />
            <RowToggle label="Зернистая текстура" value={config.messageBackgroundNoise} onChange={v => update('messageBackgroundNoise', v)} />
            <Field label="Паттерн фона">
              <Select
                value={config.messagePattern}
                onChange={v => update('messagePattern', v)}
                options={[
                  { value: 'none', label: 'Нет' },
                  { value: 'dots', label: 'Точки' },
                  { value: 'scanlines', label: 'Scanlines' },
                  { value: 'diagonal', label: 'Диагональ' },
                ]}
              />
            </Field>
            <RowToggle label="Анимировать градиент" value={config.animatedGradient} onChange={v => update('animatedGradient', v)} />
            {config.bubbleBackgroundMode === 'gradient' && config.animatedGradient && (
              <Field label="Длительность цикла градиента">
                <InputRange value={config.messageGradientSpeed} onChange={v => update('messageGradientSpeed', v)} min={4} max={40} unit="с" />
              </Field>
            )}
          </Section>

          <Section title="Рамки" icon="🖼️" defaultOpen={false}>
            <RowToggle label="Акцент-рамка слева" value={config.messageBorderLeft} onChange={v => update('messageBorderLeft', v)} />
            <Field label="Тип акцента">
              <Select
                value={config.accentVariant}
                onChange={v => update('accentVariant', v)}
                options={[
                  { value: 'solid', label: 'Solid' },
                  { value: 'gradient', label: 'Gradient' },
                  { value: 'animated', label: 'Animated' },
                  { value: 'corner', label: 'Corner' },
                  { value: 'underline', label: 'Underline' },
                ]}
              />
            </Field>
            <Field label="Источник цвета акцента">
              <Select
                value={config.accentColorSource}
                onChange={v => update('accentColorSource', v)}
                options={[
                  { value: 'custom', label: 'Свой цвет' },
                  { value: 'username', label: 'Цвет ника' },
                  { value: 'role', label: 'Роль/событие' },
                ]}
              />
            </Field>
            <RowToggle label="Уголок-акцент" value={config.cornerAccent} onChange={v => update('cornerAccent', v)} />
            <RowToggle label="Подчёркивать имя" value={config.underlineUsername} onChange={v => update('underlineUsername', v)} />
            <Field label="Толщина рамки" hint="0 = нет">
              <InputRange value={config.messageBorderWidth} onChange={v => update('messageBorderWidth', v)} min={0} max={6} unit="px" />
            </Field>
            {(config.messageBorderLeft || config.messageBorderWidth > 0) && (
              <Field label="Цвет рамки">
                <InputColor value={config.messageBorderColor} onChange={v => update('messageBorderColor', v)} />
              </Field>
            )}
          </Section>

          <Section title="Подсветка ролей" icon="⭐" defaultOpen={false}>
            <Field label="Интенсивность ролей">
              <Select
                value={config.roleStyleIntensity}
                onChange={v => update('roleStyleIntensity', v)}
                options={[
                  { value: 'off', label: 'Off' },
                  { value: 'low', label: 'Low' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'high', label: 'High' },
                ]}
              />
            </Field>
            <RowToggle label="Подсветка подписчиков" value={config.highlightSubs} onChange={v => update('highlightSubs', v)} />
            {config.highlightSubs && (
              <Field label="Фон подписчика">
                <InputColor value={config.subHighlightColor} onChange={v => update('subHighlightColor', v)} />
              </Field>
            )}
            <RowToggle label="Подсветка модераторов" value={config.highlightMods} onChange={v => update('highlightMods', v)} />
            {config.highlightMods && (
              <Field label="Фон модератора">
                <InputColor value={config.modHighlightColor} onChange={v => update('modHighlightColor', v)} />
              </Field>
            )}
            <RowToggle label="Подсветка VIP" value={config.highlightVips} onChange={v => update('highlightVips', v)} />
            {config.highlightVips && (
              <Field label="Фон VIP">
                <InputColor value={config.vipHighlightColor} onChange={v => update('vipHighlightColor', v)} />
              </Field>
            )}
          </Section>

          <CategoryLabel>6. Движение и события</CategoryLabel>

          <Section title="Анимации" icon="✨">
            <Field label="Motion preset">
              <Select
                value={config.motionPreset}
                onChange={v => update('motionPreset', v)}
                options={[
                  { value: 'soft', label: 'Soft' },
                  { value: 'snap', label: 'Snap' },
                  { value: 'arcade', label: 'Arcade' },
                ]}
              />
            </Field>
            <Field label="Reveal sequence">
              <Select
                value={config.revealSequence}
                onChange={v => update('revealSequence', v)}
                options={[
                  { value: 'whole', label: 'Целиком' },
                  { value: 'staggered', label: 'По частям' },
                ]}
              />
            </Field>
            <Field label="Появление">
              <Select
                value={config.animationIn}
                onChange={v => update('animationIn', v)}
                options={[
                  { value: 'none', label: 'Без анимации' },
                  { value: 'fadeIn', label: '🌫️ Плавное' },
                  { value: 'slideLeft', label: '⬅️ Слайд слева' },
                  { value: 'slideRight', label: '➡️ Слайд справа' },
                  { value: 'slideUp', label: '⬆️ Слайд снизу' },
                  { value: 'popIn', label: '💥 Pop In' },
                  { value: 'bounceIn', label: '🏀 Bounce' },
                ]}
              />
            </Field>
            <Field label="Исчезновение">
              <Select
                value={config.animationOut}
                onChange={v => update('animationOut', v)}
                options={[
                  { value: 'none', label: 'Без анимации' },
                  { value: 'fadeOut', label: '🌫️ Плавное' },
                  { value: 'slideOutLeft', label: '⬅️ Влево' },
                  { value: 'slideOutRight', label: '➡️ Вправо' },
                  { value: 'shrinkOut', label: '📦 Сжатие' },
                ]}
              />
            </Field>
            <Field label="Скорость анимации">
              <InputRange value={config.animationSpeed} onChange={v => update('animationSpeed', v)} min={100} max={1000} step={50} unit="мс" />
            </Field>
            <Field label="Частицы">
              <Select
                value={config.particleMode}
                onChange={v => update('particleMode', v)}
                options={[
                  { value: 'off', label: 'Off' },
                  { value: 'roles', label: 'Роли' },
                  { value: 'events', label: 'События' },
                  { value: 'all', label: 'Все' },
                ]}
              />
            </Field>
            <RowToggle label="Reduced motion" value={config.reducedMotion} onChange={v => update('reducedMotion', v)} />
          </Section>

          <Section title="Спецэффекты событий" icon="🌟" defaultOpen={false}>
            <Field label="Шаблон события">
              <Select
                value={config.eventCardTemplate}
                onChange={v => update('eventCardTemplate', v)}
                options={[
                  { value: 'compact', label: 'Compact' },
                  { value: 'banner', label: 'Banner' },
                  { value: 'hero', label: 'Hero' },
                ]}
              />
            </Field>
            <Field label="Event label">
              <Select
                value={config.eventLabelMode}
                onChange={v => update('eventLabelMode', v)}
                options={[
                  { value: 'iconText', label: 'Icon + text' },
                  { value: 'text', label: 'Text only' },
                  { value: 'icon', label: 'Icon only' },
                ]}
              />
            </Field>
            <Field label="Множитель времени событий">
              <InputRange value={config.eventDurationMultiplier} onChange={v => update('eventDurationMultiplier', v)} min={1} max={4} step={0.25} />
            </Field>
            <RowToggle label="Hero для важных событий" value={config.heroEvents} onChange={v => update('heroEvents', v)} />
            <RowToggle label="Премиум карточки сабов/ресабов" value={config.enableSubStyles} onChange={v => update('enableSubStyles', v)} />
            <RowToggle label="Акцентная рамка модераторов" value={config.enableModStyles} onChange={v => update('enableModStyles', v)} />
            <RowToggle label="Премиум стиль стримера" value={config.enableBroadcasterStyle} onChange={v => update('enableBroadcasterStyle', v)} />
            <RowToggle label="Тирированные карточки Bits" value={config.enableBitsStyles} onChange={v => update('enableBitsStyles', v)} />
            <RowToggle label="Световая волна (Shimmer)" value={config.enableShimmer} onChange={v => update('enableShimmer', v)} />
            <RowToggle label="Радужная рамка сабов/модов" value={config.enableRainbowBorder} onChange={v => update('enableRainbowBorder', v)} />
            <RowToggle label="Частицы при появлении" value={config.enableParticles} onChange={v => update('enableParticles', v)} />
          </Section>

          <CategoryLabel>7. Сцена и OBS</CategoryLabel>

          <Section title="Компоновка" icon="📐" defaultOpen={false}>
            <Field label="Шаблон">
              <Select
                value={config.layoutTemplate}
                onChange={v => update('layoutTemplate', v)}
                options={[
                  { value: 'classicBubble', label: 'Classic Bubble' },
                  { value: 'streamerCard', label: 'Streamer Card' },
                  { value: 'compactLine', label: 'Compact Line' },
                  { value: 'eventFirst', label: 'Event First' },
                  { value: 'bentoPriority', label: 'Bento Priority' },
                  { value: 'smsBubble', label: '🐰 SMS Kawaii' },
                ]}
              />
            </Field>
            <Field label="Плотность">
              <Select
                value={config.density}
                onChange={v => update('density', v)}
                options={[
                  { value: 'compact', label: 'Compact' },
                  { value: 'normal', label: 'Normal' },
                  { value: 'relaxed', label: 'Relaxed' },
                ]}
              />
            </Field>
            <Field label="Стиль разметки">
              <Select
                value={config.layoutStyle}
                onChange={v => update('layoutStyle', v)}
                options={[
                  { value: 'vertical', label: '⬇️ Вертикальный поток' },
                  { value: 'inline', label: '💬 Компактный Inline' },
                  { value: 'bento', label: '🍱 Bento Сетка' },
                ]}
              />
            </Field>
            <Field label="Направление сообщений">
              <Select
                value={config.direction}
                onChange={v => update('direction', v)}
                options={[
                  { value: 'bottom-to-top', label: '⬆️ Снизу вверх' },
                  { value: 'top-to-bottom', label: '⬇️ Сверху вниз' },
                ]}
              />
            </Field>
            <Field label="Макс. сообщений">
              <InputRange value={config.maxMessages} onChange={v => update('maxMessages', v)} min={3} max={50} />
            </Field>
            <Field label="Скрывать через" hint="0 = никогда">
              <InputRange value={config.hideAfter} onChange={v => update('hideAfter', v)} min={0} max={120} unit="с" />
            </Field>
            <Field label="Якорь">
              <Select
                value={config.chatAnchor}
                onChange={v => update('chatAnchor', v)}
                options={[
                  { value: 'bottom-left', label: 'Bottom left' },
                  { value: 'bottom-right', label: 'Bottom right' },
                  { value: 'top-left', label: 'Top left' },
                  { value: 'top-right', label: 'Top right' },
                  { value: 'center-left', label: 'Center left' },
                  { value: 'center-right', label: 'Center right' },
                ]}
              />
            </Field>
            <Field label="Safe area X">
              <InputRange value={config.safeAreaX} onChange={v => update('safeAreaX', v)} min={0} max={80} unit="px" />
            </Field>
            <Field label="Safe area Y">
              <InputRange value={config.safeAreaY} onChange={v => update('safeAreaY', v)} min={0} max={80} unit="px" />
            </Field>
            <Field label="Preview width">
              <InputRange value={config.previewCanvasWidth} onChange={v => update('previewCanvasWidth', v)} min={240} max={900} step={20} unit="px" />
            </Field>
            <Field label="Preview height">
              <InputRange value={config.previewCanvasHeight} onChange={v => update('previewCanvasHeight', v)} min={160} max={900} step={20} unit="px" />
            </Field>
          </Section>

          <Section title="Контейнер чата" icon="🧱" defaultOpen={false}>
            <Field label="Frame style">
              <Select
                value={config.chatFrameStyle}
                onChange={v => update('chatFrameStyle', v)}
                options={[
                  { value: 'none', label: 'None' },
                  { value: 'subtle', label: 'Subtle' },
                  { value: 'glass', label: 'Glass' },
                  { value: 'solid', label: 'Solid' },
                ]}
              />
            </Field>
            <Field label="Frame background">
              <InputColor value={config.chatFrameBg} onChange={v => update('chatFrameBg', v)} />
            </Field>
            <Field label="Frame opacity">
              <InputRange value={config.chatFrameOpacity} onChange={v => update('chatFrameOpacity', v)} min={0} max={100} unit="%" />
            </Field>
            <Field label="Frame padding">
              <InputRange value={config.chatFramePadding} onChange={v => update('chatFramePadding', v)} min={0} max={32} unit="px" />
            </Field>
            <Field label="Frame radius">
              <InputRange value={config.chatFrameRadius} onChange={v => update('chatFrameRadius', v)} min={0} max={36} unit="px" />
            </Field>
            <Field label="Frame border">
              <InputColor value={config.chatFrameBorderColor} onChange={v => update('chatFrameBorderColor', v)} />
            </Field>
          </Section>

          <CategoryLabel>8. Контент чата</CategoryLabel>

          <Section title="Эмоуты и бейджи" icon="🏅" defaultOpen={false}>
            <RowToggle label="Показывать эмоуты" value={config.showEmotes} onChange={v => update('showEmotes', v)} />
            {config.showEmotes && (
              <Field label="Размер эмоутов">
                <InputRange value={config.emoteSize} onChange={v => update('emoteSize', v)} min={16} max={56} unit="px" />
              </Field>
            )}
            <Field label="Множитель emote-only">
              <InputRange value={config.emoteOnlyScale} onChange={v => update('emoteOnlyScale', v)} min={1} max={3} step={0.1} />
            </Field>
            <RowToggle label="Показывать бейджи" value={config.showBadges} onChange={v => update('showBadges', v)} />
            <Field label="Стиль бейджей">
              <Select
                value={config.badgeStyle}
                onChange={v => update('badgeStyle', v)}
                options={[
                  { value: 'native', label: 'Native' },
                  { value: 'mono', label: 'Mono' },
                  { value: 'hidden', label: 'Hidden' },
                  { value: 'grouped', label: 'Grouped' },
                ]}
              />
            </Field>
            <Field label="Позиция бейджей">
              <Select
                value={config.badgePosition}
                onChange={v => update('badgePosition', v)}
                options={[
                  { value: 'beforeName', label: 'Перед именем' },
                  { value: 'aboveName', label: 'Над именем' },
                  { value: 'right', label: 'Справа от имени' },
                ]}
              />
            </Field>
            {config.showBadges && (
              <Field label="Размер бейджей">
                <InputRange value={config.badgeSize} onChange={v => update('badgeSize', v)} min={12} max={28} unit="px" />
              </Field>
            )}
            <Field label="Прозрачность бейджей">
              <InputRange value={config.badgeOpacity} onChange={v => update('badgeOpacity', v)} min={20} max={100} unit="%" />
            </Field>
          </Section>

          <Section title="Фильтры" icon="🔍" defaultOpen={false}>
            <RowToggle label="Сжатие спама эмоутов" value={config.enableSpamCollapse} onChange={v => update('enableSpamCollapse', v)} />
            <RowToggle label="Склеивать сообщения одного автора" value={config.collapseSameUser} onChange={v => update('collapseSameUser', v)} />
            <RowToggle label="Приоритет событий/ролей" value={config.priorityMode} onChange={v => update('priorityMode', v)} />
            <RowToggle label="Скрывать ботов" value={config.hideBots} onChange={v => update('hideBots', v)} />
            <RowToggle label="Скрывать команды (!)" value={config.hideCommands} onChange={v => update('hideCommands', v)} />
            <RowToggle label="Показывать время" value={config.showTimestamp} onChange={v => update('showTimestamp', v)} />
            <Field label="Ссылки">
              <Select
                value={config.linkHandling}
                onChange={v => update('linkHandling', v)}
                options={[
                  { value: 'show', label: 'Показывать' },
                  { value: 'hide', label: 'Скрывать' },
                  { value: 'replace', label: 'Заменять' },
                ]}
              />
            </Field>
            {config.linkHandling === 'replace' && (
              <Field label="Текст замены ссылок">
                <InputText value={config.linkReplacement} onChange={v => update('linkReplacement', v)} />
              </Field>
            )}
            <RowToggle label="Подсвечивать упоминания" value={config.highlightMentions} onChange={v => update('highlightMentions', v)} />
            {config.highlightMentions && (
              <>
                <Field label="Ник для упоминаний">
                  <InputText value={config.streamerName} onChange={v => update('streamerName', v.toLowerCase().replace(/[^a-z0-9_]/g, ''))} placeholder="имя канала" />
                </Field>
                <Field label="Цвет упоминания">
                  <InputColor value={config.mentionColor} onChange={v => update('mentionColor', v)} />
                </Field>
              </>
            )}
          </Section>

          <Section title="Читаемость" icon="👁" defaultOpen={false}>
            <Field label="Readability mode">
              <Select
                value={config.readabilityMode}
                onChange={v => update('readabilityMode', v)}
                options={[
                  { value: 'off', label: 'Off' },
                  { value: 'safe', label: 'OBS Safe' },
                  { value: 'highContrast', label: 'High contrast' },
                ]}
              />
            </Field>
            <RowToggle label="Contrast guard" value={config.contrastGuard} onChange={v => update('contrastGuard', v)} />
            <Field label="Мин. размер шрифта">
              <InputRange value={config.minReadableFontSize} onChange={v => update('minReadableFontSize', v)} min={10} max={24} unit="px" />
            </Field>
            <Field label="Длинные слова">
              <Select
                value={config.longWordMode}
                onChange={v => update('longWordMode', v)}
                options={[
                  { value: 'wrap', label: 'Wrap' },
                  { value: 'break', label: 'Break' },
                  { value: 'truncate', label: 'Truncate' },
                ]}
              />
            </Field>
          </Section>

          <CategoryLabel>9. Инструменты</CategoryLabel>

          <Section title="Power user" icon="🛠" defaultOpen={false}>
            <RowToggle label="Показывать diagnostics" value={config.showDiagnostics} onChange={v => update('showDiagnostics', v)} />
            <div className="grid grid-cols-2 gap-1">
              <button
                onClick={exportJson}
                className="py-1.5 px-1 text-[10px] rounded border border-white/10 hover:border-white/30 text-white/70 transition-all"
              >
                Export JSON
              </button>
              <button
                onClick={importJson}
                className="py-1.5 px-1 text-[10px] rounded border border-white/10 hover:border-white/30 text-white/70 transition-all"
              >
                Import JSON
              </button>
            </div>
            {(config.showDiagnostics || diagnostics.length > 0) && (
              <div className="space-y-1">
                {diagnostics.length === 0 ? (
                  <p className="text-[10px] text-green-300/80">Diagnostics clean</p>
                ) : diagnostics.map((item, index) => (
                  <p
                    key={`${item.type}_${index}`}
                    className={`text-[10px] leading-snug ${item.severity === 'danger' ? 'text-red-300' : item.severity === 'warning' ? 'text-yellow-300' : 'text-white/45'}`}
                  >
                    {item.type}: {item.message}
                  </p>
                ))}
              </div>
            )}
          </Section>
        </div>
      </div>

      {/* README Modal */}
      {showReadme && <ReadmeModal onClose={() => setShowReadme(false)} />}
    </div>
  );
}

// ─── README Modal ─────────────────────────────────────────────────────────

function ReadmeModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div
        className="bg-gray-900 rounded-xl border border-white/10 w-full max-w-3xl max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 border-b border-white/10">
          <h2 className="text-lg font-bold">📖 README — Инструкция по установке</h2>
          <button onClick={onClose} className="text-white/40 hover:text-white text-xl">✕</button>
        </div>
        <div className="p-6 prose prose-invert prose-sm max-w-none">
          <ReadmeContent />
        </div>
      </div>
    </div>
  );
}

function ReadmeContent() {
  return (
    <div className="space-y-6 text-sm text-white/80">
      <div>
        <h3 className="text-white font-bold text-base mb-2">💬 TwitchChatOverlay</h3>
        <p>Красивый, кастомизируемый оверлей чата Twitch для OBS Studio. Работает как Browser Source — никаких сторонних сервисов не нужно.</p>
        <div className="flex gap-2 mt-2 flex-wrap">
          <span className="px-2 py-0.5 bg-purple-600/30 text-purple-300 rounded text-xs">🔌 Не нужен токен</span>
          <span className="px-2 py-0.5 bg-green-600/30 text-green-300 rounded text-xs">🌐 Self-hosted</span>
          <span className="px-2 py-0.5 bg-blue-600/30 text-blue-300 rounded text-xs">⚡ WebSocket IRC</span>
          <span className="px-2 py-0.5 bg-yellow-600/30 text-yellow-300 rounded text-xs">🎨 Полная кастомизация</span>
          <span className="px-2 py-0.5 bg-cyan-600/30 text-cyan-300 rounded text-xs">📐 Layout templates</span>
          <span className="px-2 py-0.5 bg-pink-600/30 text-pink-300 rounded text-xs">👁 OBS readability</span>
        </div>
      </div>

      <div>
        <h3 className="text-white font-bold text-base mb-2">🧭 Новые расширения</h3>
        <ul className="list-disc list-inside space-y-1 text-white/70">
          <li>Vibe packs и scene profiles для быстрого старта под уютные, студийные и универсальные OBS-сцены.</li>
          <li>Layout templates, safe-area, frame styles, event hero cards и role accents.</li>
          <li>Фильтры ссылок, mention highlight, diagnostics, JSON import/export и режимы читаемости.</li>
        </ul>
      </div>

      <div>
        <h3 className="text-white font-bold text-base mb-3">🚀 Быстрый старт</h3>
        <div className="bg-black/30 rounded-lg p-4 border border-white/10">
          <ol className="list-decimal list-inside space-y-1.5 text-white/70">
            <li>Настройте оверлей в конфигураторе</li>
            <li>Нажмите <strong>«Копировать URL»</strong></li>
            <li>В OBS: Sources → + → Browser → вставьте URL</li>
            <li>Width: <strong>400</strong>, Height: <strong>600</strong></li>
            <li>Поставьте <strong>«Shutdown source when not visible»</strong></li>
          </ol>
        </div>
      </div>

      <div>
        <h3 className="text-white font-bold text-base mb-2">❓ FAQ</h3>
        <div className="space-y-3 text-white/70">
          {[
            ['Нужен ли OAuth токен?', 'Нет! Используется анонимное подключение к Twitch IRC через WebSocket.'],
            ['Работают ли BTTV/FFZ/7TV эмоуты?', 'Нативные Twitch-эмоуты поддерживаются. BTTV/FFZ — в разработке.'],
            ['Чат не подключается?', 'Проверьте имя канала (строчные буквы). Убедитесь, что OBS имеет доступ к интернету.'],
            ['Как сделать фон прозрачным?', 'Установите «Прозрачность фона» в 0%. Browser Source в OBS автоматически прозрачен.'],
          ].map(([q, a]) => (
            <div key={q}>
              <p className="text-white/90 font-medium">{q}</p>
              <p>{a}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
