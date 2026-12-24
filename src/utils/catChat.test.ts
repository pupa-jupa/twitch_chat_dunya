import { expect, it } from 'vitest';
import { MAX_MESSAGES } from '../types/chat';
import { INITIAL_CAT_WINDOW, nextCatWindow, placeCats } from './catChat';

function orders(ids: string[]): string[][] {
  return [[], ...ids.flatMap(id => orders(ids.filter(x => x !== id)).map(tail => [id, ...tail]))];
}

it('checks every old placement and ordered subset of four unique message IDs', () => {
  const histories = orders(['a', 'b', 'c', 'd']);
  let checked = 0;
  for (const old of histories) {
    for (let bits = 0; bits < 2 ** old.length; bits++) {
      const wasRight = (id: string) => Boolean(bits & (1 << old.indexOf(id)));
      const right = new Map(old.map(id => [id, wasRight(id)]));
      const next = old.length > 0 && !wasRight(old[old.length - 1]);
      for (const ids of histories) {
        const result = placeCats(ids.map(id => ({ id })), { right, next });
        const fail = () => { throw Error(JSON.stringify({ old, bits, ids, sides: [...result.right], next: result.next })); };
        if (result.right.size !== ids.length || result.right === right) fail();
        for (const [i, id] of ids.entries()) {
          const side = result.right.get(id);
          if (typeof side !== 'boolean') fail();
          if (old.includes(id)) {
            if (side !== wasRight(id)) fail();
          } else if (i > 0) {
            if (side === result.right.get(ids[i - 1])) fail();
          } else {
            const shared = ids.find(x => old.includes(x));
            if (shared === undefined ? side !== next :
              (side === wasRight(shared)) !== (ids.indexOf(shared) % 2 === 0)) fail();
          }
        }
        if (result.next !== (ids.length > 0 && !result.right.get(ids[ids.length - 1]))) fail();
        if (right.size !== old.length || old.some(id => right.get(id) !== wasRight(id))) fail();
        checked++;
      }
    }
  }
  expect(checked).toBe(41_145);
});

it('carries alternation across a single-slot history and treats arbitrary IDs as opaque', () => {
  let plan: ReturnType<typeof placeCats> | undefined;
  for (const [index, id] of ['__proto__', '', 'constructor', '🐾', '\u001f'].entries()) {
    plan = placeCats([{ id }], plan);
    expect([...plan.right]).toEqual([[id, index % 2 === 1]]);
  }
});

it('reaches a stable window showing every fitting live message for every supported history length', () => {
  const maxChanges = Math.ceil(Math.log2(MAX_MESSAGES / INITIAL_CAT_WINDOW)) + 1;
  let checked = 0;
  for (let live = 0; live <= MAX_MESSAGES; live++) {
    for (let fit = 0; fit <= live; fit++) {
      for (let initial = INITIAL_CAT_WINDOW; initial <= MAX_MESSAGES; initial++) {
        let limit = initial;
        for (let step = 0; ; step++) {
          const firstClipped = fit < Math.min(live, limit) ? fit : -1;
          const next = nextCatWindow(limit, live, firstClipped);
          if (step > maxChanges || next < INITIAL_CAT_WINDOW || next > MAX_MESSAGES || !Number.isInteger(next)) {
            throw Error(JSON.stringify({ initial, live, fit, limit, next, step }));
          }
          if (next === limit) {
            if (limit < fit || (fit < live && (limit === fit || limit > Math.max(INITIAL_CAT_WINDOW, fit + 2)))) {
              throw Error(JSON.stringify({ initial, live, fit, limit }));
            }
            break;
          }
          limit = next;
        }
        checked++;
      }
    }
  }
  expect(checked).toBe(3_999_297);
});
