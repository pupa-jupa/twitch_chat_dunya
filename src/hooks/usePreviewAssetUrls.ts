import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { OverlayConfig } from '../types/chat';

export type PreviewAssetUrlKey = 'bubbleSkinCustomUrl' | 'messageDecorationCustomUrl' | 'chatFrameDecorationCustomUrl';

const CUSTOM_PRESETS = {
  bubbleSkinCustomUrl: 'bubbleSkinPreset',
  messageDecorationCustomUrl: 'messageDecorationPreset',
  chatFrameDecorationCustomUrl: 'chatFrameDecorationPreset',
} as const;

type PendingUrl = { value: string; previous: string; timer: ReturnType<typeof setTimeout> };

export function usePreviewAssetUrls(config: OverlayConfig) {
  const timers = useRef(new Map<PreviewAssetUrlKey, PendingUrl>());
  const [pending, setPending] = useState<ReadonlyMap<PreviewAssetUrlKey, PendingUrl>>(() => new Map());

  const flushAssetUrl = useCallback((key: PreviewAssetUrlKey) => {
    const entry = timers.current.get(key);
    if (!entry) return;
    clearTimeout(entry.timer);
    timers.current.delete(key);
    setPending(new Map(timers.current));
  }, []);

  const delayAssetUrl = useCallback((key: PreviewAssetUrlKey, oldValue: string, value: string) => {
    const current = timers.current.get(key);
    if (current) clearTimeout(current.timer);
    const previous = current?.value === oldValue ? current.previous : oldValue;
    timers.current.set(key, { value, previous, timer: setTimeout(() => flushAssetUrl(key), 300) });
    setPending(new Map(timers.current));
  }, [flushAssetUrl]);

  useEffect(() => {
    const entries = timers.current;
    return () => {
      for (const pending of entries.values()) clearTimeout(pending.timer);
      entries.clear();
    };
  }, []);

  const previewWithAssets = useMemo(() => {
    let result = config;
    for (const [key, { value, previous }] of pending) {
      if (config.theme !== 'kiku' && config[CUSTOM_PRESETS[key]] === 'custom' && config[key] === value && value !== previous) {
        if (result === config) result = { ...config };
        result[key] = previous;
      }
    }
    return result;
  }, [config, pending]);

  return { previewWithAssets, delayAssetUrl, flushAssetUrl };
}
