import type { ChatMessage, OverlayConfig } from '../types/chat';

export function messageLifetimeMs(config: OverlayConfig, message: ChatMessage) {
  return config.hideAfter * 1000 * (message.systemEvent ? Math.max(1, config.eventDurationMultiplier) : 1);
}

export function getMessageAnimationTimingFunction(preset: 'soft' | 'snap' | 'arcade', reducedMotion: boolean): string {
  if (reducedMotion) return 'linear';
  if (preset === 'snap') return 'cubic-bezier(0.2,0,0,1)';
  if (preset === 'arcade') return 'cubic-bezier(0.34,1.56,0.64,1)';
  return 'ease';
}
