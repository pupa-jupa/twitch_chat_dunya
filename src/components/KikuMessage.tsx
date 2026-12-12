import { isValidElement, useCallback, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import messageBaseUrl from '../assets/kiku/kiku-message-base.svg';
import messagePawsUrl from '../assets/kiku/kiku-message-paws.svg';
import messageFlowersUrl from '../assets/kiku/kiku-message-flowers.svg';
import type { ChatMessage, OverlayConfig } from '../types/chat';
import type { KikuEditingProps } from '../utils/kikuComposition';
import { KikuEditHandle } from './KikuEditHandle';
import { getKikuLayerOrder, type KikuLayerId } from '../utils/kikuLayers';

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
  flower: KikuVectorCrop;
}

const KIKU_TEMPLATES: Record<KikuTemplateLines, KikuTemplate> = {
  1: {
    viewBox: '270 323 430 110',
    artwork: { x: 270, y: 323, width: 430, height: 110 },
    body: { x: 310, y: 370, width: 382, height: 39 },
    nameplate: { x: 312, y: 329, width: 78, height: 34 },
    paw: { x: 355, y: 329, width: 48, height: 47 },
    marker: { x: 270, y: 334, width: 45, height: 34 },
    flower: { x: 610, y: 395, width: 90, height: 38 },
  },
  2: {
    viewBox: '270 442 430 128',
    artwork: { x: 270, y: 442, width: 430, height: 128 },
    body: { x: 310, y: 489, width: 382, height: 58 },
    nameplate: { x: 312, y: 447, width: 78, height: 34 },
    paw: { x: 355, y: 450, width: 48, height: 47 },
    marker: { x: 270, y: 454, width: 45, height: 34 },
    flower: { x: 610, y: 532, width: 90, height: 38 },
  },
  3: {
    viewBox: '270 573 430 145',
    artwork: { x: 270, y: 573, width: 430, height: 145 },
    body: { x: 310, y: 620, width: 382, height: 79 },
    nameplate: { x: 312, y: 578, width: 78, height: 36 },
    paw: { x: 355, y: 582.68637, width: 48, height: 47 },
    marker: { x: 270, y: 584, width: 45, height: 34 },
    flower: { x: 610, y: 681, width: 90, height: 37 },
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

const artworkUrls = new Map<KikuTemplateLines, { base: string; flowers: string }>();

function getArtworkUrls(lines: KikuTemplateLines) {
  const cached = artworkUrls.get(lines);
  if (cached) return cached;
  const crop = KIKU_TEMPLATES[lines].artwork;
  const urls = { base: buildKikuSvgViewUrl(messageBaseUrl, crop), flowers: buildKikuSvgViewUrl(messageFlowersUrl, crop) };
  artworkUrls.set(lines, urls);
  return urls;
}

function estimatedCharacterWidth(character: string): number {
  if (/\s/u.test(character)) return 0.45;
  if (/[ilI1.,!|'`:;]/u.test(character)) return 0.5;
  if (/[mwMW@%&#]/u.test(character)) return 1.35;
  if (/[^\u0000-\u024f]/u.test(character)) return 1.08;
  return 1;
}

function estimateKikuMessageLines(text: string, fontSize = 14.5, widthRatio = 1): number {
  const lineCapacity = 30 * (14.5 / fontSize) * widthRatio;
  const explicitLines = text.split(/\r?\n/u);
  return explicitLines.reduce((total, line) => {
    let width = 0;
    for (const character of line) width += estimatedCharacterWidth(character);
    return total + Math.max(1, Math.ceil(width / lineCapacity));
  }, 0);
}

function selectTemplateForLines(estimatedLines: number): KikuTemplateLines {
  return Math.min(3, Math.max(1, estimatedLines)) as KikuTemplateLines;
}

export function selectKikuMessageTemplate(text: string, fontSize = 14.5): KikuTemplateLines {
  return selectTemplateForLines(estimateKikuMessageLines(text, fontSize));
}

const MAX_KIKU_CARDS_PER_MESSAGE = 32;

export function splitKikuMessageText(text: string, fontSize = 14.5, emotes: ChatMessage['emotes'] = []): string[] {
  const chars = [...text];
  const ends = new Map<number, number>();
  for (const emote of emotes) {
    for (const { start, end } of emote.positions) {
      if (start >= 0 && end >= start && end < chars.length) ends.set(start, end + 1);
    }
  }
  const capacity = 30 * (14.5 / fontSize);
  const lines = (width: number) => Math.max(1, Math.ceil(width / capacity));
  const chunks: string[] = [];
  let start = 0, cursor = 0, lastBreak = 0;
  let complete = 0, width = 0, beforeCR = 0;
  while (cursor < chars.length && chunks.length < MAX_KIKU_CARDS_PER_MESSAGE - 1) {
    let next = ends.get(cursor) ?? cursor + 1;
    if (chars[cursor] === '@' && !ends.has(cursor)) {
      while (next < chars.length && next <= cursor + 26 && /\w/.test(chars[next]) && !ends.has(next)) next++;
    }
    for (let i = cursor; i < next; i++) {
      const ch = chars[i];
      if (ch === '\n') {
        complete += lines(i > start && chars[i - 1] === '\r' ? beforeCR : width);
        width = 0;
      } else {
        if (ch === '\r') beforeCR = width;
        width += estimatedCharacterWidth(ch);
      }
    }
    if (cursor > start && complete + lines(width) > 3) {
      const cut = lastBreak > start + 1 ? lastBreak : cursor;
      chunks.push(chars.slice(start, cut).join(''));
      start = cursor = cut;
      complete = width = beforeCR = 0;
    } else {
      if (/[^\S\r]/u.test(chars[next - 1])) lastBreak = next;
      cursor = next;
    }
  }
  chunks.push(chars.slice(start).join(''));
  return chunks;
}

interface KikuBodyContent {
  hasEvent?: boolean;
  eventText?: string;
  hasTimestamp?: boolean;
  hasRepeatBadge?: boolean;
  isEmoteOnly?: boolean;
  hasEmotes?: boolean;
}

function kikuHeadingHeight(config: OverlayConfig, content: KikuBodyContent): number {
  if (!content.hasEvent) return 0;
  const textWidthRatio = Math.max(.1, (326 - 2 * (config.eventLabelPaddingX + config.eventLabelBorderWidth)) / 326);
  const lines = estimateKikuMessageLines(content.eventText ?? '', config.eventLabelFontSize, textWidthRatio);
  return lines * config.eventLabelFontSize * 1.2 + 2 * (config.eventLabelPaddingY + config.eventLabelBorderWidth);
}

function kikuFooterHeight(config: OverlayConfig, content: KikuBodyContent): number {
  return Math.max(content.hasTimestamp ? config.timestampFontSize * 1.2 : 0, content.hasRepeatBadge ? config.repeatBadgeFontSize * 1.2 + 2 : 0);
}

function kikuContentLineHeight(config: OverlayConfig, content: KikuBodyContent): number {
  const emoteSize = content.isEmoteOnly ? Math.min(42, config.emoteSize * config.emoteOnlyScale) : config.emoteSize;
  return Math.max(config.fontSize * 1.2 + config.messageTextStrokeWidth * 2, content.hasEmotes ? emoteSize * 1.2 : 0);
}

function textFromNode(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textFromNode).join('');
  return isValidElement<{ children?: ReactNode }>(node) ? textFromNode(node.props.children) : '';
}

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
  documentVisible?: boolean;
  message: ChatMessage & { spamCount?: number };
  config: OverlayConfig;
  style?: CSSProperties;
  event?: ReactNode;
  timestamp?: ReactNode;
  spamBadge?: ReactNode;
  children: ReactNode;
  isEmoteOnly?: boolean;
  onLayoutChange?: () => void;
}

export function KikuMessage({ message, config, documentVisible = true, style, event, timestamp, spamBadge, children, isEmoteOnly = false, onLayoutChange, ...editing }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const role = roleClass(message);
  const roleMarker = selectKikuRoleMarker(message);
  const roleMarkerCrop = KIKU_ROLE_MARKER_CROPS[roleMarker];
  const renderedEmoteSize = isEmoteOnly ? Math.min(42, config.emoteSize * config.emoteOnlyScale) : config.emoteSize;
  const estimatedLines = estimateKikuMessageLines(message.message, config.fontSize);
  const lines = event ? 3 : isEmoteOnly && renderedEmoteSize > 34 ? 2 : selectTemplateForLines(estimatedLines);
  const template = KIKU_TEMPLATES[lines];
  const content: KikuBodyContent = {
    hasEvent: Boolean(event), eventText: textFromNode(event), hasTimestamp: Boolean(timestamp), hasRepeatBadge: Boolean(spamBadge),
    isEmoteOnly, hasEmotes: config.showEmotes && message.emotes.length > 0,
  };
  const footerHeight = kikuFooterHeight(config, content);
  const estimate = 5 + estimatedLines * kikuContentLineHeight(config, content)
    + kikuHeadingHeight(config, content) + footerHeight + (event ? 2 : 0) + (footerHeight > 0 ? 2 : 0);
  const [naturalBodyHeight, setNaturalBodyHeight] = useState<number | null>(null);
  const measure = useCallback((element: HTMLDivElement) => {
    if (document.visibilityState === 'hidden') return;
    const measured = Math.max(element.offsetHeight, element.scrollHeight);
    if (measured > 0 && Number.isFinite(measured)) setNaturalBodyHeight(measured);
  }, []);
  useLayoutEffect(() => {
    const element = contentRef.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    let active = true;
    const observer = new ResizeObserver(() => { if (active) measure(element); });
    observer.observe(element);
    return () => { active = false; observer.disconnect(); };
  }, [measure]);
  const timestampText = textFromNode(timestamp);
  const repeatText = textFromNode(spamBadge);
  useLayoutEffect(() => {
    if (documentVisible && contentRef.current) measure(contentRef.current);
  }, [documentVisible, measure, lines, message.message, message.emotes, renderedEmoteSize, content.hasEmotes, content.hasEvent,
    content.eventText, content.hasTimestamp, content.hasRepeatBadge, timestampText, repeatText,
    config.fontSize, config.fontFamily, config.textAlign, config.bodyEmphasis, config.highlightMentions, config.streamerName,
    config.eventLabelFontSize, config.eventLabelFontWeight, config.eventLabelPaddingX, config.eventLabelPaddingY,
    config.eventLabelBorderWidth, config.timestampFontSize, config.repeatBadgeFontSize]);
  const bodyHeight = Math.max(template.body.height, Math.ceil(naturalBodyHeight === null
    ? estimate : naturalBodyHeight + 5 + 2 * config.messageTextStrokeWidth));
  const previousBodyHeightRef = useRef(bodyHeight);
  useLayoutEffect(() => {
    if (previousBodyHeightRef.current === bodyHeight) return;
    previousBodyHeightRef.current = bodyHeight;
    onLayoutChange?.();
  }, [bodyHeight, onLayoutChange]);
  const bodyScaleY = bodyHeight / template.body.height;
  const extraHeight = Math.ceil((template.artwork.y + template.artwork.height - template.body.y) * (bodyScaleY - 1));
  const artworkHeight = template.artwork.height + extraHeight;
  const { base: baseArtworkUrl, flowers: flowerArtworkUrl } = getArtworkUrls(lines);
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
  const paw = { ...template.paw, x: template.paw.x + nameplateDecorationShift + config.kikuPawOffsetX, y: template.paw.y + config.kikuPawOffsetY };
  const flower = { ...template.flower,
    x: template.flower.x + config.kikuBodyOffsetX + config.kikuFlowerOffsetX,
    y: template.body.y + (template.flower.y - template.body.y) * bodyScaleY + config.kikuBodyOffsetY + config.kikuFlowerOffsetY,
    height: template.flower.height * bodyScaleY,
  };
  const glow = config.textGlowIntensity;
  const textShadow = glow === 0 ? 'none' : `0 0 ${3 * glow}px currentColor, 0 0 ${7 * glow}px currentColor, 0 1px 2px rgba(137,132,184,.52)`;
  const nameShadow = glow === 0 ? 'none' : `0 0 ${3 * glow}px currentColor, 0 0 ${6 * glow}px currentColor`;
  const shimmerFillId = `${artworkMaskId}-shimmer`;
  const bodyShimmerMaskId = `${artworkMaskId}-body-shimmer-mask`;
  const nameShimmerMaskId = `${artworkMaskId}-name-shimmer-mask`;
  const markerShimmerMaskId = `${artworkMaskId}-marker-shimmer-mask`;
  const showShimmer = config.enableShimmer && !config.reducedMotion;
  const topCapClipId = `${artworkMaskId}-top-cap`;
  const lowerArtClipId = `${artworkMaskId}-lower-art`;
  const artwork = <image
    className="kiku-message-vector-artwork" href={baseArtworkUrl}
    x={template.artwork.x} y={template.artwork.y} width={template.artwork.width} height={template.artwork.height}
    mask={`url(#${artworkMaskId})`} data-kiku-original-nameplate-artwork="hidden-in-source" aria-hidden="true"
  />;
  const renderBodyArtwork = (source: ReactNode, annotated: boolean) => extraHeight === 0 ? source : <>
    <g data-kiku-body-top-cap={annotated ? 'true' : undefined} clipPath={`url(#${topCapClipId})`}>{source}</g>
    <g data-kiku-body-lower-art={annotated ? 'true' : undefined} data-kiku-scale-y={annotated ? bodyScaleY : undefined} transform={`translate(0 ${template.body.y}) scale(1 ${bodyScaleY}) translate(0 ${-template.body.y})`}>
      <g clipPath={`url(#${lowerArtClipId})`}>{source}</g>
    </g>
  </>;
  const bodyArtwork = renderBodyArtwork(artwork, true);
  const flowerArtwork = <g transform={`translate(0 ${template.body.y}) scale(1 ${bodyScaleY}) translate(0 ${-template.body.y})`}>
    <image href={flowerArtworkUrl} {...template.artwork} opacity={config.kikuDecorationOpacity / 100} />
  </g>;
  const bodyMaskArtwork = renderBodyArtwork(<image href={baseArtworkUrl}
    {...template.artwork} mask={`url(#${artworkMaskId})`} opacity={config.kikuDecorationOpacity / 100} />, false);
  const renderRoleArtwork = (maskOnly: boolean) => <svg
    className={maskOnly ? undefined : 'kiku-role-marker'} data-kiku-role-marker={maskOnly ? undefined : roleMarker}
    x={marker.x} y={marker.y} width={template.marker.width} height={template.marker.height}
    viewBox={`${roleMarkerCrop.x} ${roleMarkerCrop.y} ${roleMarkerCrop.width} ${roleMarkerCrop.height}`}
    preserveAspectRatio="none" overflow="hidden" aria-hidden="true"
    opacity={maskOnly ? config.kikuDecorationOpacity / 100 : undefined}
  ><image href={messageBaseUrl} width="1920" height="1080" /></svg>;
  const shimmer = (maskId: string, bounds: KikuVectorCrop) => showShimmer && (
    <g data-kiku-shimmer="true" mask={`url(#${maskId})`} aria-hidden="true" pointerEvents="none">
      <rect className="kiku-shimmer-band" x={template.artwork.x} y={bounds.y} width="100" height={bounds.height} fill={`url(#${shimmerFillId})`} />
    </g>
  );

  const layers: Partial<Record<KikuLayerId, ReactNode>> = {
    body: <>
      <g transform={`translate(${config.kikuBodyOffsetX} ${config.kikuBodyOffsetY})`}>
        {bodyArtwork}
        <g className="kiku-message-flower" transform={`translate(${config.kikuFlowerOffsetX} ${config.kikuFlowerOffsetY})`} aria-hidden="true">
          {flowerArtwork}
        </g>
        {shimmer(bodyShimmerMaskId, { ...template.artwork, height: artworkHeight })}
      </g>
      <foreignObject {...body} height={bodyHeight}>
        <div className="kiku-message-body" data-kiku-max-lines={lines} style={{ textShadow, textAlign: config.textAlign, alignItems: config.textAlign === 'left' ? 'flex-start' : config.textAlign === 'right' ? 'flex-end' : 'center' }}>
          <div ref={contentRef} className="kiku-message-content" style={{ flexShrink: 0 }}>
            {event && <span className="kiku-event-label">{event}</span>}
            <span className="kiku-message-copy kiku-message-copy--natural" style={{ opacity: config.messageTextOpacity / 100, ...(config.messageTextStrokeWidth > 0 ? { WebkitTextStroke: `${config.messageTextStrokeWidth}px ${config.messageTextStrokeColor}`, paintOrder: 'stroke fill' } : {}) }}>{children}</span>
            {(spamBadge || timestamp) && <div className="kiku-message-footer" style={{ opacity: 1, WebkitTextStroke: '0px transparent', textShadow: 'none', letterSpacing: 'normal', lineHeight: 1.2 }}>{spamBadge}{timestamp}</div>}
          </div>
        </div>
      </foreignObject>
    </>,
    nameplate: <>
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
        {shimmer(nameShimmerMaskId, template.nameplate)}
      </g>
      <foreignObject {...nameplate}>
        <div className="kiku-nameplate">
          <span className="kiku-nameplate-text" style={{ textShadow: config.nicknameGradient ? 'none' : nameShadow, ...(config.nicknameGradient ? { background: `linear-gradient(135deg, ${config.customUsernameColor}, ${config.usernameGradientEnd})`, WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' } : {}) }}>{message.displayName}</span>
        </div>
      </foreignObject>
    </>,
    paw: (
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
        overflow="hidden"
        aria-hidden="true"
        style={{ opacity: config.kikuDecorationOpacity / 100 }}
      >
        <image href={messagePawsUrl} width="1920" height="1080" />
      </svg>
    ),
    roleMarker: <>{renderRoleArtwork(false)}{shimmer(markerShimmerMaskId, marker)}</>,
  };
  const layerOrder = [...getKikuLayerOrder('card', config.kikuCardLayerOrder)].reverse();
  const handles = editing.kikuEditor?.enabled && editing.onUpdateConfig ? ([
    { target: 'body', bounds: { ...body, height: bodyHeight } },
    { target: 'nameplate', bounds: nameplate },
    { target: 'roleMarker', bounds: marker },
    { target: 'paw', bounds: paw },
    { target: 'flower', bounds: flower },
  ] as const)
    .slice().sort((a, b) => Number(a.target === editing.kikuEditor?.selectedTarget) - Number(b.target === editing.kikuEditor?.selectedTarget)) : [];

  return (
    <div
      className={`kiku-message kiku-message--${role}`}
      data-kiku-lines={lines}
      data-kiku-extra-height={extraHeight}
      style={{
        ...style,
        '--kiku-art-opacity': config.kikuDecorationOpacity / 100,
        '--kiku-text-size': `${config.fontSize}px`,
        '--kiku-name-size': `${config.usernameFontSize}px`,
        '--kiku-emote-size': `${renderedEmoteSize}px`,
        '--kiku-nameplate-width': `${nameplateWidth}px`,
        '--kiku-text-color': config.textColor,
        '--kiku-name-color': config.customUsernameColor,
        ...(extraHeight > 0 ? { aspectRatio: `${template.artwork.width} / ${artworkHeight}` } : {}),
      } as CSSProperties}
    >
      <svg
        ref={svgRef}
        className="kiku-message-vector"
        viewBox={extraHeight > 0 ? `${template.artwork.x} ${template.artwork.y} ${template.artwork.width} ${artworkHeight}` : template.viewBox}
        preserveAspectRatio="xMidYMid meet"
        role={editing.kikuEditor?.enabled ? 'group' : 'img'}
        aria-label={`Kiku ${lines}-line message card`}
      >
        <defs>
          {extraHeight > 0 && <>
            <clipPath id={topCapClipId}><rect x={template.artwork.x} y={template.artwork.y} width={template.artwork.width} height={template.body.y - template.artwork.y} /></clipPath>
            <clipPath id={lowerArtClipId}><rect x={template.artwork.x} y={template.body.y} width={template.artwork.width} height={template.artwork.y + template.artwork.height - template.body.y} /></clipPath>
          </>}
          {showShimmer && <>
            <linearGradient id={shimmerFillId}><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".3" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
            <mask id={bodyShimmerMaskId} mask-type="alpha" maskUnits="userSpaceOnUse" {...template.artwork} height={artworkHeight}>
              {bodyMaskArtwork}
              <g transform={`translate(${config.kikuFlowerOffsetX} ${config.kikuFlowerOffsetY})`}>{flowerArtwork}</g>
            </mask>
            <mask id={nameShimmerMaskId} mask-type="alpha" maskUnits="userSpaceOnUse" x={nameplateSurfaceX} y={nameplateSurfaceY} width={nameplateSurfaceWidth} height={KIKU_NAMEPLATE_SURFACE_HEIGHT}>
              <rect x={nameplateSurfaceX} y={nameplateSurfaceY} width={nameplateSurfaceWidth} height={KIKU_NAMEPLATE_SURFACE_HEIGHT} rx="6" fill="white" />
            </mask>
            <mask id={markerShimmerMaskId} mask-type="alpha" maskUnits="userSpaceOnUse" {...marker}>{renderRoleArtwork(true)}</mask>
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
        {layerOrder.map(layer => (
          <g key={layer} data-kiku-layer-scope="card" data-kiku-layer={layer}>{layers[layer]}</g>
        ))}
        {handles.map(handle => <KikuEditHandle key={handle.target} {...editing} config={config} target={handle.target} coordinateRef={svgRef} bounds={handle.bounds} />)}
      </svg>
    </div>
  );
}
