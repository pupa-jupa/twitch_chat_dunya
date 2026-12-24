import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import {
  calculateMessageFlowDelta,
  readTransformTranslation,
  shouldAnimateMessageFlow,
  type MessageFlowPoint,
} from '../utils/messageFlowMotion';

interface MessageFlowMotionOptions {
  measureRoot?: string;
  measureCards?: (container: HTMLElement, cards: HTMLElement[], targets: Set<HTMLElement>) => () => void;
  layoutKey: string;
  layoutRevision: number;
  entryDurationMs: number;
  layoutDurationMs: number;
  exitDurationMs?: number;
  reducedMotion: boolean;
  entryDirection?: 'top-to-bottom' | 'bottom-to-top';
  onVisibilityChange?: (visible: boolean) => void;
}

const FLOW_EASING = 'cubic-bezier(.22, .72, .22, 1)';

const isMessageElement = (child: Element): child is HTMLElement =>
  child instanceof HTMLElement && Boolean(child.dataset.chatMessageId) && child.dataset.messageFlowState !== 'exiting';

function getLayoutPoint(element: HTMLElement): MessageFlowPoint {
  return { left: element.offsetLeft, top: element.offsetTop };
}

export function useMessageFlowMotion(
  containerRef: RefObject<HTMLDivElement | null>,
  options: MessageFlowMotionOptions,
): void {
  const previousRectsRef = useRef(new Map<string, MessageFlowPoint>());
  const activeAnimationsRef = useRef(new Map<HTMLElement, Animation>());
  const previousLayoutKeyRef = useRef<string | null>(null);
  const previousRevisionRef = useRef(options.layoutRevision);
  const remeasureRef = useRef<((resized?: boolean) => void) | null>(null);
  const resumingRef = useRef(false);
  const observedRef = useRef<{ container: HTMLElement; observer: ResizeObserver | null; elements: Set<HTMLElement> } | null>(null);

  const clearGeometry = () => {
    for (const animation of activeAnimationsRef.current.values()) animation.cancel();
    activeAnimationsRef.current.clear();
    previousRectsRef.current.clear();
    previousLayoutKeyRef.current = null;
  };
  const reset = () => {
    observedRef.current?.observer?.disconnect();
    observedRef.current = null;
    clearGeometry();
  };

  useLayoutEffect(() => {
    const list = containerRef.current;
    if (!options.measureCards || !list) return;
    const refresh = () => remeasureRef.current?.(true);
    list.addEventListener('scroll', refresh);
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', refresh);
      document.fonts?.addEventListener('loadingdone', refresh);
    }
    return () => {
      list.removeEventListener('scroll', refresh);
      window.removeEventListener('resize', refresh);
      document.fonts?.removeEventListener('loadingdone', refresh);
    };
  }, [Boolean(options.measureCards), options.measureRoot]);

  useLayoutEffect(() => {
    const measure = (resized = false) => {
      const container = containerRef.current;
      const hidden = document.visibilityState === 'hidden';
      const animate = !options.reducedMotion &&
        (options.entryDurationMs > 0 || (options.exitDurationMs ?? options.layoutDurationMs) > 0);
      if (!container || (!animate && !options.measureCards) || (hidden && options.measureCards)) {
        if (observedRef.current) reset();
        return;
      }
      if (hidden && resized) return;

      if (observedRef.current?.container !== container) {
        reset();
        if (hidden) return;
        const observation: NonNullable<typeof observedRef.current> = {
          container, elements: new Set(), observer: null,
        };
        observation.observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
          if (observedRef.current === observation) remeasureRef.current?.(true);
        });
        observedRef.current = observation;
      }
      const observation = observedRef.current;
      const elements = hidden ? null : Array.from(container.children).filter(isMessageElement);
      const elementSet = elements && new Set(elements);
      const apply = elements && elementSet && options.measureCards?.(container, elements, elementSet);
      for (const element of observation.elements) {
        if (elementSet ? !elementSet.has(element) : element.parentElement !== container || !isMessageElement(element)) {
          observation.observer?.unobserve?.(element);
          observation.elements.delete(element);
        }
      }
      if (!elements || !elementSet) {
        if (previousLayoutKeyRef.current !== null) clearGeometry();
        return;
      }
      for (const element of elementSet) {
        if (!observation.elements.has(element)) observation.observer?.observe(element);
      }
      observation.elements = elementSet;
      if (!animate && previousLayoutKeyRef.current !== null) clearGeometry();
      if (resumingRef.current || !animate) return apply?.();

      const nextRects = new Map<string, MessageFlowPoint>();
      for (const element of elements) nextRects.set(element.dataset.chatMessageId!, getLayoutPoint(element));
      if (resized && elements.every(element => {
        const id = element.dataset.chatMessageId!;
        const previous = previousRectsRef.current.get(id);
        const next = nextRects.get(id)!;
        return !previous || (previous.top === next.top && previous.left === next.left);
      })) return apply?.();

      const layoutKeyChanged = previousLayoutKeyRef.current !== options.layoutKey;
      const revisionChanged = previousRevisionRef.current !== options.layoutRevision;
      const isInitialMeasurement = previousLayoutKeyRef.current === null;
      const durationMs = layoutKeyChanged || !revisionChanged ? options.entryDurationMs : options.layoutDurationMs;
      const entryNeighbor = layoutKeyChanged && options.entryDirection &&
        elements.find(element => previousRectsRef.current.has(element.dataset.chatMessageId!));
      const sharedEntryDelta = entryNeighbor ? calculateMessageFlowDelta(
        previousRectsRef.current.get(entryNeighbor.dataset.chatMessageId!)!, nextRects.get(entryNeighbor.dataset.chatMessageId!)!,
        activeAnimationsRef.current.has(entryNeighbor) ? readTransformTranslation(getComputedStyle(entryNeighbor).transform) : undefined,
      ) : null;

      const cancellations = new Map<HTMLElement, Animation>();
      const displacements: Array<{ element: HTMLElement; x: number; y: number }> = [];
      for (const [element, animation] of activeAnimationsRef.current) {
        if (!elementSet.has(element) && (element.parentElement !== container || element.dataset.messageFlowState !== 'exiting')) {
          cancellations.set(element, animation);
        }
      }

      for (const element of elements) {
        const messageId = element.dataset.chatMessageId;
        if (!messageId) continue;

        const nextPoint = nextRects.get(messageId)!;
        const previousPoint = previousRectsRef.current.get(messageId);
        if (isInitialMeasurement) continue;
        const activeAnimation = activeAnimationsRef.current.get(element);
        if (!previousPoint && !options.entryDirection) continue;
        if (!previousPoint && !layoutKeyChanged) continue;
        const previous = previousPoint ?? {
          left: nextPoint.left + (sharedEntryDelta?.x ?? 0),
          top: nextPoint.top + (sharedEntryDelta?.y ?? (options.entryDirection === 'top-to-bottom' ? -element.offsetHeight : element.offsetHeight)),
        };
        const positionChanged = previous.left !== nextPoint.left || previous.top !== nextPoint.top;
        if (!layoutKeyChanged && !revisionChanged && !positionChanged && !(resized && activeAnimation)) continue;
        const currentTranslation = activeAnimation
          ? readTransformTranslation(getComputedStyle(element).transform)
          : { x: 0, y: 0 };
        const delta = calculateMessageFlowDelta(previous, nextPoint, currentTranslation);

        if (activeAnimation) cancellations.set(element, activeAnimation);

        if (!shouldAnimateMessageFlow(delta, durationMs, options.reducedMotion)) continue;
        if (typeof element.animate !== 'function') continue;
        displacements.push({ element, ...delta });
      }

      apply?.();
      for (const [element, animation] of cancellations) {
        animation.cancel();
        activeAnimationsRef.current.delete(element);
      }
      for (const { element, x, y } of displacements) {
        const animation = element.animate(
          [
            { transform: `translate3d(${x}px, ${y}px, 0)` },
            { transform: 'translate3d(0, 0, 0)' },
          ],
          { duration: durationMs, easing: FLOW_EASING },
        );
        activeAnimationsRef.current.set(element, animation);
        animation.onfinish = () => {
          if (activeAnimationsRef.current.get(element) === animation) {
            activeAnimationsRef.current.delete(element);
          }
        };
      }

      previousRectsRef.current = nextRects;
      previousLayoutKeyRef.current = options.layoutKey;
      previousRevisionRef.current = options.layoutRevision;
    };
    remeasureRef.current = measure;
    measure();
    return () => { remeasureRef.current = null; };
  });

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        clearGeometry();
        options.onVisibilityChange?.(false);
        return;
      }
      const notifyVisibility = options.onVisibilityChange;
      if (notifyVisibility) {
        resumingRef.current = true;
        try {
          flushSync(() => notifyVisibility(true));
        } finally {
          resumingRef.current = false;
        }
      }
      remeasureRef.current?.();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      reset();
    };
  }, [options.onVisibilityChange]);
}
