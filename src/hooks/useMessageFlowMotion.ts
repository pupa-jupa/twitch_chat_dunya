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

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const elements = getMessageElements(container);
    const elementSet = new Set(elements);
    const nextRects = new Map<string, MessageFlowPoint>();
    const layoutKeyChanged = previousLayoutKeyRef.current !== options.layoutKey;
    const revisionChanged = previousRevisionRef.current !== options.layoutRevision;
    const isInitialMeasurement = previousLayoutKeyRef.current === null;
    const shouldRetarget = !isInitialMeasurement && (layoutKeyChanged || revisionChanged);
    const durationMs = layoutKeyChanged ? options.entryDurationMs : options.layoutDurationMs;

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
      if (!shouldRetarget) continue;

      const previousPoint = previousRectsRef.current.get(messageId);
      if (!previousPoint) continue;

      const activeAnimation = activeAnimationsRef.current.get(element);
      const currentTranslation = activeAnimation
        ? readTransformTranslation(getComputedStyle(element).transform)
        : { x: 0, y: 0 };
      const delta = calculateMessageFlowDelta(previousPoint, nextPoint, currentTranslation);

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
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      cancelActiveAnimations();
      previousRectsRef.current.clear();
    };
  }, []);
}
