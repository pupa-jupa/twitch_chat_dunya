let formatter: Intl.DateTimeFormat | undefined;

export function formatChatTimestamp(timestamp: number): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime()) || typeof globalThis.Intl?.DateTimeFormat !== 'function') {
    return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  }
  // The formatter deliberately has no cached machine time zone. Date reads the
  // current zone each time; a fixed UTC reference formats that local clock.
  formatter ??= new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
  return formatter.format((date.getHours() * 60 + date.getMinutes()) * 60_000);
}
