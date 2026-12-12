import type { OverlayConfig } from '../types/chat';
import { createDragOffsetUpdater, startPointerDragSession, type PointerListenerTarget } from './resourceLifecycle';

export type KikuEditTarget = 'frame' | 'chat' | 'nameplate' | 'body' | 'roleMarker' | 'paw' | 'flower';
type OffsetKey = Extract<keyof OverlayConfig, `kiku${string}Offset${'X' | 'Y'}`>;
export interface KikuCompositionEditor {
  enabled: boolean;
  selectedTarget: KikuEditTarget | null;
  onSelectTarget: (target: KikuEditTarget) => void;
  dragging?: boolean;
  onDragChange?: (dragging: boolean) => void;
}
export interface KikuEditingProps {
  kikuEditor?: KikuCompositionEditor;
  onUpdateConfig?: (patch: Partial<OverlayConfig>) => void;
  previewScale?: number;
}

export const KIKU_EDIT_TARGETS: ReadonlyArray<{ id: KikuEditTarget; label: string; xKey: OffsetKey; yKey: OffsetKey; limit: number }> = [
  { id: 'frame', label: 'Рамка и чат', xKey: 'kikuFrameOffsetX', yKey: 'kikuFrameOffsetY', limit: 2000 },
  { id: 'chat', label: 'Область чата', xKey: 'kikuChatOffsetX', yKey: 'kikuChatOffsetY', limit: 1000 },
  { id: 'nameplate', label: 'Плашка имени', xKey: 'kikuNameplateOffsetX', yKey: 'kikuNameplateOffsetY', limit: 200 },
  { id: 'body', label: 'Плашка сообщения', xKey: 'kikuBodyOffsetX', yKey: 'kikuBodyOffsetY', limit: 200 },
  { id: 'roleMarker', label: 'Значок роли', xKey: 'kikuRoleMarkerOffsetX', yKey: 'kikuRoleMarkerOffsetY', limit: 200 },
  { id: 'paw', label: 'Лапка', xKey: 'kikuPawOffsetX', yKey: 'kikuPawOffsetY', limit: 200 },
  { id: 'flower', label: 'Цветочек', xKey: 'kikuFlowerOffsetX', yKey: 'kikuFlowerOffsetY', limit: 200 },
];

export function getKikuTargetOffsets(config: OverlayConfig, target: KikuEditTarget): { x: number; y: number } {
  const metadata = KIKU_EDIT_TARGETS.find(item => item.id === target)!;
  return { x: config[metadata.xKey], y: config[metadata.yKey] };
}

export function boundKikuOffset(value: number, limit: number): number {
  return Number.isFinite(value) ? Math.round(Math.max(-limit, Math.min(limit, value))) || 0 : 0;
}

export function getKikuTargetPatch(_config: OverlayConfig, target: KikuEditTarget, x: number, y: number): Partial<OverlayConfig> {
  const metadata = KIKU_EDIT_TARGETS.find(item => item.id === target)!;
  return { [metadata.xKey]: boundKikuOffset(x, metadata.limit), [metadata.yKey]: boundKikuOffset(y, metadata.limit) };
}

export function getKikuResetPatch(target: KikuEditTarget): Partial<OverlayConfig> {
  const metadata = KIKU_EDIT_TARGETS.find(item => item.id === target)!;
  return { [metadata.xKey]: 0, [metadata.yKey]: 0 };
}

export interface KikuScreenMatrix { a: number; b: number; c: number; d: number }

export function getKikuLocalDelta(x: number, y: number, matrix: KikuScreenMatrix): { x: number; y: number } {
  const determinant = matrix.a * matrix.d - matrix.b * matrix.c;
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-8) return { x, y };
  return { x: (matrix.d * x - matrix.c * y) / determinant, y: (matrix.a * y - matrix.b * x) / determinant };
}

export function getKikuTargetAvailability(target: KikuEditTarget, mode: OverlayConfig['kikuSceneMode']): boolean {
  return target !== 'frame' || mode === 'transparent';
}

let activeCompositionDrag: (() => void) | null = null;

export function startKikuCompositionDrag(
  events: PointerListenerTarget,
  owner: Pick<Element, 'setPointerCapture' | 'releasePointerCapture' | 'hasPointerCapture'>,
  start: { pointerId: number; clientX: number; clientY: number },
  matrix: KikuScreenMatrix,
  config: OverlayConfig,
  target: KikuEditTarget,
  onUpdate: (patch: Partial<OverlayConfig>) => void,
  onStop?: () => void,
): () => void {
  activeCompositionDrag?.();
  const { xKey, yKey, limit } = KIKU_EDIT_TARGETS.find(item => item.id === target)!;
  const base = { x: config[xKey], y: config[yKey] };
  const move = createDragOffsetUpdater(base, event => {
    const delta = getKikuLocalDelta(event.clientX - start.clientX, event.clientY - start.clientY, matrix);
    return { x: boundKikuOffset(base.x + delta.x, limit), y: boundKikuOffset(base.y + delta.y, limit) };
  }, ({ x, y }) => onUpdate({ [xKey]: x, [yKey]: y }));
  const stop = startPointerDragSession(events, move, {
    pointerId: start.pointerId,
    captureTarget: owner,
    onStop() {
      if (activeCompositionDrag === stop) activeCompositionDrag = null;
      onStop?.();
    },
  });
  activeCompositionDrag = stop;
  return stop;
}
