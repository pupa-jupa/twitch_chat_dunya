import type { CSSProperties } from 'react';
import type { OverlayConfig } from '../types/chat';

import frameBotanicalVineUrl from '../assets/chat-skins/frame-botanical-vine.webp';
import frameNeutralArchUrl from '../assets/chat-skins/frame-neutral-arch.webp';
import framePearlDotsUrl from '../assets/chat-skins/frame-pearl-dots.webp';
import frameVibeRibbonUrl from '../assets/chat-skins/frame-vibe-ribbon.webp';
import messageBotanicalSprigUrl from '../assets/chat-skins/message-botanical-sprig.webp';
import messageCozyMugUrl from '../assets/chat-skins/message-cozy-mug.webp';
import messageNeutralTapeUrl from '../assets/chat-skins/message-neutral-tape.webp';
import messagePaperFlowerUrl from '../assets/chat-skins/message-paper-flower.webp';
import messageVibeWaveUrl from '../assets/chat-skins/message-vibe-wave.webp';
import auroraLoftBubbleUrl from '../assets/chat-skins/generated/aurora-loft/bubble-skin.webp';
import auroraLoftFrameUrl from '../assets/chat-skins/generated/aurora-loft/corner-cluster.webp';
import auroraLoftMessageUrl from '../assets/chat-skins/generated/aurora-loft/message-ornament.webp';
import moonlitLinenBubbleUrl from '../assets/chat-skins/generated/moonlit-linen/bubble-skin.webp';
import moonlitLinenFrameUrl from '../assets/chat-skins/generated/moonlit-linen/corner-cluster.webp';
import moonlitLinenMessageUrl from '../assets/chat-skins/generated/moonlit-linen/message-ornament.webp';
import porcelainTeaBubbleUrl from '../assets/chat-skins/generated/porcelain-tea/bubble-skin.webp';
import porcelainTeaFrameUrl from '../assets/chat-skins/generated/porcelain-tea/corner-cluster.webp';
import porcelainTeaMessageUrl from '../assets/chat-skins/generated/porcelain-tea/message-ornament.webp';
import sageGlassBubbleUrl from '../assets/chat-skins/generated/sage-glass/bubble-skin.webp';
import sageGlassFrameUrl from '../assets/chat-skins/generated/sage-glass/corner-cluster.webp';
import sageGlassMessageUrl from '../assets/chat-skins/generated/sage-glass/message-ornament.webp';
import velvetPearlBubbleUrl from '../assets/chat-skins/generated/velvet-pearl/bubble-skin.webp';
import velvetPearlFrameUrl from '../assets/chat-skins/generated/velvet-pearl/corner-cluster.webp';
import velvetPearlMessageUrl from '../assets/chat-skins/generated/velvet-pearl/message-ornament.webp';
import sterileBroadcastBubbleUrl from '../assets/chat-skins/generated/sterile-broadcast/bubble-skin.webp';
import sterileBroadcastFrameUrl from '../assets/chat-skins/generated/sterile-broadcast/corner-cluster.webp';
import sterileBroadcastMessageUrl from '../assets/chat-skins/generated/sterile-broadcast/message-ornament.webp';

type VisualAssetPack = OverlayConfig['visualAssetPack'];
type MessageDecorationPreset = OverlayConfig['messageDecorationPreset'];
type BubbleSkinPreset = OverlayConfig['bubbleSkinPreset'];
type ChatFrameDecorationPreset = OverlayConfig['chatFrameDecorationPreset'];

export const MESSAGE_DECORATION_OPTIONS: Array<{ value: MessageDecorationPreset; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'cozyMug', label: 'Cozy mug' },
  { value: 'neutralTape', label: 'Neutral tape' },
  { value: 'vibeWave', label: 'Vibe wave' },
  { value: 'botanicalSprig', label: 'Botanical sprig' },
  { value: 'paperFlower', label: 'Paper flower' },
  { value: 'bunnyEars', label: '🐰 Bunny ears (Kawaii SMS)' },
  { value: 'custom', label: 'Custom' },
];

export const BUBBLE_SKIN_OPTIONS: Array<{ value: BubbleSkinPreset; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'cozyMug', label: 'Cozy mug frame' },
  { value: 'neutralLinen', label: 'Neutral linen frame' },
  { value: 'vibeWave', label: 'Vibe wave frame' },
  { value: 'botanicalLeaf', label: 'Botanical leaf frame' },
  { value: 'custom', label: 'Custom' },
];

export const CHAT_FRAME_DECORATION_OPTIONS: Array<{ value: ChatFrameDecorationPreset; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'botanicalVine', label: 'Botanical vine' },
  { value: 'neutralArch', label: 'Neutral arch' },
  { value: 'pearlDots', label: 'Pearl dots' },
  { value: 'vibeRibbon', label: 'Vibe ribbon' },
  { value: 'custom', label: 'Custom' },
];

export const VISUAL_ASSET_PACK_OPTIONS: Array<{ value: VisualAssetPack; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'cozy', label: 'Cozy' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'vibe', label: 'Vibe' },
  { value: 'botanical', label: 'Botanical' },
  { value: 'porcelainTea', label: 'Porcelain' },
  { value: 'moonlitLinen', label: 'Moonlit' },
  { value: 'sageGlass', label: 'Sage' },
  { value: 'velvetPearl', label: 'Velvet' },
  { value: 'auroraLoft', label: 'Aurora' },
  { value: 'sterileBroadcast', label: 'Sterile' },
];

const MESSAGE_DECORATION_URLS: Record<Exclude<MessageDecorationPreset, 'none' | 'custom' | 'bunnyEars'>, string> = {
  cozyMug: messageCozyMugUrl,
  neutralTape: messageNeutralTapeUrl,
  vibeWave: messageVibeWaveUrl,
  botanicalSprig: messageBotanicalSprigUrl,
  paperFlower: messagePaperFlowerUrl,
};

const CHAT_FRAME_DECORATION_URLS: Record<Exclude<ChatFrameDecorationPreset, 'none' | 'custom'>, string> = {
  botanicalVine: frameBotanicalVineUrl,
  neutralArch: frameNeutralArchUrl,
  pearlDots: framePearlDotsUrl,
  vibeRibbon: frameVibeRibbonUrl,
};

export const VISUAL_ASSET_PACKS: Record<Exclude<VisualAssetPack, 'none'>, Partial<OverlayConfig>> = {
  cozy: {
    visualAssetPack: 'cozy',
    messageDecorationPreset: 'cozyMug',
    bubbleSkinPreset: 'cozyMug',
    chatFrameDecorationPreset: 'pearlDots',
    messageDecorationPosition: 'left',
    messageDecorationSize: 58,
    bubbleSkinOpacity: 86,
    bubbleSkinOutset: 7,
    chatFrameDecorationPosition: 'top-right',
    chatFrameDecorationSize: 128,
    chatFrameDecorationOpacity: 60,
  },
  neutral: {
    visualAssetPack: 'neutral',
    messageDecorationPreset: 'neutralTape',
    bubbleSkinPreset: 'neutralLinen',
    chatFrameDecorationPreset: 'neutralArch',
    messageDecorationPosition: 'top-left',
    messageDecorationSize: 70,
    bubbleSkinOpacity: 74,
    bubbleSkinOutset: 6,
    chatFrameDecorationPosition: 'top-right',
    chatFrameDecorationSize: 150,
    chatFrameDecorationOpacity: 58,
  },
  vibe: {
    visualAssetPack: 'vibe',
    messageDecorationPreset: 'vibeWave',
    bubbleSkinPreset: 'vibeWave',
    chatFrameDecorationPreset: 'vibeRibbon',
    messageDecorationPosition: 'right',
    messageDecorationSize: 56,
    bubbleSkinOpacity: 82,
    bubbleSkinOutset: 7,
    chatFrameDecorationPosition: 'bottom-right',
    chatFrameDecorationSize: 156,
    chatFrameDecorationOpacity: 68,
  },
  botanical: {
    visualAssetPack: 'botanical',
    messageDecorationPreset: 'botanicalSprig',
    bubbleSkinPreset: 'botanicalLeaf',
    chatFrameDecorationPreset: 'botanicalVine',
    messageDecorationPosition: 'left',
    messageDecorationSize: 64,
    bubbleSkinOpacity: 82,
    bubbleSkinOutset: 7,
    chatFrameDecorationPosition: 'top-left',
    chatFrameDecorationSize: 170,
    chatFrameDecorationOpacity: 66,
  },
  porcelainTea: {
    visualAssetPack: 'porcelainTea',
    messageDecorationPreset: 'custom',
    messageDecorationCustomUrl: porcelainTeaMessageUrl,
    bubbleSkinPreset: 'custom',
    bubbleSkinCustomUrl: porcelainTeaBubbleUrl,
    chatFrameDecorationPreset: 'custom',
    chatFrameDecorationCustomUrl: porcelainTeaFrameUrl,
    messageDecorationPosition: 'top-left',
    messageDecorationSize: 48,
    messageDecorationOpacity: 70,
    bubbleSkinOpacity: 68,
    bubbleSkinOutset: 16,
    chatFrameDecorationPosition: 'bottom-right',
    chatFrameDecorationSize: 176,
    chatFrameDecorationOpacity: 84,
  },
  moonlitLinen: {
    visualAssetPack: 'moonlitLinen',
    messageDecorationPreset: 'custom',
    messageDecorationCustomUrl: moonlitLinenMessageUrl,
    bubbleSkinPreset: 'custom',
    bubbleSkinCustomUrl: moonlitLinenBubbleUrl,
    chatFrameDecorationPreset: 'custom',
    chatFrameDecorationCustomUrl: moonlitLinenFrameUrl,
    messageDecorationPosition: 'top-right',
    messageDecorationSize: 48,
    messageDecorationOpacity: 68,
    bubbleSkinOpacity: 66,
    bubbleSkinOutset: 16,
    chatFrameDecorationPosition: 'top-right',
    chatFrameDecorationSize: 178,
    chatFrameDecorationOpacity: 82,
  },
  sageGlass: {
    visualAssetPack: 'sageGlass',
    messageDecorationPreset: 'custom',
    messageDecorationCustomUrl: sageGlassMessageUrl,
    bubbleSkinPreset: 'custom',
    bubbleSkinCustomUrl: sageGlassBubbleUrl,
    chatFrameDecorationPreset: 'custom',
    chatFrameDecorationCustomUrl: sageGlassFrameUrl,
    messageDecorationPosition: 'left',
    messageDecorationSize: 46,
    messageDecorationOpacity: 68,
    bubbleSkinOpacity: 66,
    bubbleSkinOutset: 16,
    chatFrameDecorationPosition: 'bottom-right',
    chatFrameDecorationSize: 180,
    chatFrameDecorationOpacity: 82,
  },
  velvetPearl: {
    visualAssetPack: 'velvetPearl',
    messageDecorationPreset: 'custom',
    messageDecorationCustomUrl: velvetPearlMessageUrl,
    bubbleSkinPreset: 'custom',
    bubbleSkinCustomUrl: velvetPearlBubbleUrl,
    chatFrameDecorationPreset: 'custom',
    chatFrameDecorationCustomUrl: velvetPearlFrameUrl,
    messageDecorationPosition: 'top-left',
    messageDecorationSize: 50,
    messageDecorationOpacity: 70,
    bubbleSkinOpacity: 68,
    bubbleSkinOutset: 16,
    chatFrameDecorationPosition: 'top-left',
    chatFrameDecorationSize: 184,
    chatFrameDecorationOpacity: 84,
  },
  auroraLoft: {
    visualAssetPack: 'auroraLoft',
    messageDecorationPreset: 'custom',
    messageDecorationCustomUrl: auroraLoftMessageUrl,
    bubbleSkinPreset: 'custom',
    bubbleSkinCustomUrl: auroraLoftBubbleUrl,
    chatFrameDecorationPreset: 'custom',
    chatFrameDecorationCustomUrl: auroraLoftFrameUrl,
    messageDecorationPosition: 'top-right',
    messageDecorationSize: 48,
    messageDecorationOpacity: 68,
    bubbleSkinOpacity: 66,
    bubbleSkinOutset: 16,
    chatFrameDecorationPosition: 'bottom-right',
    chatFrameDecorationSize: 178,
    chatFrameDecorationOpacity: 80,
  },
  sterileBroadcast: {
    visualAssetPack: 'sterileBroadcast',
    messageDecorationPreset: 'custom',
    messageDecorationCustomUrl: sterileBroadcastMessageUrl,
    bubbleSkinPreset: 'custom',
    bubbleSkinCustomUrl: sterileBroadcastBubbleUrl,
    chatFrameDecorationPreset: 'custom',
    chatFrameDecorationCustomUrl: sterileBroadcastFrameUrl,
    messageDecorationPosition: 'left',
    messageDecorationSize: 32,
    messageDecorationOpacity: 52,
    bubbleSkinOpacity: 44,
    bubbleSkinOutset: 4,
    chatFrameDecorationPosition: 'bottom-right',
    chatFrameDecorationSize: 104,
    chatFrameDecorationOpacity: 34,
  },
};

export function applyVisualAssetPack(config: OverlayConfig, pack: VisualAssetPack): OverlayConfig {
  if (pack === 'none') {
    return {
      ...config,
      visualAssetPack: 'none',
      messageDecorationPreset: 'none',
      bubbleSkinPreset: 'none',
      chatFrameDecorationPreset: 'none',
      messageDecorationOffsetX: 0,
      messageDecorationOffsetY: 0,
      bubbleSkinOffsetX: 0,
      bubbleSkinOffsetY: 0,
      chatFrameDecorationOffsetX: 0,
      chatFrameDecorationOffsetY: 0,
    };
  }
  return {
    ...config,
    ...VISUAL_ASSET_PACKS[pack],
    visualAssetPack: pack,
    messageDecorationOffsetX: 0,
    messageDecorationOffsetY: 0,
    bubbleSkinOffsetX: 0,
    bubbleSkinOffsetY: 0,
    chatFrameDecorationOffsetX: 0,
    chatFrameDecorationOffsetY: 0,
  };
}

export function getMessageDecorationUrl(config: OverlayConfig): string | null {
  if (config.messageDecorationPreset === 'none') return null;
  // bunnyEars is rendered as an inline SVG component, not an <img> tag
  if (config.messageDecorationPreset === 'bunnyEars') return null;
  if (config.messageDecorationPreset === 'custom') return normalizeCustomAssetUrl(config.messageDecorationCustomUrl);
  return MESSAGE_DECORATION_URLS[config.messageDecorationPreset as keyof typeof MESSAGE_DECORATION_URLS] ?? null;
}

export function getBubbleSkinUrl(config: OverlayConfig): string | null {
  if (config.bubbleSkinPreset === 'none') return null;
  if (config.bubbleSkinPreset === 'custom') return normalizeCustomAssetUrl(config.bubbleSkinCustomUrl);
  return null;
}

export function getChatFrameDecorationUrl(config: OverlayConfig): string | null {
  if (config.chatFrameDecorationPreset === 'none') return null;
  if (config.chatFrameDecorationPreset === 'custom') return normalizeCustomAssetUrl(config.chatFrameDecorationCustomUrl);
  return CHAT_FRAME_DECORATION_URLS[config.chatFrameDecorationPreset] ?? null;
}

type DecorationPosition = OverlayConfig['messageDecorationPosition'];

function mirrorDecorationPosition(pos: DecorationPosition): DecorationPosition {
  switch (pos) {
    case 'left':         return 'right';
    case 'right':        return 'left';
    case 'top-left':     return 'top-right';
    case 'top-right':    return 'top-left';
    case 'bottom-left':  return 'bottom-right';
    case 'bottom-right': return 'bottom-left';
  }
}

export function getMessageDecorationStyle(config: OverlayConfig, mirrorH = false): CSSProperties {
  const size = Math.max(20, config.messageDecorationSize);
  const sideOffset = Math.round(size * 0.78);
  const cornerOffset = Math.round(size * 0.28);
  const ox = config.messageDecorationOffsetX ?? 0;
  const oy = config.messageDecorationOffsetY ?? 0;
  // For mirrored (right-aligned) bubbles, negate ox so the decoration is symmetric.
  // oy is never negated — vertical is always visual-up/down regardless of side.
  const effectiveOx = mirrorH ? -ox : ox;
  // Only emit translate() when at least one axis is non-zero
  const dragTranslate = (ox !== 0 || oy !== 0) ? ` translate(${effectiveOx}px, ${oy}px)` : '';

  const base: CSSProperties = {
    position: 'absolute',
    width: size,
    height: size,
    objectFit: 'contain',
    pointerEvents: 'none',
    userSelect: 'none',
    opacity: config.messageDecorationOpacity / 100,
    // 7 > .sms-badge z-index (6), so decoration always renders on top
    zIndex: 7,
  };

  const pos = mirrorH
    ? mirrorDecorationPosition(config.messageDecorationPosition)
    : config.messageDecorationPosition;

  switch (pos) {
    case 'right':
      return { ...base, right: -sideOffset, top: '50%', transform: `translateY(-50%)${dragTranslate}` };
    case 'top-left':
      return { ...base, left: -cornerOffset, top: -cornerOffset, transform: dragTranslate || undefined };
    case 'top-right':
      return { ...base, right: -cornerOffset, top: -cornerOffset, transform: dragTranslate || undefined };
    case 'bottom-left':
      return { ...base, left: -cornerOffset, bottom: -cornerOffset, transform: dragTranslate || undefined };
    case 'bottom-right':
      return { ...base, right: -cornerOffset, bottom: -cornerOffset, transform: dragTranslate || undefined };
    case 'left':
    default:
      return { ...base, left: -sideOffset, top: '50%', transform: `translateY(-50%)${dragTranslate}` };
  }
}

function mergeTransforms(...parts: Array<string | undefined>): string | undefined {
  const transform = parts.filter(Boolean).join(' ').trim();
  return transform || undefined;
}

function dragTranslate(x: number, y: number, mirrorH = false): string | undefined {
  if (x === 0 && y === 0) return undefined;
  const effectiveX = mirrorH ? -x : x;
  return `translate(${effectiveX}px, ${y}px)`;
}

export function formatCustomBubbleBackground(value: string): string | undefined {
  const url = normalizeCustomAssetUrl(value);
  return url ? `url("${url}")` : undefined;
}

export function getBubbleSkinStyle(config: OverlayConfig, mirrorH = false, customBackground?: string): CSSProperties {
  const outset = Math.max(0, config.bubbleSkinOutset);
  const ox = config.bubbleSkinOffsetX ?? 0;
  const oy = config.bubbleSkinOffsetY ?? 0;
  const base: CSSProperties = {
    position: 'absolute',
    inset: -outset,
    width: `calc(100% + ${outset * 2}px)`,
    height: `calc(100% + ${outset * 2}px)`,
    pointerEvents: 'none',
    userSelect: 'none',
    opacity: config.bubbleSkinOpacity / 100,
    zIndex: 0,
    borderRadius: 'inherit',
    transform: dragTranslate(ox, oy, mirrorH),
  };

  if (config.bubbleSkinPreset === 'custom') {
    return {
      ...base,
      backgroundImage: customBackground ?? formatCustomBubbleBackground(config.bubbleSkinCustomUrl),
      backgroundRepeat: 'no-repeat',
      backgroundPosition: 'center',
      backgroundSize: '100% 100%',
    };
  }

  if (config.bubbleSkinPreset === 'cozyMug') {
    return {
      ...base,
      border: '1px solid rgba(249, 222, 190, 0.92)',
      boxShadow: '0 0 0 2px rgba(117, 76, 52, 0.32), inset 0 0 0 1px rgba(255, 245, 226, 0.72), 0 4px 14px rgba(44, 26, 18, 0.22)',
      background: 'linear-gradient(90deg, rgba(255, 239, 216, 0.06), rgba(200, 133, 96, 0.05))',
    };
  }

  if (config.bubbleSkinPreset === 'neutralLinen') {
    return {
      ...base,
      border: '1px solid rgba(232, 224, 210, 0.84)',
      boxShadow: '0 0 0 2px rgba(143, 131, 112, 0.24), inset 0 0 0 1px rgba(255, 255, 245, 0.48)',
      backgroundImage: 'linear-gradient(90deg, rgba(255,255,255,0.045), rgba(198,185,165,0.04)), repeating-linear-gradient(90deg, rgba(255,255,255,0.07) 0 1px, transparent 1px 6px)',
    };
  }

  if (config.bubbleSkinPreset === 'vibeWave') {
    return {
      ...base,
      border: '1px solid rgba(248, 222, 205, 0.82)',
      boxShadow: '0 0 0 2px rgba(199, 142, 159, 0.28), inset 0 -2px 0 rgba(185, 160, 221, 0.42), 0 0 12px rgba(211, 160, 185, 0.18)',
      background: 'linear-gradient(105deg, rgba(255, 226, 205, 0.05), rgba(177, 160, 222, 0.06), rgba(138, 175, 201, 0.04))',
    };
  }

  if (config.bubbleSkinPreset === 'botanicalLeaf') {
    return {
      ...base,
      border: '1px solid rgba(212, 222, 180, 0.82)',
      boxShadow: '0 0 0 2px rgba(118, 139, 87, 0.25), inset 0 0 0 1px rgba(245, 242, 213, 0.48), 0 5px 16px rgba(28, 50, 26, 0.18)',
      background: 'linear-gradient(90deg, rgba(236, 242, 209, 0.05), rgba(140, 162, 107, 0.05))',
    };
  }

  return base;
}

export function getChatFrameDecorationStyle(config: OverlayConfig): CSSProperties {
  const size = Math.max(40, config.chatFrameDecorationSize);
  const offset = dragTranslate(config.chatFrameDecorationOffsetX ?? 0, config.chatFrameDecorationOffsetY ?? 0);
  const base: CSSProperties = {
    position: 'absolute',
    width: size,
    height: size,
    objectFit: 'contain',
    pointerEvents: 'none',
    userSelect: 'none',
    opacity: config.chatFrameDecorationOpacity / 100,
    zIndex: 0,
  };

  switch (config.chatFrameDecorationPosition) {
    case 'top-right':
      return { ...base, top: 0, right: 0, transform: offset };
    case 'bottom-left':
      return { ...base, bottom: 0, left: 0, transform: offset };
    case 'bottom-right':
      return { ...base, bottom: 0, right: 0, transform: offset };
    case 'center-left':
      return { ...base, left: 0, top: '50%', transform: mergeTransforms('translateY(-50%)', offset) };
    case 'center-right':
      return { ...base, right: 0, top: '50%', transform: mergeTransforms('translateY(-50%)', offset) };
    case 'top-left':
    default:
      return { ...base, top: 0, left: 0, transform: offset };
  }
}

function normalizeCustomAssetUrl(value: string): string | null {
  const url = value.trim();
  return url.length > 0 ? url : null;
}
