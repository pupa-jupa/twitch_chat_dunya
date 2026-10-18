// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfiguratorV2 } from './ConfiguratorV2';

let root: Root;
let container: HTMLDivElement;
const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const dialogDescriptors = Object.getOwnPropertyDescriptors(HTMLDialogElement.prototype);

function clipboard(value: unknown) {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
  });
  clipboard(undefined);
  window.history.replaceState({}, '', '/editor?channel=original_channel&fontSize=22&theme=dark#preview');
  window.localStorage.clear();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  window.localStorage.clear();
  if (clipboardDescriptor) Object.defineProperty(navigator, 'clipboard', clipboardDescriptor);
  else Reflect.deleteProperty(navigator, 'clipboard');
  for (const name of ['showModal', 'close']) {
    if (dialogDescriptors[name]) Object.defineProperty(HTMLDialogElement.prototype, name, dialogDescriptors[name]);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, name);
  }
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function button(text: string) {
  const found = [...container.querySelectorAll<HTMLButtonElement>('button')]
    .find(element => element.textContent?.trim() === text);
  if (!found) throw new Error(`Missing button ${text}`);
  return found;
}

function field<T extends HTMLInputElement | HTMLTextAreaElement>(label: string): T {
  const found = container.querySelector<T>(`[aria-label="${label}"]`);
  if (!found) throw new Error(`Missing field ${label}`);
  return found;
}

async function enterText(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  await act(async () => {
    const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function obsUrl() {
  return new URL(field<HTMLInputElement>('URL для OBS Browser Source').value);
}

async function mount() {
  await act(async () => root.render(<ConfiguratorV2 onLaunchOverlay={() => {}} />));
}

async function openImport() {
  await act(async () => button('OBS').click());
  await act(async () => button('Import JSON').click());
}

async function reload() {
  await act(async () => root.unmount());
  window.history.replaceState({}, '', '/editor');
  root = createRoot(container);
  await mount();
}

describe('configurator import and export workflows', () => {
  it('applies a valid clipboard import to the current OBS URL and closes the import dialog', async () => {
    clipboard({ readText: async () => '{"channel":"imported_channel","theme":"light","fontSize":28}' });
    await mount();
    await openImport();
    expect(field<HTMLTextAreaElement>('JSON для импорта').value).toContain('imported_channel');
    await act(async () => button('Применить настройки').click());
    expect(container.querySelector('dialog')).toBeNull();
    expect(obsUrl().searchParams.get('channel')).toBe('imported_channel');
    expect(obsUrl().searchParams.get('theme')).toBe('light');
    expect(obsUrl().searchParams.get('fontSize')).toBe('28');
  });

  it('allows manual partial import when clipboard access fails and preserves unspecified settings', async () => {
    clipboard({ readText: async () => { throw new Error('denied'); } });
    await mount();
    await openImport();
    expect(button('Применить настройки').disabled).toBe(true);
    expect(container.querySelector('dialog [role="status"]')).not.toBeNull();
    await enterText(field('JSON для импорта'), '{"channel":"partial_channel"}');
    expect(container.querySelector('dialog [role="status"]')).toBeNull();
    await act(async () => button('Применить настройки').click());
    expect(obsUrl().searchParams.get('channel')).toBe('partial_channel');
    expect(obsUrl().searchParams.get('fontSize')).toBe('22');
    expect(obsUrl().searchParams.get('theme')).toBe('dark');
  });

  it.each(['{broken', 'null', '[]', '"not an object"'])('rejects invalid import %s without changing the workspace and allows correction', async text => {
    await mount();
    const originalUrl = obsUrl().href;
    await openImport();
    await enterText(field('JSON для импорта'), text);
    await act(async () => button('Применить настройки').click());
    expect(container.querySelector('dialog[open]')).not.toBeNull();
    expect(container.querySelector('dialog [role="status"]')?.textContent).toBeTruthy();
    expect(obsUrl().href).toBe(originalUrl);
    await enterText(field('JSON для импорта'), '{"channel":"corrected_channel"}');
    await act(async () => button('Применить настройки').click());
    expect(obsUrl().searchParams.get('channel')).toBe('corrected_channel');
    expect(container.querySelector('dialog')).toBeNull();
  });

  it.each(['unavailable', 'rejected'])('offers selectable current JSON and OBS URL when clipboard is %s', async mode => {
    if (mode === 'rejected') clipboard({ writeText: async () => { throw new Error('denied'); } });
    await mount();
    const channel = container.querySelector<HTMLInputElement>('[placeholder="например: xqc"]')!;
    await enterText(channel, 'Latest_Channel!');
    await act(async () => button('OBS').click());
    await act(async () => button('Export JSON').click());
    const exported = field<HTMLTextAreaElement>('Текст для ручного копирования');
    expect(exported.readOnly).toBe(true);
    expect(JSON.parse(exported.value)).toMatchObject({ channel: 'latest_channel', fontSize: 22, theme: 'dark' });
    expect(exported.selectionStart).toBe(0);
    expect(exported.selectionEnd).toBe(exported.value.length);
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Закрыть окно"]')!.click());
    await act(async () => button('Копировать').click());
    const url = new URL(field<HTMLTextAreaElement>('Текст для ручного копирования').value);
    expect(url.pathname).toBe('/editor');
    expect(url.hash).toBe('');
    expect(url.searchParams.get('mode')).toBe('overlay');
    expect(url.searchParams.get('channel')).toBe('latest_channel');
    expect(url.searchParams.get('fontSize')).toBe('22');
  });

  it('copies the current OBS URL and clears success feedback after its timeout', async () => {
    let copiedText = '';
    clipboard({ writeText: async (text: string) => { copiedText = text; } });
    await mount();
    await enterText(container.querySelector<HTMLInputElement>('[placeholder="например: xqc"]')!, 'new_channel');
    await act(async () => button('Копировать').click());
    const url = new URL(copiedText);
    expect(url.searchParams.get('channel')).toBe('new_channel');
    expect(url.searchParams.get('mode')).toBe('overlay');
    expect(url.hash).toBe('');
    expect(button('Скопировано')).toBeTruthy();
    expect(container.querySelector('dialog')).toBeNull();
    await act(async () => vi.advanceTimersByTime(1800));
    expect(button('Копировать')).toBeTruthy();
    expect(container.querySelector('[role="status"]')).toBeNull();
  });

  it.each(['resolved', 'rejected'])('preserves manually typed JSON when an earlier clipboard read is %s late', async outcome => {
    let resolveRead!: (text: string) => void;
    let rejectRead!: (error: Error) => void;
    clipboard({ readText: () => new Promise<string>((resolve, reject) => { resolveRead = resolve; rejectRead = reject; }) });
    await mount();
    await openImport();
    await enterText(field('JSON для импорта'), '{"channel":"manual_channel"}');
    await act(async () => {
      if (outcome === 'resolved') resolveRead('{"channel":"stale_clipboard"}');
      else rejectRead(new Error('late denial'));
    });
    expect(field<HTMLTextAreaElement>('JSON для импорта').value).toBe('{"channel":"manual_channel"}');
    expect(container.querySelector('dialog [role="status"]')).toBeNull();
    await act(async () => button('Применить настройки').click());
    expect(obsUrl().searchParams.get('channel')).toBe('manual_channel');
  });

  it('ignores a clipboard read belonging to a dismissed import dialog', async () => {
    let resolveFirstRead!: (text: string) => void;
    let reads = 0;
    clipboard({ readText: () => {
      reads += 1;
      return reads === 1
        ? new Promise<string>(resolve => { resolveFirstRead = resolve; })
        : Promise.resolve('{"channel":"current_import"}');
    } });
    await mount();
    await openImport();
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Закрыть окно"]')!.click());
    await act(async () => button('Import JSON').click());
    expect(field<HTMLTextAreaElement>('JSON для импорта').value).toBe('{"channel":"current_import"}');
    await act(async () => resolveFirstRead('{"channel":"dismissed_import"}'));
    expect(field<HTMLTextAreaElement>('JSON для импорта').value).toBe('{"channel":"current_import"}');
    await act(async () => button('Применить настройки').click());
    expect(obsUrl().searchParams.get('channel')).toBe('current_import');
  });
});

describe('configurator autosave through the editor', () => {
  it('debounces rapid edits and restores the latest workspace after a reload', async () => {
    window.history.replaceState({}, '', '/editor');
    await mount();
    const channel = container.querySelector<HTMLInputElement>('[placeholder="например: xqc"]')!;
    await enterText(channel, 'intermediate_channel');
    await act(async () => vi.advanceTimersByTime(200));
    await enterText(channel, 'saved_channel');
    await act(async () => vi.advanceTimersByTime(299));
    expect(window.localStorage.length).toBe(0);
    await act(async () => vi.advanceTimersByTime(1));
    await reload();
    expect(obsUrl().searchParams.get('channel')).toBe('saved_channel');
    expect(container.querySelector<HTMLInputElement>('[placeholder="например: xqc"]')!.value).toBe('saved_channel');
  });

  it('flushes the latest pending edit before pagehide and restores it without waiting for debounce', async () => {
    window.history.replaceState({}, '', '/editor');
    await mount();
    await enterText(container.querySelector<HTMLInputElement>('[placeholder="например: xqc"]')!, 'before_reload');
    expect(window.localStorage.length).toBe(0);
    await act(async () => window.dispatchEvent(new Event('pagehide')));
    await reload();
    expect(obsUrl().searchParams.get('channel')).toBe('before_reload');
  });
});
