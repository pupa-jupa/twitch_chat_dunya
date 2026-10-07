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

  it('preserves RGBA on blur and applies a native color change', async () => {
    await act(async () => root.render(<ColorHarness />));
    const text = container.querySelector<HTMLInputElement>('input[type="text"]')!;
    await act(async () => { text.focus(); text.blur(); });
    expect(container.querySelector('output')!.textContent).toBe('rgba(12,34,56,0.4)');
    const picker = container.querySelector<HTMLInputElement>('input[type="color"]')!;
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
