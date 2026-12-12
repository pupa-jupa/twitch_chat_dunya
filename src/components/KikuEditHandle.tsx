import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import type { OverlayConfig } from '../types/chat';
import { getKikuTarget, getKikuTargetPatch, startKikuCompositionDrag, type KikuEditingProps, type KikuEditTarget, type KikuScreenMatrix } from '../utils/kikuComposition';
import './kikuEditor.css';

interface Props extends KikuEditingProps {
  config: OverlayConfig;
  target: KikuEditTarget;
  bounds: { x: number; y: number; width: number; height: number };
  coordinateRef: RefObject<SVGSVGElement | HTMLDivElement | null>;
  sourceSize?: { width: number; height: number };
}

const arrows = new Map<string, [number, number]>([
  ['ArrowLeft', [-1, 0]], ['ArrowRight', [1, 0]], ['ArrowUp', [0, -1]], ['ArrowDown', [0, 1]],
]);

export function KikuEditHandle({ config, target, bounds, coordinateRef, sourceSize, kikuEditor, onUpdateConfig, previewScale = 1 }: Props) {
  const { label, xKey, yKey } = getKikuTarget(target);
  const x = config[xKey], y = config[yKey];
  const drag = useRef<{ pointerId: number; stop: () => void; expected: Partial<OverlayConfig> } | null>(null);
  const [dragging, setDragging] = useState(false);
  const onDragChange = kikuEditor?.onDragChange;
  const callbacks = useRef({ onDragChange, onUpdateConfig });
  useLayoutEffect(() => {
    callbacks.current = { onDragChange, onUpdateConfig };
  }, [onDragChange, onUpdateConfig]);
  useLayoutEffect(() => {
    const active = drag.current;
    if (active && (x !== active.expected[xKey] || y !== active.expected[yKey])) active.stop();
  }, [x, y, xKey, yKey]);
  const enabled = kikuEditor?.enabled && !!onUpdateConfig;
  useLayoutEffect(() => () => drag.current?.stop(), [enabled, target, kikuEditor?.selectedTarget, previewScale, config.kikuSceneMode,
    coordinateRef, sourceSize?.width, sourceSize?.height]);
  if (!enabled) return null;
  const selected = kikuEditor.selectedTarget === target;
  const select = () => kikuEditor.onSelectTarget(target);
  const onPointerDown = (event: PointerEvent<SVGGElement | HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.preventDefault(); event.stopPropagation();
    drag.current?.stop();
    if (!selected) flushSync(select);
    if (!event.currentTarget.isConnected) return;
    event.currentTarget.focus({ preventScroll: true });
    const coordinate = coordinateRef.current;
    let matrix: KikuScreenMatrix | null = null;
    if (coordinate && 'getScreenCTM' in coordinate) matrix = coordinate.getScreenCTM();
    else if (coordinate && sourceSize) {
      const rect = coordinate.getBoundingClientRect();
      matrix = { a: rect.width / sourceSize.width, b: 0, c: 0, d: rect.height / sourceSize.height };
    }
    matrix ??= { a: previewScale, b: 0, c: 0, d: previewScale };
    const stop = startKikuCompositionDrag(window, event.currentTarget, event, matrix, config, target, patch => {
      if (drag.current) drag.current.expected = patch;
      callbacks.current.onUpdateConfig?.(patch);
    }, () => {
      drag.current = null;
      setDragging(false);
      callbacks.current.onDragChange?.(false);
    });
    drag.current = { pointerId: event.pointerId, stop, expected: config };
    setDragging(true);
    callbacks.current.onDragChange?.(true);
  };
  const onKeyDown = (event: KeyboardEvent<SVGGElement | HTMLButtonElement>) => {
    const delta = arrows.get(event.key);
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select(); }
    if (!delta) return;
    event.preventDefault(); event.stopPropagation();
    drag.current?.stop();
    select();
    const step = event.shiftKey ? 10 : 1;
    onUpdateConfig(getKikuTargetPatch(config, target, x + delta[0] * step, y + delta[1] * step));
  };
  const onLostPointerCapture = (event: PointerEvent<SVGGElement | HTMLButtonElement>) => {
    if (event.pointerId === drag.current?.pointerId) drag.current.stop();
  };
  const shared = { 'data-kiku-edit-target': target, 'aria-label': label, 'aria-pressed': selected, onPointerDown, onKeyDown, onLostPointerCapture, onClick: selected ? undefined : select };
  const stateClasses = `${selected ? ' is-selected' : ''}${dragging ? ' is-dragging' : ''}${kikuEditor?.dragging && !dragging ? ' is-drag-hidden' : ''}`;
  if (sourceSize) return <button type="button" {...shared} className={`kiku-edit-html-handle${stateClasses}`}>{label} ↔</button>;
  return (
    <g {...shared} role="button" tabIndex={0} className={`kiku-edit-svg-handle${stateClasses}`}>
      <title>{`${label}: перетащите или используйте стрелки; Shift — 10 единиц`}</title>
      <rect {...bounds} rx="4" fill="transparent" pointerEvents="stroke" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      <rect x={bounds.x} y={bounds.y} width="10" height="10" rx="2" className="kiku-edit-grip" />
    </g>
  );
}
