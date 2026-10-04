import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '../types/chat';
import { createTwitchChatClient, type TwitchChatOptions, type TwitchChatSnapshot } from '../utils/twitchChatClient';

export type { ConnectionStatus } from '../utils/twitchChatClient';

/** React owns the session lifetime; the client owns IRC parsing and recovery. */
export function useTwitchChat(options: TwitchChatOptions) {
  const [snapshot, setSnapshot] = useState<TwitchChatSnapshot>({ messages: [], status: 'disconnected' });
  const optionsRef = useRef(options);
  const clientRef = useRef<ReturnType<typeof createTwitchChatClient> | null>(null);
  optionsRef.current = options;

  useEffect(() => {
    const client = createTwitchChatClient(optionsRef.current, setSnapshot);
    clientRef.current = client;
    client.connect();
    return () => {
      client.dispose();
      if (clientRef.current === client) clientRef.current = null;
    };
  }, []);

  useEffect(() => {
    clientRef.current?.updateOptions(optionsRef.current);
  }, [options.channel, options.maxMessages, options.hideBots, options.hideCommands, options.onMessage]);

  const connect = useCallback(() => clientRef.current?.connect(), []);
  const disconnect = useCallback(() => clientRef.current?.disconnect(), []);
  const setMessages = useCallback((next: ChatMessage[] | ((messages: ChatMessage[]) => ChatMessage[])) => {
    clientRef.current?.setMessages(next);
  }, []);

  return { ...snapshot, connect, disconnect, setMessages };
}
