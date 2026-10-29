import { useCallback, useEffect, useRef, useState } from 'react';
import { BOTS, ChatMessage, OverlayConfig } from '../types/chat';
import { useTwitchChat } from '../hooks/useTwitchChat';
import { ChatMessageItem, getMessageAnimationDurationMs } from './ChatMessage';
import { getChatFrameDecorationStyle, getChatFrameDecorationUrl } from '../utils/chatSkinAssets';
import { getAnchorStyle, getFrameStyle } from '../utils/overlayConfigTools';
import { KikuFrame } from './KikuFrame';
import { getPreviewDragDelta, startPointerDragSession, type PointerListenerTarget } from '../utils/resourceLifecycle';
import { useMessageFlowMotion } from '../hooks/useMessageFlowMotion';
import type { KikuCompositionEditor } from '../utils/kikuComposition';

interface Props {
  config: OverlayConfig;
  isPreview?: boolean;
  /** If provided, use these messages instead of creating own WS connection */
  externalMessages?: ChatMessage[];
  /** When in preview mode, called when user drags a decoration asset to reposition it */
  onUpdateConfig?: (patch: Partial<OverlayConfig>) => void;
  /** Converts preview screen pixels to the original OBS canvas coordinates. */
  previewScale?: number;
  kikuEditor?: KikuCompositionEditor;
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

export function ChatOverlay({ config, isPreview = false, externalMessages, onUpdateConfig, previewScale = 1, kikuEditor }: Props) {
  // A preview or external message provider owns its own connection.
  const { messages: ownMessages, status } = useTwitchChat({
    channel: isPreview || externalMessages !== undefined ? '' : config.channel,
    maxMessages: config.maxMessages,
    hideBots: config.hideBots,
    hideCommands: config.hideCommands,
  });

  const rawMessages = (externalMessages ?? ownMessages).filter(message =>
    !(config.hideBots && BOTS.includes(message.username.toLowerCase())) &&
    !(config.hideCommands && message.message.startsWith('!')),
  ).slice(-config.maxMessages);
  const spamCollapsed = collapseSpamMessages(rawMessages, config.enableSpamCollapse);
  const userCollapsed = collapseSameUserMessages(spamCollapsed, config.collapseSameUser);
  const messages = config.priorityMode
    ? [...userCollapsed].sort((a, b) => priorityScore(a) - priorityScore(b))
    : userCollapsed;

  const containerRef = useRef<HTMLDivElement>(null);
  const frameDragCleanupRef = useRef<((event?: { pointerId: number }) => void) | null>(null);
  const flowLayoutDurationRef = useRef(0);
  const [flowLayoutRevision, setFlowLayoutRevision] = useState(0);

  const stopFrameDragSession = useCallback((event?: { pointerId: number }) => {
    frameDragCleanupRef.current?.(event);
  }, []);

  useEffect(() => stopFrameDragSession, [stopFrameDragSession]);

  const canDragFrame = Boolean(onUpdateConfig);
  useEffect(() => {
    stopFrameDragSession();
  }, [canDragFrame, config.chatFrameDecorationPreset, config.chatFrameDecorationCustomUrl,
    config.layoutTemplate, previewScale, stopFrameDragSession]);

  useEffect(() => {
    if (containerRef.current && shouldAutoScrollChat(config)) {
      containerRef.current.scrollTop = 0;
    }
  }, [messages, config.direction, config.layoutTemplate]);

  const isBottomToTop = config.direction === 'bottom-to-top';
  // Keep a single newest-first DOM order. The flex direction then decides
  // whether that edge is the top or the bottom of the visible chat.
  const displayMessages = [...messages].reverse();
  const flowLayoutKey = displayMessages.map(message => message.id).join('\u001f');
  const entryDurationMs = getMessageAnimationDurationMs(
    config.animationIn,
    config.animationSpeed,
    config.reducedMotion,
  );
  const onFlowLayoutChange = useCallback((durationMs: number) => {
    flowLayoutDurationRef.current = durationMs;
    setFlowLayoutRevision(revision => revision + 1);
  }, []);

  useMessageFlowMotion(containerRef, {
    layoutKey: flowLayoutKey,
    layoutRevision: flowLayoutRevision,
    entryDurationMs,
    layoutDurationMs: flowLayoutDurationRef.current,
    reducedMotion: config.reducedMotion,
    entryDirection: config.layoutTemplate === 'kikuChat' && config.animationIn === 'slideUp' ? config.direction : undefined,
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
    const baseX = config.chatFrameDecorationOffsetX ?? 0;
    const baseY = config.chatFrameDecorationOffsetY ?? 0;

    const onMove = (ev: PointerEvent) => {
      const delta = getPreviewDragDelta(ev.clientX - startX, ev.clientY - startY, previewScale);
      onUpdateConfig({
        chatFrameDecorationOffsetX: Math.round(baseX + delta.x),
        chatFrameDecorationOffsetY: Math.round(baseY + delta.y),
      });
    };
    stopFrameDragSession();
    frameDragCleanupRef.current = startPointerDragSession(
      window as unknown as PointerListenerTarget,
      onMove,
      { pointerId: e.pointerId, captureTarget: e.currentTarget },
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
      {/* Connection status indicator (preview only, when not using external messages) */}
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
            // Empty list space must not intercept drags of the frame below it.
            pointerEvents: onUpdateConfig ? 'none' : undefined,
          }}
        >
          {displayMessages.map(msg => (
            <ChatMessageItem
              key={msg.id}
              message={msg}
              config={config}
              isPreview={isPreview}
              onUpdateConfig={onUpdateConfig}
              previewScale={previewScale}
              onFlowLayoutChange={onFlowLayoutChange}
            />
          ))}
        </div>

        {/* Empty state (preview only) */}
        {isPreview && messages.length === 0 && (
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
