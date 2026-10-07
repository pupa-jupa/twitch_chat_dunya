// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, type ChatMessage, type OverlayConfig } from '../types/chat';
import { ChatMessageItem } from './ChatMessage';

const message: ChatMessage = {
  id: 'failed-emote-message',
  username: 'alice',
  displayName: 'Alice',
  color: '#ffffff',
  message: 'Hello Kappa world',
  badges: [],
  emotes: [{ id: '25', positions: [{ start: 6, end: 10 }] }],
  timestamp: 1_700_000_000_000,
  isSubscriber: false,
  isMod: false,
  isVip: false,
  isBroadcaster: false,
  isAction: false,
};

const config: OverlayConfig = { ...DEFAULT_CONFIG, hideAfter: 0, animationIn: 'none', animationOut: 'none', showTimestamp: false };
let container: HTMLDivElement;
let root: Root;
let errors: unknown[];

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  errors = [];
  root = createRoot(container, { onUncaughtError: error => { errors.push(error); } });
});

afterEach(async () => {
  await act(async () => { root.unmount(); });
  container.remove();
  vi.unstubAllGlobals();
});

async function render(showEmotes: boolean, nextMessage = message, configPatch: Partial<typeof config> = {}) {
  await act(async () => { root.render(<ChatMessageItem message={nextMessage} config={{ ...config, showEmotes, ...configPatch }} />); });
}

async function failEmote() {
  const image = container.querySelector<HTMLImageElement>('img[alt="Kappa"]');
  expect(image).not.toBeNull();
  await act(async () => { image!.dispatchEvent(new Event('error')); });
}

describe('emote image failure reconciliation', () => {
  it('preserves fallback text through disabling emotes, clearing and reappearing messages', async () => {
    await render(true);
    await failEmote();
    expect(container.textContent).toContain('Hello Kappa world');
    expect(container.querySelector('img[alt="Kappa"]')).toBeNull();

    await render(false);
    expect(errors).toEqual([]);
    expect(container.textContent).toContain('Hello Kappa world');

    await act(async () => { root.render(null); });
    expect(container.textContent).toBe('');
    await render(true);
    expect(container.querySelector('img[alt="Kappa"]')).not.toBeNull();
    await failEmote();
    await act(async () => { root.render(null); });
    expect(errors).toEqual([]);
    expect(container.textContent).toBe('');
    await render(false);
    expect(container.textContent).toContain('Hello Kappa world');
  });

  it('attempts a new emote source at the same position after the previous source fails', async () => {
    await render(true);
    await failEmote();
    await render(true, { ...message, emotes: [{ id: '1902', positions: [{ start: 6, end: 10 }] }] });
    expect(container.querySelector<HTMLImageElement>('img[alt="Kappa"]')?.src)
      .toBe('https://static-cdn.jtvnw.net/emoticons/v2/1902/default/dark/1.0');
    expect(errors).toEqual([]);
  });

  it('highlights mentions before and after emotes with Unicode code-point offsets', async () => {
    const input = {
      ...message,
      message: '🙂 @alice Kappa @alice',
      emotes: [{ id: '25', positions: [{ start: 9, end: 13 }] }],
    };
    await render(true, input, { streamerName: 'alice', highlightMentions: true });
    expect([...container.querySelectorAll('.message-mention-token')].map(node => node.textContent)).toEqual(['@alice', '@alice']);
    expect(container.querySelector('img[alt="Kappa"]')).not.toBeNull();
    await failEmote();
    expect(container.textContent).toContain('🙂 @alice Kappa @alice');
    expect(container.querySelectorAll('.message-mention-token')).toHaveLength(2);
    await render(false, input, { streamerName: 'alice', highlightMentions: true });
    expect(container.querySelectorAll('.message-mention-token')).toHaveLength(2);
    expect(errors).toEqual([]);
  });

  it('emphasizes the first text word while retaining following emote images', async () => {
    await render(true, message, { bodyEmphasis: 'firstWord' });
    const emphasized = [...container.querySelectorAll('span')].find(node => node.textContent === 'Hello' && node.style.fontWeight === '800');
    expect(emphasized).toBeDefined();
    expect(container.querySelector('img[alt="Kappa"]')).not.toBeNull();
  });
});
