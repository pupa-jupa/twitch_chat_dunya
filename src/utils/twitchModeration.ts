import type { ChatMessage } from '../types/chat';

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
  const cutoff = ({ username, userId }: ChatMessage) => !cutoffs.size ? room : Math.max(room,
    cutoffs.get('login:' + username) ?? 0,
    cutoffs.get(userId ? 'id:' + userId : 'untagged:' + username) ?? 0);

  return {
    reset() { room = 0; cutoffs.clear(); },
    onClear(messages: ChatMessage[], login: string | undefined, userId: string | undefined,
      time: number | undefined, removed: (id: string) => void) {
      if (time !== undefined && time <= room) return messages;
      const wholeRoom = !login && !userId;
      const remaining = messages.filter(message => {
        const matches = userId && message.userId ? userId === message.userId : login === message.username;
        if (!wholeRoom && !matches) return true;
        if (time !== undefined && (message.serverTimed ? message.timestamp > time : cutoff(message) >= time)) return true;
        removed(message.id);
        return false;
      });
      if (time !== undefined) {
        if (userId) {
          remember('id:' + userId, time);
          // An ID-qualified clear may match a future untagged row by login only.
          // It must not remove a different, positively identified user of that login.
          if (login) remember('untagged:' + login, time);
        } else if (login) remember('login:' + login, time);
        else room = time;
      }
      return remaining;
    },
    rejects(message: ChatMessage) {
      return Boolean(message.serverTimed && message.timestamp <= cutoff(message));
    },
  };
}
