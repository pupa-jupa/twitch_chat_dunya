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
  it('matches two standalone histories through filtering, overflow, moderation, retries and limit changes for fresh IDs', () => {
    const cats = { maxMessages: 3, hideBots: true, hideCommands: true };
    const kiku = { maxMessages: 8, hideBots: false, hideCommands: false };
    const accepted: string[] = [];
    const both = setup({ ...cats, secondary: kiku, onMessage: m => accepted.push(m.id) });
    const left = setup(cats), right = setup(kiku);
    const sessions = [both, left, right];
    const compare = () => {
      const snap = both.client.getSnapshot();
      expect(snap.messages).toEqual(left.client.getSnapshot().messages);
      expect(snap.secondaryMessages).toEqual(right.client.getSnapshot().messages);
    };
    const play = (...frames: string[]) => {
      for (const { sockets } of sessions) sockets.at(-1)!.receive(frames.join('\r\n'));
      compare();
    };
    play(privmsg('one'), privmsg('two', '2', 'bob'), privmsg('three', '3', 'bob'), privmsg('four'));
    const shared = both.client.getSnapshot();
    expect(shared.messages[0]).toBe(shared.secondaryMessages![1]);
    expect(accepted).toEqual(['one', 'two', 'three', 'four']);
    play('@target-msg-id=four :srv CLEARMSG #test :4', privmsg('four'));
    expect(both.client.getSnapshot().messages.map(m => m.id)).toEqual(['two', 'three']);
    play(...Array.from({ length: 2200 }, (_, i) => privmsg('blocked' + i, i % 2 ? '!help' : 'notice', 'nightbot')));
    expect(both.client.getSnapshot().messages).toHaveLength(2);
    play(privmsg('latest'), privmsg('from_bot', 'abc', 'nightbot'), privmsg('command', '!test'));
    play('@target-msg-id=command :srv CLEARMSG #test :!test');
    play(':srv CLEARCHAT #test :bob');
    play('@tmi-sent-ts=12;target-user-id=9 :srv CLEARCHAT #test :alice',
      '@id=late;tmi-sent-ts=11;user-id=9 :new!n@host PRIVMSG #test :old',
      '@id=after;tmi-sent-ts=13;user-id=9 :new!n@host PRIVMSG #test :new');
    play(':srv RECONNECT');
    vi.advanceTimersByTime(1100);
    for (const { sockets } of sessions) { expect(sockets).toHaveLength(2); sockets[1].open(); }
    play(privmsg('latest'), privmsg('last'), privmsg('extra', 'hey', 'nightbot'));
    both.client.updateOptions({ channel: 'test', ...kiku, secondary: cats });
    left.client.updateOptions({ channel: 'test', ...kiku });
    right.client.updateOptions({ channel: 'test', ...cats });
    compare();
    play(privmsg('visible'), privmsg('supplied', '!x'));
    play(':srv CLEARCHAT #test');
    play(privmsg('restart'));
    for (const { client } of sessions) client.updateOptions({ channel: 'next', ...cats, secondary: kiku });
    compare();
    for (const { client } of sessions) client.dispose();
  });

  it.each([true, false])('protects a retained ID in either view even after deduplication eviction (first hides %s)', hideCommands => {
    const { client, sockets: [socket] } = setup({
      maxMessages: 1, hideCommands, secondary: { maxMessages: 1, hideCommands: !hideCommands },
    });
    socket.receive(privmsg('kept'));
    socket.receive(Array.from({ length: 2100 }, (_, i) => privmsg(String(i), '!skip')).join('\r\n'));
    const before = client.getSnapshot();
    expect(before.messages[0].id).toBe(hideCommands ? 'kept' : '2099');
    expect(before.secondaryMessages![0].id).toBe(hideCommands ? '2099' : 'kept');
    socket.receive(privmsg('kept'));
    expect(client.getSnapshot()).toBe(before);
    socket.receive('@target-msg-id=kept :srv CLEARMSG #test :Hello');
    const after = client.getSnapshot();
    expect([...after.messages, ...after.secondaryMessages!].map(m => m.id)).toEqual(['2099']);
    socket.receive(privmsg('kept'));
    expect(client.getSnapshot()).toBe(after);
    client.dispose();
  });

  it('moderates shared undated rows once and resets both views on channel change', () => {
    const { client, sockets: [socket] } = setup({ secondary: { hideBots: true } });
    socket.receive('@tmi-sent-ts=10 :srv CLEARCHAT #test :alice');
    socket.receive(privmsg('after'));
    socket.receive('@tmi-sent-ts=10 :srv CLEARCHAT #test');
    expect(client.getSnapshot().messages.map(m => m.id)).toEqual(['after']);
    expect(client.getSnapshot().secondaryMessages).toEqual(client.getSnapshot().messages);
    socket.receive('@tmi-sent-ts=11 :srv CLEARCHAT #test :alice');
    expect(client.getSnapshot()).toMatchObject({ messages: [], secondaryMessages: [] });
    socket.receive(privmsg('again'));
    client.updateOptions({ channel: 'next', secondary: { hideCommands: true } });
    expect(client.getSnapshot()).toMatchObject({ messages: [], secondaryMessages: [] });
    client.dispose();
  });

  it('finishes moderation and PING before propagating an observer failure', () => {
    const { client, sockets: [socket] } = setup({ onMessage: () => { throw Error('observer'); } });
    expect(() => socket.receive([privmsg('one'), ':srv CLEARCHAT #test', 'PING :server'].join('\r\n'))).toThrow('observer');
    expect(socket.sent).toContain('PONG :server');
    expect(client.getSnapshot().messages).toEqual([]);
    client.dispose();
  });

  it('only accepts the channel parameter, never a matching string in the body', () => {
    const { client, sockets: [socket] } = setup();
    socket.receive(':srv PRIVMSG guest :#test');
    expect(client.getSnapshot().status).toBe('connecting');
    socket.receive(':srv PRIVMSG :#test');
    expect(client.getSnapshot().status).toBe('connecting');
    socket.receive(':srv 366 guest #TEST :End of names');
    expect(client.getSnapshot().status).toBe('connected');
    socket.receive(privmsg('one'));
    socket.receive('@target-msg-id=one :srv CLEARMSG guest :#test');
    expect(client.getSnapshot().messages.map(m => m.id)).toEqual(['one']);
    client.dispose();
  });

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

  it('preserves replay order across a long quiet tail, refreshed tombstone and explicit reset', () => {
    const { client, sockets } = setup({ hideCommands: true });
    const input = sockets[0];
    input.receive(Array.from({ length: 4002 }, (_, i) => privmsg(String(i), '!hidden')).join('\r\n'));
    // IDs 2002..4001 remain; refreshing the oldest protects it past the next eviction.
    input.receive('@target-msg-id=2002 :srv CLEARMSG #test :removed');
    input.receive(privmsg('4002', '!hidden'));
    input.receive([privmsg('2002'), privmsg('2003'), privmsg('4002')].join('\r\n'));
    expect(client.getSnapshot().messages.map(m => m.id)).toEqual(['2003']);
    client.disconnect();
    client.connect();
    sockets[1].open();
    sockets[1].receive(privmsg('2002'));
    expect(client.getSnapshot().messages.map(m => m.id)).toEqual(['2002']);
    client.dispose();
  });

  it('deduplicates a retained ID even when hidden traffic ages it out of the replay window', () => {
    const onMessage = vi.fn();
    const { client, sockets } = setup({ hideCommands: true, onMessage });
    sockets[0].receive(privmsg('kept'));
    sockets[0].receive(Array.from({ length: 2000 }, (_, index) => privmsg(`hidden-${index}`, '!hide')).join('\r\n'));
    sockets[0].receive(privmsg('kept'));
    expect(client.getSnapshot().messages.map(message => message.id)).toEqual(['kept']);
    expect(onMessage).toHaveBeenCalledTimes(1);
    client.dispose();
  });

  it('keeps moderation tombstones without publishing unchanged history', () => {
    const { client, sockets, emissions } = setup();
    sockets[0].receive(privmsg('kept'));
    const before = client.getSnapshot();
    emissions.length = 0;
    sockets[0].receive([
      ':tmi.twitch.tv CLEARCHAT #test :BoB',
      '@target-msg-id=missing :tmi.twitch.tv CLEARMSG #test :Deleted',
      privmsg('missing'),
    ].join('\r\n'));
    expect(client.getSnapshot()).toBe(before);
    expect(emissions).toEqual([]);
    sockets[0].receive(':tmi.twitch.tv CLEARCHAT #test');
    sockets[0].receive(':tmi.twitch.tv CLEARCHAT #test');
    expect(emissions).toEqual([0]);
    client.dispose();
  });

  it.each([':Alice', ''])('keeps cleared retained IDs through automatic reconnect (%s)', target => {
    const { client, sockets } = setup({ hideCommands: true });
    sockets[0].receive(privmsg('cleared'));
    sockets[0].receive(Array.from({ length: 2000 }, (_, index) => privmsg(`hidden-${index}`, '!hide')).join('\r\n'));
    const clear = target ? `:tmi.twitch.tv CLEARCHAT #test ${target}` : ':tmi.twitch.tv CLEARCHAT #test';
    sockets[0].receive(`${clear}\r\n${privmsg('cleared')}`);
    expect(client.getSnapshot().messages).toEqual([]);
    sockets[0].close();
    vi.advanceTimersByTime(1000);
    sockets[1].open();
    sockets[1].receive(privmsg('cleared'));
    expect(client.getSnapshot().status).toBe('connected');
    expect(client.getSnapshot().messages).toEqual([]);
    client.dispose();
  });

  it('refreshes a moderation tombstone independently of its original message age', () => {
    const { client, sockets, emissions } = setup({ hideCommands: true });
    const socket = sockets[0];
    socket.receive(privmsg('cleared'));
    socket.receive(Array.from({ length: 1999 }, (_, index) => privmsg(`old-${index}`, '!hide')).join('\r\n'));
    socket.receive('@target-msg-id=cleared :tmi.twitch.tv CLEARMSG #test :Deleted');
    socket.receive(privmsg('fresh-hidden', '!hide'));
    emissions.length = 0;
    socket.receive(privmsg('cleared'));
    expect(client.getSnapshot().messages).toEqual([]);
    expect(emissions).toEqual([]);

    socket.receive(Array.from({ length: 1999 }, (_, index) => privmsg(`new-${index}`, '!hide')).join('\r\n'));
    socket.receive(privmsg('cleared'));
    expect(client.getSnapshot().messages.map(message => message.id)).toEqual(['cleared']);
    socket.receive('@target-msg-id=cleared :tmi.twitch.tv CLEARMSG #test :Deleted again');
    client.updateOptions({ channel: 'other' });
    sockets[1].open();
    sockets[1].receive(privmsg('cleared').replace('#test', '#other'));
    expect(client.getSnapshot().messages.map(message => message.id)).toEqual(['cleared']);
    client.dispose();
  });

  it('publishes a frame once while applying lines and callbacks in order', () => {
    const delivered: string[][] = [];
    const { client, sockets, emissions } = setup({
      maxMessages: 2,
      onMessage: () => { delivered.push(client.getSnapshot().messages.map(message => message.id)); },
    });
    sockets[0].receive(':tmi.twitch.tv ROOMSTATE #test');
    emissions.length = 0;
    sockets[0].receive([
      privmsg('one'),
      privmsg('two'),
      '@target-msg-id=one :tmi.twitch.tv CLEARMSG #test :Deleted',
      'PING :custom.twitch.tv',
      privmsg('three'),
      privmsg('four'),
    ].join('\r\n'));
    expect(delivered).toEqual([['one'], ['one', 'two'], ['two', 'three'], ['three', 'four']]);
    expect(sockets[0].sent).toContain('PONG :custom.twitch.tv');
    expect(emissions).toEqual([2]);
    client.dispose();
  });

  it.each(['switch', 'dispose'])('stops an old frame when a message callback requests %s', action => {
    const delivered: string[] = [];
    const { client, sockets, emissions } = setup({
      onMessage: message => {
        delivered.push(message.id);
        if (action === 'switch') client.updateOptions({ channel: 'other' });
        else client.dispose();
      },
    });
    sockets[0].receive(':tmi.twitch.tv ROOMSTATE #test');
    emissions.length = 0;
    sockets[0].receive([privmsg('one'), privmsg('stale')].join('\r\n'));
    expect(delivered).toEqual(['one']);
    expect(client.getSnapshot().messages).toEqual([]);
    expect(emissions).toEqual(action === 'switch' ? [0] : []);
    client.dispose();
  });

  it('does not restore stale history when a message updater switches channels', () => {
    const { client, sockets } = setup();
    sockets[0].receive(privmsg('old'));
    client.setMessages(messages => {
      client.updateOptions({ channel: 'other' });
      return messages;
    });
    expect(client.getSnapshot().messages).toEqual([]);
    expect(sockets[0].readyState).toBe(3);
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

describe('time and identity of IRC moderation', () => {
  const msg = (id: string, ts?: string, login = 'alice', uid = '101') =>
    `@id=${id};user-id=${uid}${ts === undefined ? '' : ';tmi-sent-ts=' + ts} :${login}!u@host PRIVMSG #test :hello`;
  const clear = (ts?: string, target = '', uid = '') =>
    `@room-id=1;target-user-id=${uid}${ts === undefined ? '' : ';tmi-sent-ts=' + ts} :tmi.twitch.tv CLEARCHAT #test${target ? ' :' + target : ''}`;

  it('agrees with the maximum applicable cutoff for every two-clear history across two names and IDs', () => {
    const ids = ['', '1', '2'];
    const clears = [1, 2].flatMap(time => ['', 'x', 'y'].flatMap(login => ids.map(id => ({ time, login, id }))));
    let failures = 0, first: string[] | undefined;
    for (const a of clears) for (const b of clears) for (const login of ['x', 'y']) for (const id of ids) {
      const matches = (c: typeof a) => c.id && id ? c.id === id : c.login ? c.login === login : !c.id;
      const events = [a, b];
      const cutoff = (n: number) => Math.max(0, ...events.slice(0, n).filter(matches).map(c => c.time));
      const final = cutoff(2);
      const { client, sockets: [socket] } = setup();
      const expected = new Set<string>();
      const lines: string[] = [];
      for (let n = 0; n <= 2; n++) {
        for (const time of [undefined, 1, 2, 3]) {
          const key = n + '-' + time;
          if (time === undefined ? cutoff(n) === final : time > final) expected.add(key);
          lines.push(msg(key, time?.toString(), login, id));
        }
        if (n < 2) lines.push(clear(String(events[n].time), events[n].login, events[n].id));
      }
      socket.receive(lines.join('\r\n'));
      const actual = new Set(client.getSnapshot().messages.map(m => m.id));
      client.dispose();
      for (const key of new Set([...expected, ...actual])) if (actual.has(key) !== expected.has(key)) {
        first ??= [JSON.stringify({ a, b, login, id, key }), 'expected visible = ' + expected.has(key)];
        failures++;
      }
    }
    expect(failures, first?.join(' ')).toBe(0);
  });

  it('gives the same surviving IDs for all 24 permutations without sorting unaffected rows', () => {
    // Include a tie: clear at T wins because IRC supplies no sub-millisecond sequence.
    const messages = [msg('old', '99'), msg('same', '100'), msg('new', '101')];
    for (const a of [0, 1, 2, 3]) for (const b of [0, 1, 2, 3]) for (const c of [0, 1, 2, 3]) {
      const order = [a, b, c];
      if (new Set(order).size !== 3) continue;
      order.push([0, 1, 2, 3].find(n => !order.includes(n))!);
      const { client, sockets } = setup();
      sockets[0].receive(order.map(i => [...messages, clear('100')][i]).join('\r\n'));
      expect(client.getSnapshot().messages.map(m => m.id), String(order)).toEqual(['new']);
      client.dispose();
    }
  });

  it('does not apply an already-observed or regressing clear to a later undated delivery', () => {
    const { client, sockets } = setup();
    sockets[0].receive([clear('90'), msg('untimed'), clear('90'), clear('89'), msg('past', '89')].join('\r\n'));
    expect(client.getSnapshot().messages.map(m => m.id)).toEqual(['untimed']);
    client.dispose();
  });

  it.each(['', 'junk', '1.5', '-1', '0', '1e15', '8640000000000001', '9007199254740991', '9007199254740992'])('never orders moderation using an invalid server tag %j or a local clock', invalid => {
    const { client, sockets } = setup();
    sockets[0].receive([msg('old', '900'), clear(invalid), msg('missing'), msg('also-old', '1'), clear('300'), msg('undated', invalid), msg('new', '310')].join('\r\n'));
    expect(client.getSnapshot().messages.map(m => m.id)).toEqual(['undated', 'new']);
    client.dispose();
  });

  it('uses stable author IDs across renames and keeps other owners of reused logins', () => {
    const { client, sockets } = setup();
    sockets[0].receive([msg('alias', '2', 'previous'), msg('other', '2', 'current', '202'), clear('6', 'current', '101'),
      msg('late', '3', 'another'), msg('late-untagged', '3', 'current', ''), msg('later-untagged', '8', 'current', '')].join('\r\n'));
    expect(client.getSnapshot().messages.map(m => m.id)).toEqual(['other', 'later-untagged']);
    client.dispose();
  });

  it('survives automatic reconnect only in the same subscription and keeps ordinary callback order', () => {
    const delivered: string[] = [];
    const { client, sockets } = setup({ onMessage: m => delivered.push(m.id) });
    sockets[0].receive([clear('100', 'alice', '101'), msg('old', '90'), msg('b', '400', 'bob', '202'), msg('a', '200')].join('\r\n'));
    sockets[0].close(); vi.advanceTimersByTime(1000); sockets[1].open();
    sockets[1].receive([msg('replay-old', '80'), msg('post', '102')].join('\r\n'));
    client.updateOptions({ channel: 'second', onMessage: m => delivered.push(m.id) });
    sockets[2].open(); sockets[2].receive(msg('other-room', '30').replace('#test', '#second'));
    expect(delivered).toEqual(['b', 'a', 'post', 'other-room']);
    expect(client.getSnapshot().messages.map(m => m.id)).toEqual(['other-room']);
    client.dispose();
  });

  it('caps actor bookkeeping independently of room clears and exact message tombstones', () => {
    const { client, sockets } = setup();
    sockets[0].receive([clear('8'), '@target-msg-id=deleted :tmi.twitch.tv CLEARMSG #test :x'].join('\r\n'));
    for (let n = 0; n < 2200; n++) sockets[0].receive(clear('20', 'user' + n, String(n + 1)));
    sockets[0].receive([msg('too-old', '7', 'user0', '1'), msg('aged-out', '11', 'user0', '1'),
      msg('still-retained', '11', 'user2199', '2200'), msg('deleted', '30', 'other', '9999')].join('\r\n'));
    expect(client.getSnapshot().messages.map(m => m.id)).toEqual(['aged-out']);
    client.dispose();
  });
});
