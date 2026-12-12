// @vitest-environment jsdom
import { act, StrictMode, useLayoutEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TwitchChatOptions, TwitchSocket } from '../utils/twitchChatClient';
import { useTwitchChat } from './useTwitchChat';

class ControlledSocket implements TwitchSocket {
  static instances: ControlledSocket[] = [];
  readyState = 0;
  onopen: TwitchSocket['onopen'] = null;
  onmessage: TwitchSocket['onmessage'] = null;
  onerror: TwitchSocket['onerror'] = null;
  onclose: TwitchSocket['onclose'] = null;
  sent: string[] = [];

  constructor(readonly url: string) { ControlledSocket.instances.push(this); }
  send(value: string) { this.sent.push(value); }
  close() {
    this.readyState = 3;
    this.onclose?.call(this as unknown as WebSocket, new Event('close') as CloseEvent);
  }
  open() {
    this.readyState = 1;
    this.onopen?.call(this as unknown as WebSocket, new Event('open'));
  }
  receive(data: string) {
    this.onmessage?.call(this as unknown as WebSocket, new MessageEvent('message', { data }));
  }
  captureCallbacks() {
    const { onopen, onmessage, onerror, onclose } = this;
    const socket = this as unknown as WebSocket;
    return (data: string) => {
      onopen?.call(socket, new Event('open'));
      onmessage?.call(socket, new MessageEvent('message', { data }));
      onerror?.call(socket, new Event('error'));
      onclose?.call(socket, new Event('close') as CloseEvent);
    };
  }
}

it('never commits the previous history under the next channel', async () => {
  const seen: string[][] = [];
  function Observer({ channel }: { channel: string }) {
    const { messages } = useTwitchChat({ channel });
    useLayoutEffect(() => { seen.push([channel, ...messages.map(m => m.id)]); });
    return null;
  }
  await act(async () => root!.render(<Observer channel="test" />));
  const socket = ControlledSocket.instances[0];
  await join(socket);
  await act(async () => socket.receive(privmsg('old')));
  await act(async () => root!.render(<Observer channel="new" />));
  expect(seen).toContainEqual(['test', 'old']);
  expect(seen).toContainEqual(['new']);
  expect(seen).not.toContainEqual(['new', 'old']);
});

function ChatProbe({ options }: { options: TwitchChatOptions }) {
  const chat = useTwitchChat(options);
  return <>
    <output aria-label="Connection status">{chat.status}</output>
    <ol>{chat.messages.map(message => <li key={message.id} data-id={message.id}>{message.message}</li>)}</ol>
    <button onClick={chat.connect}>Connect</button>
    <button onClick={chat.disconnect}>Disconnect</button>
    <button onClick={() => chat.setMessages(messages => messages.slice(1))}>Remove oldest</button>
    <button onClick={() => chat.setMessages([])}>Clear</button>
  </>;
}

let container: HTMLDivElement;
let root: Root | null;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('WebSocket', ControlledSocket);
  ControlledSocket.instances = [];
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await unmount();
  container.remove();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function render(options: TwitchChatOptions = { channel: 'test' }, strict = false) {
  await act(async () => {
    root!.render(strict ? <StrictMode><ChatProbe options={options} /></StrictMode> : <ChatProbe options={options} />);
  });
}

async function unmount() {
  if (!root) return;
  await act(async () => { root!.unmount(); });
  root = null;
}

async function click(label: string) {
  const button = [...container.querySelectorAll('button')].find(node => node.textContent === label);
  expect(button).toBeDefined();
  await act(async () => { button!.click(); });
}

function privmsg(id: string, text = id, login = 'alice', channel = 'test') {
  return `@display-name=Alice;id=${id} :${login}!${login}@host PRIVMSG #${channel} :${text}`;
}

async function join(socket: ControlledSocket, channel = 'test') {
  await act(async () => {
    socket.open();
    socket.receive(`:tmi.twitch.tv ROOMSTATE #${channel}`);
  });
}

function messageIds() {
  return [...container.querySelectorAll('li')].map(node => node.dataset.id);
}

function status() { return container.querySelector('output')?.textContent; }

describe('useTwitchChat React session lifecycle', () => {
  it('leaves one live connection under StrictMode and delivers each message once', async () => {
    const delivered: string[] = [];
    await render({ channel: 'test', onMessage: message => delivered.push(message.id) }, true);
    const sockets = ControlledSocket.instances;
    expect(sockets.filter(socket => socket.readyState !== 3)).toHaveLength(1);
    expect(sockets.length).toBeGreaterThan(1);
    const socket = sockets[sockets.length - 1];
    await join(socket);
    await act(async () => { socket.receive(`${privmsg('one')}\r\n${privmsg('one')}`); });
    expect(status()).toBe('connected');
    expect(messageIds()).toEqual(['one']);
    expect(delivered).toEqual(['one']);
    await unmount();
    expect(sockets.every(item => item.readyState === 3)).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('switches rooms without old history, stale callbacks or an old pending retry', async () => {
    const delivered: string[] = [];
    const onMessage: TwitchChatOptions['onMessage'] = message => delivered.push(message.id);
    await render({ channel: 'test', onMessage });
    const old = ControlledSocket.instances[0];
    const replayOld = old.captureCallbacks();
    await join(old);
    await act(async () => { old.receive(privmsg('old')); old.close(); });
    expect(messageIds()).toEqual(['old']);

    await render({ channel: 'Other', onMessage });
    expect(messageIds()).toEqual([]);
    expect(status()).toBe('connecting');
    const replacement = ControlledSocket.instances[1];
    await join(replacement, 'other');
    await act(async () => {
      replayOld(`${privmsg('stale')}\r\n:tmi.twitch.tv CLEARCHAT #test`);
      replacement.receive(privmsg('new', 'New room', 'alice', 'other'));
      vi.advanceTimersByTime(1000);
    });
    expect(ControlledSocket.instances).toHaveLength(2);
    expect(old.readyState).toBe(3);
    expect(replacement.sent).toContain('JOIN #other');
    expect(status()).toBe('connected');
    expect(messageIds()).toEqual(['new']);
    expect(container.querySelector('li')?.textContent).toBe('New room');
    expect(delivered).toEqual(['old', 'new']);
  });

  it('updates filters and trims the visible limit without replacing the session', async () => {
    await render({ channel: 'test', maxMessages: 5 });
    const socket = ControlledSocket.instances[0];
    await join(socket);
    await act(async () => { socket.receive(`${privmsg('one')}\r\n${privmsg('two')}\r\n${privmsg('three')}`); });

    await render({ channel: 'test', maxMessages: 2 });
    expect(messageIds()).toEqual(['two', 'three']);
    await render({ channel: 'test', maxMessages: 2, hideBots: true });
    await act(async () => { socket.receive(privmsg('bot', 'Bot message', 'nightbot')); });
    expect(messageIds()).toEqual(['two', 'three']);
    await render({ channel: 'test', maxMessages: 2, hideBots: true, hideCommands: true });
    await act(async () => {
      socket.receive(`${privmsg('command', '!hello')}\r\n${privmsg('four')}`);
    });
    expect(messageIds()).toEqual(['three', 'four']);
    expect(ControlledSocket.instances).toHaveLength(1);
    expect(status()).toBe('connected');

    await render({ channel: 'test', maxMessages: 2, hideBots: false, hideCommands: true });
    await act(async () => { socket.receive(privmsg('visible-bot', 'Hello', 'nightbot')); });
    expect(messageIds()).toEqual(['four', 'visible-bot']);
    await render({ channel: 'test', maxMessages: 2, hideBots: false, hideCommands: false });
    await act(async () => { socket.receive(privmsg('visible-command', '!hello')); });
    expect(messageIds()).toEqual(['visible-bot', 'visible-command']);
    await render({ channel: ' #TEST ', maxMessages: 2, hideBots: false, hideCommands: false });
    expect(messageIds()).toEqual(['visible-bot', 'visible-command']);
    expect(ControlledSocket.instances).toHaveLength(1);
  });

  it('uses the latest onMessage callback and stops invoking it after removal', async () => {
    const first: string[] = [];
    const latest: string[] = [];
    await render({ channel: 'test', onMessage: message => first.push(message.id) });
    const socket = ControlledSocket.instances[0];
    await join(socket);
    await act(async () => { socket.receive(privmsg('one')); });
    await render({ channel: 'test', onMessage: message => latest.push(message.id) });
    await act(async () => { socket.receive(privmsg('two')); });
    await render({ channel: 'test' });
    await act(async () => { socket.receive(privmsg('three')); });
    expect(first).toEqual(['one']);
    expect(latest).toEqual(['two']);
    expect(messageIds()).toEqual(['one', 'two', 'three']);
    expect(ControlledSocket.instances).toHaveLength(1);
  });

  it('keeps manual disconnect stopped across option updates until explicitly connected', async () => {
    await render();
    const old = ControlledSocket.instances[0];
    const replayOld = old.captureCallbacks();
    await join(old);
    await act(async () => { old.receive(privmsg('old')); });
    await click('Disconnect');
    expect(status()).toBe('disconnected');
    expect(messageIds()).toEqual([]);
    await render({ channel: 'test', maxMessages: 2, hideCommands: true });
    await act(async () => { replayOld(privmsg('stale')); vi.advanceTimersByTime(60000); });
    expect(ControlledSocket.instances).toHaveLength(1);
    expect(status()).toBe('disconnected');
    expect(vi.getTimerCount()).toBe(0);

    await click('Connect');
    expect(status()).toBe('connecting');
    const replacement = ControlledSocket.instances[1];
    await join(replacement);
    await act(async () => { replacement.receive(privmsg('new')); });
    expect(replacement.sent).toContain('JOIN #test');
    expect(messageIds()).toEqual(['new']);
    expect(status()).toBe('connected');
  });

  it('recovers from an unexpected close while retaining messages', async () => {
    await render();
    const old = ControlledSocket.instances[0];
    await join(old);
    await act(async () => { old.receive(privmsg('one')); old.close(); });
    expect(status()).toBe('disconnected');
    await act(async () => { vi.advanceTimersByTime(999); });
    expect(ControlledSocket.instances).toHaveLength(1);
    await act(async () => { vi.advanceTimersByTime(1); });
    expect(status()).toBe('connecting');
    const replacement = ControlledSocket.instances[1];
    await join(replacement);
    await act(async () => { replacement.receive(privmsg('two')); });
    expect(messageIds()).toEqual(['one', 'two']);
    expect(status()).toBe('connected');
  });

  it.each(['joined', 'retrying'] as const)('unmounts a %s session without callbacks or future connections', async phase => {
    const delivered: string[] = [];
    await render({ channel: 'test', onMessage: message => delivered.push(message.id) });
    const socket = ControlledSocket.instances[0];
    await join(socket);
    const replayOld = socket.captureCallbacks();
    if (phase === 'retrying') await act(async () => { socket.close(); });
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    await unmount();
    expect(socket.readyState).toBe(3);
    expect(vi.getTimerCount()).toBe(0);
    await act(async () => { replayOld(privmsg('after-unmount')); vi.advanceTimersByTime(300000); });
    expect(delivered).toEqual([]);
    expect(ControlledSocket.instances).toHaveLength(1);
    expect(container.textContent).toBe('');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('applies message updater functions to current history and accepts an empty replacement', async () => {
    await render({ channel: 'test', maxMessages: 2 });
    const socket = ControlledSocket.instances[0];
    await join(socket);
    await act(async () => { socket.receive(`${privmsg('one')}\r\n${privmsg('two')}`); });
    await click('Remove oldest');
    expect(messageIds()).toEqual(['two']);
    await act(async () => { socket.receive(privmsg('three')); });
    await click('Remove oldest');
    expect(messageIds()).toEqual(['three']);
    await click('Clear');
    expect(messageIds()).toEqual([]);
    expect(status()).toBe('connected');
    expect(ControlledSocket.instances).toHaveLength(1);
  });
});
