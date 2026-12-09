import { editorMenus } from './editorEnumMenus';
import type { OverlayConfig } from '../types/chat';

/** Shared only when option order, values and visible labels are identical across panels. */
export const commonSelectChoices = {
  messageShadow: editorMenus.messageShadow,
  messagePattern: editorMenus.messagePattern,
  usernameColor: editorMenus.usernameColor,
  textShadow: editorMenus.textShadow,
  motionPreset: editorMenus.motionPreset,
  revealSequence: editorMenus.revealSequence,
  particleMode: editorMenus.particleMode,
  linkHandling: editorMenus.linkHandling,
  animationOut: editorMenus.animationOut,
} as const satisfies Partial<{ [K in keyof OverlayConfig]: ReadonlyArray<{ value: OverlayConfig[K]; label: string }> }>;
