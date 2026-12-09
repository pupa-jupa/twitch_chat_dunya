import { describe, expect, it, vi } from 'vitest';
import { formatChatTimestamp } from './chatTimestamp';

const nativeClock = (timestamp: number) =>
  new Date(timestamp).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

describe('chat timestamp labels', () => {
  it('preserves the native Russian local hour and minute across a full day', () => {
    const base = Date.UTC(2025, 10, 2);
    for (let hour = 0; hour < 24; hour++) {
      const step = base + hour * 3_600_000;
      for (const timestamp of [step - 1, step, step + 59_999, step + 60_000]) {
        expect(formatChatTimestamp(timestamp)).toBe(nativeClock(timestamp));
      }
    }
  });

  it('preserves native labels for old messages, invalid dates and Date limits', () => {
    for (const stamp of [-8.64e15, Date.UTC(1890, 0, 1), -1, 0, 8.64e15, NaN, Infinity, -Infinity]) {
      expect(formatChatTimestamp(stamp)).toBe(nativeClock(stamp));
    }
  });

  it('preserves the original fallback when the Intl API is unavailable', () => {
    try {
      vi.stubGlobal('Intl', undefined);
      expect(formatChatTimestamp(0)).toBe(nativeClock(0));
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
