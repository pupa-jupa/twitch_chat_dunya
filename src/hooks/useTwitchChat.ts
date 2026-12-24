import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { ChatMessage } from '../types/chat';
import { createTwitchChatClient, normalizeChannel, type TwitchChatOptions, type TwitchChatSnapshot } from '../utils/twitchChatClient';

export type { ConnectionStatus } from '../utils/twitchChatClient';

const empty: TwitchChatSnapshot = { messages: [], status: 'disconnected' };

export function useTwitchChat(options: TwitchChatOptions) {
  const channel = normalizeChannel(options.channel);
  const [session, setSession] = useState<{ channel: string | null; snapshot: TwitchChatSnapshot }>();
  const snapshot = session?.channel === channel ? session.snapshot : empty;
  const clientRef = useRef<ReturnType<typeof createTwitchChatClient> | null>(null);

  useLayoutEffect(() => {
    const client = createTwitchChatClient(options, snapshot => setSession({ channel, snapshot }));
    clientRef.current = client;
    client.connect();
    return () => {
      client.dispose();
      if (clientRef.current === client) clientRef.current = null;
    };
  }, [channel]);

  useLayoutEffect(() => {
    clientRef.current?.updateOptions(options);
  }, [options.channel, options.maxMessages, options.hideBots, options.hideCommands, options.onMessage,
    Boolean(options.secondary), options.secondary?.maxMessages, options.secondary?.hideBots, options.secondary?.hideCommands]);

  const connect = useCallback(() => clientRef.current?.connect(), []);
  const disconnect = useCallback(() => clientRef.current?.disconnect(), []);
  const setMessages = useCallback((next: ChatMessage[] | ((messages: ChatMessage[]) => ChatMessage[])) => {
    clientRef.current?.setMessages(next);
  }, []);

  return { ...snapshot, connect, disconnect, setMessages };
}
