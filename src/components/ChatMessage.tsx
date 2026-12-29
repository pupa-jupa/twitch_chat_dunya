import { CONFIG_ENUMS } from '../types/configEnums';
import { formatChatTimestamp } from '../utils/chatTimestamp';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChatMessage as IChatMessage, OverlayConfig } from '../types/chat';
import { getBubbleSkinStyle, getMessageDecorationStyle, getMessageDecorationUrl } from '../utils/chatSkinAssets';
import { hexToRgba, resolveBackgroundImageLayer, resolveMessageStyle } from '../utils/messageStyleEngine';
import { getMessageDisplayFlags, getRoleAccentColor, mentionsStreamer, sanitizeMessageText } from '../utils/overlayConfigTools';
import { BunnyEarsSvg } from './BunnyEars';
import { CatHead } from './CatHead';
import './catMessage.css';
import { KikuMessage, splitKikuMessageText } from './KikuMessage';
import { useAssetDrag } from '../hooks/useAssetDrag';
import type { KikuCompositionEditor } from '../utils/kikuComposition';
import { resolveEventLabelStyle, resolveTimestampStyle, resolveRepeatBadgeStyle } from '../utils/messageMetaStyle';
import { getMessageAnimationTimingFunction, messageLifetimeMs } from '../utils/messageAnimation';

interface Props {
  message: IChatMessage & { spamCount?: number };
  catRight?: boolean;
  lifetimeStartedAt?: number;
  documentVisible?: boolean;
  config: OverlayConfig;
  isPreview?: boolean;
  onUpdateConfig?: (patch: Partial<OverlayConfig>) => void;
  onFlowLayoutChange?: (durationMs: number) => void;
  previewScale?: number;
  kikuEditor?: KikuCompositionEditor;
  customBubbleBackground?: string;
}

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
  if (typeof url !== 'string') return null;

  return (
    <img
      src={url}
      alt={type}
      title={type}
      className="inline-block align-middle flex-shrink-0"
      style={{ width: size, height: size, marginRight: 3 }}
      onError={(e) => { e.currentTarget.style.display = 'none'; }}
      onLoad={(e) => { if (e.currentTarget.style.display === 'none') e.currentTarget.style.removeProperty('display'); }}
    />
  );
}

function EmoteImage({ id, text, size, fit }: { id: string; text: string; size: number; fit: boolean }) {
  const [failed, setFailed] = useState(false);

  if (failed) return <span>{text}</span>;

  return (
    <img
      src={`https://static-cdn.jtvnw.net/emoticons/v2/${id}/default/dark/1.0`}
      alt={text}
      title={text}
      style={{
        ...fit ? { width: size, maxWidth: 'calc(100% - 2px)', maxHeight: size, objectFit: 'contain' } : { height: size, width: 'auto' },
        verticalAlign: 'middle', display: 'inline', margin: '0 1px',
      }}
      onError={() => setFailed(true)}
    />
  );
}

function renderBodyContent(
  displayText: string,
  config: OverlayConfig,
  flags: ReturnType<typeof getMessageDisplayFlags>,
  emphasizeFirstWord = true,
  preceding = '',
): React.ReactNode {
  const emoteSize = flags.isEmoteOnly
    ? Math.round(config.emoteSize * config.emoteOnlyScale)
    : config.emoteSize;

  const parts = config.showEmotes ? flags.parts : null;
  const emphasize = emphasizeFirstWord && config.bodyEmphasis === 'firstWord';
  if (!parts && !emphasize && !flags.hasMention) return displayText;
  const streamer = flags.hasMention ? config.streamerName.trim().toLowerCase() : '';
  const firstWordOffset = emphasize ? [...displayText].findIndex(character => /\S/u.test(character)) : -1;
  const renderText = (text: string, startOffset: number, before = preceding, after = '') => {
    if (!emphasize && !flags.hasMention) return text;
    let offset = startOffset;
    return text.split(/(\s+)/).map((part, index, words) => {
      const partOffset = offset;
      if (emphasize) offset += [...part].length;
      const isFirstWord = emphasize && partOffset === firstWordOffset && part.trim().length > 0;
      const isMention = mentionsStreamer(part, streamer, index === 0 ? before : '', index === words.length - 1 ? after : '');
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

  if (!parts) return renderText(displayText, 0);
  return parts.map(({ text, start, id }, i) => id
    ? <EmoteImage key={`emote_${start}_${id}`} id={id} text={text} size={emoteSize} fit={config.layoutTemplate === 'catBubble'} />
    : <React.Fragment key={`text_${start}`}>{renderText(text, start, parts[i - 1]?.text, parts[i + 1]?.text)}</React.Fragment>);
}

export function sliceMessageEmotes(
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

function getBitsTier(amount: number): { cls: string; label: string; color: string; icon: string } {
  if (amount >= 5000) return { cls: 'bits-platinum', label: `${amount} Bits`, color: '#00d2ff', icon: '💎' };
  if (amount >= 1000) return { cls: 'bits-gold',     label: `${amount} Bits`, color: '#ffb900', icon: '✨' };
  if (amount >= 100)  return { cls: 'bits-silver',   label: `${amount} Bits`, color: '#b8b8cc', icon: '⭐' };
  return                      { cls: 'bits-bronze',  label: `${amount} Bits`, color: '#a07850', icon: '⭐' };
}

const SUB_TIER_META: Record<1 | 2 | 3, { label: string; tierCls: string; accent: string }> = {
  1: { label: 'Tier 1',  tierCls: '',             accent: '#9146ff' },
  2: { label: 'Tier 2',  tierCls: 'sub-card-tier2', accent: '#5b4fff' },
  3: { label: 'Tier 3',  tierCls: 'sub-card-tier3', accent: '#ff007f' },
};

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
  interactive = false,
  documentVisible = true,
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
  interactive?: boolean;
  documentVisible?: boolean;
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
    if (!documentVisible || document.visibilityState === 'hidden') {
      onFlowLayoutChange?.(exitDurationMs);
      return;
    }

    setExitGeometry({
      position: 'absolute',
      top: shell.offsetTop,
      left: shell.offsetLeft,
      width: shell.offsetWidth,
      height: shell.offsetHeight,
    });
    onFlowLayoutChange?.(exitDurationMs);
  }, [documentVisible, exitDurationMs, exitGeometry, hiding, onFlowLayoutChange]);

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
      {children}
    </div>
  );
}

interface Particle { id: number; dx: number; dy: number; color: string; age: number }
interface Confetti { id: number; cx: string; cy: string; cx2: string; cr: string; color: string }
const NO_PARTICLES: Particle[] = [];
const NO_CONFETTI: Confetti[] = [];
const PARTICLE_LIFETIME = 1300;
const ageMs = (start?: number) => start === undefined ? 0 : Math.max(0, Date.now() - start);

function ChatMessageItemComponent({ message, catRight = false, lifetimeStartedAt, documentVisible = true, config, onUpdateConfig, onFlowLayoutChange, previewScale = 1, kikuEditor, customBubbleBackground }: Props) {
  const kiku = config.layoutTemplate === 'kikuChat';
  const sms = config.layoutTemplate === 'smsBubble';
  const cat = config.layoutTemplate === 'catBubble';
  const newYear = cat && config.catTheme === 'newyear';
  const catStart = cat ? lifetimeStartedAt : undefined;
  const isSpecial = message.isBroadcaster || message.isMod || message.isVip || message.isSubscriber;
  const particlesEnabled = !kiku && !config.reducedMotion && config.enableParticles &&
    (config.particleMode === 'all' ||
      (config.particleMode === 'roles' && config.roleStyleIntensity !== 'off' && isSpecial) ||
      (config.particleMode === 'events' && Boolean(message.systemEvent)));
  const confettiEnabled = !kiku && !sms && !cat && !config.reducedMotion && config.enableBitsStyles &&
    message.systemEvent === 'bits' && (message.bitsAmount ?? 0) >= 1000;
  const lifetimeMs = messageLifetimeMs(config, message);
  const exitDurationMs = getMessageAnimationDurationMs(config.animationOut, config.animationSpeed, config.reducedMotion);
  const [phase, setPhase] = useState<'visible' | 'hiding' | 'hidden'>(() => lifetimeStartedAt !== undefined && lifetimeMs > 0 &&
    lifetimeStartedAt + lifetimeMs <= Date.now() ? 'hidden' : 'visible');
  const visible = phase !== 'hidden';
  const hiding = phase === 'hiding';
  const [entered, setEntered] = useState(() =>
    (config.animationIn === 'none' || (cat && documentVisible)) && !particlesEnabled && !confettiEnabled);
  const entryAge = useMemo(() => ageMs(catStart),
    [catStart, entered, config.animationIn, config.animationSpeed, config.reducedMotion]);
  const [particles, setParticles] = useState(NO_PARTICLES);
  const [confetti, setConfetti] = useState(NO_CONFETTI);
  const flowLayoutChangeRef = useRef(onFlowLayoutChange);
  useLayoutEffect(() => { flowLayoutChangeRef.current = onFlowLayoutChange; }, [onFlowLayoutChange]);

  const isRight = cat ? (config.catSide === 'alternate' ? catRight : config.catSide === 'right')
    : sms && hashUsername(message.username) % 2 === 0;
  const tilt = config.enableMessageTilt ? (isRight ? 1 : -1) * (sms ? 2.4 : cat ? .8 : 0) : 0;

  const assetDrag = useAssetDrag(config, visible && !hiding ? onUpdateConfig : undefined, previewScale, 'card', isRight, tilt);

  useEffect(() => {
    if (entered || !visible || !documentVisible || document.visibilityState === 'hidden') return;
    const frame = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(frame);
  }, [entered, visible, documentVisible]);

  useLayoutEffect(() => {
    const remaining = lifetimeStartedAt === undefined ? lifetimeMs : lifetimeStartedAt + lifetimeMs - Date.now();
    const initial = lifetimeMs > 0 && remaining <= 0 ? 'hidden' : 'visible';
    if (cat && phase !== initial) flowLayoutChangeRef.current?.(0);
    setPhase(initial);
    if (lifetimeMs <= 0 || initial === 'hidden') return;
    let timer = setTimeout(() => {
      if (exitDurationMs === 0) {
        setPhase('hidden');
        flowLayoutChangeRef.current?.(0);
        return;
      }
      setPhase('hiding');
      timer = setTimeout(() => setPhase('hidden'), exitDurationMs + 50);
    }, remaining);
    return () => clearTimeout(timer);
  }, [documentVisible, lifetimeMs, lifetimeStartedAt, config.animationOut, config.animationSpeed, config.reducedMotion, message.id, message.systemEvent]);

  useEffect(() => {
    const age = ageMs(catStart);
    if (particlesEnabled && entered && visible && !hiding && age < PARTICLE_LIFETIME) {
      const pArray = Array.from({ length: 15 }, (_, idx) => {
        const angle = Math.random() * Math.PI * 2;
        const dist = 30 + Math.random() * 70;
        return {
          id: idx, age,
          dx: Math.cos(angle) * dist,
          dy: Math.sin(angle) * dist,
          color: ['#ff007f', '#7f00ff', '#00f0ff', '#ffeb3b', '#ff5722', '#e91e63'][Math.floor(Math.random() * 6)]
        };
      });
      setParticles(pArray);
      const timer = setTimeout(() => setParticles(NO_PARTICLES), PARTICLE_LIFETIME - age);
      return () => clearTimeout(timer);
    }
    setParticles(NO_PARTICLES);
  }, [particlesEnabled, entered, hiding, visible, catStart]);

  useEffect(() => {
    if (confettiEnabled && entered && visible && !hiding) {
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
      const t = setTimeout(() => setConfetti(NO_CONFETTI), 1600);
      return () => clearTimeout(t);
    }
    setConfetti(NO_CONFETTI);
  }, [confettiEnabled, entered, hiding, visible]);

  const displayText = useMemo(() => visible ? sanitizeMessageText(message.message, config) : '',
    [visible, message.message, config.linkHandling, config.linkReplacement]);
  const chunks = useMemo(() => {
    if (!visible || !kiku) return [];
    const source = displayText === message.message ? message.emotes : [];
    const pages = splitKikuMessageText(displayText, config.fontSize, source);
    let start = 0;
    const cards = pages.map((text, i) => {
      let emotes = source;
      if (source.length && pages.length > 1) {
        const length = [...text].length;
        emotes = sliceMessageEmotes(source, start, length);
        start += length;
      }
      const card = pages.length === 1 && source === message.emotes ? message : { ...message, message: text, emotes };
      return { card, flags: getMessageDisplayFlags(card, config, text), preceding: pages[i - 1]?.slice(-1) };
    });
    if (cards.length > 1 && !cards.every(({ card, flags }) => flags.isEmoteOnly || !card.message.trim())) {
      for (const { flags } of cards) flags.isEmoteOnly = false;
    }
    return cards;
  }, [visible, kiku, displayText, message, config.fontSize, config.highlightMentions, config.bodyEmphasis, config.streamerName]);
  if (!visible) return null;

  const ev = message.systemEvent;
  const isSub    = (ev === 'sub' || ev === 'resub') && config.enableSubStyles;
  const isGift   = (ev === 'giftsub' || ev === 'massgift') && config.enableSubStyles;
  const isBits   = ev === 'bits' && config.enableBitsStyles;
  const isLegendary = isGift && (message.giftCount ?? 1) >= 5;

  const bitsTier = isBits ? getBitsTier(message.bitsAmount ?? 1) : null;

  const subTier  = isSub ? (message.subTier ?? 1) : null;
  const subMeta  = subTier ? SUB_TIER_META[subTier] : null;

  const animIn = getMessageAnimationName(config.animationIn, false);
  const animOut = cat && config.animationOut === 'shrinkOut' ? 'cat-shrink-out' : getMessageAnimationName(config.animationOut, true);
  const enterDurationMs = getMessageAnimationDurationMs(
    config.animationIn,
    config.animationSpeed,
    config.reducedMotion,
  );
  const duration = `${hiding ? exitDurationMs : enterDurationMs}ms`;
  const timing = getMessageAnimationTimingFunction(config.motionPreset, config.reducedMotion);

  const entryName = (kiku || cat) && config.animationIn === 'slideUp' ? 'chatFadeIn' : animIn;
  const animation = hiding
    ? (animOut ? `${animOut} ${duration} ${timing} forwards` : 'none')
    : entered && entryName && (!cat || entryAge < enterDurationMs)
      ? `${entryName} ${duration} ${timing} ${entryAge ? `-${entryAge}ms ` : ''}both` : 'none';
  const opacity = entered ? 1 : 0;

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

  const timestampNode = config.showTimestamp && (
    <span data-message-timestamp="true" style={resolveTimestampStyle(config)}>
      {formatChatTimestamp(message.timestamp)}
    </span>
  );

  const spamBadgeNode = message.spamCount && message.spamCount > 1 && (
    <span data-message-repeat-badge="true" style={resolveRepeatBadgeStyle(config)}>
      x{message.spamCount}
    </span>
  );

  let contents: React.ReactNode;
  let flowClassName: string | undefined;
  let innerClassName: string | undefined;
  let flowStyle: React.CSSProperties | undefined;
  if (kiku) {
    const kikuStyle: React.CSSProperties = { position: 'relative', width: '100%', flexShrink: 0, animation, opacity };
    flowClassName = 'chat-message-flow--kiku';
    innerClassName = `chat-message-flow-inner--kiku chat-message-flow-inner--kiku-${config.direction}`;
    contents = chunks.map(({ card, flags, preceding }, index) => {
      const isFirst = index === 0;
      const isLast = index === chunks.length - 1;

      return (
        <KikuMessage
          key={index}
          message={card}
          config={config}
          documentVisible={documentVisible}
          style={kikuStyle}
          onUpdateConfig={onUpdateConfig}
          previewScale={previewScale}
          kikuEditor={kikuEditor}
          isEmoteOnly={config.showEmotes && flags.isEmoteOnly}
          event={isFirst ? eventLabelNode : undefined}
          timestamp={isLast ? timestampNode : undefined}
          spamBadge={isLast ? spamBadgeNode : undefined}
          onLayoutChange={() => onFlowLayoutChange?.(enterDurationMs)}
        >
          {renderBodyContent(card.message, config, flags, isFirst, preceding)}
        </KikuMessage>
      );
    });
  } else {

    const displayFlags = getMessageDisplayFlags(message, config, displayText);
    const roleStylesEnabled = config.roleStyleIntensity !== 'off';
    const isBcaster = message.isBroadcaster && config.enableBroadcasterStyle && roleStylesEnabled;
    const isMod    = message.isMod && !message.isBroadcaster && config.enableModStyles && roleStylesEnabled;

    const isSpecialCard = isSub || isGift || isBits || isBcaster || isMod;

    const useRainbow = config.enableRainbowBorder && roleStylesEnabled && isSpecial && !isSpecialCard;
    let bubbleClass = '';
    if (!cat) {
      if (isBcaster)    bubbleClass = 'broadcaster-card';
      else if (isMod)   bubbleClass = 'mod-card';
      else if (isLegendary) bubbleClass = 'gift-legendary';
      else if (isGift)  bubbleClass = 'gift-pill';
      else if (isSub) {
        bubbleClass = `sub-card ${subMeta?.tierCls ?? ''}`.trim();
      } else if (isBits && bitsTier) {
        bubbleClass = `bits-card ${bitsTier.cls}`;
      }
    }
    if (useRainbow) bubbleClass += ' rainbow-border-active';
    if (isSpecialCard && config.enableShimmer) bubbleClass += ' special-card-shimmer';
    if (displayFlags.hasMention) bubbleClass += ' message-mention-highlight';
    if (displayFlags.isEmoteOnly) bubbleClass += ' message-emote-only';
    if (message.systemEvent && config.eventCardTemplate !== 'compact') bubbleClass += ` event-card-${config.eventCardTemplate}`;
    if (message.systemEvent && config.heroEvents && config.eventCardTemplate === 'hero') bubbleClass += ' event-card-hero-active';
    if (config.reducedMotion) bubbleClass += ' message-reduced-motion';
    if (config.revealSequence === 'staggered') bubbleClass += ' message-staggered-reveal';

    const usernameColor = config.usernameColor === 'twitch'
      ? (message.color || config.customUsernameColor)
      : config.customUsernameColor;

    const isInline = config.layoutStyle === 'inline';
    const isBento  = config.layoutStyle === 'bento' || config.layoutTemplate === 'bentoPriority';
    const isPriorityWide = config.layoutTemplate === 'bentoPriority' && (message.systemEvent || message.isBroadcaster);
    const renderStacked = (config.usernameOnSeparateLine || config.layoutTemplate === 'streamerCard') && !isInline;

    const useNameGradient = config.nicknameGradient || (!cat && isBcaster);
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
        ? styleResolution.roleColor ?? getRoleAccentColor(message, config)
        : config.messageBorderColor;
    const bubbleStyleWithVars: React.CSSProperties = {
      ...bubbleStyle,
      position: 'relative',
      '--message-accent-color': accentColor,
      '--mention-color': config.mentionColor,
      '--message-card-bg': bubbleStyle.background,
      '--message-card-bg-layer': resolveBackgroundImageLayer(bubbleStyle.background),
    } as React.CSSProperties;
    const usernameStyle: React.CSSProperties = !cat && isBcaster && useNameGradient
      ? {
          ...styleResolution.usernameStyle,
          backgroundImage: 'linear-gradient(135deg, #c45cf6, #9146ff, #ff007f)',
        }
      : styleResolution.usernameStyle;
    if (styleResolution.bubbleClassName) bubbleClass += ` ${styleResolution.bubbleClassName}`;
    const messageDecorationUrl = getMessageDecorationUrl(config);
    const bubbleSkinStyle = config.bubbleSkinPreset !== 'none'
      ? getBubbleSkinStyle(config, isRight, customBubbleBackground)
      : null;
    const isCustomBubbleSkin = config.bubbleSkinPreset === 'custom';

    const shouldShowBadges = config.showBadges && config.badgeStyle !== 'hidden' && message.badges.length > 0;
    const badgeFilter = config.badgeStyle === 'mono' ? 'grayscale(1) contrast(1.2)' : undefined;
    const badgesNode = shouldShowBadges && (
      <span
        className={config.badgeStyle === 'grouped' ? 'badge-grouped' : undefined}
        style={{
          marginRight: 4,
          verticalAlign: 'middle',
          display: 'inline-flex',
          ...cat && { flexWrap: 'wrap', maxWidth: 'calc(100% - 4px)', justifyContent: 'center' },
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
      <span className="chat-username-token" style={cat ? {
        ...usernameStyle, marginRight: 0, padding: 0, borderRadius: 0, backgroundColor: undefined, fontSize: 'inherit',
      } : usernameStyle}>
        {message.displayName}
      </span>
    );

    const separatorNode = !useNameGradient && (
      <span style={styleResolution.separatorStyle}>
        {message.isAction ? ' ' : ': '}
      </span>
    );

    const bodyNode = !sms && (
      <span
        style={{
          ...styleResolution.bodyStyle,
          color: message.isAction ? usernameColor : styleResolution.bodyStyle.color,
          fontStyle: message.isAction ? 'italic' : 'normal',
        }}
      >
        {renderBodyContent(displayText, config, displayFlags)}
      </span>
    );

    const showBunnyEars = sms && config.messageDecorationPreset === 'bunnyEars';
    const decorationNode = messageDecorationUrl && !showBunnyEars && (
      <img
        src={messageDecorationUrl}
        alt=""
        aria-hidden="true"
        className="message-decoration-asset"
        style={{
          ...getMessageDecorationStyle(config, isRight),
          ...(onUpdateConfig ? { pointerEvents: 'auto', cursor: 'grab' } : {}),
        }}
        {...assetDrag('messageDecoration')}
      />
    );
    const skinNode = bubbleSkinStyle && (
      <div
        aria-hidden="true"
        className={`message-bubble-skin ${isCustomBubbleSkin ? 'message-bubble-skin-frame' : 'message-bubble-skin-css'}`}
        style={onUpdateConfig ? { ...bubbleSkinStyle, pointerEvents: 'auto', cursor: 'grab' } : bubbleSkinStyle}
        {...assetDrag('bubbleSkin')}
      />
    );
    const particleNodes = particlesEnabled && particles.map(p => (
      <div key={p.id} className="chat-particle" style={{ left: '50%', top: '50%', backgroundColor: p.color,
        animationDelay: p.age ? `-${p.age}ms` : undefined,
        boxShadow: `0 0 6px ${p.color}`, '--dx': `${p.dx}px`, '--dy': `${p.dy}px` } as React.CSSProperties} />
    ));

    const badgeAbove = config.badgePosition === 'aboveName' && badgesNode && (
      <div style={cat ? undefined : { display: 'flex', alignItems: 'center', marginBottom: 2 }}>{badgesNode}</div>
    );
    const author = <>
      {config.badgePosition === 'beforeName' && badgesNode}
      {usernameNode}
      {!cat && renderStacked && timestampNode}
      {config.badgePosition === 'right' && badgesNode}
    </>;
    const eventHeading = eventLabelNode && <div style={{ marginBottom: cat || sms ? 4 : 2 }}>{eventLabelNode}</div>;
    const speech = <>{bodyNode}{spamBadgeNode}{timestampNode}</>;

    if (cat) {
      flowClassName = 'chat-message-flow--cat';
      flowStyle = { maxWidth: `${config.maxMessageWidth}%` };
      const wide = displayText.length > 120 && (displayText.length > 240 || [...displayText].length > 120);
      const phase = hashUsername(message.id);
      const nameColor = config.usernamePill ? config.usernamePillBg : config.messageBg;
      const tag = styleResolution.roleNameBackground ?? hexToRgba(nameColor, config.usernamePillOpacity / 100);
      const background = bubbleStyle.background;
      const unit = (value: React.CSSProperties['fontSize']) => `calc(var(--cat-unit) * ${value})`;
      const row = {
        fontFamily: config.fontFamily, fontSize: unit(bubbleStyle.fontSize),
        '--cat-size': config.catSize, '--cat-fill': background, '--cat-direction': isRight ? 1 : -1,
        '--cat-opacity': config.catOpacity / 100,
        ...(newYear && {
          '--tag-opacity': config.usernamePillOpacity / 100, '--tag-bg': tag,
          '--cloud-opacity': config.bubbleBackgroundMode === 'none' ? 0 : config.messageBgOpacity / 100,
        }),
        '--cat-delay': `-${(phase % 23) * .67}s`, '--cat-period': `${4.8 + (phase % 9) * .22}s`,
        '--cat-blink-interval': `${config.catBlinkInterval}s`,
        '--cat-blink-delay': `-${(phase * 37 % 101) / 101 * config.catBlinkInterval}s`,
        '--cat-blink-half': `${(config.catBlinkDuration / 2) / (config.catBlinkInterval * 1000) * 100}%`,
        '--cat-head-speed': config.catHeadSpeed / 100, '--cat-head-amplitude': config.catHeadAmplitude / 100,
        '--cat-bubble-speed': config.catBubbleSpeed / 100, '--cat-bubble-amplitude': config.catBubbleAmplitude / 100,
      } as React.CSSProperties;
      contents = (
        <div key="cat" className={`cat-viewport${config.reducedMotion ? ' message-reduced-motion' : ''}`}
          style={{ animation, opacity, '--message-accent-color': accentColor } as React.CSSProperties}>
          <div className="cat-row relative grid origin-top justify-center wrap-anywhere" data-cat-side={isRight ? 'right' : 'left'} data-wide={wide} style={row}
            data-cat-theme={config.catTheme} data-tilt={config.enableMessageTilt} data-floating={config.catFloat && !config.reducedMotion && documentVisible}
            data-blink={config.catBlink} data-gaze={config.catGaze}
            data-head-motion={config.catHeadAmplitude > 0} data-bubble-motion={config.catBubbleAmplitude > 0}>
            <CatHead theme={config.catTheme} viewerHash={hashUsername(message.username.toLowerCase())} />
            <div className={`max-w-full text-center leading-tight break-all cat-name${config.underlineUsername ? ' message-underline-username' : ''}`} style={{
              background: newYear ? undefined : tag,
              fontSize: config.usernameFontSize ? unit(config.usernameFontSize) : 'inherit',
            }}>{badgeAbove}{author}</div>
            <div className="cat-cloud">
              <div className={`cat-speech ${bubbleClass}`} style={{
                ...bubbleStyleWithVars, background, fontSize: 'inherit',
                padding: `${unit(config.messagePadding * .6)} min(9.2cqw, ${unit(config.messagePadding * (wide ? .95 : 1.8))})`,
                [isRight ? 'borderTopRightRadius' : 'borderTopLeftRadius']: 0,
              }}>
                {particleNodes}{skinNode}{decorationNode}
                <div className="message-content-layer">{eventHeading}{speech}</div>
              </div>
            </div>
          </div>
        </div>
      );
    } else if (sms) {
      const alignClass = isRight ? 'sms-align-right' : 'sms-align-left';
      const resolvedBoxShadow = config.messageShadow === 'whiteGlow'
        ? '0 0 22px rgba(255,255,255,0.70), 0 0 8px rgba(255,255,255,0.55), 0 4px 14px rgba(0,0,0,0.08)'
        : bubbleStyle.boxShadow;

      const smsBubbleShapeStyle: React.CSSProperties = {
        ...bubbleStyleWithVars,
        background: bubbleStyle.background ?? '#ffffff',
        padding: `${config.messagePadding * 0.6}px ${config.messagePadding}px`,
        borderRadius: config.messageBorderRadius,
        backdropFilter: bubbleStyle.backdropFilter,
        WebkitBackdropFilter: bubbleStyle.WebkitBackdropFilter,
        transform: tilt !== 0 ? `rotate(${tilt}deg)` : undefined,
        boxShadow: resolvedBoxShadow,
      };

      const smsBadgeStyle: React.CSSProperties = config.messageShadow === 'whiteGlow'
        ? { boxShadow: '0 0 14px rgba(255,255,255,0.65), 0 2px 6px rgba(0,0,0,0.15)' }
        : {};
      if (config.reducedMotion) smsBadgeStyle.animation = 'none';

      const smsBodyStyle: React.CSSProperties = {
        ...styleResolution.bodyStyle,
        color: config.textColor,
        fontWeight: config.fontWeight,
        fontSize: config.fontSize,
        lineHeight: config.lineHeight,
        letterSpacing: `${config.letterSpacing}px`,
        wordBreak: 'break-word',
      };

      flowClassName = 'chat-message-flow--sms';
      contents = (
          <div className={`sms-msg-wrapper ${alignClass}${config.reducedMotion ? ' message-reduced-motion' : ''}`} style={{ animation, opacity }}>
          {particleNodes}
          <div className={`sms-bubble-shape ${bubbleClass}`} style={smsBubbleShapeStyle}>
            {skinNode}

            <div className="sms-badge" style={smsBadgeStyle}>
              {showBunnyEars && <BunnyEarsSvg size={38} className="sms-bunny-ears" />}
              {badgesNode}
              {message.displayName}
            </div>

            {decorationNode}

            <div className="sms-text">
              {eventHeading}
              <span style={smsBodyStyle}>
                {renderBodyContent(displayText, config, displayFlags)}
              </span>
              {spamBadgeNode}
              {timestampNode}
            </div>

          </div>
          </div>
      );
    } else {
      flowStyle = {
        maxWidth: isInline ? '100%' : config.maxMessageWidth < 100 ? `${config.maxMessageWidth}%` : undefined,
        marginLeft: config.textAlign === 'center' ? 'auto' : config.textAlign === 'right' ? 'auto' : undefined,
        marginRight: config.textAlign === 'center' ? 'auto' : config.textAlign === 'left' ? 'auto' : undefined,
        width: isBento ? (isPriorityWide ? '100%' : 'calc(50% - 4px)') : undefined,
      };
      flowClassName = isBento ? 'chat-message-flow--bento' : undefined;
      contents = (
        <div style={{ position: 'relative', width: '100%', animation, opacity }}>
        {decorationNode}
        {particleNodes}

        {confettiEnabled && confetti.map(c => (
          <div key={c.id} className="confetti-piece" style={{ left: '50%', top: '30%', backgroundColor: c.color, '--cx': c.cx, '--cy': c.cy, '--cx2': c.cx2, '--cr': c.cr } as React.CSSProperties} />
        ))}

        <div style={bubbleStyleWithVars} className={bubbleClass}>
          {skinNode}

          <div className="message-content-layer">
            {eventHeading}
            {badgeAbove}
            {renderStacked ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', marginBottom: 2 }}>
                  {author}
                </div>
                <div style={{ paddingLeft: config.messageBorderLeft ? 2 : 0, display: 'flex', alignItems: 'center', flexWrap: 'wrap' }}>
                  {bodyNode}
                  {spamBadgeNode}
                </div>
              </>
            ) : (
              <>
                {author}
                {separatorNode}
                {speech}
              </>
            )}
          </div>
        </div>
        </div>
      );
    }
  }
  return (
    <MessageFlowShell
      messageId={message.id}
      className={flowClassName}
      style={flowStyle}
      entered={entered}
      hiding={hiding}
      enterDurationMs={enterDurationMs}
      exitDurationMs={exitDurationMs}
      documentVisible={documentVisible}
      interactive={Boolean(onUpdateConfig)}
      onFlowLayoutChange={onFlowLayoutChange}
    >
      {cat ? contents : (
        <div className={`chat-message-flow-inner${innerClassName ? ` ${innerClassName}` : ''}`}>
          <div className="chat-message-flow-content">{contents}</div>
        </div>
      )}
    </MessageFlowShell>
  );
}

export const ChatMessageItem = React.memo(ChatMessageItemComponent);

export function getMessageAnimationName(anim: string, isOut: boolean): string | null {
  if (anim === 'none') return null;

  const choices: readonly string[] = isOut ? CONFIG_ENUMS.animationOut : CONFIG_ENUMS.animationIn;
  if (!choices.includes(anim)) return isOut ? 'chatFadeOut' : 'chatFadeIn';
  return 'chat' + anim[0].toUpperCase() + anim.slice(1);
}

export function getMessageAnimationDurationMs(
  animation: string,
  speed: number,
  reducedMotion: boolean,
): number {
  if (animation === 'none') return 0;
  return reducedMotion ? 1 : speed;
}
