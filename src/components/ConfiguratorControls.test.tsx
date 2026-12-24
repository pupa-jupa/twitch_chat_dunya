// @vitest-environment jsdom
import { act, StrictMode, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Field, InputColor, InputRange, RowToggle } from './ConfiguratorControls';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => window.setTimeout(() => callback(16), 16));
  vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id));
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function inputValue(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function RangeHarness() {
  const [value, setValue] = useState(14.5);
  return <><Field label="Размер текста"><InputRange value={value} onChange={setValue} min={10} max={18} step={0.5} /></Field><output>{value}</output></>;
}

function ColorHarness() {
  const [value, setValue] = useState('rgba(12,34,56,0.4)');
  return <><Field label="Цвет"><InputColor value={value} onChange={setValue} /></Field><output>{value}</output></>;
}

describe('configurator controls in React DOM', () => {
  it('coalesces range input and flushes the final pointer value in StrictMode', async () => {
    await act(async () => root.render(<StrictMode><RangeHarness /></StrictMode>));
    const input = container.querySelector<HTMLInputElement>('input[type="range"]')!;
    await act(async () => { inputValue(input, '15'); inputValue(input, '15.5'); });
    expect(container.querySelector('output')!.textContent).toBe('14.5');
    await act(async () => vi.advanceTimersByTime(16));
    expect(container.querySelector('output')!.textContent).toBe('15.5');
    await act(async () => { inputValue(input, '16'); input.dispatchEvent(new Event('pointerup', { bubbles: true })); });
    expect(container.querySelector('output')!.textContent).toBe('16');
  });

  it.each(['pointerup', 'pointercancel', 'keyup', 'blur'] as const)(
    'shows the draft, coalesces a continuous drag and flushes on %s', async finish => {
      const commits: number[] = [];
      function Harness() {
        const [value, setValue] = useState(0);
        return <><InputRange value={value} onChange={next => { commits.push(next); setValue(next); }}
          min={0} max={100} /><output>{value}</output></>;
      }
      await act(async () => root.render(<StrictMode><Harness /></StrictMode>));
      const input = container.querySelector<HTMLInputElement>('input[type="range"]')!;
      await act(async () => {
        input.focus();
        if (finish !== 'keyup') input.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      });
      for (let frame = 0; frame < 12; frame++) {
        const end = (frame + 1) * 4;
        await act(async () => {
          for (let value = end - 3; value <= end; value++) inputValue(input, String(value));
        });
        expect(input.nextElementSibling?.textContent).toBe(String(end));
        expect(commits).toHaveLength(frame);
        await act(async () => vi.advanceTimersByTime(16));
        expect(commits).toHaveLength(frame + 1);
        expect(container.querySelector('output')!.textContent).toBe(String(end));
      }
      await act(async () => {
        inputValue(input, '49');
        if (finish === 'blur') input.blur();
        else input.dispatchEvent(new Event(finish, { bubbles: true }));
      });
      await act(async () => vi.advanceTimersByTime(32));
      expect(commits).toEqual([4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 49]);
    },
  );

  it('does not commit an obsolete drag value over an external edit', async () => {
    const emit = vi.fn();
    const view = (value: number) => <InputRange value={value} onChange={emit} min={0} max={100} />;
    await act(async () => root.render(view(20)));
    const input = container.querySelector<HTMLInputElement>('input[type="range"]')!;
    await act(async () => {
      input.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      inputValue(input, '23');
    });
    await act(async () => root.render(view(70)));
    await act(async () => vi.advanceTimersByTime(16));
    expect(emit).not.toHaveBeenCalled();
    expect(input.value).toBe('70');
  });

  it('preserves RGBA on blur and applies a native color change', async () => {
    await act(async () => root.render(<ColorHarness />));
    const text = container.querySelector<HTMLInputElement>('input[type="text"]')!;
    await act(async () => { text.focus(); text.blur(); });
    expect(container.querySelector('output')!.textContent).toBe('rgba(12,34,56,0.4)');
    const picker = container.querySelector<HTMLInputElement>('input[type="color"]')!;
    expect(picker.value).toBe('#0c2238');
    await act(async () => { inputValue(picker, '#123456'); picker.dispatchEvent(new Event('pointerup', { bubbles: true })); });
    expect(container.querySelector('output')!.textContent).toBe('#123456');
  });

  it('switches its consumer value and announces both states', async () => {
    function Harness() {
      const [value, setValue] = useState(false);
      return <><RowToggle label="Блик" value={value} onChange={setValue} /><output>{value ? 'enabled' : 'disabled'}</output></>;
    }
    await act(async () => root.render(<Harness />));
    const toggle = container.querySelector<HTMLButtonElement>('[role="switch"]')!;
    expect(toggle.getAttribute('aria-label')).toBe('Блик');
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    await act(async () => toggle.click());
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(container.querySelector('output')!.textContent).toBe('enabled');
    await act(async () => toggle.click());
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(container.querySelector('output')!.textContent).toBe('disabled');
  });
});
