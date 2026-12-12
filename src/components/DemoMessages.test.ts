import { describe, expect, it } from 'vitest';
import type { ChatMessage } from '../types/chat';
import { applyDemoMessageOverrides, makeSpecialEvent, parseDemoEmotes } from './DemoMessages';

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
  it('preserves emote aliases, map order, word boundaries and Unicode offsets', () => {
    expect(parseDemoEmotes('🙂 Pog Kappa PogChamp _Kappa Kappa2')).toEqual([
      { id: '305954156', positions: [{ start: 12, end: 19 }, { start: 2, end: 4 }] },
      { id: '25', positions: [{ start: 6, end: 10 }] },
    ]);
  });

  it('creates a real raid preview instead of an unrelated random chat message', () => {
    const raid = makeSpecialEvent('raid');
    expect(raid.systemEvent).toBe('raid');
    expect(raid.message).toContain('25');
    expect(raid.displayName).toBe('FriendlyRaider');
  });
  it('rebuilds emote ranges when an injected preview message replaces the text', () => {
    const message = 'Следите за правилами чата! HeyGuys';
    const result = applyDemoMessageOverrides(BASE_MESSAGE, { message, isMod: true });

    expect(result.message).toBe(message);
    expect(result.emotes).toEqual(parseDemoEmotes(message));
    expect(result.emotes).not.toEqual(BASE_MESSAGE.emotes);
  });
});
