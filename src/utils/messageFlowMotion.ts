export interface MessageFlowPoint {
  left: number;
  top: number;
}

export interface MessageFlowTranslation {
  x: number;
  y: number;
}

const MOTION_EPSILON = 0.01;

export function readTransformTranslation(transform: string): MessageFlowTranslation {
  if (!transform || transform === 'none') return { x: 0, y: 0 };

  const values = transform.slice(transform.indexOf('(') + 1, transform.lastIndexOf(')'))
    .split(',')
    .map(value => Number.parseFloat(value.trim()));

  if (transform.startsWith('matrix3d(') && values.length === 16) {
    return { x: values[12] || 0, y: values[13] || 0 };
  }
  if (transform.startsWith('matrix(') && values.length === 6) {
    return { x: values[4] || 0, y: values[5] || 0 };
  }
  return { x: 0, y: 0 };
}

export function calculateMessageFlowDelta(
  previous: MessageFlowPoint,
  next: MessageFlowPoint,
  currentTranslation: MessageFlowTranslation = { x: 0, y: 0 },
): MessageFlowTranslation {
  return {
    x: previous.left - next.left + currentTranslation.x,
    y: previous.top - next.top + currentTranslation.y,
  };
}

export function shouldAnimateMessageFlow(
  delta: MessageFlowTranslation,
  durationMs: number,
  reducedMotion: boolean,
): boolean {
  return !reducedMotion && durationMs > 0 && (
    Math.abs(delta.x) > MOTION_EPSILON || Math.abs(delta.y) > MOTION_EPSILON
  );
}
