import type { OverlayConfig } from '../types/chat';

/** Shared only when option order, values and visible labels are identical across panels. */
export const commonSelectChoices = {
  messageShadow: [
    { value: 'none', label: 'Нет' },
    { value: 'soft', label: 'Мягкая' },
    { value: 'deep', label: 'Глубокая' },
    { value: 'glow', label: 'Свечение' },
    { value: 'whiteGlow', label: 'Белое свечение' },
  ],
  messagePattern: [
    { value: 'none', label: 'Нет' },
    { value: 'dots', label: 'Точки' },
    { value: 'scanlines', label: 'Scanlines' },
    { value: 'diagonal', label: 'Диагональ' },
  ],
  usernameColor: [
    { value: 'twitch', label: 'Цвет Twitch' },
    { value: 'custom', label: 'Свой цвет' },
  ],
  textShadow: [
    { value: 'none', label: 'Нет' },
    { value: 'dark', label: 'Тёмная' },
    { value: 'glow', label: 'Свечение' },
  ],
  motionPreset: [
    { value: 'soft', label: 'Soft' },
    { value: 'snap', label: 'Snap' },
    { value: 'arcade', label: 'Arcade' },
  ],
  revealSequence: [
    { value: 'whole', label: 'Целиком' },
    { value: 'staggered', label: 'По частям' },
  ],
  particleMode: [
    { value: 'off', label: 'Off' },
    { value: 'roles', label: 'Роли' },
    { value: 'events', label: 'События' },
    { value: 'all', label: 'Все' },
  ],
  linkHandling: [
    { value: 'show', label: 'Показывать' },
    { value: 'hide', label: 'Скрывать' },
    { value: 'replace', label: 'Заменять' },
  ],
  animationOut: [
    { value: 'none', label: 'Нет' },
    { value: 'fadeOut', label: 'Затухание' },
    { value: 'slideOutLeft', label: 'Влево' },
    { value: 'slideOutRight', label: 'Вправо' },
    { value: 'shrinkOut', label: 'Сжатие' },
  ],
} as const satisfies Partial<{ [K in keyof OverlayConfig]: ReadonlyArray<{ value: OverlayConfig[K]; label: string }> }>;
