import { describe, expect, it } from 'vitest';
import { getKikuLayerOrder, moveKikuLayer, normalizeKikuLayerOrder, type KikuLayerId, type KikuLayerMove } from './kikuLayers';

describe('Kiku layer order', () => {
  it.each([undefined, null, 42, [], {}, true, 'unknown,frame,chat'])('recovers invalid card layer input: %j', value => {
    expect(getKikuLayerOrder('card', value)).toEqual(['roleMarker', 'paw', 'nameplate', 'body']);
  });

  it('keeps the first occurrence of known layers and appends missing card parts', () => {
    expect(getKikuLayerOrder('card', ' body,unknown,nameplate,body,chat, paw ')).toEqual(['body', 'nameplate', 'paw', 'roleMarker']);
    expect(normalizeKikuLayerOrder('card', 'nameplate,nameplate')).toBe('nameplate,roleMarker,paw,body');
  });

  it('keeps scene layers separate from card layers', () => {
    expect(getKikuLayerOrder('scene', 'body,frame,frame')).toEqual(['frame', 'chat']);
    expect(normalizeKikuLayerOrder('scene', null)).toBe('chat,frame');
  });

  it.each([
    ['nameplate', 'up', 'roleMarker,nameplate,paw,body'],
    ['nameplate', 'down', 'roleMarker,paw,body,nameplate'],
    ['nameplate', 'front', 'nameplate,roleMarker,paw,body'],
    ['nameplate', 'back', 'roleMarker,paw,body,nameplate'],
    ['roleMarker', 'up', 'roleMarker,paw,nameplate,body'],
    ['roleMarker', 'front', 'roleMarker,paw,nameplate,body'],
    ['body', 'down', 'roleMarker,paw,nameplate,body'],
    ['body', 'back', 'roleMarker,paw,nameplate,body'],
    ['frame', 'front', 'roleMarker,paw,nameplate,body'],
  ] as const)('moves %s %s with literal front-to-back positions', (id, move, expected) => {
    expect(moveKikuLayer('card', undefined, id, move)).toBe(expected);
  });

  it('moves scene layers toward the front or back', () => {
    expect(moveKikuLayer('scene', 'chat,frame', 'frame', 'up')).toBe('frame,chat');
    expect(moveKikuLayer('scene', 'frame,chat', 'frame', 'down')).toBe('chat,frame');
  });

  it('preserves each card layer exactly once through repeated movement', () => {
    const ids: KikuLayerId[] = ['roleMarker', 'paw', 'nameplate', 'body'];
    const moves: KikuLayerMove[] = ['up', 'down', 'front', 'back'];
    let order = 'body,body,invalid';
    for (const id of ids) {
      for (const move of moves) {
        order = moveKikuLayer('card', order, id, move);
        expect(order.split(',').sort()).toEqual(['body', 'nameplate', 'paw', 'roleMarker']);
      }
    }
  });
});
