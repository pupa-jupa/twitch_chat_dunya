import assert from 'node:assert/strict';
import { it } from 'vitest';
import { DEFAULT_CONFIG } from '../types/chat';
import { getKikuTargetPatch, KIKU_EDIT_TARGETS } from '../utils/kikuComposition';
import { getKikuLayerOrder, moveKikuLayer, type KikuLayerId } from '../utils/kikuLayers';
import { splitKikuMessageText } from './KikuMessage';

it('checks every layer permutation, move and out-of-scope selection', () => {
  const layers: Record<'card' | 'scene', KikuLayerId[]> = {
    card: ['roleMarker', 'paw', 'nameplate', 'body'], scene: ['chat', 'frame'],
  };
  const ids = [...layers.card, ...layers.scene];
  for (const scope of ['card', 'scene'] as const) {
    const valid = layers[scope];
    const states = new Set<string>();
    function check(tokens: string[]) {
      const expected = [...new Set([...tokens.map(t => t.trim()).filter(t => valid.some(id => t === id)), ...valid])];
      const order = getKikuLayerOrder(scope, tokens.join(','));
      assert.deepEqual(order, expected);
      states.add(order.join(','));
      if (tokens.length < 5) for (const id of [...ids, '', 'unknown', ` ${valid[0]} `]) check([...tokens, id]);
    }
    check([]);
    assert.equal(states.size, scope === 'card' ? 24 : 2);
    for (const state of states) for (const id of ids) {
      const order = state.split(',');
      const index = order.indexOf(id);
      const last = order.length - 1;
      const positions = { front: 0, back: last, up: Math.max(0, index - 1), down: Math.min(last, index + 1) };
      for (const move of ['front', 'back', 'up', 'down'] as const) {
        const next = moveKikuLayer(scope, state, id, move).split(',');
        assert.equal(next.indexOf(id), index < 0 ? -1 : positions[move], `${state} / ${id} / ${move}`);
        assert.deepEqual(next.filter(x => x !== id), order.filter(x => x !== id));
        assert.equal(next.length, order.length);
      }
    }
  }
});

it('keeps all half-unit steps inside the independent limits of each pair of axes', () => {
  for (const { id } of KIKU_EDIT_TARGETS) {
    const limit = id === 'frame' ? 2000 : id === 'chat' ? 1000 : 200;
    const key = 'kiku' + id[0].toUpperCase() + id.slice(1) + 'Offset';
    for (let x = -limit - 1; x <= limit + 1; x += .5) {
      const rounded = (n: number) => Math.max(-limit, Math.min(limit, Math.floor(n + .5)));
      assert.deepEqual(getKikuTargetPatch(DEFAULT_CONFIG, id, x, -x), {
        [key + 'X']: rounded(x), [key + 'Y']: rounded(-x),
      });
    }
  }
});

it('cuts only between whole emotes and graphemes near the three-line threshold', () => {
  const tokens = ['x', ' ', '👩‍💻', 'e\u0301', '🇺🇦', 'Kappa'];
  for (const [size, capacity] of [[10, 130], [14.5, 90], [18, 72]]) {
    for (let n = capacity - 6; n <= capacity; n++) {
      for (const a of tokens) for (const b of tokens) for (const c of tokens) {
        const text = 'x'.repeat(n) + a + b + c;
        const positions = [];
        const allowed = new Set([n]);
        let index = n;
        for (const token of [a, b, c]) {
          if (token === 'Kappa') positions.push({ start: index, end: index + 4 });
          index += [...token].length;
          allowed.add(index);
        }
        const parts = splitKikuMessageText(text, size, [{ id: '25', positions }]);
        assert.equal(parts.join(''), text);
        assert.ok(parts.length >= 1 && parts.length <= 32);
        let end = 0;
        for (const part of parts) {
          end += [...part].length;
          assert.ok(part && (end < n || allowed.has(end)), JSON.stringify({ size, text, parts }));
        }
      }
    }
  }
});

it('preserves every pair of overlapping emotes and joined graphemes at a cut', () => {
  const tail = 'a e\u0301👩‍💻🇺🇦K';
  const size = [...tail].length;
  const intervals = Array.from({ length: size }, (_, start) =>
    Array.from({ length: size - start }, (_, i) => ({ start, end: start + i }))).flat();
  for (let prefix = 84; prefix <= 90; prefix++) {
    const text = 'x'.repeat(prefix) + tail;
    const allowed = new Set([0, 1, 2, 4, 7, 9, 10]);
    for (const a of intervals) for (const b of intervals) {
      const positions = [a, b].map(({ start, end }) => ({ start: start + prefix, end: end + prefix }));
      const parts = splitKikuMessageText(text, 14.5, [{ id: '25', positions }]);
      assert.equal(parts.join(''), text);
      let cut = 0;
      for (const part of parts) {
        cut += [...part].length;
        assert.ok(cut < prefix || allowed.has(cut - prefix));
        assert.ok(positions.every(range => cut <= range.start || cut > range.end));
      }
    }
  }
});
