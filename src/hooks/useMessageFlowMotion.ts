import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import {
  calculateMessageFlowDelta,
  readTransformTranslation,
  shouldAnimateMessageFlow,
  type MessageFlowPoint,
} from '../utils/messageFlowMotion';

interface MessageFlowMotionOptions {
  layoutKey: string;
  layoutRevision: number;
  entryDurationMs: number;
  layoutDurationMs: number;
  reducedMotion: boolean;
  entryDirection?: 'top-to-bottom' | 'bottom-to-top';
}

const FLOW_EASING = 'cubic-bezier(.22, .72, .22, 1)';

function getMessageElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.children).filter((child): child is HTMLElement => (
    child instanceof HTMLElement &&
    Boolean(child.dataset.chatMessageId) &&
    child.dataset.messageFlowState !== 'exiting'
  ));
}

function getLayoutPoint(element: HTMLElement): MessageFlowPoint {
  return { left: element.offsetLeft, top: element.offsetTop };
}

/**
 * Keeps the DOM in its final layout and animates only the outer message shells.
 * That avoids layout work on every animation frame while retaining the old
 * visual flow duration and easing.
 */
export function useMessageFlowMotion(
  containerRef: RefObject<HTMLDivElement | null>,
  options: MessageFlowMotionOptions,
): void {
  const previousRectsRef = useRef(new Map<string, MessageFlowPoint>());
  const activeAnimationsRef = useRef(new Map<HTMLElement, Animation>());
  const previousLayoutKeyRef = useRef<string | null>(null);
  const previousRevisionRef = useRef(options.layoutRevision);
  const remeasureRef = useRef<((resized?: boolean) => void) | null>(null);
  const observedRef = useRef<{ container: HTMLElement; key: string; observer: ResizeObserver } | null>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (observedRef.current?.container === container && observedRef.current.key === options.layoutKey) return;
    if (observedRef.current && observedRef.current.container !== container) {
      for (const animation of activeAnimationsRef.current.values()) animation.cancel();
      activeAnimationsRef.current.clear();
      previousRectsRef.current.clear();
      previousLayoutKeyRef.current = null;
    }
    observedRef.current?.observer.disconnect();
    observedRef.current = null;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      // Kiku measures its own content after rendering; fonts and emotes can
      // also resize a child without changing the parent's message IDs.
      if (getMessageElements(container).some(element => {
        const previous = previousRectsRef.current.get(element.dataset.chatMessageId!);
        return previous && (previous.top !== element.offsetTop || previous.left !== element.offsetLeft);
      })) remeasureRef.current?.(true);
    });
    for (const element of getMessageElements(container)) observer.observe(element);
    observedRef.current = { container, key: options.layoutKey, observer };
  });

  useLayoutEffect(() => {
    const measure = (resized = false) => {
      const container = containerRef.current;
      if (!container) return;

      const elements = getMessageElements(container);
      const elementSet = new Set(elements);
      const nextRects = new Map<string, MessageFlowPoint>();
      const layoutKeyChanged = previousLayoutKeyRef.current !== options.layoutKey;
      const revisionChanged = previousRevisionRef.current !== options.layoutRevision;
      const isInitialMeasurement = previousLayoutKeyRef.current === null;
      const durationMs = layoutKeyChanged || !revisionChanged ? options.entryDurationMs : options.layoutDurationMs;
      const entryNeighbor = options.entryDirection && elements.find(element => previousRectsRef.current.has(element.dataset.chatMessageId!));
      const sharedEntryDelta = entryNeighbor ? calculateMessageFlowDelta(
        previousRectsRef.current.get(entryNeighbor.dataset.chatMessageId!)!, getLayoutPoint(entryNeighbor),
        activeAnimationsRef.current.has(entryNeighbor) ? readTransformTranslation(getComputedStyle(entryNeighbor).transform) : undefined,
      ) : null;

      if (options.reducedMotion) {
        for (const animation of activeAnimationsRef.current.values()) animation.cancel();
        activeAnimationsRef.current.clear();
      }

      for (const [element, animation] of activeAnimationsRef.current) {
        if (!elementSet.has(element) && element.dataset.messageFlowState !== 'exiting') {
          animation.cancel();
          activeAnimationsRef.current.delete(element);
        }
      }

      for (const element of elements) {
        const messageId = element.dataset.chatMessageId;
        if (!messageId) continue;

        const nextPoint = getLayoutPoint(element);
        nextRects.set(messageId, nextPoint);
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

        if (activeAnimation) {
          activeAnimation.cancel();
          activeAnimationsRef.current.delete(element);
        }

        if (!shouldAnimateMessageFlow(delta, durationMs, options.reducedMotion)) continue;
        if (typeof element.animate !== 'function') continue;

        const animation = element.animate(
          [
            { transform: `translate3d(${delta.x}px, ${delta.y}px, 0)` },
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
    // ResizeObserver runs before paint; retarget directly instead of scheduling
    // another React render that could expose a stale displacement for one frame.
    remeasureRef.current = measure;
    measure();
    return () => { remeasureRef.current = null; };
  });

  useEffect(() => {
    const cancelActiveAnimations = () => {
      for (const animation of activeAnimationsRef.current.values()) animation.cancel();
      activeAnimationsRef.current.clear();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') cancelActiveAnimations();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      observedRef.current?.observer.disconnect();
      observedRef.current = null;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      cancelActiveAnimations();
      previousRectsRef.current.clear();
    };
  }, []);
}
