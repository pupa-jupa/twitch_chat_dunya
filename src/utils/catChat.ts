type CatSides = { right: ReadonlyMap<string, boolean>; next: boolean };

export const INITIAL_CAT_WINDOW = 4;

export const PEARL_NAME_COLOR = '#201e36';
export const PEARL_CLOUD_COLOR = '#edf1ff';

export function nextCatWindow(limit: number, live: number, firstClipped: number) {
  if (firstClipped < 0) return live > limit ? Math.min(live, limit * 2) : limit;
  return firstClipped + 2 < limit ? Math.max(INITIAL_CAT_WINDOW, firstClipped + 1) : limit;
}

export function placeCats(messages: readonly { id: string }[], previous?: CatSides): CatSides {
  const right = new Map<string, boolean>();
  const anchor = previous ? messages.findIndex(m => previous.right.has(m.id)) : -1;
  let next = previous?.next ?? false;
  if (previous && anchor >= 0) next = previous.right.get(messages[anchor].id) !== (anchor % 2 === 1);
  for (const { id } of messages) {
    const side = previous?.right.get(id) ?? next;
    right.set(id, side);
    next = !side;
  }
  return { right, next: right.size > 0 && next };
}
