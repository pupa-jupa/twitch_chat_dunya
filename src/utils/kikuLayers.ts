const layers = {
  card: ['roleMarker', 'paw', 'nameplate', 'body'],
  scene: ['chat', 'frame'],
} as const;
export type KikuLayerScope = keyof typeof layers;
export type KikuLayerId<S extends KikuLayerScope = KikuLayerScope> = typeof layers[S][number];
export type KikuLayerMove = 'up' | 'down' | 'front' | 'back';

export const KIKU_LAYER_FIELDS = {
  card: 'kikuCardLayerOrder',
  scene: 'kikuSceneLayerOrder',
} as const;

export const DEFAULT_KIKU_CARD_LAYER_ORDER = layers.card.join(',');
export const DEFAULT_KIKU_SCENE_LAYER_ORDER = layers.scene.join(',');

export function getKikuLayerOrder<S extends KikuLayerScope>(scope: S, value: unknown): KikuLayerId<S>[] {
  const defaults: readonly KikuLayerId<S>[] = layers[scope];
  if (typeof value !== 'string' || value === (scope === 'card' ? DEFAULT_KIKU_CARD_LAYER_ORDER : DEFAULT_KIKU_SCENE_LAYER_ORDER)) {
    return [...defaults];
  }
  const order: KikuLayerId<S>[] = [];
  for (const [token] of value.matchAll(/[^,]+/g)) {
    const id = token.trim() as KikuLayerId<S>;
    if (defaults.includes(id) && !order.includes(id)) order.push(id);
    if (order.length === defaults.length) return order;
  }
  return order.concat(defaults.filter(id => !order.includes(id)));
}

export function normalizeKikuLayerOrder(scope: KikuLayerScope, value: unknown): string {
  return getKikuLayerOrder(scope, value).join(',');
}

export function moveKikuLayer(scope: KikuLayerScope, value: unknown, id: KikuLayerId, move: KikuLayerMove): string {
  const order = getKikuLayerOrder(scope, value);
  const index = order.indexOf(id);
  if (index < 0) return order.join(',');
  const target = move === 'front' ? 0
    : move === 'back' ? order.length - 1
      : move === 'up' ? Math.max(0, index - 1)
        : Math.min(order.length - 1, index + 1);
  order.splice(index, 1);
  order.splice(target, 0, id);
  return order.join(',');
}
