import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTwitchChatClient, type TwitchChatOptions, type TwitchSocket } from './twitchChatClient';

class FakeSocket implements TwitchSocket {
  readyState = 0;
  onopen: TwitchSocket['onopen'] = null;
  onmessage: TwitchSocket['onmessage'] = null;
  onerror: TwitchSocket['onerror'] = null;
  onclose: TwitchSocket['onclose'] = null;
  sent: string[] = [];
  send(value: string) { this.sent.push(value); }
  close() { this.readyState = 3; this.onclose?.call(this as unknown as WebSocket, new Event('close') as CloseEvent); }
  open() { this.readyState = 1; this.onopen?.call(this as unknown as WebSocket, new Event('open')); }
  receive(data: string) { this.onmessage?.call(this as unknown as WebSocket, new MessageEvent('message', { data })); }
}

function setup(options: Partial<TwitchChatOptions> = {}) {
  const sockets: FakeSocket[] = [];
  const emissions: number[] = [];
  const client = createTwitchChatClient({ channel: 'test', ...options }, snapshot => emissions.push(snapshot.messages.length), {
    createSocket: () => { const socket = new FakeSocket(); sockets.push(socket); return socket; },
  });
  client.connect();
  sockets[0]?.open();
  return { client, sockets, emissions };
}

function privmsg(id: string, text = 'Hello', login = 'alice', display = 'Alice') {
  return `@display-name=${display};id=${id} :${login}!${login}@host PRIVMSG #test :${text}`;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

describe('Twitch chat session', () => {
  it('clears all messages for a room-only CLEARCHAT', () => {
    const { client, sockets } = setup();
    sockets[0].receive(privmsg('one'));
    sockets[0].receive(':tmi.twitch.tv CLEARCHAT #test');
    expect(client.getSnapshot().messages).toEqual([]);
    client.dispose();
  });

  it('moderates by login even with a localized display name', () => {
    const { client, sockets } = setup();
    sockets[0].receive(privmsg('one', 'Hello', 'alice', 'ユーザー'));
    sockets[0].receive(privmsg('two', 'Hello', 'bob', 'Bob'));
    sockets[0].receive(':tmi.twitch.tv CLEARCHAT #test :alice');
    expect(client.getSnapshot().messages.map(message => message.id)).toEqual(['two']);
    client.dispose();
  });

  it('deduplicates redelivery and prevents a deleted message from returning', () => {
    const { client, sockets } = setup();
    sockets[0].receive(`${privmsg('one')}\r\n${privmsg('one')}`);
    expect(client.getSnapshot().messages).toHaveLength(1);
    sockets[0].receive('@target-msg-id=one :tmi.twitch.tv CLEARMSG #test :Hello');
    sockets[0].receive(privmsg('one'));
    expect(client.getSnapshot().messages).toHaveLength(0);
    client.dispose();
  });

  it('keeps deduplication bounded while preserving recent IDs', () => {
    const delivered: string[] = [];
    const { client, sockets } = setup({ maxMessages: 1, onMessage: message => delivered.push(message.id) });
    for (let i = 0; i < 2500; i++) sockets[0].receive(privmsg(String(i)));
    sockets[0].receive(privmsg('2499'));
    expect(client.getSnapshot().messages.map(message => message.id)).toEqual(['2499']);
    expect(delivered).toHaveLength(2500);
    sockets[0].receive(privmsg('0'));
    expect(client.getSnapshot().messages.map(message => message.id)).toEqual(['0']);
    expect(delivered).toHaveLength(2501);
    client.dispose();
  });

  it('keeps the connection and history when filter, limit and callback options change', () => {
    const { client, sockets } = setup();
    const delivered: string[] = [];
    sockets[0].receive(privmsg('one'));
    client.updateOptions({ channel: 'test', maxMessages: 2, hideBots: true, hideCommands: true, onMessage: message => delivered.push(message.id) });
    sockets[0].receive(privmsg('bot', 'Hello', 'nightbot', 'Bot'));
    sockets[0].receive(privmsg('command', '!hello'));
    sockets[0].receive(privmsg('two'));
    expect(sockets).toHaveLength(1);
    expect(client.getSnapshot().messages.map(message => message.id)).toEqual(['one', 'two']);
    expect(delivered).toEqual(['two']);
    client.dispose();
  });

  it.each([[0, 1], [-3, 1], [0.5, 1], [1e6, 200], [NaN, 50]])('bounds maxMessages %s to %s', (input, expected) => {
    const { client, sockets } = setup({ maxMessages: input });
    for (let i = 0; i < 250; i++) sockets[0].receive(privmsg(String(i)));
    expect(client.getSnapshot().messages).toHaveLength(expected);
    client.dispose();
  });

  it('confirms connection only after the configured room joins', () => {
    const { client, sockets } = setup();
    sockets[0].receive(':tmi.twitch.tv 001 justinfan123 :Welcome');
    expect(client.getSnapshot().status).toBe('connecting');
    sockets[0].receive(':tmi.twitch.tv ROOMSTATE #elsewhere');
    expect(client.getSnapshot().status).toBe('connecting');
    sockets[0].receive(':tmi.twitch.tv ROOMSTATE #test');
    expect(client.getSnapshot().status).toBe('connected');
    client.dispose();
  });

  it('replies to PING and processes remaining lines after malformed emotes', () => {
    const { client, sockets } = setup();
    sockets[0].receive(`PING :custom.twitch.tv\r\n@emotes=broken;id=one :alice!alice@host PRIVMSG #test :Hi\r\n${privmsg('two')}`);
    expect(sockets[0].sent).toContain('PONG :custom.twitch.tv');
    expect(client.getSnapshot().messages.map(message => message.id)).toEqual(['one', 'two']);
    client.dispose();
  });

  it('reconnects after unexpected close without clearing existing messages', () => {
    const { client, sockets } = setup();
    sockets[0].receive(privmsg('one'));
    sockets[0].close();
    vi.advanceTimersByTime(1000);
    expect(sockets).toHaveLength(2);
    sockets[1].open();
    expect(sockets[1].sent).toContain('JOIN #test');
    expect(client.getSnapshot().messages.map(message => message.id)).toEqual(['one']);
    client.dispose();
  });

  it('backs off repeated failures up to a finite delay cap', () => {
    const { client, sockets } = setup();
    for (const delay of [1000, 2000, 4000, 8000, 16000, 30000, 30000]) {
      const count = sockets.length;
      sockets[sockets.length - 1].close();
      vi.advanceTimersByTime(delay - 1);
      expect(sockets).toHaveLength(count);
      vi.advanceTimersByTime(1);
      expect(sockets).toHaveLength(count + 1);
    }
    client.dispose();
  });

  it('honors server RECONNECT once and ignores stale socket callbacks', () => {
    const { client, sockets } = setup();
    const stale = sockets[0].onmessage;
    sockets[0].receive(':tmi.twitch.tv RECONNECT');
    vi.advanceTimersByTime(1000);
    expect(sockets).toHaveLength(2);
    stale?.call(sockets[0] as unknown as WebSocket, new MessageEvent('message', { data: privmsg('stale') }));
    expect(client.getSnapshot().messages).toEqual([]);
    client.dispose();
  });

  it.each(['disconnect', 'dispose'] as const)('does not retry after %s', action => {
    const { client, sockets } = setup();
    sockets[0].close();
    client[action]();
    vi.advanceTimersByTime(120000);
    expect(sockets).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('changes channels without retaining an old retry or old messages', () => {
    const { client, sockets } = setup();
    sockets[0].receive(privmsg('one'));
    sockets[0].close();
    client.updateOptions({ channel: '#Other' });
    sockets[1].open();
    vi.advanceTimersByTime(1000);
    expect(sockets).toHaveLength(2);
    expect(sockets[1].sent).toContain('JOIN #other');
    expect(client.getSnapshot().messages).toEqual([]);
    client.dispose();
  });

  it('reports fatal join NOTICE without scheduling a retry loop', () => {
    const { client, sockets } = setup();
    sockets[0].receive('@msg-id=msg_channel_suspended :tmi.twitch.tv NOTICE #test :Suspended');
    expect(client.getSnapshot().status).toBe('error');
    vi.advanceTimersByTime(120000);
    expect(sockets).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
    client.dispose();
  });

  it('rejects invalid channels rather than sending an IRC command injection', () => {
    const { client, sockets } = setup({ channel: 'test\r\nJOIN #other' });
    expect(sockets).toHaveLength(0);
    expect(client.getSnapshot().status).toBe('error');
    client.dispose();
  });

  it('expires an unconfirmed join instead of hanging in connecting forever', () => {
    const { client, sockets } = setup();
    vi.advanceTimersByTime(15000);
    expect(sockets[0].readyState).toBe(3);
    expect(client.getSnapshot().status).toBe('error');
    client.dispose();
  });

  it('retries an open but unconfirmed join because silence does not prove the channel is invalid', () => {
    const { client, sockets } = setup();
    vi.advanceTimersByTime(16000);
    expect(sockets).toHaveLength(2);
    client.dispose();
  });

  it('resets backoff after a confirmed room join', () => {
    const { client, sockets } = setup();
    sockets[0].close();
    vi.advanceTimersByTime(1000);
    sockets[1].open();
    sockets[1].receive(':tmi.twitch.tv ROOMSTATE #test');
    sockets[1].close();
    vi.advanceTimersByTime(1000);
    expect(sockets).toHaveLength(3);
    client.dispose();
  });

  it('pings a joined socket and recovers if it stops returning PONG', () => {
    const { client, sockets } = setup();
    sockets[0].receive(':tmi.twitch.tv ROOMSTATE #test');
    vi.advanceTimersByTime(240000);
    expect(sockets[0].sent).toContain('PING :tmi.twitch.tv');
    vi.advanceTimersByTime(16000);
    expect(sockets).toHaveLength(2);
    client.dispose();
  });

  it('cancels a pending watchdog when the socket sends PONG', () => {
    const { client, sockets } = setup();
    sockets[0].receive(':tmi.twitch.tv ROOMSTATE #test');
    vi.advanceTimersByTime(240000);
    sockets[0].receive(':tmi.twitch.tv PONG tmi.twitch.tv :tmi.twitch.tv');
    vi.advanceTimersByTime(16000);
    expect(sockets).toHaveLength(1);
    expect(client.getSnapshot().status).toBe('connected');
    client.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('isolates old socket close/error events and ping ownership from a replacement', () => {
    const { client, sockets } = setup();
    const oldClose = sockets[0].onclose;
    const oldError = sockets[0].onerror;
    sockets[0].receive(':tmi.twitch.tv ROOMSTATE #test');
    client.updateOptions({ channel: 'other' });
    sockets[1].open();
    sockets[1].receive(':tmi.twitch.tv ROOMSTATE #other');
    oldClose?.call(sockets[0] as unknown as WebSocket, new Event('close') as CloseEvent);
    oldError?.call(sockets[0] as unknown as WebSocket, new Event('error'));
    vi.advanceTimersByTime(240000);
    expect(sockets).toHaveLength(2);
    expect(sockets[0].sent.filter(command => command.startsWith('PING'))).toEqual([]);
    expect(sockets[1].sent).toContain('PING :tmi.twitch.tv');
    expect(client.getSnapshot().status).toBe('connected');
    client.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('retries a socket constructor failure and a stalled connection attempt', () => {
    const sockets: FakeSocket[] = [];
    let attempts = 0;
    const client = createTwitchChatClient({ channel: 'test' }, () => undefined, {
      createSocket: () => {
        attempts++;
        if (attempts === 1) throw new Error('Offline');
        const socket = new FakeSocket(); sockets.push(socket); return socket;
      },
    });
    client.connect();
    expect(client.getSnapshot().status).toBe('error');
    vi.advanceTimersByTime(1000);
    expect(sockets).toHaveLength(1);
    vi.advanceTimersByTime(17000);
    expect(sockets).toHaveLength(2);
    client.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps manually disconnected sessions stopped on non-channel option changes', () => {
    const { client, sockets } = setup();
    client.disconnect();
    client.updateOptions({ channel: 'test', hideCommands: true });
    vi.advanceTimersByTime(60000);
    expect(sockets).toHaveLength(1);
    expect(client.getSnapshot().status).toBe('disconnected');
  });

  it('does not clear history when only channel casing or a leading # changes', () => {
    const { client, sockets } = setup();
    sockets[0].receive(privmsg('one'));
    client.updateOptions({ channel: ' #TEST ' });
    expect(sockets).toHaveLength(1);
    expect(client.getSnapshot().messages.map(message => message.id)).toEqual(['one']);
    client.dispose();
  });

  it('trims existing history immediately when the message limit is reduced', () => {
    const { client, sockets } = setup();
    sockets[0].receive(`${privmsg('one')}\r\n${privmsg('two')}\r\n${privmsg('three')}`);
    client.updateOptions({ channel: 'test', maxMessages: 1 });
    expect(sockets).toHaveLength(1);
    expect(client.getSnapshot().messages.map(message => message.id)).toEqual(['three']);
    client.dispose();
  });

  it('ignores messages and moderation from a different room', () => {
    const { client, sockets } = setup();
    sockets[0].receive(privmsg('one'));
    sockets[0].receive(`${privmsg('other').replace('#test', '#other')}\r\n:tmi.twitch.tv CLEARCHAT #other`);
    expect(client.getSnapshot().messages.map(message => message.id)).toEqual(['one']);
    client.dispose();
  });
});
