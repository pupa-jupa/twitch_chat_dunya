import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, type ChatMessage } from '../types/chat';
import { ChatMessageItem } from './ChatMessage';
import { collapseSameUserMessages, collapseSpamMessages } from './ChatOverlay';
import { parseDemoEmotes } from './DemoMessages';
import { getMessageDisplayFlags } from '../utils/overlayConfigTools';

const message: ChatMessage = {
  id: 'first', username: 'viewer', displayName: 'Viewer', color: '#ffffff',
  message: 'hello', badges: [], emotes: [], timestamp: 100,
  isSubscriber: false, isMod: false, isVip: false, isBroadcaster: false, isAction: false,
};

describe('message aggregation identity and events', () => {
  it('uses the latest delivery identity so a repeated message can reappear after auto-hide', () => {
    const latest = { ...message, id: 'latest', timestamp: 200 };
    const [collapsed] = collapseSpamMessages([message, latest], true);
    expect(collapsed.id).toBe('latest');
    expect(collapsed.timestamp).toBe(200);
    expect(collapsed.spamCount).toBe(2);
  });

  it('uses the latest identity when a user adds text to an already displayed group', () => {
    const latest = { ...message, id: 'latest', message: 'again', timestamp: 200 };
    const [collapsed] = collapseSameUserMessages([message, latest], true);
    expect(collapsed.id).toBe('latest');
    expect(collapsed.message).toBe('hello / again');
  });

  it('keeps subscription and Bits events as separate cards even when the text repeats', () => {
    const sub = { ...message, systemEvent: 'sub' as const };
    const bits = { ...message, id: 'bits', systemEvent: 'bits' as const, bitsAmount: 100 };
    expect(collapseSpamMessages([sub, bits], true)).toHaveLength(2);
  });
});

describe('Unicode emote positions', () => {
  it('uses code points when demo text starts with an emoji', () => {
    expect(parseDemoEmotes('🙂 Kappa')).toEqual([{ id: '25', positions: [{ start: 2, end: 6 }] }]);
  });

  it('recognizes an emote-only message whose emote name uses an astral character', () => {
    const input = { ...message, message: '🙂', emotes: [{ id: '25', positions: [{ start: 0, end: 0 }] }] };
    expect(getMessageDisplayFlags(input, DEFAULT_CONFIG).isEmoteOnly).toBe(true);
  });

  it('keeps Twitch emotes aligned after a Kiku continuation containing emoji', () => {
    const text = `${'🙂'.repeat(100)} Kappa`;
    const input = { ...message, message: text, emotes: [{ id: '25', positions: [{ start: 101, end: 105 }] }] };
    const markup = renderToStaticMarkup(<ChatMessageItem message={input} config={{ ...DEFAULT_CONFIG, layoutTemplate: 'kikuChat' }} />);
    expect(markup.includes('alt="Kappa"')).toBe(true);
    expect(markup.includes('alt="" title=""')).toBe(false);
  });
});
