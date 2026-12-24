import { useObsLinkView } from './useObsLinkView';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useSyncExternalStore, useRef, useState, type SetStateAction } from 'react';
import { ChatMessage, DEFAULT_CONFIG, MAX_MESSAGES, OverlayConfig } from '../types/chat';
import { ChatOverlay } from './ChatOverlay';
import { passesChatFilters } from '../utils/twitchChatClient';
import { DEMO_MESSAGES, getRandomDemoMessage, makeCatDemo } from './DemoMessages';
import { useTwitchChat } from '../hooks/useTwitchChat';
import { useChatFonts } from '../hooks/useChatFonts';
import { usePreviewAssetUrls } from '../hooks/usePreviewAssetUrls';
import { acceptsEditorFields, designFromInput, designOf, type Design, type EditorState } from '../utils/configuratorModel';
import { ConfiguratorRangeContext, InspectorBody, RowToggle } from './ConfiguratorControls';
import { CatSettingsPanel } from './CatSettingsPanel';
import { DesignPicker, Icon, PagePicker, type Page } from './StudioArt';
import { PreviewTools, DemoControls, StudioMenu, type PreviewBg, type PreviewMode } from './PreviewTools';
import './studio.css';
import { buildConfigDiagnostics } from '../utils/overlayConfigTools';
import { applyKikuSceneMode, resolveEffectiveOverlayConfig } from '../utils/kikuPreset';
import { KikuStage } from './KikuStage';
import { createConfiguratorEditStore } from '../utils/configuratorEditStore';
import { KikuSettingsPanel } from './KikuSettingsPanel';
export { KikuSettingsPanel as KikuSettings } from './KikuSettingsPanel';
import { getKikuTargetAvailability, type KikuCompositionEditor, type KikuEditTarget } from '../utils/kikuComposition';
import { buildOverlayUrl, exceedsOverlayNavigationLimit } from '../utils/overlayUrl';
import { getBrowserStorage, readConfiguratorStartup, createWorkspaceSaver, startConfiguratorAutosave, tryCopyText, type WorkspaceSaveStatus } from '../utils/configuratorPersistence';
import { readConfigFields } from './OverlayPage';
import { normalizeAssetUrl, normalizeConfigText } from '../utils/normalizeOverlayConfig';

interface Props {
  initialWorkspace?: ReturnType<typeof readEditorStartup>;
  onLaunchOverlay: (config: OverlayConfig, href: string) => void;
}

const EMPTY_PREVIEW_MESSAGES: ChatMessage[] = [];

function historyOptions({ maxMessages, hideBots, hideCommands }: OverlayConfig) {
  return { maxMessages, hideBots, hideCommands };
}

function channelLogin(text: string) {
  const url = /^(?:https?:\/\/)?(?:(?:www|m)\.)?twitch\.tv\/([a-z0-9_]+)(?:[/?#]|$)/iu.exec(text.trim());
  return (url?.[1] ?? text).toLowerCase().replace(/[^a-z0-9_]/gu, '').slice(0, 25);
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
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    // Focusing before showModal() cannot select a field in a closed dialog.
    dialog?.querySelector<HTMLElement>('[data-dialog-initial-focus]')?.focus();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={onClose}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      className="studio-dialog m-auto max-h-[88vh] w-[calc(100%_-_2rem)] max-w-2xl overflow-y-auto rounded-lg border border-white/15 bg-slate-950 p-5 text-white backdrop:bg-black/80"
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

/** Read the editor workspace without retaining the potentially large parsed query. */
export function readEditorStartup(params = new URLSearchParams(window.location.search)): ReturnType<typeof readConfiguratorStartup> {
  const fields = readConfigFields(params);
  return readConfiguratorStartup(getBrowserStorage(window), Object.keys(fields).length ? fields : undefined);
}

function removeEditorFields() {
  try {
    const url = new URL(window.location.href);
    const keep = new URLSearchParams();
    for (const [key, value] of url.searchParams) {
      if (!Object.prototype.hasOwnProperty.call(DEFAULT_CONFIG, key)) keep.append(key, value);
    }
    url.search = keep.toString();
    if (url.href !== window.location.href) history.replaceState(history.state, '', url);
    return true;
  } catch { return false; }
}

type Desk = { page: Page; bg: PreviewBg; zoom: number; running: boolean; messages: ChatMessage[] };
const desk = (messages: ChatMessage[]): Desk => ({ page: 'appearance', bg: 'game', zoom: 100, running: true, messages });

export function ConfiguratorV2({ onLaunchOverlay, initialWorkspace }: Props) {
  const [startup] = useState(() => initialWorkspace ?? readEditorStartup());
  const [edits] = useState(() => createConfiguratorEditStore(startup.state));
  const dispatchConfig = edits.dispatch;
  const configState = useSyncExternalStore(edits.subscribe, edits.getSnapshot, edits.getSnapshot);
  const rangeContext = useMemo(() => ({ edits, snapshot: configState }), [edits, configState]);
  const { config } = configState;
  const design = designOf(config);
  const isKiku = design === 'kiku';
  const cats = isKiku ? configState.other : config;
  const kiku = isKiku ? config : configState.other;
  const effectiveKiku = useMemo(() => resolveEffectiveOverlayConfig(kiku), [kiku]);
  const effectiveConfig = isKiku ? effectiveKiku : cats;
  const [desks, setDesks] = useState(() => ({ cats: desk(makeCatDemo()), kiku: desk(DEMO_MESSAGES) }));
  const { page, bg, zoom: requestedZoom, running, messages } = desks[design];
  const room = isKiku && config.kikuSceneMode === 'room';
  const zoom = Math.min(requestedZoom, room ? 500 : 200);
  const changeView = (patch: Partial<Desk>) => setDesks(prev => ({ ...prev, [design]: { ...prev[design], ...patch } }));
  const [previewMode, setPreviewMode] = useState<PreviewMode>('demo');
  const [liveChannel, setLiveChannel] = useState('');
  const [needChannel, setNeedChannel] = useState(false);
  const channelInput = useRef<HTMLInputElement>(null);
  const channelError = needChannel && !config.channel;
  const [editing, setEditing] = useState(false);
  const kikuEditing = isKiku && editing;
  const simRunning = running && !kikuEditing;
  const [kikuDragging, setKikuDragging] = useState(false);
  const [kikuEditTarget, setKikuEditTarget] = useState<KikuEditTarget>('chat');
  const appendDemo = useCallback((message: ChatMessage) => {
    setDesks(prev => {
      const current = prev[design];
      return { ...prev, [design]: { ...current, messages: [...current.messages, message].slice(-MAX_MESSAGES) } };
    });
  }, [design]);
  const [dialog, changeDialog] = useState<'help' | 'reset' | 'diagnostics' | null>(null);
  const setDialog = (next: typeof dialog) => { transferVersion.current += 1; changeDialog(next); };
  const [feedback, setFeedback] = useState<{ title: string; state: EditorState } | null>(null);
  const copyNotice = feedback?.state === configState ? `${feedback.title} скопирован.` : '';
  const copied = Boolean(copyNotice) && feedback?.title === 'URL для OBS';
  const [saveStatus, setSaveStatus] = useState<WorkspaceSaveStatus>(startup.malformed ? 'damaged' : 'saved');
  const recoveryRaw = saveStatus.startsWith('damaged') ? startup.storedValue : undefined;
  const [workspaceSaver] = useState(() => createWorkspaceSaver(startup));
  const pendingLink = useRef(Boolean(startup.imported));
  const [invalidLink, setInvalidLink] = useState(Boolean(startup.skippedImport));
  const [transfer, setTransfer] = useState<{ kind: 'copy' | 'import'; title: string } | { kind: 'long-url'; title: string; href: string } | null>(null);
  const [transferText, setTransferText] = useState('');
  const [transferError, setTransferError] = useState('');
  const transferVersion = useRef(0);
  const [documentVisible, setDocumentVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState === 'visible',
  );
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const autosaveRef = useRef<ReturnType<typeof startConfiguratorAutosave>>(null);

  const setConfig = useCallback((update: SetStateAction<OverlayConfig>) => {
    if (designOf(edits.current().config) === design) dispatchConfig({ type: 'update', update });
  }, [design, edits, dispatchConfig]);

  const saveWorkspace = useCallback((state: EditorState, replace = false) => {
    const status = workspaceSaver(getBrowserStorage(window), state, replace);
    if (status === 'saved' && pendingLink.current) pendingLink.current = !removeEditorFields();
    setSaveStatus(status);
    return status === 'saved';
  }, [workspaceSaver]);

  useLayoutEffect(() => {
    const autosave = startConfiguratorAutosave(saveWorkspace, window, document, edits.current);
    autosaveRef.current = autosave;
    return () => {
      autosave.dispose();
      autosaveRef.current = null;
    };
  }, [edits, saveWorkspace]);

  useLayoutEffect(() => {
    autosaveRef.current?.schedule(configState);
  }, [configState]);

  const update = useCallback(<K extends keyof OverlayConfig>(key: K, value: OverlayConfig[K]) => {
    const normalized = typeof value !== 'string' ? value
      : key.endsWith('CustomUrl') ? normalizeAssetUrl(value)
      : key === 'linkReplacement' ? normalizeConfigText(value) : value;
    if (normalized === null) return;
    setConfig(prev => Object.is(prev[key], normalized) ? prev : { ...prev, [key]: normalized });
  }, [setConfig]);

  const handlePreviewConfigUpdate = useCallback((patch: Partial<OverlayConfig>) => {
    const keys = Object.keys(patch) as Array<keyof OverlayConfig>;
    setConfig(prev => keys.some(key => !Object.is(prev[key], patch[key])) ? { ...prev, ...patch } : prev);
  }, [setConfig]);

  useEffect(() => {
    const onVisibilityChange = () => {
      setDocumentVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  useEffect(() => {
    if (previewMode !== 'demo' || !simRunning || !documentVisible) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const scheduleNext = () => {
      timer = setTimeout(() => {
        if (timer === undefined) return;
        appendDemo(getRandomDemoMessage());
        scheduleNext();
      }, (isKiku ? 1500 : 5500) + Math.random() * 2500);
    };
    scheduleNext();
    return () => { clearTimeout(timer); timer = undefined; };
  }, [appendDemo, isKiku, documentVisible, previewMode, simRunning]);

  useEffect(() => {
    if (previewMode !== 'live' || liveChannel === config.channel) return;
    if (liveChannel) {
      setLiveChannel('');
      return;
    }
    if (!config.channel) return;
    const timer = setTimeout(() => setLiveChannel(config.channel), 300);
    return () => clearTimeout(timer);
  }, [config.channel, liveChannel, previewMode]);

  const liveChannelReady = previewMode === 'live' && liveChannel === config.channel;
  const [liveArrivals] = useState(() => new WeakMap<ChatMessage, number>());
  const markArrival = useCallback((message: ChatMessage) => { liveArrivals.set(message, Date.now()); }, [liveArrivals]);
  const { messages: liveCats, secondaryMessages: liveKiku, status: liveStatus } = useTwitchChat({
    channel: liveChannelReady ? liveChannel : '',
    ...historyOptions(cats),
    secondary: historyOptions(effectiveKiku),
    onMessage: markArrival,
  });
  const liveMessages = isKiku ? liveKiku ?? EMPTY_PREVIEW_MESSAGES : liveCats;
  const status = liveChannelReady ? liveStatus : config.channel ? 'connecting' : 'disconnected';

  useChatFonts(effectiveConfig);
  const { previewWithAssets, delayAssetUrl, flushAssetUrl } = usePreviewAssetUrls(effectiveConfig);
  useEffect(() => {
    if (!isKiku) { setEditing(false); setKikuDragging(false); }
  }, [isKiku]);
  if (!getKikuTargetAvailability(kikuEditTarget, effectiveConfig.kikuSceneMode)) setKikuEditTarget('chat');
  const kikuEditor = useMemo<KikuCompositionEditor>(() => ({
    enabled: isKiku && kikuEditing,
    selectedTarget: kikuEditTarget,
    onSelectTarget: setKikuEditTarget,
    dragging: kikuDragging,
    onDragChange: setKikuDragging,
  }), [isKiku, kikuEditing, kikuEditTarget, kikuDragging]);
  const holdPreview = kikuEditor.enabled || (!isKiku && previewMode === 'demo' && !simRunning);
  const previewConfig = useMemo(() => holdPreview && previewWithAssets.hideAfter !== 0
    ? { ...previewWithAssets, hideAfter: 0 }
    : previewWithAssets, [previewWithAssets, holdPreview]);
  const scale = usePreviewScale(previewContainerRef, effectiveConfig.previewCanvasWidth, effectiveConfig.previewCanvasHeight);
  const previewDisplay = getPreviewDisplayDimensions(
    effectiveConfig.previewCanvasWidth,
    effectiveConfig.previewCanvasHeight,
    scale,
    zoom,
  );
  const diagnostics = useMemo(() => buildConfigDiagnostics(effectiveConfig), [effectiveConfig]);
  useLayoutEffect(() => {
    const box = previewContainerRef.current;
    if (!box) return;
    box.scrollLeft = previewDisplay.width * (room ? .25 : .5) - box.clientWidth / 2;
    box.scrollTop = (previewDisplay.height - box.clientHeight) / 2;
  }, [previewDisplay.width, previewDisplay.height, room]);

  const sourceHref = window.location.href;
  const obsLink = useObsLinkView(sourceHref, effectiveConfig);

  const showCopiedState = useCallback((title: string, state: EditorState) => {
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    setFeedback({ title, state });
    copiedTimerRef.current = setTimeout(() => {
      setFeedback(null);
      copiedTimerRef.current = null;
    }, 1800);
  }, []);

  useEffect(() => () => {
    transferVersion.current += 1;
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
  }, []);

  const copyText = useCallback(async (text: string, title: string) => {
    const version = ++transferVersion.current;
    const state = edits.current();
    const copied = await tryCopyText(text, navigator);
    if (version !== transferVersion.current || edits.current() !== state) return;
    if (copied) {
      showCopiedState(title, state);
      return;
    }
    setTransferText(text);
    setTransferError('Автоматическое копирование недоступно. Выделите текст и нажмите Ctrl+C или ⌘C.');
    setTransfer({ kind: 'copy', title });
  }, [edits, showCopiedState]);

  const currentEffective = () => {
    const current = edits.current().config;
    return current === config ? effectiveConfig : resolveEffectiveOverlayConfig(current);
  };
  const transferOverlay = (copy: boolean) => {
    const current = currentEffective();
    if (!current.channel) {
      setNeedChannel(true);
      channelInput.current?.focus();
      return;
    }
    const base = window.location.href;
    const href = buildOverlayUrl(base, current);
    if (exceedsOverlayNavigationLimit(href)) {
      transferVersion.current += 1;
      setTransfer({ kind: 'long-url', title: 'Ссылка слишком длинная', href });
      return;
    }
    if (copy) void copyText(href, 'URL для OBS');
    else onLaunchOverlay(current, href);
  };
  const openOverlay = () => transferOverlay(false);
  const copyUrl = () => transferOverlay(true);

  const exportJson = useCallback(async () => {
    await copyText(JSON.stringify(edits.current().config, null, 2), 'Экспорт JSON');
  }, [edits, copyText]);

  const importJson = useCallback(async () => {
    const version = ++transferVersion.current;
    setTransferText('');
    setTransferError('');
    setTransfer({ kind: 'import', title: 'Импорт JSON' });
    try {
      const text = await navigator.clipboard.readText();
      if (version === transferVersion.current) setTransferText(text);
    } catch {
      if (version === transferVersion.current) setTransferError('Вставьте JSON вручную с помощью Ctrl+V или ⌘V.');
    }
  }, []);

  const applyImportedJson = () => {
    try {
      const parsed: unknown = JSON.parse(transferText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('JSON должен содержать объект с настройками оверлея.');
      }
      if (!Object.keys(parsed).some(key => Object.prototype.hasOwnProperty.call(DEFAULT_CONFIG, key))) {
        throw new Error('В JSON нет настроек чата. Выберите JSON из меню «Экспорт JSON».');
      }
      if (designFromInput(parsed) === 'legacy') throw new Error('Этот файл относится к старой теме. Выберите настройки «Котиков» или Kiku.');
      if (!acceptsEditorFields(parsed)) throw new Error('Проверьте поля theme и layoutTemplate. Они должны указывать на одно оформление.');
      dispatchConfig({ type: 'import', input: parsed as Record<string, unknown> });
      transferVersion.current += 1;
      setTransfer(null);
    } catch (error) {
      setTransferError(error instanceof SyntaxError ? 'Не удалось прочитать JSON. Проверьте скобки, кавычки и запятые.' : (error as Error).message);
    }
  };

  const selectDesign = (next: Design) => {
    if (next === design) return;
    dispatchConfig({ type: 'select', design: next });
  };
  const name = isKiku ? 'Kiku' : 'Котики';
  const canvas = `${effectiveConfig.previewCanvasWidth} × ${effectiveConfig.previewCanvasHeight}`;
  const emptyLive = previewMode === 'live' && (!liveChannelReady ||
    !liveMessages.some(message => passesChatFilters(message, effectiveConfig)));

  return (
    <ConfiguratorRangeContext.Provider value={rangeContext}>
    <div className="configurator-app" data-design={design}>
      <header className="studio-header">
        <div className="studio-brand">
          <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
            <path fill="currentColor" d="M3 9Q3 0 13 7Q18 6 23 7Q33 0 33 9V20Q33 29 23 29H15L7 34V27Q3 25 3 19Z"/>
            <path d="M11 15v2m14-2v2m-11 4q2 3 4 0 2 3 4 0" fill="none" stroke="#292232" strokeWidth="2.5" strokeLinecap="round"/>
          </svg>
          <h1>Студия чата</h1>
        </div>
        <DesignPicker design={design} onChange={selectDesign} />
        <div className="studio-actions">
          <label className="channel-control">
            <Icon name="twitch" size={18} />
            <input ref={channelInput} aria-label="Twitch канал" placeholder="Канал Twitch" value={config.channel}
              autoCapitalize="none" autoComplete="off" spellCheck="false" aria-invalid={channelError}
              aria-describedby={channelError ? 'missing-channel' : undefined}
              onBlur={() => setNeedChannel(false)}
              onChange={e => { setNeedChannel(false); update('channel', channelLogin(e.target.value)); }} />
            {channelError && <span role="alert" id="missing-channel">Для OBS нужен канал Twitch</span>}
          </label>
          <button type="button" className="icon-button" title="Открыть оверлей" aria-label="Открыть оверлей" onClick={openOverlay}><Icon name="open"/></button>
          <button type="button" className="primary-action" aria-label="Копировать для OBS" onClick={copyUrl}>
            <Icon name={copied ? 'check' : 'copy'}/><span>{copied ? 'Скопировано' : 'Копировать для OBS'}</span><b aria-hidden="true">OBS</b>
          </button>
          <StudioMenu icon="more" label="Ещё">
            <button type="button" onClick={() => setDialog('help')}><Icon name="help"/> Как подключить OBS</button>
            <button type="button" onClick={exportJson}><Icon name="copy"/> Экспорт JSON</button>
            <button type="button" onClick={importJson}><Icon name="import"/> Импорт JSON</button>
            <button type="button" onClick={() => setDialog('diagnostics')}><Icon name="check"/> Проверка настроек</button>
            <button type="button" onClick={() => setDialog('reset')}><Icon name="reset"/> Сбросить оформление</button>
          </StudioMenu>
        </div>
      </header>
      {(invalidLink || saveStatus !== 'saved') && <div className="studio-warning">
      {invalidLink && <p role="status">Настройки из ссылки не применены. Проверьте тему и шаблон.{' '}
        <button type="button" className="underline" onClick={() => { if (removeEditorFields()) setInvalidLink(false); }}>Убрать параметры</button>
      </p>}
      {saveStatus === 'error' && <p role="status" className="text-[11px] text-amber-200">Автосохранение недоступно. Сохраните текущие настройки через «Экспорт JSON».</p>}
      {(recoveryRaw != null || saveStatus === 'conflict' || saveStatus === 'changed-again') && <div className="text-xs text-amber-200">
        <p role="status">{saveStatus === 'damaged' ? 'Не удалось прочитать настройки. Автосохранение приостановлено.'
          : saveStatus === 'damaged-error' ? 'Не удалось сохранить замену. Можно скопировать исходные данные или черновик.'
          : saveStatus === 'conflict' ? 'В другой вкладке сохранены новые настройки. Ваш черновик не сохранён.'
          : 'Настройки в другой вкладке снова изменились. Ваш черновик не сохранён.'}</p>
        {recoveryRaw != null && <button type="button" className="mr-3 underline" onClick={() => void copyText(recoveryRaw, 'Исходный текст')}>Скопировать исходные данные</button>}
        <button type="button" className="mr-3 underline" onClick={exportJson}>Копировать JSON черновика</button>
        <button type="button" className="underline" onClick={() => saveWorkspace(edits.current(), true)}>Заменить сохранённые настройки</button>
      </div>}
      </div>}
      <div className="configurator-workspace">
        <main aria-label="Предпросмотр">
          <PreviewTools mode={previewMode} onMode={mode => {
            if (previewMode === mode) return;
            if (mode === 'live') setLiveChannel(config.channel);
            setPreviewMode(mode);
          }} bg={bg} onBg={bg => changeView({ bg })} zoom={zoom} onZoom={zoom => changeView({ zoom })} room={room}
            onDone={kikuEditing ? () => setEditing(false) : undefined} />
          <div ref={previewContainerRef} className="configurator-preview configurator-scroll-area">
            <div className="grid min-h-full min-w-full place-items-center">
              <div className="studio-canvas" style={{ width: previewDisplay.width, height: previewDisplay.height }}>
                <div
                  style={{
                    width: effectiveConfig.previewCanvasWidth,
                    height: effectiveConfig.previewCanvasHeight,
                    transform: `scale(${previewDisplay.scale})`,
                    transformOrigin: 'top left',
                    position: 'relative',
                  }}
                >
                  {!room && <div className="preview-bg" aria-hidden="true" data-backdrop={bg} />}
                  <div style={{ position: 'absolute', inset: 0, zIndex: 1 }}>
                    <KikuStage config={effectiveConfig} onUpdateConfig={handlePreviewConfigUpdate} previewScale={previewDisplay.scale} kikuEditor={kikuEditor}>
                      <ChatOverlay
                        key={isKiku ? `kiku-preview-${kikuEditor.enabled ? 'edit' : 'view'}` : 'preview'}
                        config={previewConfig}
                        isPreview
                        previewScale={previewDisplay.scale}
                        kikuEditor={kikuEditor}
                        externalMessages={previewMode === 'live' ? (liveChannelReady ? liveMessages : EMPTY_PREVIEW_MESSAGES) : messages}
                        liveArrivals={previewMode === 'live' ? liveArrivals : undefined}
                        onUpdateConfig={handlePreviewConfigUpdate}
                      />
                    </KikuStage>
                  </div>
                </div>
                {emptyLive && !kikuEditing && <span className="empty-preview">
                  {config.channel ? 'Ждём сообщения из Twitch' : 'Введите канал Twitch'}
                </span>}
              </div>
            </div>
          </div>
          <DemoControls design={design} visible={previewMode === 'demo'} running={simRunning} editing={kikuEditing}
            onPause={() => changeView({ running: !running })} onClear={() => changeView({ messages: [] })} onAppend={appendDemo} />
          {previewMode === 'live' && <div className="studio-live" role="status" data-status={status}><i/>
              {!config.channel ? 'Укажите канал Twitch' : status === 'connected' ? 'Подключено' : status === 'connecting' ? 'Подключение…' : 'Нет соединения'}
              {config.channel && <strong>#{config.channel}</strong>}
            </div>}
        </main>
        <aside className="configurator-inspector" aria-label={`Настройки · ${name}`}>
          <PagePicker kiku={isKiku} page={page} onChange={page => changeView({ page })}/>
          <InspectorBody scope={design + page}>
            {isKiku ? <KikuSettingsPanel page={page}
                config={effectiveConfig} onUpdate={update}
                onSceneModeChange={mode => setConfig(prev => applyKikuSceneMode(prev, mode))}
                onPatch={handlePreviewConfigUpdate} editing={kikuEditing}
                onEditingChange={enabled => { setEditing(enabled); changeView({ running: false }); }}
                selectedTarget={kikuEditTarget} onSelectTarget={setKikuEditTarget} />
              : <CatSettingsPanel page={page} config={config} update={update} patch={handlePreviewConfigUpdate}
                  onExample={previewMode === 'demo' ? message => { changeView({ running: false }); appendDemo(message); } : undefined}
                  delayAssetUrl={delayAssetUrl} flushAssetUrl={flushAssetUrl}/>}
          </InspectorBody>
          <footer className="obs-footer">
            {config.showDiagnostics && diagnostics.length > 0 && <button type="button" className="diagnostic-notice" onClick={() => setDialog('diagnostics')}>Замечания · {diagnostics.length}</button>}
            <div><button type="button" onClick={() => setDialog('help')} title="Как подключить OBS">Источник OBS <Icon name="help" size={15}/></button>
              <strong>{canvas} px</strong>
            </div>
          <span className="relative flex min-w-0">
            <input
              readOnly
              ref={obsLink.input}
              aria-label="URL для OBS Browser Source"
              onClick={event => event.currentTarget.select()}
              className="min-w-0 flex-1 rounded-md border border-white/10 bg-black/35 px-2.5 py-2 font-mono text-[11px] text-white/55 outline-none"
            />
            <span ref={obsLink.prefix} aria-hidden="true" className="obs-url-prefix pointer-events-none absolute inset-x-2.5 top-1/2 hidden -translate-y-1/2 truncate font-mono text-[11px] text-white/55" />
          </span>
          </footer>
        </aside>
      </div>
      {copyNotice && <p className={copied ? 'sr-only' : 'studio-toast'} role="status">{copyNotice}</p>}
      {dialog === 'reset' && <ConfiguratorDialog title={`Сбросить «${name}»?`} onClose={() => setDialog(null)}>
        <p>Вернутся исходные настройки этого оформления. Канал Twitch и настройки второго чата сохранятся.</p>
        <div className="studio-dialog-actions">
          <button type="button" data-dialog-initial-focus onClick={() => setDialog(null)}>Отмена</button>
          <button type="button" className="primary-action" onClick={() => {
            dispatchConfig({ type: 'reset' });
            setEditing(false);
            changeView(desk(isKiku ? DEMO_MESSAGES : makeCatDemo()));
            setDialog(null);
          }}>Сбросить «{name}»</button>
        </div>
      </ConfiguratorDialog>}
      {dialog === 'help' && <ConfiguratorDialog title="Как подключить OBS" onClose={() => setDialog(null)}>
        <ol className="list-decimal space-y-2 pl-5">
          <li>Укажите свой канал Twitch вверху и нажмите «Копировать для OBS».</li>
          <li>В OBS добавьте источник «Браузер» и вставьте ссылку в поле URL.</li>
          <li>Задайте размер <strong>{canvas} px</strong>. После правок обновите ссылку в OBS.</li>
        </ol>
        <p className="mt-4">{room ? 'В кадре будет фон комнаты Kiku.' : 'В OBS фон прозрачный. Фон предпросмотра виден только здесь.'} В эфир попадут только сообщения из Twitch.</p>
      </ConfiguratorDialog>}
      {dialog === 'diagnostics' && <ConfiguratorDialog title="Проверка настроек" onClose={() => setDialog(null)}>
        <RowToggle label="Показывать предупреждения" value={config.showDiagnostics} onChange={v => update('showDiagnostics', v)}/>
        {diagnostics.length ? diagnostics.map(item => <p key={item.type} data-diagnostic={item.type} data-severity={item.severity}>{item.message}</p>) : <p>Замечаний нет.</p>}
      </ConfiguratorDialog>}
      {transfer && (
        <ConfiguratorDialog title={transfer.title} onClose={() => { transferVersion.current += 1; setTransfer(null); }}>
          {transfer.kind === 'long-url' ? <>
            <p>С такой ссылкой вместо оверлея может открыться пустая вкладка. Замените встроенные изображения ссылками. JSON сохранит настройки с картинками для импорта в редактор.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" data-dialog-initial-focus className="rounded-md bg-violet-600 px-3 py-2 text-sm"
                onClick={() => { setTransfer(null); void exportJson(); }}>Копировать JSON настроек</button>
              <button type="button" className="rounded-md border border-white/20 px-3 py-2 text-sm"
                onClick={() => { setTransfer(null); void copyText(transfer.href, 'Полный адрес'); }}>Копировать адрес как текст</button>
            </div>
          </> : <>
          <textarea
            data-dialog-initial-focus
            aria-label={transfer.kind === 'import' ? 'JSON для импорта' : 'Текст для ручного копирования'}
            readOnly={transfer.kind === 'copy'}
            value={transferText}
            onFocus={event => { if (transfer.kind === 'copy') event.currentTarget.select(); }}
            onChange={event => { transferVersion.current += 1; setTransferText(event.target.value); setTransferError(''); }}
            rows={12}
            className="w-full rounded-md border border-white/20 bg-black/30 p-3 font-mono text-xs text-white outline-none focus:border-violet-400"
          />
          {transfer.kind === 'copy' && recoveryRaw != null && transferText === recoveryRaw && (
            <button type="button" className="mt-2 underline" onClick={() => {
              // Textareas normalize CRLF. The downloaded source keeps the original line endings.
              const url = URL.createObjectURL(new Blob([recoveryRaw], { type: 'text/plain;charset=utf-8' }));
              const link = document.createElement('a');
              link.href = url; link.download = 'twitch-overlay-source.txt'; link.click();
              setTimeout(() => URL.revokeObjectURL(url), 0);
            }}>Скачать исходный текст</button>
          )}
          {transferError && <p role="status" className="mt-2 text-xs text-amber-200">{transferError}</p>}
          {transfer.kind === 'import' && (
            <button type="button" onClick={applyImportedJson} disabled={!transferText.trim()} className="mt-3 rounded-md bg-violet-600 px-4 py-2 text-sm disabled:opacity-40">Применить настройки</button>
          )}
          </>}
        </ConfiguratorDialog>
      )}
    </div>
    </ConfiguratorRangeContext.Provider>
  );
}
