import type { CSSProperties } from 'react';
import type { ChatMessage, OverlayConfig } from '../types/chat';

type MessageStylePreset = OverlayConfig['messageStylePreset'];

interface ResolveStyleOptions {
  isInline?: boolean;
  isSpecialCard?: boolean;
  usernameColorOverride?: string;
  forceUsernameGradient?: boolean;
}

export interface ResolvedMessageStyle {
  bubbleStyle: CSSProperties;
  usernameStyle: CSSProperties;
  bodyStyle: CSSProperties;
  separatorStyle: CSSProperties;
  timestampStyle: CSSProperties;
  bubbleClassName: string;
  textShadow: string;
}

export const MESSAGE_STYLE_PRESETS: Record<Exclude<MessageStylePreset, 'custom'>, Partial<OverlayConfig>> = {
  classic: {
    bubbleBackgroundMode: 'solid',
    messageBg: '#0e0e10',
    messageBgOpacity: 90,
    messageBorderRadius: 8,
    messagePadding: 10,
    messageBorderWidth: 0,
    messageBorderLeft: false,
    messageShadow: 'soft',
    messageBackgroundNoise: false,
    messageTextStrokeWidth: 0,
    messageMaxLines: 0,
    usernameFontWeight: '700',
    usernameTextTransform: 'none',
    usernameLetterSpacing: 0,
  },
  glassRibbon: {
    bubbleBackgroundMode: 'glass',
    messageBg: '#ffffff',
    messageBgOpacity: 12,
    messageBorderRadius: 14,
    messagePadding: 11,
    messageBorderWidth: 1,
    messageBorderLeft: false,
    messageBorderColor: 'rgba(255,255,255,0.24)',
    backdropBlur: 10,
    messageShadow: 'soft',
    messageBackgroundNoise: true,
    messageTextStrokeWidth: 0,
    usernameFontWeight: '800',
  },
  neonFrame: {
    bubbleBackgroundMode: 'gradient',
    messageGradientStart: '#241f30',
    messageGradientEnd: '#2d473f',
    messageGradientAngle: 140,
    messageBgOpacity: 88,
    messageBorderRadius: 14,
    messagePadding: 11,
    messageBorderWidth: 1,
    messageBorderLeft: true,
    messageBorderColor: '#d7a59b',
    textShadow: 'dark',
    glowColor: '#e8b9a8',
    messageShadow: 'soft',
    usernameFontWeight: '800',
    usernameTextTransform: 'none',
    usernameLetterSpacing: 0.1,
  },
  softPill: {
    bubbleBackgroundMode: 'solid',
    messageBg: '#ffffff',
    messageBgOpacity: 88,
    messageBorderRadius: 18,
    messagePadding: 12,
    messageBorderWidth: 0,
    messageBorderLeft: false,
    messageShadow: 'soft',
    messageBackgroundNoise: false,
    textShadow: 'none',
    usernameFontWeight: '800',
  },
  minimalInk: {
    bubbleBackgroundMode: 'none',
    messageBgOpacity: 0,
    messageBorderRadius: 0,
    messagePadding: 7,
    messageBorderWidth: 0,
    messageBorderLeft: true,
    messageBorderColor: '#9146ff',
    messageShadow: 'none',
    messageBackgroundNoise: false,
    usernameFontWeight: '800',
  },
  terminal: {
    bubbleBackgroundMode: 'solid',
    messageBg: '#111315',
    messageBgOpacity: 92,
    messageBorderRadius: 4,
    messagePadding: 9,
    messageBorderWidth: 1,
    messageBorderLeft: false,
    messageBorderColor: '#8b8375',
    textShadow: 'none',
    glowColor: '#b7ab98',
    messageShadow: 'soft',
    messagePattern: 'none',
    usernameFontWeight: '800',
    usernameTextTransform: 'none',
    usernameLetterSpacing: 0.2,
  },
};

export function applyMessageStylePreset(config: OverlayConfig, preset: MessageStylePreset): OverlayConfig {
  if (preset === 'custom') return { ...config, messageStylePreset: 'custom' };
  return {
    ...config,
    ...MESSAGE_STYLE_PRESETS[preset],
    messageStylePreset: preset,
  };
}

export function resolveMessageStyle(
  config: OverlayConfig,
  message: ChatMessage,
  options: ResolveStyleOptions = {},
): ResolvedMessageStyle {
  const isInline = options.isInline ?? config.layoutStyle === 'inline';
  const isSpecialCard = options.isSpecialCard ?? false;
  const usernameColor = correctColor(options.usernameColorOverride ?? resolveUsernameColor(config, message), config.usernameColorCorrection);
  const textShadow = resolveTextShadow(config);
  const effectiveBg = resolveEffectiveBackground(config, message, isSpecialCard);
  const background = resolveBubbleBackground(config, effectiveBg);
  const useNameGradient = options.forceUsernameGradient ?? config.nicknameGradient;
  const densityScale = config.density === 'compact' ? 0.76 : config.density === 'relaxed' ? 1.18 : 1;
  const hasVisibleBubble = config.bubbleBackgroundMode !== 'none';
  const inlinePaddingY = Math.max(2, config.messagePadding * 0.35 * densityScale);
  const inlinePaddingX = Math.max(4, config.messagePadding * 0.7 * densityScale);
  const readableStroke = config.readabilityMode === 'highContrast' && config.messageTextStrokeWidth === 0 ? 1 : config.messageTextStrokeWidth;
  const readableShadow = config.readabilityMode === 'highContrast' && textShadow === 'none'
    ? '0 1px 2px #000, 0 0 5px rgba(0,0,0,0.75)'
    : textShadow;

  const bubbleStyle: CSSProperties = {
    background,
    padding: isInline
      ? hasVisibleBubble ? `${inlinePaddingY}px ${inlinePaddingX}px` : '2px 4px'
      : `${config.messagePadding * 0.6 * densityScale}px ${config.messagePadding * densityScale}px`,
    borderRadius: isInline && !hasVisibleBubble ? 0 : config.messageBorderRadius,
    fontSize: Math.max(config.fontSize * densityScale, config.contrastGuard ? config.minReadableFontSize : 1),
    fontFamily: config.fontFamily,
    fontWeight: config.fontWeight,
    lineHeight: config.lineHeight,
    letterSpacing: `${config.letterSpacing}px`,
    color: config.textColor,
    textShadow: readableShadow,
    wordBreak: config.longWordMode === 'wrap' ? 'normal' : config.longWordMode === 'truncate' ? 'normal' : 'break-word',
    overflowWrap: config.longWordMode === 'wrap' ? 'break-word' : undefined,
    textAlign: config.textAlign,
    boxShadow: hasVisibleBubble ? resolveBubbleShadow(config) : undefined,
    backdropFilter: (hasVisibleBubble && (config.bubbleBackgroundMode === 'glass' || config.backdropBlur > 0))
      ? `blur(${Math.max(config.backdropBlur, config.bubbleBackgroundMode === 'glass' ? 8 : 0)}px)`
      : undefined,
    WebkitBackdropFilter: (hasVisibleBubble && (config.bubbleBackgroundMode === 'glass' || config.backdropBlur > 0))
      ? `blur(${Math.max(config.backdropBlur, config.bubbleBackgroundMode === 'glass' ? 8 : 0)}px)`
      : undefined,
    ...(isSpecialCard ? {} : resolveBorderStyle(config)),
  };
  if (config.animatedGradient && config.bubbleBackgroundMode === 'gradient') {
    (bubbleStyle as CSSProperties & Record<string, string>)['--message-gradient-duration'] =
      `${Math.max(2, config.messageGradientSpeed)}s`;
  }

  const usernameStyle: CSSProperties = useNameGradient
    ? {
        background: `linear-gradient(135deg, ${usernameColor}, ${config.usernameGradientEnd})`,
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        display: 'inline-block',
        fontSize: config.usernameFontSize > 0 ? config.usernameFontSize : undefined,
        fontWeight: config.usernameFontWeight,
        textShadow: 'none',
        marginRight: 4,
        textTransform: config.usernameTextTransform,
        letterSpacing: `${config.usernameLetterSpacing}px`,
        padding: config.usernamePill ? '1px 6px' : undefined,
        borderRadius: config.usernamePill ? 999 : undefined,
      }
    : {
        color: usernameColor,
        fontSize: config.usernameFontSize > 0 ? config.usernameFontSize : undefined,
        fontWeight: config.usernameFontWeight,
        textShadow,
        marginRight: 2,
        textTransform: config.usernameTextTransform,
        letterSpacing: `${config.usernameLetterSpacing}px`,
        backgroundColor: config.usernamePill ? hexToRgba(config.usernamePillBg, config.usernamePillOpacity / 100) : undefined,
        padding: config.usernamePill ? '1px 6px' : undefined,
        borderRadius: config.usernamePill ? 999 : undefined,
      };

  const bodyStyle: CSSProperties = {
    color: config.textColor,
    textShadow: readableShadow,
    opacity: config.messageTextOpacity / 100,
    fontWeight: config.readabilityMode === 'highContrast' ? '700' : undefined,
    ...(readableStroke > 0
      ? {
          WebkitTextStroke: `${readableStroke}px ${config.messageTextStrokeColor}`,
          paintOrder: 'stroke fill',
        }
      : {}),
    ...(config.messageMaxLines > 0
      ? {
          display: '-webkit-box',
          WebkitLineClamp: config.messageMaxLines,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }
      : {}),
  };

  return {
    bubbleStyle,
    usernameStyle,
    bodyStyle,
    separatorStyle: {
      color: config.textColor,
      textShadow: readableShadow,
      opacity: 0.7,
    },
    timestampStyle: {
      color: config.timestampColor,
      fontSize: '0.75em',
      marginLeft: 6,
      opacity: 0.7,
      textShadow: readableShadow,
    },
    bubbleClassName: resolveBubbleClassName(config, message),
    textShadow: readableShadow,
  };
}

export function hexToRgba(hex: string, alpha: number): string {
  const opacity = Number.isFinite(alpha) ? Math.min(1, Math.max(0, alpha)) : 1;
  if (!hex.startsWith('#')) {
    return opacity === 1 ? hex : `color-mix(in srgb, ${hex} ${opacity * 100}%, transparent)`;
  }
  const short = hex.slice(1);
  const clean = short.length === 3 || short.length === 4
    ? [...short].map(character => character + character).join('')
    : short;
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  if (isNaN(r) || isNaN(g) || isNaN(b)) return `rgba(0,0,0,${opacity})`;
  const sourceAlpha = clean.length === 8 ? parseInt(clean.slice(6, 8), 16) / 255 : 1;
  return `rgba(${r},${g},${b},${opacity * sourceAlpha})`;
}

export function resolveBackgroundImageLayer(background: CSSProperties['background']): string {
  const value = typeof background === 'string' && background.trim() ? background : 'transparent';
  return value.includes('gradient(') ? value : `linear-gradient(${value}, ${value})`;
}

function resolveUsernameColor(config: OverlayConfig, message: ChatMessage): string {
  return config.usernameColor === 'twitch'
    ? (message.color || config.customUsernameColor)
    : config.customUsernameColor;
}

function resolveEffectiveBackground(config: OverlayConfig, message: ChatMessage, isSpecialCard: boolean): string {
  const alpha = config.messageBgOpacity / 100;
  if (!isSpecialCard && config.roleStyleIntensity !== 'off') {
    if (config.highlightSubs && message.isSubscriber) return hexToRgba(config.subHighlightColor, alpha);
    if (config.highlightMods && message.isMod) return hexToRgba(config.modHighlightColor, alpha);
    if (config.highlightVips && message.isVip) return hexToRgba(config.vipHighlightColor, alpha);
  }
  return hexToRgba(config.messageBg, alpha);
}

function resolveBubbleBackground(config: OverlayConfig, effectiveBg: string): string {
  if (config.bubbleBackgroundMode === 'none') return 'transparent';
  if (config.bubbleBackgroundMode === 'gradient') {
    const start = hexToRgba(config.messageGradientStart, config.messageBgOpacity / 100);
    const end = hexToRgba(config.messageGradientEnd, config.messageBgOpacity / 100);
    return `linear-gradient(${config.messageGradientAngle}deg, ${start}, ${end})`;
  }
  if (config.bubbleBackgroundMode === 'glass') {
    return hexToRgba(config.messageBg, Math.min(config.messageBgOpacity / 100, 0.35));
  }
  return effectiveBg;
}

function resolveBubbleClassName(config: OverlayConfig, message: ChatMessage): string {
  const classes: string[] = [];
  const hasVisibleBubble = config.bubbleBackgroundMode !== 'none';
  if (config.messageBackgroundNoise && hasVisibleBubble) classes.push('message-background-noise');
  if (config.messagePattern !== 'none' && hasVisibleBubble) classes.push(`message-pattern-${config.messagePattern}`);
  if (config.animatedGradient && config.bubbleBackgroundMode === 'gradient' && hasVisibleBubble) classes.push('message-gradient-animated');
  if (config.accentVariant !== 'solid' && hasVisibleBubble) classes.push(`message-accent-${config.accentVariant}`);
  if (config.accentColorSource === 'username') classes.push('message-accent-username');
  if (config.accentColorSource === 'role' && isRoleMessage(message) && (config.roleStyleIntensity !== 'off' || message.systemEvent)) classes.push('message-accent-role');
  if (config.cornerAccent) classes.push('message-corner-accent');
  if (config.underlineUsername) classes.push('message-underline-username');
  if (config.readabilityMode === 'highContrast') classes.push('message-readable-high');
  if (config.layoutTemplate === 'streamerCard') classes.push('message-template-streamer-card');
  if (config.layoutTemplate === 'compactLine') classes.push('message-template-compact-line');
  if (config.layoutTemplate === 'eventFirst' && message.systemEvent) classes.push('message-template-event-first');
  if (config.layoutTemplate === 'bentoPriority') classes.push('message-template-bento-priority');
  return classes.join(' ');
}

function isRoleMessage(message: ChatMessage): boolean {
  return message.isBroadcaster || message.isMod || message.isVip || message.isSubscriber || Boolean(message.systemEvent);
}

function resolveBorderStyle(config: OverlayConfig): CSSProperties {
  if (config.messageBorderLeft) {
    return {
      borderLeft: `${Math.max(config.messageBorderWidth, 3)}px solid ${config.messageBorderColor}`,
      borderTop: 'none',
      borderRight: 'none',
      borderBottom: 'none',
    };
  }
  if (config.messageBorderWidth > 0) {
    return { border: `${config.messageBorderWidth}px solid ${config.messageBorderColor}` };
  }
  return {};
}

function resolveTextShadow(config: OverlayConfig): string {
  const shadowSpread = config.textGlowIntensity;
  if (config.textShadow === 'dark') {
    return `-${shadowSpread}px -${shadowSpread}px ${shadowSpread * 2}px #000, ${shadowSpread}px -${shadowSpread}px ${shadowSpread * 2}px #000, -${shadowSpread}px ${shadowSpread}px ${shadowSpread * 2}px #000, ${shadowSpread}px ${shadowSpread}px ${shadowSpread * 2}px #000`;
  }
  if (config.textShadow === 'glow') {
    return `0 0 ${4 * shadowSpread}px ${config.glowColor}, 0 0 ${10 * shadowSpread}px ${config.glowColor}`;
  }
  return 'none';
}

function resolveBubbleShadow(config: OverlayConfig): string | undefined {
  if (config.messageShadow === 'soft') {
    return '0 6px 18px rgba(0,0,0,0.18), inset 0 1px 0 rgba(255,255,255,0.06)';
  }
  if (config.messageShadow === 'deep') {
    return '0 12px 32px rgba(0,0,0,0.34), inset 0 1px 0 rgba(255,255,255,0.07)';
  }
  if (config.messageShadow === 'glow') {
    return `0 0 18px ${hexToRgba(config.glowColor, 0.42)}, inset 0 1px 0 rgba(255,255,255,0.08)`;
  }
  if (config.messageShadow === 'whiteGlow') {
    // Multi-layer white aura: outer diffuse glow + tighter bright halo
    return '0 0 22px rgba(255,255,255,0.70), 0 0 8px rgba(255,255,255,0.55), 0 4px 14px rgba(0,0,0,0.08)';
  }
  return undefined;
}

function correctColor(color: string, mode: OverlayConfig['usernameColorCorrection']): string {
  if (mode === 'none' || !color.startsWith('#')) return color;
  const clean = color.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return color;
  const factor = mode === 'boost' ? 1.18 : 0.82;
  const next = [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v * factor))));
  return `#${next.map(v => v.toString(16).padStart(2, '0')).join('')}`;
}
