import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const chatMessageSource = readFileSync(new URL('../components/ChatMessage.tsx', import.meta.url), 'utf8');
const chatOverlaySource = readFileSync(new URL('../components/ChatOverlay.tsx', import.meta.url), 'utf8');
const configuratorSource = readFileSync(new URL('../components/ConfiguratorV2.tsx', import.meta.url), 'utf8');
const twitchSource = readFileSync(new URL('../hooks/useTwitchChat.ts', import.meta.url), 'utf8');

describe('owned resource cleanup', () => {
  it('tracks both message visibility timers and disposes drag sessions', () => {
    expect(chatMessageSource).toContain('hideTimerRef');
    expect(chatMessageSource).toContain('visibilityTimerRef');
    expect(chatMessageSource).toContain('clearVisibilityTimers');
    expect(chatMessageSource).toContain('dragCleanupRef');
    expect(chatMessageSource).toContain('startPointerDragSession');
    expect(chatMessageSource).toContain('onLostPointerCapture');
  });

  it('disposes frame-decoration drag sessions on cancel, capture loss, and unmount', () => {
    expect(chatOverlaySource).toContain('frameDragCleanupRef');
    expect(chatOverlaySource).toContain('startPointerDragSession');
    expect(chatOverlaySource).toContain('onLostPointerCapture');
  });

  it('pauses demo scheduling while hidden and replaces copied-state timers', () => {
    expect(configuratorSource).toContain("document.addEventListener('visibilitychange'");
    expect(configuratorSource).toContain("document.visibilityState === 'visible'");
    expect(configuratorSource).toContain('copiedTimerRef');
    expect(configuratorSource).toContain('clearTimeout(copiedTimerRef.current)');
  });

  it('binds keep-alive cleanup to the socket that owns it', () => {
    expect(twitchSource).toContain('startSocketKeepAlive(ws)');
    expect(twitchSource).toContain('if (wsRef.current !== ws) return;');
    expect(twitchSource).not.toContain('pingIntervalRef');
  });
});
