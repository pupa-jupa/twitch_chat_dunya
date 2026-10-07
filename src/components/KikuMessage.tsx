import { useRef, type CSSProperties, type ReactNode } from 'react';
import messageBaseUrl from '../assets/kiku/kiku-message-base.svg';
import messagePawsUrl from '../assets/kiku/kiku-message-paws.svg';
import type { ChatMessage, OverlayConfig } from '../types/chat';
import type { KikuEditingProps } from '../utils/kikuComposition';
import { KikuEditHandle } from './KikuEditHandle';

type KikuTemplateLines = 1 | 2 | 3;
type KikuRoleMarker = 'viewer' | 'moderator' | 'vip';

interface KikuVectorCrop {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface KikuTemplate {
  viewBox: string;
  artwork: KikuVectorCrop;
  body: { x: number; y: number; width: number; height: number };
  nameplate: { x: number; y: number; width: number; height: number };
  paw: KikuVectorCrop;
  marker: KikuVectorCrop;
}

const KIKU_TEMPLATES: Record<KikuTemplateLines, KikuTemplate> = {
  1: {
    viewBox: '270 323 430 110',
    artwork: { x: 270, y: 323, width: 430, height: 110 },
    body: { x: 310, y: 370, width: 382, height: 39 },
    nameplate: { x: 312, y: 329, width: 78, height: 34 },
    paw: { x: 355, y: 329, width: 48, height: 47 },
    marker: { x: 270, y: 334, width: 45, height: 34 },
  },
  2: {
    viewBox: '270 442 430 128',
    artwork: { x: 270, y: 442, width: 430, height: 128 },
    body: { x: 310, y: 489, width: 382, height: 58 },
    nameplate: { x: 312, y: 447, width: 78, height: 34 },
    paw: { x: 355, y: 450, width: 48, height: 47 },
    marker: { x: 270, y: 454, width: 45, height: 34 },
  },
  3: {
    viewBox: '270 573 430 145',
    artwork: { x: 270, y: 573, width: 430, height: 145 },
    body: { x: 310, y: 620, width: 382, height: 79 },
    nameplate: { x: 312, y: 578, width: 78, height: 36 },
    paw: { x: 355, y: 582.68637, width: 48, height: 47 },
    marker: { x: 270, y: 584, width: 45, height: 34 },
  },
};

const KIKU_ROLE_MARKER_CROPS: Record<KikuRoleMarker, KikuVectorCrop> = {
  viewer: { x: 270, y: 334, width: 45, height: 34 },
  moderator: { x: 270, y: 454, width: 45, height: 34 },
  vip: { x: 270, y: 584, width: 45, height: 34 },
};

const KIKU_NAMEPLATE_ORIGINAL_WIDTH = 78;
const KIKU_NAMEPLATE_SURFACE_INSET = 1;
const KIKU_NAMEPLATE_SURFACE_WIDTH_TRIM = 5;
const KIKU_NAMEPLATE_SURFACE_HEIGHT = 32;

export function buildKikuSvgViewUrl(url: string, crop: KikuVectorCrop): string {
  return `${url}#svgView(viewBox(${crop.x},${crop.y},${crop.width},${crop.height}))`;
}

function estimatedCharacterWidth(character: string): number {
  if (/\s/u.test(character)) return 0.45;
  if (/[ilI1.,!|'`:;]/u.test(character)) return 0.5;
  if (/[mwMW@%&#]/u.test(character)) return 1.35;
  if (/[^\u0000-\u024f]/u.test(character)) return 1.08;
  return 1;
}

function estimateKikuMessageLines(text: string, fontSize = 14.5): number {
  const lineCapacity = 30 * (14.5 / fontSize);
  const explicitLines = text.split(/\r?\n/u);
  return explicitLines.reduce((total, line) => {
    const width = [...line].reduce((sum, character) => sum + estimatedCharacterWidth(character), 0);
    return total + Math.max(1, Math.ceil(width / lineCapacity));
  }, 0);
}

/** Selects the matching fixed-height Illustrator card before it is rendered. */
export function selectKikuMessageTemplate(text: string, fontSize = 14.5): KikuTemplateLines {
  const estimatedLines = estimateKikuMessageLines(text, fontSize);

  return Math.min(3, Math.max(1, estimatedLines)) as KikuTemplateLines;
}

/** Splits oversized messages into complete cards instead of clipping their text. */
export function splitKikuMessageText(text: string, fontSize = 14.5): string[] {
  if (!text) return [''];

  const chunks: string[] = [];
  let chunk = '';

  for (const character of text) {
    const candidate = chunk + character;
    if (chunk && estimateKikuMessageLines(candidate, fontSize) > 3) {
      const whitespaceIndex = Math.max(
        chunk.lastIndexOf(' '),
        chunk.lastIndexOf('\n'),
        chunk.lastIndexOf('\t'),
      );
      if (whitespaceIndex > 0) {
        chunks.push(chunk.slice(0, whitespaceIndex + 1));
        chunk = chunk.slice(whitespaceIndex + 1) + character;
      } else {
        chunks.push(chunk);
        chunk = character;
      }
    } else {
      chunk = candidate;
    }
  }

  if (chunk) chunks.push(chunk);
  return chunks;
}

/** Maps Twitch roles to the three role markers drawn in the Illustrator source. */
export function selectKikuRoleMarker(message: ChatMessage): KikuRoleMarker {
  if (message.isBroadcaster || message.isMod) return 'moderator';
  if (message.isVip) return 'vip';
  return 'viewer';
}

function roleClass(message: ChatMessage): string {
  if (message.isBroadcaster) return 'broadcaster';
  if (message.isMod) return 'moderator';
  if (message.isVip) return 'vip';
  if (message.isSubscriber) return 'subscriber';
  return 'viewer';
}

interface Props extends KikuEditingProps {
  message: ChatMessage & { spamCount?: number };
  config: OverlayConfig;
  style?: CSSProperties;
  event?: ReactNode;
  timestamp?: ReactNode;
  spamBadge?: ReactNode;
  children: ReactNode;
  isEmoteOnly?: boolean;
}

export function KikuMessage({ message, config, style, event, timestamp, spamBadge, children, isEmoteOnly = false, ...editing }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const role = roleClass(message);
  const roleMarker = selectKikuRoleMarker(message);
  const roleMarkerCrop = KIKU_ROLE_MARKER_CROPS[roleMarker];
  const renderedEmoteSize = isEmoteOnly ? Math.min(42, config.emoteSize * config.emoteOnlyScale) : config.emoteSize;
  const lines = event ? 3 : isEmoteOnly && renderedEmoteSize > 34 ? 2 : selectKikuMessageTemplate(message.message, config.fontSize);
  const template = KIKU_TEMPLATES[lines];
  const baseArtworkUrl = buildKikuSvgViewUrl(messageBaseUrl, template.artwork);
  const artworkMaskId = `kiku-card-dynamic-parts-${message.id.replace(/[^a-z0-9_-]/giu, '-')}`;
  const nameplateFillId = `${artworkMaskId}-nameplate-fill`;
  const nameplateGlowFilterId = `${artworkMaskId}-nameplate-surface-glow`;
  const nameplateWidth = config.kikuNameplateWidth;
  const nameplateDecorationShift = nameplateWidth - KIKU_NAMEPLATE_ORIGINAL_WIDTH;
  const nameplateSurfaceX = template.nameplate.x + KIKU_NAMEPLATE_SURFACE_INSET;
  const nameplateSurfaceY = template.nameplate.y + 2;
  const nameplateSurfaceWidth = nameplateWidth - KIKU_NAMEPLATE_SURFACE_WIDTH_TRIM;
  const nameplate = { ...template.nameplate, x: template.nameplate.x + config.kikuNameplateOffsetX, y: template.nameplate.y + config.kikuNameplateOffsetY, width: nameplateWidth };
  const body = { ...template.body, x: template.body.x + config.kikuBodyOffsetX, y: template.body.y + config.kikuBodyOffsetY };
  const marker = { ...template.marker, x: template.marker.x + config.kikuRoleMarkerOffsetX, y: template.marker.y + config.kikuRoleMarkerOffsetY };
  const paw = { ...template.paw, x: template.paw.x + nameplateDecorationShift + config.kikuNameplateOffsetX + config.kikuPawOffsetX, y: template.paw.y + config.kikuNameplateOffsetY + config.kikuPawOffsetY };
  const glow = config.textGlowIntensity;
  const textShadow = glow === 0 ? 'none' : `0 0 ${3 * glow}px currentColor, 0 0 ${7 * glow}px currentColor, 0 1px 2px rgba(137,132,184,.52)`;
  const nameShadow = glow === 0 ? 'none' : `0 0 ${3 * glow}px currentColor, 0 0 ${6 * glow}px currentColor`;
  const shimmerFillId = `${artworkMaskId}-shimmer`;
  const shimmerClipId = `${artworkMaskId}-shimmer-clip`;

  return (
    <div
      className={`kiku-message kiku-message--${role}`}
      data-kiku-lines={lines}
      style={{
        ...style,
        '--kiku-art-opacity': config.kikuDecorationOpacity / 100,
        '--kiku-text-size': `${config.fontSize}px`,
        '--kiku-name-size': `${config.usernameFontSize}px`,
        '--kiku-emote-size': `${renderedEmoteSize}px`,
        '--kiku-nameplate-width': `${nameplateWidth}px`,
        '--kiku-text-color': config.textColor,
        '--kiku-name-color': config.customUsernameColor,
      } as CSSProperties}
    >
      <svg
        ref={svgRef}
        className="kiku-message-vector"
        viewBox={template.viewBox}
        preserveAspectRatio="xMidYMid meet"
        role={editing.kikuEditor?.enabled ? 'group' : 'img'}
        aria-label={`Kiku ${lines}-line message card`}
      >
        <defs>
          {config.enableShimmer && !config.reducedMotion && <>
            <linearGradient id={shimmerFillId}><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".3" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
            <clipPath id={shimmerClipId}><rect {...template.artwork} rx="20" /></clipPath>
          </>}
          <mask
            id={artworkMaskId}
            x="0"
            y="0"
            width="1920"
            height="1080"
            maskUnits="userSpaceOnUse"
          >
            <rect x="0" y="0" width="1920" height="1080" fill="white" />
            <rect {...template.marker} fill="black" />
          </mask>
          <linearGradient id={nameplateFillId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffd7d8" />
            <stop offset="0.48" stopColor="#f3bdc4" />
            <stop offset="1" stopColor="#ffd0d1" />
          </linearGradient>
          <filter
            id={nameplateGlowFilterId}
            x="-20%"
            y="-80%"
            width="140%"
            height="260%"
          >
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>
        <image
          className="kiku-message-vector-artwork"
          href={baseArtworkUrl}
          x={template.artwork.x}
          y={template.artwork.y}
          width={template.artwork.width}
          height={template.artwork.height}
          mask={`url(#${artworkMaskId})`}
          data-kiku-original-nameplate-artwork="hidden-in-source"
          aria-hidden="true"
        />

        <g
          className="kiku-nameplate-artwork"
          transform={`translate(${config.kikuNameplateOffsetX} ${config.kikuNameplateOffsetY})`}
          data-kiku-nameplate-width={nameplateWidth}
          data-kiku-nameplate-rendering="single-surface"
          aria-hidden="true"
        >
          <rect
            x={nameplateSurfaceX}
            y={nameplateSurfaceY}
            width={nameplateSurfaceWidth}
            height={KIKU_NAMEPLATE_SURFACE_HEIGHT}
            rx="6"
            fill="#fff5f6"
            opacity=".72"
            filter={`url(#${nameplateGlowFilterId})`}
          />
          <rect
            className="kiku-nameplate-surface"
            x={nameplateSurfaceX}
            y={nameplateSurfaceY}
            width={nameplateSurfaceWidth}
            height={KIKU_NAMEPLATE_SURFACE_HEIGHT}
            rx="6"
            fill={`url(#${nameplateFillId})`}
          />
          <rect
            x={nameplateSurfaceX + 4}
            y={nameplateSurfaceY + 4}
            width={nameplateSurfaceWidth - 8}
            height={KIKU_NAMEPLATE_SURFACE_HEIGHT - 8}
            rx="4"
            fill="none"
            stroke="#ffffff"
            strokeWidth=".75"
          />
        </g>

        <svg
          className="kiku-nameplate-paw"
          data-kiku-nameplate-decoration-shift={nameplateDecorationShift}
          data-kiku-nameplate-extra-outlines="removed"
          x={paw.x}
          y={paw.y}
          width={template.paw.width}
          height={template.paw.height}
          viewBox={`${template.paw.x} ${template.paw.y} ${template.paw.width} ${template.paw.height}`}
          preserveAspectRatio="none"
          overflow="visible"
          aria-hidden="true"
          style={{ opacity: config.kikuDecorationOpacity / 100 }}
        >
          <image href={messagePawsUrl} width="1920" height="1080" />
        </svg>

        <svg
          className="kiku-role-marker"
          data-kiku-role-marker={roleMarker}
          x={marker.x}
          y={marker.y}
          width={template.marker.width}
          height={template.marker.height}
          viewBox={`${roleMarkerCrop.x} ${roleMarkerCrop.y} ${roleMarkerCrop.width} ${roleMarkerCrop.height}`}
          preserveAspectRatio="none"
          overflow="hidden"
          aria-hidden="true"
        >
          <image href={messageBaseUrl} width="1920" height="1080" />
        </svg>

        {config.enableShimmer && !config.reducedMotion && <g data-kiku-shimmer="true" clipPath={`url(#${shimmerClipId})`} aria-hidden="true">
          <rect className="kiku-shimmer-band" x={template.artwork.x} y={template.artwork.y} width="100" height={template.artwork.height} fill={`url(#${shimmerFillId})`} />
        </g>}

        <foreignObject {...nameplate}>
          <div className="kiku-nameplate">
            <span className="kiku-nameplate-text" style={{ textShadow: config.nicknameGradient ? 'none' : nameShadow, ...(config.nicknameGradient ? { background: `linear-gradient(135deg, ${config.customUsernameColor}, ${config.usernameGradientEnd})`, WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' } : {}) }}>{message.displayName}</span>
          </div>
        </foreignObject>

        <foreignObject {...body}>
          <div className="kiku-message-body" data-kiku-max-lines={lines} style={{ textShadow, textAlign: config.textAlign, alignItems: config.textAlign === 'left' ? 'flex-start' : config.textAlign === 'right' ? 'flex-end' : 'center' }}>
            {event && <span className="kiku-event-label">{event}</span>}
            <span className="kiku-message-copy" style={{ opacity: config.messageTextOpacity / 100, ...(config.messageTextStrokeWidth > 0 ? { WebkitTextStroke: `${config.messageTextStrokeWidth}px ${config.messageTextStrokeColor}`, paintOrder: 'stroke fill' } : {}) }}>{children}{spamBadge}{timestamp}</span>
          </div>
        </foreignObject>
        <KikuEditHandle {...editing} config={config} target="body" coordinateRef={svgRef} bounds={body} />
        <KikuEditHandle {...editing} config={config} target="nameplate" coordinateRef={svgRef} bounds={nameplate} />
        <KikuEditHandle {...editing} config={config} target="roleMarker" coordinateRef={svgRef} bounds={marker} />
        <KikuEditHandle {...editing} config={config} target="paw" coordinateRef={svgRef} bounds={paw} />
      </svg>
    </div>
  );
}
