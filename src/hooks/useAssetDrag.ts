import { useCallback, useLayoutEffect, useRef, type PointerEvent } from 'react';
import { ASSET_OFFSET_LIMIT, type OverlayConfig } from '../types/chat';
import { createDragOffsetUpdater, getPreviewDragDelta, startPointerDragSession } from '../utils/resourceLifecycle';

type Asset = 'messageDecoration' | 'bubbleSkin' | 'chatFrameDecoration';
const bound = (value: number) => Math.max(-ASSET_OFFSET_LIMIT, Math.min(ASSET_OFFSET_LIMIT, Math.round(value)));

export function useAssetDrag(
  config: OverlayConfig, update: ((patch: Partial<OverlayConfig>) => void) | undefined,
  scale: number, scope: 'frame' | 'card', mirrored = false, tilt = 0,
) {
  const session = useRef<ReturnType<typeof startPointerDragSession> | null>(null);
  const latest = useRef(update);
  const stop = useCallback((event?: { pointerId: number }) => session.current?.(event), []);
  const frame = scope === 'frame';
  useLayoutEffect(() => { latest.current = update; }, [update]);
  useLayoutEffect(() => stop, [stop, Boolean(update), config.layoutTemplate, scale, mirrored, tilt,
    frame ? config.chatFrameDecorationPreset : config.messageDecorationPreset,
    frame ? config.chatFrameDecorationCustomUrl : config.messageDecorationCustomUrl,
    !frame && config.bubbleSkinPreset, !frame && config.bubbleSkinCustomUrl]);

  return (asset: Asset) => update && ({
    onLostPointerCapture: stop,
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      stop();
      const { clientX, clientY, pointerId, currentTarget } = event;
      const row = config.layoutTemplate === 'catBubble' && !frame ? currentTarget.closest<HTMLElement>('.cat-row') : null;
      const dragScale = scale * (Number(row?.style.scale) || 1);
      const dragTilt = tilt * Number(row?.style.getPropertyValue('--lean') || 1);
      const xKey = `${asset}OffsetX` as const, yKey = `${asset}OffsetY` as const;
      const base = { x: config[xKey], y: config[yKey] };
      const move = createDragOffsetUpdater(base, ev => {
        const delta = getPreviewDragDelta(ev.clientX - clientX, ev.clientY - clientY, dragScale, mirrored, dragTilt);
        return { x: bound(base.x + delta.x), y: bound(base.y + delta.y) };
      }, ({ x, y }) => latest.current?.({ [xKey]: x, [yKey]: y }));
      session.current = startPointerDragSession(window, move, {
        pointerId, captureTarget: currentTarget, onStop: () => { session.current = null; },
      });
    },
  });
}
