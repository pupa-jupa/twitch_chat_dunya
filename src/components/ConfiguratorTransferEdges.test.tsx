// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfiguratorV2 } from './ConfiguratorV2';

let root: Root;
let container: HTMLDivElement;
const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const dialogDescriptors = Object.getOwnPropertyDescriptors(HTMLDialogElement.prototype);

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
  });
  window.localStorage.clear();
  window.history.replaceState({}, '', '/editor?layoutTemplate=catBubble&channel=original&fontSize=22#preview');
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
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function clipboard(value: unknown) {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value });
}

function button(name: string) {
  const match = [...container.querySelectorAll<HTMLButtonElement>('button')]
    .find(element => (element.getAttribute('aria-label') ?? element.textContent?.trim()) === name);
  if (!match) throw new Error(`Missing button: ${name}`);
  return match;
}

async function click(name: string) { await act(async () => button(name).click()); }
async function mount() { await act(async () => root.render(<ConfiguratorV2 onLaunchOverlay={() => {}} />)); }

function textarea() { return container.querySelector<HTMLTextAreaElement>('textarea')!; }
function obsInput() { return container.querySelector<HTMLInputElement>('[aria-label="URL для OBS Browser Source"]')!; }

async function type(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  await act(async () => {
    const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('editor transfer ownership', () => {
  it('uses the edit snapshot, never an independently altered readonly field, for Copy and Open', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined), open = vi.fn();
    clipboard({ writeText });
    await act(async () => root.render(<ConfiguratorV2 onLaunchOverlay={open} />));
    const el = obsInput(), expected = el.value;
    el.value = 'stand-in for an independent DOM writer';
    await click('Копировать для OBS'); await click('Открыть оверлей');
    expect(writeText).toHaveBeenCalledWith(expected);
    expect(open).toHaveBeenCalledWith(expect.any(Object), expected);
  });

  it('keeps the full OBS address targetable, selectable and copyable behind the large URL prefix', async () => {
    const asset = 'data:image/webp;base64,' + 'Abc+/345'.repeat(2048);
    const query = new URLSearchParams({ channel: 'original', bubbleSkinCustomUrl: asset });
    window.history.replaceState({}, '', '/editor?' + query);
    const written: string[] = [];
    clipboard({ writeText: async (text: string) => { written.push(text); } });
    await mount();
    const input = obsInput();
    const prefix = input.nextElementSibling!;
    expect(prefix.getAttribute('aria-hidden')).toBe('true');
    expect(prefix.textContent).toBe(input.value.slice(0, 256) + '…');
    expect(new URL(input.value).searchParams.get('bubbleSkinCustomUrl')).toBe(asset);
    input.focus();
    input.click();
    expect(document.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, input.value.length]);
    await type(container.querySelector<HTMLInputElement>('[aria-label="Twitch канал"]')!, 'updated');
    await click('Копировать для OBS');
    expect(written).toEqual([input.value]);
    expect(new URL(written[0]).searchParams.get('channel')).toBe('updated');
    expect(new URL(written[0]).searchParams.get('bubbleSkinCustomUrl')).toBe(asset);
  });

  it.each(['resolved', 'rejected'] as const)('preserves a newer manual import when an earlier clipboard write is %s', async outcome => {
    const write = deferred<void>();
    clipboard({ writeText: () => write.promise, readText: async () => '{"channel":"clipboard_import"}' });
    await mount();
    await click('Копировать для OBS');
    await click('Ещё');
    await click('Импорт JSON');
    await type(textarea(), '{"channel":"manual_import"}');
    await act(async () => {
      if (outcome === 'resolved') write.resolve();
      else write.reject(new Error('Late clipboard denial'));
    });
    expect(container.querySelector('dialog h2')!.textContent).toBe('Импорт JSON');
    expect(textarea().readOnly).toBe(false);
    expect(textarea().value).toBe('{"channel":"manual_import"}');
    expect(container.querySelector('[role="status"]')).toBeNull();
    await click('Применить настройки');
    expect(new URL(obsInput().value).searchParams.get('channel')).toBe('manual_import');
  });

  it('keeps the latest URL in manual copy fallback when pending writes fail out of order', async () => {
    const first = deferred<void>();
    const second = deferred<void>();
    const writes: string[] = [];
    clipboard({ writeText: (text: string) => {
      writes.push(text);
      return writes.length === 1 ? first.promise : second.promise;
    } });
    await mount();
    await click('Копировать для OBS');
    await click('Kiku');
    await type(container.querySelector<HTMLInputElement>('[aria-label="Twitch канал"]')!, 'latest');
    await click('Копировать для OBS');
    await act(async () => second.reject(new Error('Current write denied')));
    const latestText = textarea().value;
    expect(new URL(latestText).searchParams.get('channel')).toBe('latest');
    expect(new URL(latestText).searchParams.get('layoutTemplate')).toBe('kikuChat');
    expect(new URL(writes[0]).searchParams.get('layoutTemplate')).toBe('catBubble');
    expect(new URL(writes[0]).searchParams.get('channel')).toBe('original');
    expect(new URL(writes[1]).searchParams.get('channel')).toBe('latest');
    await act(async () => first.reject(new Error('Old write denied')));
    expect(textarea().value).toBe(latestText);
    expect(textarea().selectionStart).toBe(0);
    expect(textarea().selectionEnd).toBe(latestText.length);
  });

  it.each(['resolved', 'rejected'] as const)('retains a newer successful JSON export when an old URL write is %s', async outcome => {
    const oldWrite = deferred<void>();
    const writes: string[] = [];
    clipboard({ writeText: (text: string) => {
      writes.push(text);
      return writes.length === 1 ? oldWrite.promise : Promise.resolve();
    } });
    await mount();
    await click('Копировать для OBS');
    await click('Ещё');
    await click('Экспорт JSON');
    expect(JSON.parse(writes[1])).toMatchObject({ channel: 'original', fontSize: 22 });
    expect(container.querySelector('[role="status"]')!.textContent).toBe('Экспорт JSON скопирован.');
    await act(async () => {
      if (outcome === 'resolved') oldWrite.resolve();
      else oldWrite.reject(new Error('Late URL denial'));
    });
    expect(container.querySelector('dialog')).toBeNull();
    expect(container.querySelector('[role="status"]')!.textContent).toBe('Экспорт JSON скопирован.');
    await act(async () => vi.advanceTimersByTime(1800));
    expect(container.querySelector('[role="status"]')).toBeNull();
  });

  it.each(['resolved', 'rejected'])('ignores %s clipboard feedback for a design that is no longer active', async outcome => {
    const write = deferred<void>();
    clipboard({ writeText: () => write.promise });
    await mount();
    await click('Копировать для OBS');
    await click('Kiku');
    expect(new URL(obsInput().value).searchParams.get('layoutTemplate')).toBe('kikuChat');
    await act(async () => {
      if (outcome === 'resolved') write.resolve();
      else write.reject(new Error('Late write denied'));
    });
    expect(container.querySelector('dialog')).toBeNull();
    expect(container.querySelector('[role="status"]')).toBeNull();
    expect(button('Копировать для OBS').textContent).not.toContain('Скопировано');
  });

  it('clears a completed copy notice when the channel changes the URL', async () => {
    clipboard({ writeText: async () => {} });
    await mount();
    await click('Копировать для OBS');
    expect(button('Копировать для OBS').textContent).toContain('Скопировано');
    await type(container.querySelector<HTMLInputElement>('[aria-label="Twitch канал"]')!, 'changed');
    expect(new URL(obsInput().value).searchParams.get('channel')).toBe('changed');
    expect(button('Копировать для OBS').textContent).not.toContain('Скопировано');
    expect(container.querySelector('[role="status"]')).toBeNull();
  });

  it('does not reopen a transfer dialog after a newer import has been dismissed', async () => {
    const oldWrite = deferred<void>();
    clipboard({ writeText: () => oldWrite.promise, readText: async () => '{}' });
    await mount();
    await click('Копировать для OBS');
    await click('Ещё');
    await click('Импорт JSON');
    await click('Закрыть окно');
    await act(async () => oldWrite.reject(new Error('Late write denied')));
    expect(container.querySelector('dialog')).toBeNull();
    expect(new URL(obsInput().value).searchParams.get('channel')).toBe('original');
  });

  it('does not schedule success feedback after an outstanding copy finishes on an unmounted editor', async () => {
    const write = deferred<void>();
    clipboard({ writeText: () => write.promise });
    await mount();
    await click('Копировать для OBS');
    await act(async () => root.unmount());
    expect(vi.getTimerCount()).toBe(0);
    await act(async () => write.resolve());
    expect(vi.getTimerCount()).toBe(0);
  });

  it('offers manual copy when the browser denies access to the clipboard object', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, get() { throw new Error('denied'); } });
    await mount();
    await click('Копировать для OBS');
    expect(textarea().value).toBe(obsInput().value);
  });

  it('selects the complete current OBS URL when the read-only field is clicked', async () => {
    clipboard(undefined);
    await mount();
    const field = obsInput();
    await act(async () => { field.focus(); field.setSelectionRange(3, 8); field.click(); });
    expect(field.selectionStart).toBe(0);
    expect(field.selectionEnd).toBe(field.value.length);
    expect(new URL(field.value).searchParams.get('fontSize')).toBe('22');
  });

  it.each(['copy', 'import'] as const)('focuses the %s textarea after the native dialog takes focus', async kind => {
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true;
        this.querySelector<HTMLButtonElement>('button')?.focus();
      },
    });
    clipboard(undefined);
    await mount();
    if (kind === 'copy') await click('Копировать для OBS');
    else {
      await click('Ещё');
      await click('Импорт JSON');
    }
    const field = textarea();
    expect(document.activeElement).toBe(field);
    if (kind === 'copy') {
      expect(field.value).toBe(obsInput().value);
      expect([field.selectionStart, field.selectionEnd]).toEqual([0, field.value.length]);
    }
  });
});
