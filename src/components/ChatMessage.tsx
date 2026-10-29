import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChatMessage as IChatMessage, OverlayConfig } from '../types/chat';
import { getBubbleSkinStyle, getBubbleSkinUrl, getMessageDecorationStyle, getMessageDecorationUrl } from '../utils/chatSkinAssets';
import { resolveBackgroundImageLayer, resolveMessageStyle } from '../utils/messageStyleEngine';
import { getMessageDisplayFlags, getRoleAccentColor, sanitizeMessageText } from '../utils/overlayConfigTools';
import { BunnyEarsSvg } from './BunnyEars';
import { KikuMessage, splitKikuMessageText } from './KikuMessage';
import { getPreviewDragDelta, startPointerDragSession, type PointerListenerTarget } from '../utils/resourceLifecycle';
import type { KikuCompositionEditor } from '../utils/kikuComposition';
import { resolveEventLabelStyle, resolveTimestampStyle, resolveRepeatBadgeStyle } from '../utils/messageMetaStyle';
import { getMessageAnimationTimingFunction } from '../utils/messageAnimation';

interface Props {
  message: IChatMessage & { spamCount?: number };
  config: OverlayConfig;
  isPreview?: boolean;
  /** When set (preview mode only), called with config patch when user drags the decoration asset */
  onUpdateConfig?: (patch: Partial<OverlayConfig>) => void;
  /** Signals that a local visibility change altered the surrounding message layout. */
  onFlowLayoutChange?: (durationMs: number) => void;
  previewScale?: number;
  kikuEditor?: KikuCompositionEditor;
}

// Badge image URLs from Twitch CDN
function BadgeIcon({ type, size = 18 }: { type: string; version?: string; size?: number }) {
  const badgeUrls: Record<string, string> = {
    broadcaster: `https://static-cdn.jtvnw.net/badges/v1/5527c58c-fb7d-422d-b71b-f309dcb85cc1/1`,
    moderator: `https://static-cdn.jtvnw.net/badges/v1/3267646d-33f0-4b17-b3df-f923a41db1d0/1`,
    vip: `https://static-cdn.jtvnw.net/badges/v1/b817aba4-fad8-49e2-b88a-7cc744dfa6ec/1`,
    subscriber: `https://static-cdn.jtvnw.net/badges/v1/5d9f2208-5dd8-11e7-8513-2ff4adfae661/1`,
    'sub-gifter': `https://static-cdn.jtvnw.net/badges/v1/4592e9e9-e1d5-42ef-bd39-c275f4ccc4db/1`,
    partner: `https://static-cdn.jtvnw.net/badges/v1/d12a2e27-16f6-41d0-ab77-b780518f00a3/1`,
    turbo: `https://static-cdn.jtvnw.net/badges/v1/bd444ec6-8f34-4bf9-91f4-af1e3428d80f/1`,
    premium: `https://static-cdn.jtvnw.net/badges/v1/bbbe0db0-a598-423e-86d0-f9fb98ca1933/1`,
    hype: `https://static-cdn.jtvnw.net/badges/v1/912b5b8d-eddf-4c0a-ab6f-57e6dc2e5b2a/1`,
    bits: `https://static-cdn.jtvnw.net/badges/v1/73b5c3fb-4776-4815-8fe2-26ef0b931b0a/1`,
    glitchcon2020: `https://static-cdn.jtvnw.net/badges/v1/1d4b03b9-51ea-42c9-8f29-698e3c85be3d/1`,
  };

  const url = badgeUrls[type] || badgeUrls[type.split('-')[0]];
  if (!url) return null;

  return (
    <img
      src={url}
      alt={type}
      title={type}
      className="inline-block align-middle flex-shrink-0"
      style={{ width: size, height: size, marginRight: 3 }}
      onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
    />
  );
}

function EmoteImage({ id, text, size }: { id: string; text: string; size: number }) {
  const [failed, setFailed] = useState(false);

  // Keep the fallback in React's tree so later toggles and removal reconcile
  // against the same DOM that React rendered.
  if (failed) return <span>{text}</span>;

  return (
    <img
      src={`https://static-cdn.jtvnw.net/emoticons/v2/${id}/default/dark/1.0`}
      alt={text}
      title={text}
      style={{ height: size, width: 'auto', verticalAlign: 'middle', display: 'inline', margin: '0 1px' }}
      onError={() => setFailed(true)}
    />
  );
}

// Render message with emotes and React-owned text fallbacks.
function renderMessageWithEmotes(
  text: string,
  emotes: IChatMessage['emotes'],
  emoteSize: number,
  renderText: (text: string, offset: number) => React.ReactNode,
): React.ReactNode {
  if (!emotes || emotes.length === 0) {
    return renderText(text, 0);
  }

  // Build a map of char positions → emote replacement
  const replacements: Map<number, { end: number; id: string }> = new Map();
  for (const emote of emotes) {
    for (const pos of emote.positions) {
      replacements.set(pos.start, { end: pos.end, id: emote.id });
    }
  }

  const parts: React.ReactNode[] = [];
  let i = 0;
  const chars = [...text]; // handle multi-byte chars

  while (i < chars.length) {
    if (replacements.has(i)) {
      const { end, id } = replacements.get(i)!;
      const emoteText = chars.slice(i, end + 1).join('');
      parts.push(
        <EmoteImage key={`emote_${i}_${id}`} id={id} text={emoteText} size={emoteSize} />
      );
      i = end + 1;
    } else {
      const start = i;
      let textChunk = '';
      while (i < chars.length && !replacements.has(i)) {
        textChunk += chars[i];
        i++;
      }
      if (textChunk) parts.push(<React.Fragment key={`text_${start}`}>{renderText(textChunk, start)}</React.Fragment>);
    }
  }

  return <>{parts}</>;
}

function renderBodyContent(
  displayText: string,
  message: IChatMessage,
  config: OverlayConfig,
  flags: { hasMention: boolean; isEmoteOnly: boolean },
  emphasizeFirstWord = true,
): React.ReactNode {
  const emoteSize = flags.isEmoteOnly
    ? Math.round(config.emoteSize * config.emoteOnlyScale)
    : config.emoteSize;

  const streamer = config.streamerName.trim().toLowerCase();
  const firstWordOffset = [...displayText].findIndex(character => /\S/u.test(character));
  const renderText = (text: string, startOffset: number) => {
    let offset = startOffset;
    return text.split(/(\s+)/).map((part, index) => {
      const partOffset = offset;
      offset += [...part].length;
      const isFirstWord = emphasizeFirstWord && config.bodyEmphasis === 'firstWord' && partOffset === firstWordOffset && part.trim().length > 0;
      const isMention = flags.hasMention && streamer && part.toLowerCase().includes(`@${streamer}`);
      if (!isFirstWord && !isMention) return <React.Fragment key={index}>{part}</React.Fragment>;
      return (
        <span
          key={index}
          className={isMention ? 'message-mention-token' : undefined}
          style={{
            color: isMention ? config.mentionColor : undefined,
            fontWeight: isFirstWord || isMention ? 800 : undefined,
            textShadow: isMention
              ? config.textGlowIntensity > 0 && !config.reducedMotion ? `0 0 ${8 * config.textGlowIntensity}px currentColor` : 'none'
              : undefined,
          }}
        >
          {part}
        </span>
      );
    });
  };

  if (config.showEmotes && displayText === message.message && message.emotes.length > 0) {
    return renderMessageWithEmotes(displayText, message.emotes, emoteSize, renderText);
  }
  return renderText(displayText, 0);
}

function sliceMessageEmotes(
  emotes: IChatMessage['emotes'],
  start: number,
  length: number,
): IChatMessage['emotes'] {
  const end = start + length - 1;
  return emotes.flatMap(emote => {
    const positions = emote.positions
      .filter(position => position.start >= start && position.end <= end)
      .map(position => ({ start: position.start - start, end: position.end - start }));
    return positions.length > 0 ? [{ ...emote, positions }] : [];
  });
}

function BubbleSkinLayer({
  url,
  style,
  isCustom,
  onPointerDown,
  onLostPointerCapture,
}: {
  url: string | null;
  style: React.CSSProperties;
  isCustom: boolean;
  onPointerDown?: (e: React.PointerEvent<HTMLElement>) => void;
  onLostPointerCapture?: (e: React.PointerEvent<HTMLElement>) => void;
}) {
  const interactionStyle: React.CSSProperties = onPointerDown ? { pointerEvents: 'auto', cursor: 'grab' } : {};

  if (url && !isCustom) {
    return (
      <img
        src={url}
        alt=""
        aria-hidden="true"
        className="message-bubble-skin"
        style={{
          ...style,
          ...interactionStyle,
        }}
        onPointerDown={onPointerDown as React.PointerEventHandler<HTMLImageElement> | undefined}
        onLostPointerCapture={onLostPointerCapture as React.PointerEventHandler<HTMLImageElement> | undefined}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`message-bubble-skin${isCustom ? ' message-bubble-skin-frame' : ' message-bubble-skin-css'}`}
      style={{
        ...style,
        ...interactionStyle,
      }}
      onPointerDown={onPointerDown}
      onLostPointerCapture={onLostPointerCapture}
    />
  );
}

// ─── Helper: get bits tier CSS class + label ─────────────────────────────────
function getBitsTier(amount: number): { cls: string; label: string; color: string; icon: string } {
  if (amount >= 5000) return { cls: 'bits-platinum', label: `${amount} Bits`, color: '#00d2ff', icon: '💎' };
  if (amount >= 1000) return { cls: 'bits-gold',     label: `${amount} Bits`, color: '#ffb900', icon: '✨' };
  if (amount >= 100)  return { cls: 'bits-silver',   label: `${amount} Bits`, color: '#b8b8cc', icon: '⭐' };
  return                      { cls: 'bits-bronze',  label: `${amount} Bits`, color: '#a07850', icon: '⭐' };
}

// ─── Helper: sub tier accent colors ──────────────────────────────────────────
const SUB_TIER_META: Record<1 | 2 | 3, { label: string; tierCls: string; accent: string }> = {
  1: { label: 'Tier 1',  tierCls: '',             accent: '#9146ff' },
  2: { label: 'Tier 2',  tierCls: 'sub-card-tier2', accent: '#5b4fff' },
  3: { label: 'Tier 3',  tierCls: 'sub-card-tier3', accent: '#ff007f' },
};

/** Stable hash: same username always maps to the same side. */
function hashUsername(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (Math.imul(31, h) + name.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

type MessageFlowState = 'preparing' | 'visible' | 'exiting';

function MessageFlowShell({
  children,
  entered,
  hiding,
  enterDurationMs,
  exitDurationMs,
  messageId,
  className = '',
  style,
  innerClassName = '',
  interactive = false,
  onFlowLayoutChange,
}: {
  children: React.ReactNode;
  entered: boolean;
  hiding: boolean;
  enterDurationMs: number;
  exitDurationMs: number;
  messageId: string;
  className?: string;
  style?: React.CSSProperties;
  innerClassName?: string;
  interactive?: boolean;
  onFlowLayoutChange?: (durationMs: number) => void;
}) {
  const shellRef = useRef<HTMLDivElement>(null);
  const [exitGeometry, setExitGeometry] = useState<React.CSSProperties | null>(null);
  const state: MessageFlowState = hiding ? 'exiting' : entered ? 'visible' : 'preparing';
  const flowDurationMs = hiding ? exitDurationMs : enterDurationMs;

  useLayoutEffect(() => {
    const shell = shellRef.current;
    if (!hiding) {
      if (exitGeometry) setExitGeometry(null);
      return;
    }
    if (exitGeometry || !shell) return;

    setExitGeometry({
      position: 'absolute',
      top: shell.offsetTop,
      left: shell.offsetLeft,
      width: shell.offsetWidth,
      height: shell.offsetHeight,
    });
    onFlowLayoutChange?.(exitDurationMs);
  }, [exitDurationMs, exitGeometry, hiding, onFlowLayoutChange]);

  return (
    <div
      ref={shellRef}
      className={`chat-message-flow${className ? ` ${className}` : ''}`}
      data-chat-message-id={messageId}
      data-message-flow-state={state}
      style={{
        ...style,
        pointerEvents: interactive ? 'auto' : undefined,
        '--chat-flow-duration': `${flowDurationMs}ms`,
        ...exitGeometry,
      } as React.CSSProperties}
    >
      <div className={`chat-message-flow-inner${innerClassName ? ` ${innerClassName}` : ''}`}>
        <div className="chat-message-flow-content">{children}</div>
      </div>
    </div>
  );
}

function ChatMessageItemComponent({ message, config, onUpdateConfig, onFlowLayoutChange, previewScale = 1, kikuEditor }: Props) {
  const [visible, setVisible] = useState(true);
  const [hiding, setHiding] = useState(false);
  const [entered, setEntered] = useState(false);
  const [particles, setParticles] = useState<Array<{ id: number; dx: number; dy: number; color: string }>>([]);
  const [confetti, setConfetti] = useState<Array<{ id: number; cx: string; cy: string; cx2: string; cr: string; color: string }>>([]);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visibilityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flowLayoutChangeRef = useRef(onFlowLayoutChange);
  const dragCleanupRef = useRef<((event?: { pointerId: number }) => void) | null>(null);

  useLayoutEffect(() => {
    flowLayoutChangeRef.current = onFlowLayoutChange;
  }, [onFlowLayoutChange]);

  const stopDragSession = React.useCallback((event?: { pointerId: number }) => {
    dragCleanupRef.current?.(event);
  }, []);

  const clearVisibilityTimers = React.useCallback(() => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    if (visibilityTimerRef.current) clearTimeout(visibilityTimerRef.current);
    hideTimerRef.current = null;
    visibilityTimerRef.current = null;
  }, []);

  // Hoisted to component level — needed both by drag handler and smsBubble render
  const isSmsRight = config.layoutTemplate === 'smsBubble' && hashUsername(message.username) % 2 === 0;
  const smsTiltDeg = config.layoutTemplate === 'smsBubble' && config.enableMessageTilt
    ? (isSmsRight ? 2.4 : -2.4) : 0;

  // Drag-to-reposition for the decoration asset (preview only).
  // Undo the parent bubble's tilt before mirroring its local horizontal offset.
  const handleDecorationPointerDown = React.useCallback(
    (e: React.PointerEvent<HTMLImageElement>) => {
      if (!onUpdateConfig || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      const startX = e.clientX;
      const startY = e.clientY;
      const baseX = config.messageDecorationOffsetX ?? 0;
      const baseY = config.messageDecorationOffsetY ?? 0;

      const onMove = (ev: PointerEvent) => {
        const delta = getPreviewDragDelta(ev.clientX - startX, ev.clientY - startY, previewScale, isSmsRight, smsTiltDeg);
        onUpdateConfig({
          messageDecorationOffsetX: Math.round(baseX + delta.x),
          messageDecorationOffsetY: Math.round(baseY + delta.y),
        });
      };
      stopDragSession();
      dragCleanupRef.current = startPointerDragSession(
        window as unknown as PointerListenerTarget,
        onMove,
        { pointerId: e.pointerId, captureTarget: e.currentTarget },
      );
    },
    [onUpdateConfig, config.messageDecorationOffsetX, config.messageDecorationOffsetY, isSmsRight, smsTiltDeg, previewScale, stopDragSession],
  );

  const handleBubbleSkinPointerDown = React.useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!onUpdateConfig || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      const startX = e.clientX;
      const startY = e.clientY;
      const baseX = config.bubbleSkinOffsetX ?? 0;
      const baseY = config.bubbleSkinOffsetY ?? 0;

      const onMove = (ev: PointerEvent) => {
        const delta = getPreviewDragDelta(ev.clientX - startX, ev.clientY - startY, previewScale, isSmsRight, smsTiltDeg);
        onUpdateConfig({
          bubbleSkinOffsetX: Math.round(baseX + delta.x),
          bubbleSkinOffsetY: Math.round(baseY + delta.y),
        });
      };
      stopDragSession();
      dragCleanupRef.current = startPointerDragSession(
        window as unknown as PointerListenerTarget,
        onMove,
        { pointerId: e.pointerId, captureTarget: e.currentTarget },
      );
    },
    [onUpdateConfig, config.bubbleSkinOffsetX, config.bubbleSkinOffsetY, isSmsRight, smsTiltDeg, previewScale, stopDragSession],
  );

  useEffect(() => stopDragSession, [stopDragSession]);

  const canDrag = Boolean(onUpdateConfig);
  useEffect(() => {
    stopDragSession();
  }, [canDrag, config.messageDecorationPreset, config.messageDecorationCustomUrl,
    config.bubbleSkinPreset, config.bubbleSkinCustomUrl, config.layoutTemplate,
    isSmsRight, smsTiltDeg, previewScale, hiding, visible, stopDragSession]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    clearVisibilityTimers();
    setVisible(true);
    setHiding(false);
    const effectiveHideAfter = message.systemEvent && config.eventDurationMultiplier > 1
      ? config.hideAfter * config.eventDurationMultiplier
      : config.hideAfter;
    if (effectiveHideAfter > 0) {
      hideTimerRef.current = setTimeout(() => {
        const exitDuration = getMessageAnimationDurationMs(
          config.animationOut,
          config.animationSpeed,
          config.reducedMotion,
        );
        if (exitDuration === 0) {
          setVisible(false);
          flowLayoutChangeRef.current?.(0);
          return;
        }
        setHiding(true);
        visibilityTimerRef.current = setTimeout(
          () => setVisible(false),
          exitDuration + 50,
        );
      }, effectiveHideAfter * 1000);
    }
    return clearVisibilityTimers;
  }, [clearVisibilityTimers, config.hideAfter, config.animationOut, config.animationSpeed, config.reducedMotion, config.eventDurationMultiplier, message.id, message.systemEvent]);

  // Particle burst for special roles on mount
  const roleParticlesEnabled = config.particleMode === 'roles' && config.roleStyleIntensity !== 'off';
  useEffect(() => {
    const isSpecial = message.isBroadcaster || message.isMod || message.isVip || message.isSubscriber;
    const isEvent = Boolean(message.systemEvent);
    const particleEnabled = config.enableParticles &&
      config.particleMode !== 'off' &&
      (config.particleMode === 'all' || (roleParticlesEnabled && isSpecial) || (config.particleMode === 'events' && isEvent));
    if (particleEnabled && entered && visible && !hiding) {
      const pArray = Array.from({ length: 15 }).map((_, idx) => {
        const angle = Math.random() * Math.PI * 2;
        const dist = 30 + Math.random() * 70;
        return {
          id: idx,
          dx: Math.cos(angle) * dist,
          dy: Math.sin(angle) * dist,
          color: ['#ff007f', '#7f00ff', '#00f0ff', '#ffeb3b', '#ff5722', '#e91e63'][Math.floor(Math.random() * 6)]
        };
      });
      setParticles(pArray);
      const timer = setTimeout(() => setParticles([]), 1300);
      return () => clearTimeout(timer);
    }
    setParticles([]);
  }, [config.enableParticles, config.particleMode, roleParticlesEnabled, entered, message.isBroadcaster, message.isMod, message.isVip, message.isSubscriber, message.systemEvent, hiding, visible]);

  // Confetti burst for big bits (1000+)
  useEffect(() => {
    const isBigBits = message.systemEvent === 'bits' && (message.bitsAmount ?? 0) >= 1000;
    if (config.enableBitsStyles && isBigBits && entered && visible && !hiding) {
      const colors = ['#ffb900', '#ff6b00', '#00d2ff', '#ff007f', '#9146ff', '#fff'];
      const pieces = Array.from({ length: 18 }).map((_, i) => ({
        id: i,
        cx:  `${(Math.random() - 0.5) * 60}px`,
        cy:  `${-(10 + Math.random() * 20)}px`,
        cx2: `${(Math.random() - 0.5) * 80}px`,
        cr:  `${Math.random() > 0.5 ? '' : '-'}${180 + Math.random() * 180}deg`,
        color: colors[Math.floor(Math.random() * colors.length)],
      }));
      setConfetti(pieces);
      const t = setTimeout(() => setConfetti([]), 1600);
      return () => clearTimeout(t);
    }
    setConfetti([]);
  }, [config.enableBitsStyles, entered, message.systemEvent, message.bitsAmount, hiding, visible]);

  if (!visible) return null;

  // ─── Derive card role and class ───────────────────────────────────────────
  const ev = message.systemEvent;
  const displayText = sanitizeMessageText(message.message, config);
  const displayFlags = getMessageDisplayFlags(message, config);
  const isSub    = (ev === 'sub' || ev === 'resub') && config.enableSubStyles;
  const isGift   = (ev === 'giftsub' || ev === 'massgift') && config.enableSubStyles;
  const isBits   = ev === 'bits' && config.enableBitsStyles;
  const roleStylesEnabled = config.roleStyleIntensity !== 'off';
  const isBcaster = message.isBroadcaster && config.enableBroadcasterStyle && roleStylesEnabled;
  const isMod    = message.isMod && !message.isBroadcaster && config.enableModStyles && roleStylesEnabled;

  const isLegendary = isGift && (message.giftCount ?? 1) >= 5;
  const isSpecialCard = isSub || isGift || isBits || isBcaster || isMod;

  const isSpecialMessage = message.isBroadcaster || message.isMod || message.isVip || message.isSubscriber;
  const useRainbow = config.enableRainbowBorder && roleStylesEnabled && isSpecialMessage && !isSpecialCard;

  // Bits tier
  const bitsTier = isBits ? getBitsTier(message.bitsAmount ?? 1) : null;

  // Sub tier
  const subTier  = isSub ? (message.subTier ?? 1) : null;
  const subMeta  = subTier ? SUB_TIER_META[subTier] : null;

  // ─── Effective bubble CSS classes ─────────────────────────────────────────
  let bubbleClass = '';
  if (isBcaster)    bubbleClass = 'broadcaster-card';
  else if (isMod)   bubbleClass = 'mod-card';
  else if (isLegendary) bubbleClass = 'gift-legendary';
  else if (isGift)  bubbleClass = 'gift-pill';
  else if (isSub) {
    bubbleClass = `sub-card ${subMeta?.tierCls ?? ''}`.trim();
  } else if (isBits && bitsTier) {
    bubbleClass = `bits-card ${bitsTier.cls}`;
  }
  if (useRainbow) bubbleClass += ' rainbow-border-active';
  if (isSpecialCard && config.enableShimmer) bubbleClass += ' special-card-shimmer';
  if (displayFlags.hasMention) bubbleClass += ' message-mention-highlight';
  if (displayFlags.isEmoteOnly) bubbleClass += ' message-emote-only';
  if (message.systemEvent && config.eventCardTemplate !== 'compact') bubbleClass += ` event-card-${config.eventCardTemplate}`;
  if (message.systemEvent && config.heroEvents && config.eventCardTemplate === 'hero') bubbleClass += ' event-card-hero-active';
  if (config.reducedMotion) bubbleClass += ' message-reduced-motion';
  if (config.revealSequence === 'staggered') bubbleClass += ' message-staggered-reveal';

  // ─── Typography ───────────────────────────────────────────────────────────
  const usernameColor = config.usernameColor === 'twitch'
    ? (message.color || config.customUsernameColor)
    : config.customUsernameColor;

  const animIn = getMessageAnimationName(config.animationIn, false);
  const animOut = getMessageAnimationName(config.animationOut, true);
  const enterDurationMs = getMessageAnimationDurationMs(
    config.animationIn,
    config.animationSpeed,
    config.reducedMotion,
  );
  const exitDurationMs = getMessageAnimationDurationMs(
    config.animationOut,
    config.animationSpeed,
    config.reducedMotion,
  );
  const duration = `${hiding ? exitDurationMs : enterDurationMs}ms`;
  const timing = getMessageAnimationTimingFunction(config.motionPreset, config.reducedMotion);

  const isInline = config.layoutStyle === 'inline';
  const isBento  = config.layoutStyle === 'bento' || config.layoutTemplate === 'bentoPriority';
  const isPriorityWide = config.layoutTemplate === 'bentoPriority' && (message.systemEvent || message.isBroadcaster);
  const renderStacked = (config.usernameOnSeparateLine || config.layoutTemplate === 'streamerCard') && !isInline;

  const flowStyle: React.CSSProperties = {
    maxWidth: isInline ? '100%' : config.maxMessageWidth < 100 ? `${config.maxMessageWidth}%` : undefined,
    marginLeft: config.textAlign === 'center' ? 'auto' : config.textAlign === 'right' ? 'auto' : undefined,
    marginRight: config.textAlign === 'center' ? 'auto' : config.textAlign === 'left' ? 'auto' : undefined,
    width: isBento ? (isPriorityWide ? '100%' : 'calc(50% - 4px)') : undefined,
  };
  const wrapperStyle: React.CSSProperties = {
    position: 'relative',
    width: '100%',
    animation: hiding
      ? (animOut ? `${animOut} ${duration} ${timing} forwards` : 'none')
      : entered && animIn ? `${animIn} ${duration} ${timing} both` : 'none',
    opacity: entered ? 1 : 0,
  };

  // Broadcaster nickname uses gradient
  const useNameGradient = config.nicknameGradient || isBcaster;
  const styleResolution = resolveMessageStyle(config, message, {
    isInline,
    isSpecialCard,
    usernameColorOverride: usernameColor,
    forceUsernameGradient: useNameGradient,
  });
  const bubbleStyle = styleResolution.bubbleStyle;
  const accentColor = config.accentColorSource === 'username'
    ? usernameColor
    : config.accentColorSource === 'role'
      ? getRoleAccentColor(message, config)
      : config.messageBorderColor;
  const bubbleStyleWithVars: React.CSSProperties = {
    ...bubbleStyle,
    position: 'relative',
    '--message-accent-color': accentColor,
    '--mention-color': config.mentionColor,
    '--message-card-bg': bubbleStyle.background,
    '--message-card-bg-layer': resolveBackgroundImageLayer(bubbleStyle.background),
  } as React.CSSProperties;
  const usernameStyle: React.CSSProperties = isBcaster && useNameGradient
    ? {
        ...styleResolution.usernameStyle,
        background: 'linear-gradient(135deg, #c45cf6, #9146ff, #ff007f)',
      }
    : styleResolution.usernameStyle;
  if (styleResolution.bubbleClassName) bubbleClass += ` ${styleResolution.bubbleClassName}`;
  const messageDecorationUrl = getMessageDecorationUrl(config);
  const bubbleSkinUrl = getBubbleSkinUrl(config);
  const bubbleSkinStyle = config.bubbleSkinPreset !== 'none'
    ? getBubbleSkinStyle(config, isSmsRight)
    : null;
  const isCustomBubbleSkin = config.bubbleSkinPreset === 'custom';

  // ─── Sub event label ───────────────────────────────────────────────────────
  const eventLabel = (icon: string, text: string) => {
    if (config.eventLabelMode === 'icon') return icon;
    if (config.eventLabelMode === 'text') return text;
    return `${icon} ${text}`;
  };

  const labelText = isSub
    ? ev === 'sub'
      ? eventLabel('✨', `Новый спонсор${subMeta ? ` · ${subMeta.label}` : ''}`)
      : eventLabel('🔄', `Продлил${message.subMonths ? ` · ${message.subMonths} мес.` : ''}${subMeta ? ` · ${subMeta.label}` : ''}`)
    : isGift
      ? isLegendary
        ? eventLabel('🏆', `Легендарный меценат · ${message.giftCount} сабов`)
        : eventLabel('🎁', `Подарил ${message.giftCount ?? 1} суб`)
      : isBits && bitsTier
        ? eventLabel(bitsTier.icon, bitsTier.label)
        : ev === 'raid' ? eventLabel('🚀', 'Рейд') : null;
  const eventLabelNode = labelText ? (
    <span data-message-event-label={ev} className={isBits ? 'bits-amount-badge' : 'sub-event-label'} style={resolveEventLabelStyle(config)}>
      {labelText}
    </span>
  ) : null;

  // ─── Shared nodes ─────────────────────────────────────────────────────────
  const shouldShowBadges = config.showBadges && config.badgeStyle !== 'hidden' && message.badges.length > 0;
  const badgeFilter = config.badgeStyle === 'mono' ? 'grayscale(1) contrast(1.2)' : undefined;
  const badgesNode = shouldShowBadges && (
    <span
      className={config.badgeStyle === 'grouped' ? 'badge-grouped' : undefined}
      style={{
        marginRight: 4,
        verticalAlign: 'middle',
        display: 'inline-flex',
        gap: '2px',
        opacity: config.badgeOpacity / 100,
        filter: badgeFilter,
      }}
    >
      {message.badges.map((badge, i) => (
        <BadgeIcon key={i} type={badge.type} version={badge.version} size={config.badgeSize} />
      ))}
    </span>
  );

  const usernameNode = (
    <span className="chat-username-token" style={usernameStyle}>
      {message.displayName}
    </span>
  );

  const separatorNode = !useNameGradient && (
    <span style={styleResolution.separatorStyle}>
      {message.isAction ? ' ' : ': '}
    </span>
  );

  const bodyNode = (
    <span
      style={{
        ...styleResolution.bodyStyle,
        color: message.isAction ? usernameColor : styleResolution.bodyStyle.color,
        fontStyle: message.isAction ? 'italic' : 'normal',
      }}
    >
      {renderBodyContent(displayText, message, config, displayFlags)}
    </span>
  );

  const timestampNode = config.showTimestamp && (
    <span data-message-timestamp="true" style={resolveTimestampStyle(config)}>
      {new Date(message.timestamp).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
    </span>
  );

  const spamBadgeNode = message.spamCount && message.spamCount > 1 && (
    <span data-message-repeat-badge="true" style={resolveRepeatBadgeStyle(config)}>
      x{message.spamCount}
    </span>
  );

  if (config.layoutTemplate === 'kikuChat') {
    const kikuStyle: React.CSSProperties = {
      position: 'relative',
      width: '100%',
      flexShrink: 0,
      animation: hiding
        ? (animOut ? `${animOut} ${duration} ${timing} forwards` : 'none')
        : entered && animIn ? `${config.animationIn === 'slideUp' ? 'chatFadeIn' : animIn} ${duration} ${timing} both` : 'none',
      opacity: entered ? 1 : 0,
    };

    const chunks = splitKikuMessageText(displayText, config.fontSize);
    let chunkStart = 0;

    return (
      <MessageFlowShell
        entered={entered}
        hiding={hiding}
        enterDurationMs={enterDurationMs}
        exitDurationMs={exitDurationMs}
        messageId={message.id}
        className="chat-message-flow--kiku"
        interactive={Boolean(onUpdateConfig)}
        innerClassName={`chat-message-flow-inner--kiku chat-message-flow-inner--kiku-${config.direction}`}
        onFlowLayoutChange={onFlowLayoutChange}
      >
        {chunks.map((chunk, index) => {
          const chunkMessage: IChatMessage & { spamCount?: number } = {
            ...message,
            id: `${message.id}-kiku-part-${index + 1}`,
            message: chunk,
            emotes: displayText === message.message
              ? sliceMessageEmotes(message.emotes, chunkStart, [...chunk].length)
              : [],
          };
          chunkStart += [...chunk].length;
          const chunkFlags = getMessageDisplayFlags(chunkMessage, config);
          const isFirst = index === 0;
          const isLast = index === chunks.length - 1;

          return (
            <KikuMessage
              key={chunkMessage.id}
              message={chunkMessage}
              config={config}
              style={kikuStyle}
              onUpdateConfig={onUpdateConfig}
              previewScale={previewScale}
              kikuEditor={kikuEditor}
              isEmoteOnly={chunkFlags.isEmoteOnly}
              event={isFirst ? eventLabelNode : undefined}
              timestamp={isLast ? timestampNode : undefined}
              spamBadge={isLast ? spamBadgeNode : undefined}
              onLayoutChange={() => onFlowLayoutChange?.(enterDurationMs)}
            >
              {renderBodyContent(chunk, chunkMessage, config, chunkFlags, isFirst)}
            </KikuMessage>
          );
        })}
      </MessageFlowShell>
    );
  }

  // ─── SMS Bubble Layout ────────────────────────────────────────────────────
  if (config.layoutTemplate === 'smsBubble') {
    const alignClass = isSmsRight ? 'sms-align-right' : 'sms-align-left';
    const showBunnyEars = config.messageDecorationPreset === 'bunnyEars';

    // Wrapper animation (fade/slide in, fade out)
    const smsWrapperStyle: React.CSSProperties = {
      animation: hiding
        ? (animOut ? `${animOut} ${duration} ${timing} forwards` : 'none')
        : entered && animIn
          ? `${animIn} ${duration} ${timing} both`
          : 'none',
      opacity: entered ? 1 : 0,
    };

    // Resolve shadow — use whiteGlow string directly, or delegate to engine's bubbleStyle.boxShadow
    const resolvedBoxShadow = config.messageShadow === 'whiteGlow'
      ? '0 0 22px rgba(255,255,255,0.70), 0 0 8px rgba(255,255,255,0.55), 0 4px 14px rgba(0,0,0,0.08)'
      : bubbleStyle.boxShadow;

    // SMS bubble shape: pull background/padding/radius/border from config via resolvedMessageStyle,
    // then override with tilt transform and resolved shadow.
    const smsBubbleShapeStyle: React.CSSProperties = {
      ...bubbleStyleWithVars,
      background: bubbleStyle.background ?? '#ffffff',
      padding: `${config.messagePadding * 0.6}px ${config.messagePadding}px`,
      borderRadius: config.messageBorderRadius,
      backdropFilter: bubbleStyle.backdropFilter,
      WebkitBackdropFilter: bubbleStyle.WebkitBackdropFilter,
      transform: smsTiltDeg !== 0 ? `rotate(${smsTiltDeg}deg)` : undefined,
      boxShadow: resolvedBoxShadow,
    };

    // White glow on badge (username pill) — matching aura
    const smsBadgeStyle: React.CSSProperties = config.messageShadow === 'whiteGlow'
      ? { boxShadow: '0 0 14px rgba(255,255,255,0.65), 0 2px 6px rgba(0,0,0,0.15)' }
      : {};
    if (config.reducedMotion) smsBadgeStyle.animation = 'none';

    // Body text style — dark text on white bubble
    const smsBodyStyle: React.CSSProperties = {
      ...styleResolution.bodyStyle,
      color: config.textColor,
      fontWeight: config.fontWeight,
      fontSize: config.fontSize,
      lineHeight: config.lineHeight,
      letterSpacing: `${config.letterSpacing}px`,
      wordBreak: 'break-word',
    };

    return (
      <MessageFlowShell
        entered={entered}
        hiding={hiding}
        enterDurationMs={enterDurationMs}
        exitDurationMs={exitDurationMs}
        messageId={message.id}
        className="chat-message-flow--sms"
        interactive={Boolean(onUpdateConfig)}
        onFlowLayoutChange={onFlowLayoutChange}
      >
        <div className={`sms-msg-wrapper ${alignClass}${config.reducedMotion ? ' message-reduced-motion' : ''}`} style={smsWrapperStyle}>
        {/* Particle Burst */}
        {particles.map(p => (
          <div
            key={p.id}
            className="chat-particle"
            style={{ left: '50%', top: '50%', backgroundColor: p.color, boxShadow: `0 0 6px ${p.color}`, '--dx': `${p.dx}px`, '--dy': `${p.dy}px` } as React.CSSProperties}
          />
        ))}

        {/* Bubble — shrinks to fit content, may be tilted */}
        <div className={`sms-bubble-shape ${bubbleClass}`} style={smsBubbleShapeStyle}>
          {bubbleSkinStyle && (
            <BubbleSkinLayer
              url={bubbleSkinUrl}
              style={bubbleSkinStyle}
              isCustom={isCustomBubbleSkin}
              onPointerDown={onUpdateConfig ? handleBubbleSkinPointerDown : undefined}
              onLostPointerCapture={onUpdateConfig ? stopDragSession : undefined}
            />
          )}

          {/* Username badge — protrudes above bubble top edge */}
          <div className="sms-badge" style={smsBadgeStyle}>
            {/* Bunny ears anchored to badge outer corner */}
            {showBunnyEars && <BunnyEarsSvg size={38} className="sms-bunny-ears" />}
            {badgesNode}
            {message.displayName}
          </div>

          {/* Custom / preset decoration asset (img) — only when not using bunnyEars */}
          {messageDecorationUrl && !showBunnyEars && (
            <img
              src={messageDecorationUrl}
              alt=""
              aria-hidden="true"
              className="message-decoration-asset"
              style={{
                ...getMessageDecorationStyle(config, isSmsRight),
                ...(onUpdateConfig ? { pointerEvents: 'auto', cursor: 'grab' } : {}),
              }}
              onPointerDown={onUpdateConfig ? handleDecorationPointerDown : undefined}
              onLostPointerCapture={onUpdateConfig ? stopDragSession : undefined}
            />
          )}

          {/* Message text */}
          <div className="sms-text">
            {eventLabelNode && (
              <div style={{ marginBottom: 4 }}>
                {eventLabelNode}
              </div>
            )}
            <span style={smsBodyStyle}>
              {renderBodyContent(displayText, message, config, displayFlags)}
            </span>
            {spamBadgeNode}
            {timestampNode}
          </div>

        </div>
        </div>
      </MessageFlowShell>
    );
  }

  return (
    <MessageFlowShell
      entered={entered}
      hiding={hiding}
      enterDurationMs={enterDurationMs}
      exitDurationMs={exitDurationMs}
      messageId={message.id}
      style={flowStyle}
      interactive={Boolean(onUpdateConfig)}
      className={isBento ? 'chat-message-flow--bento' : undefined}
      onFlowLayoutChange={onFlowLayoutChange}
    >
      <div style={wrapperStyle}>
      {messageDecorationUrl && (
        <img
          src={messageDecorationUrl}
          alt=""
          aria-hidden="true"
          className="message-decoration-asset"
          style={{
            ...getMessageDecorationStyle(config),
            ...(onUpdateConfig ? { pointerEvents: 'auto', cursor: 'grab' } : {}),
          }}
          onPointerDown={onUpdateConfig ? handleDecorationPointerDown : undefined}
          onLostPointerCapture={onUpdateConfig ? stopDragSession : undefined}
        />
      )}

      {/* Particle Burst */}
      {particles.map(p => (
        <div key={p.id} className="chat-particle" style={{ left: '50%', top: '50%', backgroundColor: p.color, boxShadow: `0 0 6px ${p.color}`, '--dx': `${p.dx}px`, '--dy': `${p.dy}px` } as React.CSSProperties} />
      ))}

      {/* Confetti for big bits */}
      {confetti.map(c => (
        <div key={c.id} className="confetti-piece" style={{ left: '50%', top: '30%', backgroundColor: c.color, '--cx': c.cx, '--cy': c.cy, '--cx2': c.cx2, '--cr': c.cr } as React.CSSProperties} />
      ))}

      <div style={bubbleStyleWithVars} className={bubbleClass}>
        {bubbleSkinStyle && (
          <BubbleSkinLayer
            url={bubbleSkinUrl}
            style={bubbleSkinStyle}
            isCustom={isCustomBubbleSkin}
            onPointerDown={onUpdateConfig ? handleBubbleSkinPointerDown : undefined}
            onLostPointerCapture={onUpdateConfig ? stopDragSession : undefined}
          />
        )}

        <div className="message-content-layer">
          {/* Special event labels rendered on their own line above the message */}
          {eventLabelNode && (
            <div style={{ marginBottom: 2 }}>
              {eventLabelNode}
            </div>
          )}

          {config.badgePosition === 'aboveName' && badgesNode && (
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: 2 }}>
              {badgesNode}
            </div>
          )}

          {renderStacked ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', marginBottom: 2 }}>
                {config.badgePosition === 'beforeName' && badgesNode}
                {usernameNode}
                {timestampNode}
                {config.badgePosition === 'right' && badgesNode}
              </div>
              <div style={{ paddingLeft: config.messageBorderLeft ? 2 : 0, display: 'flex', alignItems: 'center', flexWrap: 'wrap' }}>
                {bodyNode}
                {spamBadgeNode}
              </div>
            </>
          ) : (
            <>
              {config.badgePosition === 'beforeName' && badgesNode}
              {usernameNode}
              {config.badgePosition === 'right' && badgesNode}
              {separatorNode}
              {bodyNode}
              {spamBadgeNode}
              {timestampNode}
            </>
          )}
        </div>
      </div>
      </div>
    </MessageFlowShell>
  );
}

export const ChatMessageItem = React.memo(ChatMessageItemComponent);

export function getMessageAnimationName(anim: string, isOut: boolean): string | null {
  if (anim === 'none') return null;

  if (!isOut) {
    switch (anim) {
      case 'fadeIn':    return 'chatFadeIn';
      case 'slideLeft': return 'chatSlideLeft';
      case 'slideRight':return 'chatSlideRight';
      case 'slideUp':   return 'chatSlideUp';
      case 'popIn':     return 'chatPopIn';
      case 'bounceIn':  return 'chatBounceIn';
      default:          return 'chatFadeIn';
    }
  } else {
    switch (anim) {
      case 'fadeOut':      return 'chatFadeOut';
      case 'slideOutLeft': return 'chatSlideOutLeft';
      case 'slideOutRight':return 'chatSlideOutRight';
      case 'shrinkOut':    return 'chatShrinkOut';
      default:             return 'chatFadeOut';
    }
  }
}

export function getMessageAnimationDurationMs(
  animation: string,
  speed: number,
  reducedMotion: boolean,
): number {
  if (animation === 'none') return 0;
  return reducedMotion ? 1 : speed;
}
