import { useLayoutEffect, useRef, useState } from 'react';
import type { ChatMessage, OverlayConfig } from '../types/chat';
import { INITIAL_CAT_WINDOW, nextCatWindow } from '../utils/catChat';
import { messageLifetimeMs } from '../utils/messageAnimation';

function tiltFactor(box: HTMLElement, rowWidth: number, isName: boolean) {
  const x = box.offsetLeft, w = box.offsetWidth, h = box.offsetHeight;
  if (!w || !h) return 1;
  const maxBubbleAmplitude = 2;
  const maxRadians = (isName ? 7 + .8 * maxBubbleAmplitude : .8) * Math.PI / 180;
  const horizontal = (Math.min(x, rowWidth - x - w) - 1) / ((isName ? .8 : 1) * h);
  const vertical = isName ? (box.offsetTop - Math.ceil(1.6 * maxBubbleAmplitude)) / (.77 * w) : maxRadians;
  return Math.max(0, Math.min(1, Math.min(horizontal, vertical) / maxRadians));
}

export function useCatWindow<T extends ChatMessage>(
  messages: T[], config: OverlayConfig, starts: ReadonlyMap<string, number>,
) {
  const [limit, setLimit] = useState(INITIAL_CAT_WINDOW);
  const mounted = useRef(new Set<string>());
  const enabled = config.layoutTemplate === 'catBubble';
  const bento = config.layoutStyle === 'bento';
  const now = Date.now();
  let live = 0;
  const bounded = enabled && !bento && messages.length > limit && typeof ResizeObserver !== 'undefined';
  const cards = !bounded ? messages : messages.filter(message => {
    const lifetime = messageLifetimeMs(config, message);
    if (lifetime && starts.get(message.id)! + lifetime <= now) return mounted.current.has(message.id);
    return ++live <= limit;
  });
  const active = enabled && cards.length > 0;
  useLayoutEffect(() => {
    if (active) return;
    mounted.current.clear();
    setLimit(INITIAL_CAT_WINDOW);
  }, [active]);

  function measure(list: HTMLElement, shells: HTMLElement[], targets: Set<HTMLElement>) {
    mounted.current.clear();
    for (const child of list.children) mounted.current.add((child as HTMLElement).dataset.chatMessageId!);
    targets.add(list);
    const start = list.scrollTop, end = start + list.clientHeight;
    const layout = shells.map(shell => {
      const viewport = shell.querySelector<HTMLElement>('.cat-viewport')!;
      const row = shell.querySelector<HTMLElement>('.cat-row')!;
      const name = shell.querySelector<HTMLElement>('.cat-name')!;
      const cloud = shell.querySelector<HTMLElement>('.cat-cloud')!;
      targets.add(row);
      targets.add(name);
      const height = row.offsetHeight, available = viewport.clientHeight, top = shell.offsetTop;
      return {
        row, viewport, name, swing: tiltFactor(name, row.clientWidth, true), lean: tiltFactor(cloud, row.clientWidth, false),
        cropped: top < start - 1 || top + available > end + 1,
        scale: available && height > available ? String(available / height) : '',
      };
    });
    return () => {
      if (start === end) return;
      for (const { row, viewport, scale, name, swing, lean, cropped } of layout) {
        name.style.setProperty('--swing', swing < 1 ? String(swing) : '');
        row.style.setProperty('--lean', lean < 1 ? String(lean) : '');
        row.style.scale = scale;
        viewport.toggleAttribute('data-cropped', cropped);
      }
      if (bento) return;
      const next = layout.length || live ? nextCatWindow(limit, live, layout.findIndex(item => item.cropped)) : INITIAL_CAT_WINDOW;
      if (limit !== next) setLimit(next);
    };
  }
  return { cards, measure: active ? measure : undefined };
}
