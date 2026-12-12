import { isValidElement, useEffectEvent, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import baseSvg from '../assets/kiku/kiku-message-base.svg?raw';
import pawsSvg from '../assets/kiku/kiku-message-paws.svg?raw';
import flowersSvg from '../assets/kiku/kiku-message-flowers.svg?raw';
import type { ChatMessage, OverlayConfig } from '../types/chat';
import type { KikuEditingProps } from '../utils/kikuComposition';
import { KikuEditHandle } from './KikuEditHandle';
import { getKikuLayerOrder, type KikuLayerId } from '../utils/kikuLayers';

type KikuTemplateLines = 1 | 2 | 3;
type KikuRoleMarker = 'viewer' | 'moderator' | 'vip';

function crop(x: number, y: number, width: number, height: number) {
  return { x, y, width, height };
}

type KikuVectorCrop = ReturnType<typeof crop>;

function viewBox({ x, y, width, height }: KikuVectorCrop) {
  return `${x} ${y} ${width} ${height}`;
}

const KIKU_TEMPLATES = {
  1: {
    artwork: crop(270, 323, 430, 110),
    body: crop(310, 370, 382, 39),
    nameplate: crop(312, 329, 78, 34),
    paw: crop(355, 329, 48, 47),
    marker: crop(270, 334, 45, 34),
    flower: crop(610, 395, 90, 38),
  },
  2: {
    artwork: crop(270, 442, 430, 128),
    body: crop(310, 489, 382, 58),
    nameplate: crop(312, 447, 78, 34),
    paw: crop(355, 450, 48, 47),
    marker: crop(270, 454, 45, 34),
    flower: crop(610, 532, 90, 38),
  },
  3: {
    artwork: crop(270, 573, 430, 145),
    body: crop(310, 620, 382, 79),
    nameplate: crop(312, 578, 78, 36),
    paw: crop(355, 582.68637, 48, 47),
    marker: crop(270, 584, 45, 34),
    flower: crop(610, 681, 90, 37),
  },
};

const KIKU_ROLE_MARKER_CROPS: Record<KikuRoleMarker, KikuVectorCrop> = {
  viewer: KIKU_TEMPLATES[1].marker,
  moderator: KIKU_TEMPLATES[2].marker,
  vip: KIKU_TEMPLATES[3].marker,
};

export function buildKikuSvgViewUrl(url: string, crop: KikuVectorCrop): string {
  return `${url}#svgView(viewBox(${crop.x},${crop.y},${crop.width},${crop.height}))`;
}

function artworkUrl(svg: string) {
  if (import.meta.env.SSR || typeof URL.createObjectURL !== 'function') return `data:image/svg+xml,${encodeURIComponent(svg)}`;
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  import.meta.hot?.dispose(() => URL.revokeObjectURL(url));
  return url;
}

let artworkUrls: { base: string; flowers: string; paws: string } | undefined;

function estimatedCharacterWidth(character: string): number {
  if (/\s/u.test(character)) return 0.45;
  if (character.charCodeAt(0) > 0x24f) return 1.08;
  if (/[ilI1.,!|'`:;]/u.test(character)) return 0.5;
  if (/[mwMW@%&#]/u.test(character)) return 1.35;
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
const graphemes = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : null;

export function splitKikuMessageText(text: string, fontSize = 14.5, emotes: ChatMessage['emotes'] = []): string[] {
  const capacity = 30 * (14.5 / fontSize);
  if (text.length * 1.35 < capacity * 3 && !text.includes('\n')) return [text];
  const chars = /[\uD800-\uDBFF]/.test(text) ? [...text] : text;
  const slice = (start: number, end?: number) => typeof chars === 'string' ? chars.slice(start, end) : chars.slice(start, end).join('');
  const ends = new Map<number, number>();
  const simpleLatinOrCyrillic = !/[^\u0000-\u024f\u0400-\u0482\u048a-\u04ff]/u.test(text);
  const segments = simpleLatinOrCyrillic ? null : graphemes?.segment(text)[Symbol.iterator]();
  let segmentEnd = 0;
  for (const emote of emotes) {
    for (const { start, end } of emote.positions) {
      if (Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end >= start && end < chars.length) {
        ends.set(start, Math.max(ends.get(start) ?? 0, end + 1));
      }
    }
  }
  const lines = (width: number) => Math.max(1, Math.ceil(width / capacity));
  const chunks: string[] = [];
  let start = 0, cursor = 0, lastBreak = 0;
  let complete = 0, width = 0, beforeCR = 0;
  while (cursor < chars.length && chunks.length < MAX_KIKU_CARDS_PER_MESSAGE - 1) {
    let next = ends.get(cursor) ?? cursor + 1;
    if (chars[cursor] === '@' && !ends.has(cursor)) {
      while (next < chars.length && next <= cursor + 26 && /\w/.test(chars[next])) next++;
    }
    for (let i = cursor; i < next; i++) {
      if (segments && i === segmentEnd) {
        const { segment } = segments.next().value!;
        const length = segment.length === 1 ? 1 : [...segment].length;
        segmentEnd += length;
        if (length > 1 && segment !== '\r\n') ends.set(i, Math.max(ends.get(i) ?? 0, segmentEnd));
      }
      next = Math.max(next, ends.get(i) ?? 0);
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
      chunks.push(slice(start, cut));
      start = cursor = cut;
      complete = width = beforeCR = 0;
    } else {
      if (/[^\S\r]/u.test(chars[next - 1])) lastBreak = next;
      cursor = next;
    }
  }
  chunks.push(slice(start));
  return chunks;
}

function headingHeight(config: OverlayConfig, text: string): number {
  const inset = config.eventLabelPaddingX + config.eventLabelBorderWidth;
  const lines = estimateKikuMessageLines(text, config.eventLabelFontSize, Math.max(.1, (326 - 2 * inset) / 326));
  return lines * config.eventLabelFontSize * 1.2 + 2 * (config.eventLabelPaddingY + config.eventLabelBorderWidth);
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
  const roleMarker = selectKikuRoleMarker(message);
  const role = message.isBroadcaster ? 'broadcaster' : roleMarker === 'viewer' && message.isSubscriber ? 'subscriber' : roleMarker;
  const roleMarkerCrop = KIKU_ROLE_MARKER_CROPS[roleMarker];
  const renderedEmoteSize = isEmoteOnly ? Math.min(42, config.emoteSize * config.emoteOnlyScale) : config.emoteSize;
  const estimatedLines = useMemo(() => estimateKikuMessageLines(message.message, config.fontSize), [message.message, config.fontSize]);
  const lines = event ? 3 : isEmoteOnly && renderedEmoteSize > 34 ? 2 : selectTemplateForLines(estimatedLines);
  const template = KIKU_TEMPLATES[lines];
  const eventText = textFromNode(event);
  const hasEmotes = config.showEmotes && message.emotes.length > 0;
  const footerHeight = Math.max(timestamp ? config.timestampFontSize * 1.2 : 0, spamBadge ? config.repeatBadgeFontSize * 1.2 + 2 : 0);
  const stroke = 2 * config.messageTextStrokeWidth;
  const lineHeight = Math.max(config.fontSize * 1.2 + stroke, hasEmotes ? renderedEmoteSize * 1.2 : 0);
  const fitBody = (content: number) => Math.max(template.body.height, Math.ceil(content + 5));
  const predicted = fitBody(estimatedLines * lineHeight + (event ? headingHeight(config, eventText) + 2 : 0) + (footerHeight ? footerHeight + 2 : 0));
  const [override, setOverride] = useState<number | null>(null);
  const bodyHeight = Math.max(template.body.height, override ?? predicted);
  const measure = useEffectEvent(() => {
    const element = contentRef.current;
    if (!element || !documentVisible || document.visibilityState === 'hidden') return;
    const measured = Math.max(element.offsetHeight, element.scrollHeight);
    if (measured <= 0 || !Number.isFinite(measured)) return;
    const height = fitBody(measured + stroke);
    setOverride(height === predicted ? null : height);
  });
  useLayoutEffect(() => {
    const element = contentRef.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    let active = true;
    const observer = new ResizeObserver(() => { if (active) measure(); });
    observer.observe(element);
    return () => { active = false; observer.disconnect(); };
  }, []);
  const timestampText = textFromNode(timestamp);
  const repeatText = textFromNode(spamBadge);
  useLayoutEffect(() => {
    measure();
  }, [documentVisible, predicted, lines, message.message, message.emotes, renderedEmoteSize, hasEmotes, eventText,
    footerHeight, timestampText, repeatText, config.messageTextStrokeWidth,
    config.fontSize, config.fontFamily, config.textAlign, config.bodyEmphasis, config.highlightMentions, config.streamerName,
    config.eventLabelFontSize, config.eventLabelFontWeight, config.eventLabelPaddingX, config.eventLabelPaddingY,
    config.eventLabelBorderWidth, config.timestampFontSize, config.repeatBadgeFontSize]);
  const previousBodyHeightRef = useRef(bodyHeight);
  useLayoutEffect(() => {
    if (previousBodyHeightRef.current === bodyHeight) return;
    previousBodyHeightRef.current = bodyHeight;
    onLayoutChange?.();
  }, [bodyHeight, onLayoutChange]);
  const bodyScaleY = bodyHeight / template.body.height;
  const extraHeight = Math.ceil((template.artwork.y + template.artwork.height - template.body.y) * (bodyScaleY - 1));
  const artworkHeight = template.artwork.height + extraHeight;
  const assets = artworkUrls ??= { base: artworkUrl(baseSvg), flowers: artworkUrl(flowersSvg), paws: artworkUrl(pawsSvg) };
  const baseArtworkUrl = buildKikuSvgViewUrl(assets.base, template.artwork);
  const flowerArtworkUrl = buildKikuSvgViewUrl(assets.flowers, template.artwork);
  const artworkMaskId = `kiku-${useId()}`;
  const nameplateFillId = `${artworkMaskId}-nameplate-fill`;
  const nameplateGlowFilterId = `${artworkMaskId}-nameplate-surface-glow`;
  const nameplateWidth = config.kikuNameplateWidth;
  const nameplateDecorationShift = nameplateWidth - template.nameplate.width;
  const surface = crop(template.nameplate.x + 1, template.nameplate.y + 2, nameplateWidth - 5, 32);
  const nameplate = { ...template.nameplate, x: template.nameplate.x + config.kikuNameplateOffsetX, y: template.nameplate.y + config.kikuNameplateOffsetY, width: nameplateWidth };
  const body = crop(template.body.x + config.kikuBodyOffsetX, template.body.y + config.kikuBodyOffsetY, template.body.width, bodyHeight);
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
  const opacity = config.kikuDecorationOpacity / 100;
  const stretch = `translate(0 ${template.body.y}) scale(1 ${bodyScaleY}) translate(0 ${-template.body.y})`;
  const artwork = <image className="kiku-message-vector-artwork" href={baseArtworkUrl} {...template.artwork}
    mask={`url(#${artworkMaskId})`} data-kiku-original-nameplate-artwork="hidden-in-source" aria-hidden="true" />;
  const bodyArtwork = extraHeight === 0 ? artwork : <>
    <g data-kiku-body-top-cap="true" clipPath={`url(#${topCapClipId})`}>{artwork}</g>
    <g data-kiku-body-lower-art="true" data-kiku-scale-y={bodyScaleY} transform={stretch}>
      <g clipPath={`url(#${lowerArtClipId})`}>{artwork}</g>
    </g>
  </>;
  const moveFlower = `translate(${config.kikuFlowerOffsetX} ${config.kikuFlowerOffsetY})`;
  const flowerArtwork = <image href={flowerArtworkUrl} {...template.artwork} opacity={opacity} transform={stretch} />;
  const renderRoleArtwork = (maskOnly: boolean) => <svg
    className={maskOnly ? undefined : 'kiku-role-marker'} data-kiku-role-marker={maskOnly ? undefined : roleMarker}
    {...marker} viewBox={viewBox(roleMarkerCrop)}
    preserveAspectRatio="none" overflow="hidden" aria-hidden="true"
    opacity={maskOnly ? opacity : undefined}
  ><image href={assets.base} width="1920" height="1080" /></svg>;
  const shimmer = (maskId: string, bounds: KikuVectorCrop) => showShimmer && (
    <g data-kiku-shimmer="true" mask={`url(#${maskId})`} aria-hidden="true" pointerEvents="none">
      <rect className="kiku-shimmer-band" x={template.artwork.x} y={bounds.y} width="100" height={bounds.height} fill={`url(#${shimmerFillId})`} />
    </g>
  );

  const layers: Record<KikuLayerId<'card'>, ReactNode> = {
    body: <>
      <g transform={`translate(${config.kikuBodyOffsetX} ${config.kikuBodyOffsetY})`}>
        {bodyArtwork}
        <g className="kiku-message-flower" transform={moveFlower} aria-hidden="true">{flowerArtwork}</g>
        {shimmer(bodyShimmerMaskId, { ...template.artwork, height: artworkHeight })}
      </g>
      <foreignObject {...body}>
        <div className="kiku-message-body" style={{ textShadow, textAlign: config.textAlign, alignItems: config.textAlign === 'left' ? 'flex-start' : config.textAlign === 'right' ? 'flex-end' : 'center' }}>
          <div ref={contentRef} className="kiku-message-content" style={{ flexShrink: 0 }}>
            {event && <span className="kiku-event-label">{event}</span>}
            <span className="kiku-message-copy" style={{ opacity: config.messageTextOpacity / 100, ...(config.messageTextStrokeWidth > 0 ? { WebkitTextStroke: `${config.messageTextStrokeWidth}px ${config.messageTextStrokeColor}`, paintOrder: 'stroke fill' } : {}) }}>{children}</span>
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
        <rect {...surface} rx="6" fill="#fff5f6" opacity=".72" filter={`url(#${nameplateGlowFilterId})`} />
        <rect className="kiku-nameplate-surface" {...surface} rx="6" fill={`url(#${nameplateFillId})`} />
        <rect x={surface.x + 4} y={surface.y + 4} width={surface.width - 8} height={surface.height - 8}
          rx="4" fill="none" stroke="#ffffff" strokeWidth=".75" />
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
        {...paw}
        viewBox={viewBox(template.paw)}
        preserveAspectRatio="none"
        overflow="hidden"
        aria-hidden="true"
        style={{ opacity }}
      >
        <image href={assets.paws} width="1920" height="1080" />
      </svg>
    ),
    roleMarker: <>{renderRoleArtwork(false)}{shimmer(markerShimmerMaskId, marker)}</>,
  };
  const layerOrder = getKikuLayerOrder('card', config.kikuCardLayerOrder).reverse();
  const handles = editing.kikuEditor?.enabled && editing.onUpdateConfig ? ([
    { target: 'body', bounds: body },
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
        '--kiku-art-opacity': opacity,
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
        viewBox={viewBox({ ...template.artwork, height: artworkHeight })}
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
              {bodyArtwork}
              <g transform={moveFlower}>{flowerArtwork}</g>
            </mask>
            <mask id={nameShimmerMaskId} mask-type="alpha" maskUnits="userSpaceOnUse" {...surface}>
              <rect {...surface} rx="6" fill="white" />
            </mask>
            <mask id={markerShimmerMaskId} mask-type="alpha" maskUnits="userSpaceOnUse" {...marker}>{renderRoleArtwork(true)}</mask>
          </>}
          <mask id={artworkMaskId} x="0" y="0" width="1920" height="1080" maskUnits="userSpaceOnUse">
            <rect x="0" y="0" width="1920" height="1080" fill="white" />
            <rect {...template.marker} fill="black" />
          </mask>
          <linearGradient id={nameplateFillId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffd7d8" />
            <stop offset="0.48" stopColor="#f3bdc4" />
            <stop offset="1" stopColor="#ffd0d1" />
          </linearGradient>
          <filter id={nameplateGlowFilterId} x="-20%" y="-80%" width="140%" height="260%">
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
