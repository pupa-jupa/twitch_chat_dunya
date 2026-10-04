import { describe, expect, it } from 'vitest';
import * as resources from './resourceLifecycle';

function delta(x: number, y: number, scale: number, mirrored = false) {
  const calculate = (resources as unknown as {
    getPreviewDragDelta?: (x: number, y: number, scale: number, mirrored?: boolean) => { x: number; y: number };
  }).getPreviewDragDelta;
  expect(calculate).toBeDefined();
  return calculate!(x, y, scale, mirrored);
}

describe('preview drag coordinates', () => {
  it('moves an asset by canvas pixels at half-size preview', () => {
    expect(delta(25, -10, 0.5)).toEqual({ x: 50, y: -20 });
  });
  it('compensates zoom and mirrors only the horizontal SMS offset', () => {
    expect(delta(40, 20, 2, true)).toEqual({ x: -20, y: 10 });
  });
  it('uses a safe unscaled fallback if a preview measurement is not ready', () => {
    expect(delta(5, 8, 0)).toEqual({ x: 5, y: 8 });
  });
});
