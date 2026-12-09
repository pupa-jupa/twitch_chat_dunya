import { useLayoutEffect, useRef } from 'react';
import type { OverlayConfig } from '../types/chat';
import { buildOverlayUrl } from '../utils/overlayUrl';

type Slot = { key: string; start: number; end: number };
type Projection = { base: string; config: OverlayConfig; length: number; slot?: Slot };
const LIMIT = 8192;

// An edit to one existing finite number cannot add, remove or reorder other search parameters.
function changedNumber(before: OverlayConfig, after: OverlayConfig) {
  const keys = Object.keys(before) as (keyof OverlayConfig)[], next = Object.keys(after);
  if (keys.length !== next.length) return;
  let changed: keyof OverlayConfig | undefined;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (k !== next[i]) return;
    if (Object.is(before[k], after[k])) continue;
    if (changed || typeof before[k] !== 'number' || typeof after[k] !== 'number' || !Number.isFinite(before[k]) || !Number.isFinite(after[k])) return;
    changed = k;
  }
  return changed;
}

function locate(input: HTMLInputElement, key: string, oldValue: number): Slot | undefined {
  const orig = input.value, query = orig.indexOf('?') + 1, marker = key + '=';
  const at = orig.startsWith(marker, query) ? query : orig.indexOf('&' + marker, query) + 1;
  if (!query || !at) return;
  const start = at + marker.length, sep = orig.indexOf('&', start), end = sep < 0 ? orig.length : sep;
  if (orig.slice(start, end) !== new URLSearchParams([[key, String(oldValue)]]).toString().slice(marker.length)) return;
  return { key, start, end };
}

/** The edit store owns config. This native read-only view owns no separate serialized megabyte string. */
export function useObsLinkView(base: string, config: OverlayConfig) {
  const input = useRef<HTMLInputElement>(null), prefix = useRef<HTMLSpanElement>(null);
  const last = useRef<Projection | null>(null);
  useLayoutEffect(() => {
    const el = input.current, label = prefix.current;
    if (!el || !label) return;
    const prev = last.current;
    const key = prev && prev.base === base && prev.length > LIMIT && el !== el.ownerDocument.activeElement
      ? changedNumber(prev.config, config) : undefined;
    const slot = key && prev ? (prev.slot?.key === key ? prev.slot : locate(el, key, prev.config[key] as number)) : undefined;
    let length: number;
    if (slot && prev) {
      const value = new URLSearchParams([[slot.key, String(config[slot.key as keyof OverlayConfig])]]).toString().slice(slot.key.length + 1);
      length = prev.length + value.length - (slot.end - slot.start);
      el.setRangeText(value, slot.start, slot.end, 'preserve');
      el.setSelectionRange(length, length); // .value assignment also collapses the old selection at the end.
      slot.end = slot.start + value.length;
      if (slot.start < 256 || length <= LIMIT) label.textContent = length > LIMIT ? el.value.slice(0, 256) + '…' : '';
    } else {
      const url = buildOverlayUrl(base, config);
      if (el.value !== url) el.value = url;
      length = url.length;
      label.textContent = length > LIMIT ? url.slice(0, 256) + '…' : '';
    }
    if (length > LIMIT) el.setAttribute('data-long-obs-url', 'true');
    else el.removeAttribute('data-long-obs-url');
    last.current = { base, config, length, slot };
  }, [base, config]);
  return { input, prefix };
}
