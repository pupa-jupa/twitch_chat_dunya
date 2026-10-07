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

export function collapseSpamMessages(msgs: ChatMessage[], enable: boolean): Array<ChatMessage & { spamCount?: number }> {
  if (!enable || msgs.length === 0) return msgs;
  
  const collapsed: Array<ChatMessage & { spamCount?: number }> = [];
  
  for (const msg of msgs) {
    const prev = collapsed[collapsed.length - 1];
    const curText = msg.message.trim();
    const prevText = prev ? prev.message.trim() : '';
    
    if (prev && !prev.systemEvent && !msg.systemEvent && curText === prevText && curText.length > 0) {
      collapsed[collapsed.length - 1] = {
        ...prev,
        id: msg.id,
        spamCount: (prev.spamCount || 1) + 1,
        timestamp: msg.timestamp,
      };
    } else {
      const words = curText.split(/\s+/);
      const uniqueWords = new Set(words);
      if (!msg.systemEvent && words.length > 1 && uniqueWords.size === 1) {
        const singleWord = words[0];
        collapsed.push({
          ...msg,
          message: singleWord,
          spamCount: words.length,
          emotes: msg.emotes.length > 0 ? [{
            id: msg.emotes[0].id,
            positions: [{ start: 0, end: [...singleWord].length - 1 }]
          }] : []
        });
      } else {
        collapsed.push(msg);
      }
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
      !prev.systemEvent &&
      !msg.systemEvent &&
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
  // Only connect when NOT in preview mode (preview parent manages the connection)
  const { messages: ownMessages, status } = useTwitchChat({
    channel: isPreview ? '' : config.channel,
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
  const frameDragCleanupRef = useRef<(() => void) | null>(null);
  const flowLayoutDurationRef = useRef(0);
  const [flowLayoutRevision, setFlowLayoutRevision] = useState(0);

  const stopFrameDragSession = useCallback(() => {
    frameDragCleanupRef.current?.();
    frameDragCleanupRef.current = null;
  }, []);

  useEffect(() => stopFrameDragSession, [stopFrameDragSession]);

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
    if (!onUpdateConfig) return;
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startY = e.clientY;
    const baseX = config.chatFrameDecorationOffsetX ?? 0;
    const baseY = config.chatFrameDecorationOffsetY ?? 0;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);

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
