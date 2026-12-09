import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BOTS, ChatMessage, OverlayConfig } from '../types/chat';
import { useTwitchChat } from '../hooks/useTwitchChat';
import { ChatMessageItem, getMessageAnimationDurationMs } from './ChatMessage';
import { formatCustomBubbleBackground, getChatFrameDecorationStyle, getChatFrameDecorationUrl } from '../utils/chatSkinAssets';
import { getAnchorStyle, getFrameStyle } from '../utils/overlayConfigTools';
import { KikuFrame } from './KikuFrame';
import { createDragOffsetUpdater, getPreviewDragDelta, startPointerDragSession } from '../utils/resourceLifecycle';
import { useMessageFlowMotion } from '../hooks/useMessageFlowMotion';
import type { KikuCompositionEditor } from '../utils/kikuComposition';

interface Props {
  config: OverlayConfig;
  isPreview?: boolean;
  externalMessages?: ChatMessage[];
  onUpdateConfig?: (patch: Partial<OverlayConfig>) => void;
  previewScale?: number;
  kikuEditor?: KikuCompositionEditor;
}

type DisplayMessage = ChatMessage & { spamCount?: number };

function sameDisplayMessage(previous: DisplayMessage, next: DisplayMessage): boolean {
  return previous === next || (previous.badges === next.badges &&
    Object.keys(previous).length === Object.keys(next).length &&
    (Object.keys(next) as Array<keyof DisplayMessage>).every(key => key === 'emotes' || previous[key] === next[key]) &&
    (previous.emotes === next.emotes || (
      previous.emotes.length === next.emotes.length && previous.emotes.every((emote, i) =>
        emote.id === next.emotes[i].id && emote.positions.length === next.emotes[i].positions.length &&
        emote.positions.every((position, j) =>
          position.start === next.emotes[i].positions[j].start && position.end === next.emotes[i].positions[j].end),
      )
    )));
}

function hasSameMessageSemantics(first: ChatMessage, next: ChatMessage): boolean {
  return first.isAction === next.isAction &&
    first.isBroadcaster === next.isBroadcaster &&
    first.isMod === next.isMod &&
    first.isVip === next.isVip &&
    first.isSubscriber === next.isSubscriber;
}

export function collapseSpamMessages(msgs: ChatMessage[], enable: boolean): Array<ChatMessage & { spamCount?: number }> {
  if (!enable || msgs.length === 0) return msgs;
  
  const collapsed: Array<ChatMessage & { spamCount?: number }> = [];
  
  for (const msg of msgs) {
    const curText = msg.message.trim();
    const words = curText.split(/\s+/);
    let candidate: ChatMessage & { spamCount?: number } = msg;

    if (!msg.systemEvent && words.length > 1 && new Set(words).size === 1) {
      const singleWord = words[0];
      const wordStart = [...msg.message].length - [...msg.message.trimStart()].length;
      const wordEnd = wordStart + [...singleWord].length;
      candidate = {
        ...msg,
        message: singleWord,
        spamCount: words.length,
        emotes: msg.emotes.map(emote => ({
          ...emote,
          positions: emote.positions
            .filter(position => position.start >= wordStart && position.end < wordEnd)
            .map(position => ({ start: position.start - wordStart, end: position.end - wordStart })),
        })).filter(emote => emote.positions.length > 0),
      };
    }

    const prev = collapsed[collapsed.length - 1];
    const candidateText = candidate.message.trim();
    const prevText = prev ? prev.message.trim() : '';
    
    if (prev && !prev.systemEvent && !candidate.systemEvent &&
      hasSameMessageSemantics(prev, candidate) && candidateText === prevText && candidateText.length > 0) {
      collapsed[collapsed.length - 1] = {
        ...prev,
        id: msg.id,
        spamCount: (prev.spamCount ?? 1) + (candidate.spamCount ?? 1),
        timestamp: msg.timestamp,
      };
    } else {
      collapsed.push(candidate);
    }
  }
  
  return collapsed;
}

export function collapseSameUserMessages(
  msgs: Array<ChatMessage & { spamCount?: number }>,
  enable: boolean,
): Array<ChatMessage & { spamCount?: number }> {
  if (!enable) return msgs;
  const collapsed: Array<ChatMessage & { spamCount?: number }> = [];

  for (const msg of msgs) {
    const prev = collapsed[collapsed.length - 1];
    const canMerge = prev &&
      prev.username === msg.username &&
      hasSameMessageSemantics(prev, msg) &&
      !prev.systemEvent &&
      !msg.systemEvent &&
      (prev.spamCount ?? 1) === 1 &&
      (msg.spamCount ?? 1) === 1 &&
      prev.emotes.length === 0 &&
      msg.emotes.length === 0;

    if (canMerge) {
      collapsed[collapsed.length - 1] = {
        ...prev,
        id: msg.id,
        message: `${prev.message} / ${msg.message}`,
        timestamp: msg.timestamp,
      };
    } else {
      collapsed.push(msg);
    }
  }

  return collapsed;
}

function priorityScore(msg: ChatMessage): number {
  if (msg.systemEvent) return 4;
  if (msg.isBroadcaster) return 3;
  if (msg.isMod || msg.isVip) return 2;
  if (msg.isSubscriber) return 1;
  return 0;
}

export function shouldAutoScrollChat(config: OverlayConfig): boolean {
  return config.direction === 'bottom-to-top' || config.layoutTemplate === 'kikuChat';
}

function ChatOverlayComponent({ config, isPreview = false, externalMessages, onUpdateConfig, previewScale = 1, kikuEditor }: Props) {
  const { messages: ownMessages, status } = useTwitchChat({
    channel: isPreview || externalMessages !== undefined ? '' : config.channel,
    maxMessages: config.maxMessages,
    hideBots: config.hideBots,
    hideCommands: config.hideCommands,
  });

  const inputMessages = externalMessages ?? ownMessages;
  const { hideBots, hideCommands, maxMessages, enableSpamCollapse, collapseSameUser, priorityMode } = config;
  const previousDisplay = useRef<DisplayMessage[]>([]);
  const displayMessages = useMemo(() => {
    const rawMessages = inputMessages.filter(message =>
      !(hideBots && BOTS.includes(message.username.toLowerCase())) &&
      !(hideCommands && message.message.startsWith('!')),
    ).slice(-maxMessages);
    const spamCollapsed = collapseSpamMessages(rawMessages, enableSpamCollapse);
    const userCollapsed = collapseSameUserMessages(spamCollapsed, collapseSameUser);
    const ordered = [...userCollapsed];
    if (priorityMode) ordered.sort((a, b) => priorityScore(a) - priorityScore(b));
    ordered.reverse();
    const byId = new Map(previousDisplay.current.map(message => [message.id, message]));
    const display = ordered.map(message => {
      const previous = byId.get(message.id);
      return previous && sameDisplayMessage(previous, message) ? previous : message;
    });
    return display.length === previousDisplay.current.length &&
      display.every((message, index) => message === previousDisplay.current[index]) ? previousDisplay.current : display;
  }, [inputMessages, hideBots, hideCommands, maxMessages, enableSpamCollapse, collapseSameUser, priorityMode]);
  const needsCustomSkin = displayMessages.length > 0 && config.layoutTemplate !== 'kikuChat' && config.bubbleSkinPreset === 'custom';
  const customBubbleBackground = useMemo(() =>
    needsCustomSkin ? formatCustomBubbleBackground(config.bubbleSkinCustomUrl) : undefined,
  [needsCustomSkin, config.bubbleSkinCustomUrl]);

  useLayoutEffect(() => { previousDisplay.current = displayMessages; }, [displayMessages]);

  const previousTiming = useRef<{ policy: string; starts: Map<string, number> } | null>(null);
  const lifetimePolicy = JSON.stringify([config.hideAfter, config.animationOut, config.animationSpeed, config.reducedMotion, config.eventDurationMultiplier]);
  const lifetimeStarts = useMemo(() => {
    const previous = previousTiming.current;
    const starts = previous?.policy === lifetimePolicy ? previous.starts : undefined;
    const now = Date.now();
    return new Map(inputMessages.map(message => [message.id, starts?.get(message.id) ?? now]));
  }, [inputMessages, lifetimePolicy]);
  useLayoutEffect(() => {
    previousTiming.current = { policy: lifetimePolicy, starts: lifetimeStarts };
  }, [lifetimePolicy, lifetimeStarts]);

  const containerRef = useRef<HTMLDivElement>(null);
  const frameDragCleanupRef = useRef<((event?: { pointerId: number }) => void) | null>(null);
  const updateFrameConfigRef = useRef(onUpdateConfig);
  const flowLayoutDurationRef = useRef(0);
  const pendingAutoScrollRef = useRef(false);
  const [flowLayoutRevision, setFlowLayoutRevision] = useState(0);
  const [documentVisible, setDocumentVisible] = useState(() =>
    typeof document === 'undefined' || document.visibilityState !== 'hidden');

  const stopFrameDragSession = useCallback((event?: { pointerId: number }) => {
    frameDragCleanupRef.current?.(event);
  }, []);

  useLayoutEffect(() => { updateFrameConfigRef.current = onUpdateConfig; }, [onUpdateConfig]);
  const canDragFrame = Boolean(onUpdateConfig);
  useLayoutEffect(() => stopFrameDragSession, [canDragFrame, config.chatFrameDecorationPreset, config.chatFrameDecorationCustomUrl,
    config.layoutTemplate, previewScale, stopFrameDragSession]);

  useEffect(() => {
    pendingAutoScrollRef.current = shouldAutoScrollChat(config);
  }, [displayMessages, config.direction, config.layoutTemplate, config.kikuSceneMode]);

  useEffect(() => {
    if (!documentVisible || !pendingAutoScrollRef.current || !containerRef.current) return;
    pendingAutoScrollRef.current = false;
    containerRef.current.scrollTop = 0;
  });

  const isBottomToTop = config.direction === 'bottom-to-top';
  const flowLayoutKey = useMemo(() => displayMessages.map(message => message.id).join('\u001f'), [displayMessages]);
  const entryDurationMs = getMessageAnimationDurationMs(
    config.animationIn,
    config.animationSpeed,
    config.reducedMotion,
  );
  const exitDurationMs = config.hideAfter > 0
    ? getMessageAnimationDurationMs(config.animationOut, config.animationSpeed, config.reducedMotion)
    : 0;
  const noteFlowLayoutChange = useCallback((durationMs: number) => {
    flowLayoutDurationRef.current = durationMs;
    setFlowLayoutRevision(revision => revision + 1);
  }, []);
  const onFlowLayoutChange = !config.reducedMotion && (entryDurationMs > 0 || exitDurationMs > 0)
    ? noteFlowLayoutChange : undefined;

  useMessageFlowMotion(containerRef, {
    layoutKey: flowLayoutKey,
    layoutRevision: flowLayoutRevision,
    entryDurationMs,
    layoutDurationMs: flowLayoutDurationRef.current,
    exitDurationMs,
    reducedMotion: config.reducedMotion,
    onVisibilityChange: setDocumentVisible,
    entryDirection: entryDurationMs > 0 && config.layoutTemplate === 'kikuChat' && config.animationIn === 'slideUp' ? config.direction : undefined,
  });

  const isBento = config.layoutStyle === 'bento' || config.layoutTemplate === 'bentoPriority';
  const isInline = config.layoutStyle === 'inline';

  const flexStyle: React.CSSProperties = isBento
    ? {
        display: 'flex',
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: '8px',
        alignContent: 'flex-start',
        overflowY: 'auto',
        height: '100%',
        width: '100%',
      }
    : {
        display: 'flex',
        flexDirection: isBottomToTop ? 'column-reverse' : 'column',
        gap: isInline ? '2px' : `${config.messageGap}px`,
        width: '100%',
        height: '100%',
        justifyContent: isBottomToTop ? 'flex-start' : 'flex-start',
      };

  const anchorStyle = getAnchorStyle(config);
  const frameStyle = getFrameStyle(config);
  const chatFrameDecorationUrl = getChatFrameDecorationUrl(config);
  const handleFrameDecorationPointerDown = useCallback((e: React.PointerEvent<HTMLImageElement>) => {
    if (!onUpdateConfig || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startY = e.clientY;
    const base = { x: config.chatFrameDecorationOffsetX ?? 0, y: config.chatFrameDecorationOffsetY ?? 0 };

    const onMove = createDragOffsetUpdater(base, ev => {
      const delta = getPreviewDragDelta(ev.clientX - startX, ev.clientY - startY, previewScale);
      return { x: Math.round(base.x + delta.x), y: Math.round(base.y + delta.y) };
    }, ({ x, y }) => updateFrameConfigRef.current?.({ chatFrameDecorationOffsetX: x, chatFrameDecorationOffsetY: y }));
    stopFrameDragSession();
    frameDragCleanupRef.current = startPointerDragSession(
      window,
      onMove,
      { pointerId: e.pointerId, captureTarget: e.currentTarget, onStop: () => { frameDragCleanupRef.current = null; } },
    );
  }, [config.chatFrameDecorationOffsetX, config.chatFrameDecorationOffsetY, onUpdateConfig, previewScale, stopFrameDragSession]);

  if (config.layoutTemplate === 'kikuChat') {
    return (
      <KikuFrame config={config} onUpdateConfig={onUpdateConfig} previewScale={previewScale} kikuEditor={kikuEditor}>
        <div
          ref={containerRef}
          className="kiku-message-list"
          data-chat-direction={config.direction}
          style={{
            display: 'flex',
            flexDirection: isBottomToTop ? 'column-reverse' : 'column',
            justifyContent: config.kikuSceneMode === 'bubbles'
              ? config.chatAnchor.startsWith('top') ? isBottomToTop ? 'flex-end' : 'flex-start'
                : config.chatAnchor.startsWith('bottom') ? isBottomToTop ? 'flex-start' : 'flex-end' : 'center'
              : undefined,
            gap: `${config.messageGap}px`,
            width: '100%',
            height: '100%',
            position: 'relative',
            overflow: config.kikuSceneMode === 'bubbles' ? 'visible' : 'hidden',
          }}
        >
          {displayMessages.map(msg => (
            <ChatMessageItem
              key={msg.id}
              message={msg}
              lifetimeStartedAt={lifetimeStarts.get(msg.id)}
              documentVisible={documentVisible}
              config={config}
              isPreview={isPreview}
              onUpdateConfig={onUpdateConfig}
              previewScale={previewScale}
              kikuEditor={kikuEditor}
              onFlowLayoutChange={onFlowLayoutChange}
            />
          ))}
        </div>
      </KikuFrame>
    );
  }

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        padding: `${config.safeAreaY}px ${config.safeAreaX}px`,
        boxSizing: 'border-box',
        position: 'relative',
        ...anchorStyle,
      }}
    >
      {isPreview && !externalMessages && status !== 'connected' && config.channel && (
        <div
          style={{
            position: 'absolute',
            top: 8,
            right: 8,
            padding: '4px 10px',
            borderRadius: 4,
            fontSize: 11,
            background:
              status === 'connecting' ? '#f59e0b'
              : status === 'error' ? '#ef4444'
              : '#6b7280',
            color: '#fff',
            zIndex: 10,
          }}
        >
          {status === 'connecting' ? '⏳ Подключение...'
            : status === 'error' ? '❌ Ошибка'
            : '⏸ Отключён'}
        </div>
      )}

      <div
        style={{
          ...frameStyle,
          position: 'relative',
          display: 'flex',
          flexDirection: isBottomToTop ? 'column-reverse' : 'column',
        }}
      >
        {chatFrameDecorationUrl && (
          <img
            src={chatFrameDecorationUrl}
            alt=""
            aria-hidden="true"
            className="chat-frame-decoration-asset"
            style={{
              ...getChatFrameDecorationStyle(config),
              ...(onUpdateConfig ? { pointerEvents: 'auto', cursor: 'grab' } : {}),
            }}
            onPointerDown={onUpdateConfig ? handleFrameDecorationPointerDown : undefined}
            onLostPointerCapture={onUpdateConfig ? stopFrameDragSession : undefined}
          />
        )}
        <div
          ref={containerRef}
          style={{
            ...flexStyle,
            position: 'relative',
            zIndex: 1,
            pointerEvents: onUpdateConfig ? 'none' : undefined,
          }}
        >
          {displayMessages.map(msg => (
            <ChatMessageItem
              key={msg.id}
              message={msg}
              lifetimeStartedAt={lifetimeStarts.get(msg.id)}
              documentVisible={documentVisible}
              config={config}
              isPreview={isPreview}
              onUpdateConfig={onUpdateConfig}
              previewScale={previewScale}
              customBubbleBackground={customBubbleBackground}
              onFlowLayoutChange={onFlowLayoutChange}
            />
          ))}
        </div>

        {isPreview && displayMessages.length === 0 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              height: '100%',
              flexDirection: 'column',
              gap: 8,
              opacity: 0.4,
              color: '#888',
              fontSize: 13,
              textAlign: 'center',
              pointerEvents: 'none',
            }}
          >
            {config.channel ? (
              <>
                <span style={{ fontSize: 28 }}>💬</span>
                <span>Ожидание сообщений в чате<br />
                  <strong>{config.channel}</strong>
                </span>
              </>
            ) : (
              <>
                <span style={{ fontSize: 28 }}>📺</span>
                <span>Введите имя Twitch-канала<br />чтобы увидеть превью</span>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export const ChatOverlay = memo(ChatOverlayComponent);
