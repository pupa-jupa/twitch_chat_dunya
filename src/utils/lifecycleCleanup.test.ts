import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const chatMessageSource = readFileSync(new URL('../components/ChatMessage.tsx', import.meta.url), 'utf8');
const chatOverlaySource = readFileSync(new URL('../components/ChatOverlay.tsx', import.meta.url), 'utf8');
const assetDragSource = readFileSync(new URL('../hooks/useAssetDrag.ts', import.meta.url), 'utf8');
const configuratorSource = readFileSync(new URL('../components/ConfiguratorV2.tsx', import.meta.url), 'utf8');

describe('owned resource cleanup', () => {
  it('tracks both message visibility timers and disposes drag sessions', () => {
    expect(chatMessageSource).toContain('hideTimerRef');
    expect(chatMessageSource).toContain('visibilityTimerRef');
    expect(chatMessageSource).toContain('clearVisibilityTimers');
    expect(chatMessageSource).toContain('useAssetDrag(');
  });

  it('shares capture, cancellation and teardown between frame and card decorations', () => {
    expect(chatOverlaySource).toContain('useAssetDrag(');
    expect(assetDragSource).toContain('startPointerDragSession');
    expect(assetDragSource).toContain('onLostPointerCapture');
    expect(assetDragSource).toContain('useLayoutEffect(() => stop');
  });

  it('pauses demo scheduling while hidden and replaces copied-state timers', () => {
    expect(configuratorSource).toContain("document.addEventListener('visibilitychange'");
    expect(configuratorSource).toContain("document.visibilityState === 'visible'");
    expect(configuratorSource).toContain('copiedTimerRef');
    expect(configuratorSource).toContain('clearTimeout(copiedTimerRef.current)');
  });

});
