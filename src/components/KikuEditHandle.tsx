import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import type { OverlayConfig } from '../types/chat';
import { KIKU_EDIT_TARGETS, getKikuTargetOffsets, getKikuTargetPatch, startKikuCompositionDrag, type KikuEditingProps, type KikuEditTarget, type KikuScreenMatrix } from '../utils/kikuComposition';
import './kikuEditor.css';

interface Props extends KikuEditingProps {
  config: OverlayConfig;
  target: KikuEditTarget;
  bounds: { x: number; y: number; width: number; height: number };
  coordinateRef: RefObject<SVGSVGElement | HTMLDivElement | null>;
  sourceSize?: { width: number; height: number };
}

export function KikuEditHandle({ config, target, bounds, coordinateRef, sourceSize, kikuEditor, onUpdateConfig, previewScale = 1 }: Props) {
  const stopRef = useRef<(() => void) | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragChangeRef = useRef(kikuEditor?.onDragChange);
  const updateConfigRef = useRef(onUpdateConfig);
  useLayoutEffect(() => {
    dragChangeRef.current = kikuEditor?.onDragChange;
    updateConfigRef.current = onUpdateConfig;
  }, [kikuEditor?.onDragChange, onUpdateConfig]);
  const finishDrag = useCallback(() => {
    pointerIdRef.current = null;
    stopRef.current = null;
    setDragging(false);
    dragChangeRef.current?.(false);
  }, []);
  const stop = useCallback(() => { pointerIdRef.current = null; stopRef.current?.(); stopRef.current = null; }, []);
  const enabled = Boolean(kikuEditor?.enabled && onUpdateConfig);
  useLayoutEffect(() => stop, [stop, enabled, target, previewScale, config.kikuSceneMode,
    coordinateRef, sourceSize?.width, sourceSize?.height]);
  if (!enabled) return null;
  const metadata = KIKU_EDIT_TARGETS.find(item => item.id === target)!;
  const selected = kikuEditor!.selectedTarget === target;
  const onPointerDown = (event: PointerEvent<SVGGElement | HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.preventDefault(); event.stopPropagation();
    kikuEditor!.onSelectTarget(target);
    stop();
    const coordinate = coordinateRef.current;
    let matrix: KikuScreenMatrix | null = null;
    if (coordinate && 'getScreenCTM' in coordinate) matrix = coordinate.getScreenCTM();
    else if (coordinate && sourceSize) {
      const rect = coordinate.getBoundingClientRect();
      matrix = { a: rect.width / sourceSize.width, b: 0, c: 0, d: rect.height / sourceSize.height };
    }
    pointerIdRef.current = event.pointerId;
    stopRef.current = startKikuCompositionDrag(window, event.currentTarget, event, matrix ?? { a: previewScale, b: 0, c: 0, d: previewScale }, config, target, patch => updateConfigRef.current?.(patch), finishDrag);
    setDragging(true);
    dragChangeRef.current?.(true);
  };
  const onKeyDown = (event: KeyboardEvent<SVGGElement | HTMLButtonElement>) => {
    const delta = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[event.key];
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); kikuEditor!.onSelectTarget(target); }
    if (!delta) return;
    event.preventDefault(); event.stopPropagation();
    kikuEditor!.onSelectTarget(target);
    const base = getKikuTargetOffsets(config, target);
    const step = event.shiftKey ? 10 : 1;
    onUpdateConfig!(getKikuTargetPatch(config, target, base.x + delta[0] * step, base.y + delta[1] * step));
  };
  const onLostPointerCapture = (event: PointerEvent<SVGGElement | HTMLButtonElement>) => {
    if (event.pointerId === pointerIdRef.current) stop();
  };
  const shared = { 'data-kiku-edit-target': target, 'aria-label': metadata.label, 'aria-pressed': selected, onPointerDown, onKeyDown, onLostPointerCapture };
  const stateClasses = `${selected ? ' is-selected' : ''}${dragging ? ' is-dragging' : ''}${kikuEditor?.dragging && !dragging ? ' is-drag-hidden' : ''}`;
  if (sourceSize) return <button type="button" {...shared} className={`kiku-edit-html-handle${stateClasses}`}>{metadata.label} ↔</button>;
  return (
    <g {...shared} role="button" tabIndex={0} className={`kiku-edit-svg-handle${stateClasses}`}>
      <title>{`${metadata.label}: перетащите или используйте стрелки; Shift — 10 единиц`}</title>
      <rect {...bounds} rx="4" fill="transparent" pointerEvents="stroke" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      <rect x={bounds.x} y={bounds.y} width="10" height="10" rx="2" className="kiku-edit-grip" />
    </g>
  );
}
