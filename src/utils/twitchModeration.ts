import type { ChatMessage } from '../types/chat';

type Entry = Pick<ChatMessage, 'username' | 'userId' | 'timestamp' | 'serverTimed'>;

/** Per subscription, not per socket: IRC delivery has no ordering guarantee. */
export function createModerationHistory(capacity: number) {
  let room = 0;
  const cutoffs = new Map<string, number>();
  const remember = (key: string, time: number) => {
    if (time <= (cutoffs.get(key) ?? 0)) return;
    cutoffs.delete(key);
    cutoffs.set(key, time);
    if (cutoffs.size > capacity) cutoffs.delete(cutoffs.keys().next().value!);
  };

  return {
    reset() { room = 0; cutoffs.clear(); },
    onClear(login: string | undefined, userId: string | undefined, time: number | undefined) {
      const scoped = Boolean(login || userId);
      if (time !== undefined) {
        const key = userId ? 'id:' + userId : 'login:' + login;
        if (time <= room || (scoped && time <= (cutoffs.get(key) ?? 0))) return;
        if (scoped) {
          remember(key, time);
          // An ID-qualified clear may match a future untagged row by login only.
          // It must not remove a different, positively identified user of that login.
          if (userId && login) remember('untagged:' + login, time);
        } else room = time;
      }
      return (message: Entry) => (!scoped || (userId && message.userId
        ? userId === message.userId : Boolean(login && login === message.username))) &&
        (time === undefined || !message.serverTimed || message.timestamp <= time);
    },
    rejects(message: Entry) {
      if (!message.serverTimed) return false;
      if (message.timestamp <= room) return true;
      if (!cutoffs.size) return false;
      return message.timestamp <= Math.max(cutoffs.get('login:' + message.username) ?? 0,
        cutoffs.get(message.userId ? 'id:' + message.userId : 'untagged:' + message.username) ?? 0);
    },
  };
}
