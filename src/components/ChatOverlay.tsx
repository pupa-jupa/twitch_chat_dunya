import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_CONFIG, ChatMessage, OverlayConfig } from '../types/chat';
import { passesChatFilters } from '../utils/twitchChatClient';
import { useTwitchChat } from '../hooks/useTwitchChat';
import { ChatMessageItem, getMessageAnimationDurationMs, sliceMessageEmotes } from './ChatMessage';
import { useCatWindow } from '../hooks/useCatWindow';
import { catPalette } from './CatHead';
import { formatCustomBubbleBackground, getChatFrameDecorationStyle, getChatFrameDecorationUrl } from '../utils/chatSkinAssets';
import { getAnchorStyle, getFrameStyle } from '../utils/overlayConfigTools';
import { KikuFrame } from './KikuFrame';
import { useAssetDrag } from '../hooks/useAssetDrag';
import { useMessageFlowMotion } from '../hooks/useMessageFlowMotion';
import { placeCats } from '../utils/catChat';
import type { KikuCompositionEditor } from '../utils/kikuComposition';

interface Props {
  config: OverlayConfig;
  isPreview?: boolean;
  externalMessages?: ChatMessage[];
  liveArrivals?: WeakMap<ChatMessage, number>;
  onUpdateConfig?: (patch: Partial<OverlayConfig>) => void;
  previewScale?: number;
  kikuEditor?: KikuCompositionEditor;
}

type DisplayMessage = ChatMessage & { spamCount?: number };

const sceneFields = new Set<keyof OverlayConfig>([
  'kikuFrameOffsetX', 'kikuFrameOffsetY', 'kikuChatOffsetX', 'kikuChatOffsetY',
  'kikuFrameOpacity', 'kikuSceneLayerOrder', 'safeAreaX', 'safeAreaY', 'chatAnchor',
]);
const cardFields = (Object.keys(DEFAULT_CONFIG) as (keyof OverlayConfig)[]).filter(key => !sceneFields.has(key));

function useCardConfig(config: OverlayConfig) {
  const committed = useRef(config);
  const previous = committed.current;
  const result = config !== previous && config.layoutTemplate === 'kikuChat' &&
    cardFields.every(key => config[key] === previous[key]) ? previous : config;
  useLayoutEffect(() => { committed.current = result; }, [result]);
  return result;
}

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

export function collapseSpamMessages(msgs: ChatMessage[], enable: boolean): DisplayMessage[] {
  if (!enable || msgs.length === 0) return msgs;

  const collapsed: DisplayMessage[] = [];

  for (const msg of msgs) {
    if (msg.systemEvent) {
      collapsed.push(msg);
      continue;
    }
    const text = msg.message.trim();
    const words = text.split(/\s+/);
    let candidate: DisplayMessage = msg;
    if (words.length > 1 && words.every(word => word === words[0])) {
      const wordStart = msg.message.length - msg.message.trimStart().length;
      candidate = {
        ...msg,
        message: words[0],
        spamCount: words.length,
        emotes: sliceMessageEmotes(msg.emotes, wordStart, [...words[0]].length),
      };
    }

    const prev = collapsed[collapsed.length - 1];
    const candidateText = candidate === msg ? text : candidate.message;
    if (prev && !prev.systemEvent && candidateText && candidateText === prev.message.trim() &&
      hasSameMessageSemantics(prev, candidate)) {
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
  msgs: DisplayMessage[],
  enable: boolean,
): DisplayMessage[] {
  if (!enable) return msgs;
  const collapsed: DisplayMessage[] = [];

  for (const msg of msgs) {
    const prev = collapsed[collapsed.length - 1];
    const canMerge = prev &&
      prev.username === msg.username &&
      (!prev.userId || !msg.userId || prev.userId === msg.userId) &&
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
        userId: prev.userId ?? msg.userId,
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

function measureKikuCards(list: HTMLElement, cards: HTMLElement[], targets: Set<HTMLElement>) {
  targets.add(list);
  const height = list.clientHeight;
  const start = list.scrollTop;
  const rows = cards.map((card, index) => {
    const top = card.offsetTop - start;
    const size = card.offsetHeight;
    const inner = card.firstElementChild as HTMLElement;
    const clipped = index > 0 && (top < -1 || top + size > height + 1);
    return { card, clipped, inner, scale: !index && size > height ? String(height / size) : '' };
  });
  return () => {
    if (!height) return;
    for (const { card, clipped, inner, scale } of rows) {
      card.toggleAttribute('data-kiku-clipped', clipped);
      inner.style.scale = scale;
    }
  };
}

function ChatOverlayComponent({ config, isPreview = false, externalMessages, liveArrivals, onUpdateConfig, previewScale = 1, kikuEditor }: Props) {
  const { messages: ownMessages, status } = useTwitchChat({
    channel: isPreview || externalMessages !== undefined ? '' : config.channel,
    maxMessages: config.maxMessages,
    hideBots: config.hideBots,
    hideCommands: config.hideCommands,
  });

  const inputMessages = externalMessages ?? ownMessages;
  const { hideBots, hideCommands, maxMessages, enableSpamCollapse, collapseSameUser, priorityMode } = config;
  const previousDisplay = useRef<DisplayMessage[]>([]);
  const cats = config.layoutTemplate === 'catBubble';
  const kiku = config.layoutTemplate === 'kikuChat';
  const previousSides = useRef<ReturnType<typeof placeCats>>(undefined);
  const { displayMessages, catSides } = useMemo(() => {
    const rawMessages = inputMessages.filter(message => passesChatFilters(message, config)).slice(-maxMessages);
    const spamCollapsed = collapseSpamMessages(rawMessages, enableSpamCollapse);
    const ordered = collapseSameUserMessages(spamCollapsed, collapseSameUser);
    const catSides = cats ? placeCats(ordered, previousSides.current) : undefined;
    if (priorityMode) ordered.sort((a, b) => priorityScore(a) - priorityScore(b));
    ordered.reverse();
    const byId = new Map(previousDisplay.current.map(message => [message.id, message]));
    const display = ordered.map(message => {
      const previous = byId.get(message.id);
      return previous && sameDisplayMessage(previous, message) ? previous : message;
    });
    const displayMessages = display.length === previousDisplay.current.length &&
      display.every((message, index) => message === previousDisplay.current[index]) ? previousDisplay.current : display;
    return { displayMessages, catSides };
  }, [inputMessages, hideBots, hideCommands, maxMessages, enableSpamCollapse, collapseSameUser, priorityMode, cats]);
  const needsCustomSkin = displayMessages.length > 0 && config.layoutTemplate !== 'kikuChat' && config.bubbleSkinPreset === 'custom';
  const customBubbleBackground = useMemo(() =>
    needsCustomSkin ? formatCustomBubbleBackground(config.bubbleSkinCustomUrl) : undefined,
  [needsCustomSkin, config.bubbleSkinCustomUrl]);

  useLayoutEffect(() => {
    previousDisplay.current = displayMessages;
    previousSides.current = catSides;
  }, [displayMessages, catSides]);

  const previousTiming = useRef<{ policy: string; starts: Map<string, number> } | null>(null);
  const lifetimePolicy = cats ? `cats-${config.hideAfter}`
    : JSON.stringify([config.hideAfter, config.animationOut, config.animationSpeed, config.reducedMotion, config.eventDurationMultiplier]);
  const lifetimeStarts = useMemo(() => {
    const previous = previousTiming.current;
    const starts = previous?.policy === lifetimePolicy ? previous.starts : undefined;
    const now = Date.now();
    return new Map(inputMessages.map(message => [message.id, liveArrivals?.get(message) ?? starts?.get(message.id) ?? now]));
  }, [inputMessages, lifetimePolicy, liveArrivals]);
  useLayoutEffect(() => {
    previousTiming.current = { policy: lifetimePolicy, starts: lifetimeStarts };
  }, [lifetimePolicy, lifetimeStarts]);

  const containerRef = useRef<HTMLDivElement>(null);
  const flowLayoutDurationRef = useRef(0);
  const pendingAutoScrollRef = useRef(false);
  const [flowLayoutRevision, setFlowLayoutRevision] = useState(0);
  const [documentVisible, setDocumentVisible] = useState(() =>
    typeof document === 'undefined' || document.visibilityState !== 'hidden');

  const assetDrag = useAssetDrag(config, onUpdateConfig, previewScale, 'frame');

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
  const onFlowLayoutChange = cats || kiku || (!config.reducedMotion && (entryDurationMs > 0 || exitDurationMs > 0))
    ? noteFlowLayoutChange : undefined;

  const isBento = config.layoutStyle === 'bento' || config.layoutTemplate === 'bentoPriority';
  const { cards: mountedMessages, measure } = useCatWindow(displayMessages, config, lifetimeStarts);
  useMessageFlowMotion(containerRef, {
    measureCards: kiku && displayMessages.length ? measureKikuCards : measure,
    measureRoot: kiku ? config.kikuSceneMode : undefined,
    layoutKey: flowLayoutKey,
    layoutRevision: flowLayoutRevision,
    entryDurationMs,
    layoutDurationMs: flowLayoutDurationRef.current,
    exitDurationMs,
    reducedMotion: config.reducedMotion,
    onVisibilityChange: setDocumentVisible,
    entryDirection: entryDurationMs > 0 && (kiku || cats) && config.animationIn === 'slideUp' ? config.direction : undefined,
  });

  const isInline = config.layoutStyle === 'inline';

  const gap = isInline ? '2px' : cats ? `calc(var(--cat-unit) * ${config.messageGap})` : `${config.messageGap}px`;
  const flexStyle: React.CSSProperties & { '--cat-gap'?: string } = isBento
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
        gap,
        '--cat-gap': cats ? gap : undefined,
        width: '100%',
        height: '100%',
      };

  const cardConfig = useCardConfig(config);
  const cards = mountedMessages.map(message => (
    <ChatMessageItem
      key={message.id}
      message={message}
      catRight={catSides?.right.get(message.id)}
      lifetimeStartedAt={lifetimeStarts.get(message.id)}
      documentVisible={documentVisible}
      config={cardConfig}
      isPreview={isPreview}
      onUpdateConfig={onUpdateConfig}
      previewScale={previewScale}
      kikuEditor={config.layoutTemplate === 'kikuChat' ? kikuEditor : undefined}
      customBubbleBackground={customBubbleBackground}
      onFlowLayoutChange={onFlowLayoutChange}
    />
  ));

  if (kiku) {
    return (
      <KikuFrame config={config} onUpdateConfig={onUpdateConfig} previewScale={previewScale} kikuEditor={kikuEditor}>
        <div
          ref={containerRef}
          className="kiku-message-list"
          data-chat-direction={config.direction}
          data-kiku-anchor={config.kikuSceneMode === 'bubbles' ? config.chatAnchor : undefined}
          style={{ flexDirection: isBottomToTop ? 'column-reverse' : 'column' }}
        >
          {cards}
        </div>
      </KikuFrame>
    );
  }

  const chatFrameDecorationUrl = getChatFrameDecorationUrl(config);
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
        ...getAnchorStyle(config),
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
          ...getFrameStyle(config),
          containerType: cats ? 'size' : undefined,
          position: 'relative',
          display: 'flex',
          flexDirection: isBottomToTop ? 'column-reverse' : 'column',
        }}
      >
        {cats && catPalette}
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
            {...assetDrag('chatFrameDecoration')}
          />
        )}
        <div
          ref={containerRef}
          className={cats ? 'cat-list' : undefined}
          data-cat-anchor={cats && !isBento ? config.chatAnchor : undefined}
          data-chat-direction={cats ? config.direction : undefined}
          style={{
            ...flexStyle,
            position: 'relative',
            zIndex: 1,
            pointerEvents: onUpdateConfig ? 'none' : undefined,
          }}
        >
          {cards}
        </div>

      </div>
    </div>
  );
}

export const ChatOverlay = memo(ChatOverlayComponent);
