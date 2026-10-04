import { describe, expect, it } from 'vitest';
import type { ChatMessage } from '../types/chat';
import { applyDemoMessageOverrides, parseDemoEmotes } from './DemoMessages';

const BASE_MESSAGE: ChatMessage = {
  id: 'base',
  username: 'random',
  displayName: 'Random',
  color: '#ffffff',
  message: 'Kappa старый текст',
  badges: [],
  emotes: parseDemoEmotes('Kappa старый текст'),
  timestamp: 1,
  isSubscriber: false,
  isMod: false,
  isVip: false,
  isBroadcaster: false,
  isAction: false,
};

describe('demo message overrides', () => {
  it('rebuilds emote ranges when an injected preview message replaces the text', () => {
    const message = 'Следите за правилами чата! HeyGuys';
    const result = applyDemoMessageOverrides(BASE_MESSAGE, { message, isMod: true });

    expect(result.message).toBe(message);
    expect(result.emotes).toEqual(parseDemoEmotes(message));
    expect(result.emotes).not.toEqual(BASE_MESSAGE.emotes);
  });
});
