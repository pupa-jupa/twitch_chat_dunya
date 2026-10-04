import { describe, expect, it } from 'vitest';
import {
  calculateMessageFlowDelta,
  readTransformTranslation,
  shouldAnimateMessageFlow,
} from './messageFlowMotion';

describe('message flow motion calculations', () => {
  it('calculates the compositor translation from previous to final geometry', () => {
    expect(calculateMessageFlowDelta(
      { left: 40, top: 180 },
      { left: 12, top: 124 },
    )).toEqual({ x: 28, y: 56 });
  });

  it('retargets from the current visual translation without jumping', () => {
    expect(calculateMessageFlowDelta(
      { left: 20, top: 100 },
      { left: 20, top: 72 },
      { x: 0, y: 11.5 },
    )).toEqual({ x: 0, y: 39.5 });
  });

  it('does not animate zero movement, reduced motion, or zero duration', () => {
    expect(shouldAnimateMessageFlow({ x: 0, y: 0 }, 320, false)).toBe(false);
    expect(shouldAnimateMessageFlow({ x: 0, y: 20 }, 320, true)).toBe(false);
    expect(shouldAnimateMessageFlow({ x: 0, y: 20 }, 0, false)).toBe(false);
    expect(shouldAnimateMessageFlow({ x: -12, y: 0 }, 320, false)).toBe(true);
  });

  it('reads the live translation from 2D and 3D compositor matrices', () => {
    expect(readTransformTranslation('none')).toEqual({ x: 0, y: 0 });
    expect(readTransformTranslation('matrix(1, 0, 0, 1, -12.5, 33)')).toEqual({ x: -12.5, y: 33 });
    expect(readTransformTranslation('matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 8, -4.25, 0, 1)'))
      .toEqual({ x: 8, y: -4.25 });
  });
});
