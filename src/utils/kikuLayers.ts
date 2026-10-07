export type KikuLayerId = 'roleMarker' | 'paw' | 'nameplate' | 'body' | 'chat' | 'frame';
export type KikuLayerScope = 'card' | 'scene';
export type KikuLayerMove = 'up' | 'down' | 'front' | 'back';

/** Metadata and serialized order both run from the foreground to the background. */
export const KIKU_CARD_LAYERS = [
  { id: 'roleMarker', label: 'Значок роли' },
  { id: 'paw', label: 'Лапка' },
  { id: 'nameplate', label: 'Плашка имени' },
  { id: 'body', label: 'Плашка сообщения' },
] as const satisfies readonly { id: KikuLayerId; label: string }[];

export const KIKU_SCENE_LAYERS = [
  { id: 'chat', label: 'Область чата' },
  { id: 'frame', label: 'Рамка' },
] as const satisfies readonly { id: KikuLayerId; label: string }[];

export const KIKU_LAYER_FIELDS = {
  card: 'kikuCardLayerOrder',
  scene: 'kikuSceneLayerOrder',
} as const;

export const DEFAULT_KIKU_CARD_LAYER_ORDER = KIKU_CARD_LAYERS.map(layer => layer.id).join(',');
export const DEFAULT_KIKU_SCENE_LAYER_ORDER = KIKU_SCENE_LAYERS.map(layer => layer.id).join(',');

export function getKikuLayerOrder(scope: KikuLayerScope, value: unknown): KikuLayerId[] {
  const defaults: KikuLayerId[] = (scope === 'card' ? KIKU_CARD_LAYERS : KIKU_SCENE_LAYERS).map(layer => layer.id);
  const order: KikuLayerId[] = [];
  if (typeof value === 'string') {
    for (const token of value.split(',')) {
      const id = token.trim() as KikuLayerId;
      if (defaults.includes(id) && !order.includes(id)) order.push(id);
    }
  }
  for (const id of defaults) {
    if (!order.includes(id)) order.push(id);
  }
  return order;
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
