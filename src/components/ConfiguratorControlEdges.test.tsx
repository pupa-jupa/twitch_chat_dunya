// @vitest-environment jsdom
import { act, StrictMode, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, type OverlayConfig } from '../types/chat';
import { normalizeOverlayConfig } from '../utils/normalizeOverlayConfig';
import { Field, InputColor, InputRange } from './ConfiguratorControls';
import { EventLabelControls } from './MessageMetaControls';
import { bindConfigFields } from './boundConfigFields';
import { commonSelectChoices } from './commonSelectChoices';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => window.setTimeout(() => callback(16), 16));
  vi.stubGlobal('cancelAnimationFrame', (handle: number) => window.clearTimeout(handle));
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function input(type: string): HTMLInputElement {
  return container.querySelector<HTMLInputElement>(`input[type="${type}"]`)!;
}

function change(element: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true }));
}

async function frame() {
  await act(async () => vi.advanceTimersByTime(16));
}

function ColorConsumer({ initial = '#112233', receiver = 'first' }: { initial?: string; receiver?: string }) {
  const [value, setValue] = useState(initial);
  const [updates, setUpdates] = useState<string[]>([]);
  return <>
    <Field label="Color"><InputColor value={value} onChange={next => {
      setValue(next);
      setUpdates(previous => [...previous, `${receiver}:${next}`]);
    }} /></Field>
    <button onClick={() => setValue('rebeccapurple')}>Replace color</button>
    <output data-value>{value}</output><output data-updates>{JSON.stringify(updates)}</output>
  </>;
}

function RangeConsumer({ receiver = 'first' }: { receiver?: string }) {
  const [value, setValue] = useState(1.5);
  const [updates, setUpdates] = useState<string[]>([]);
  return <>
    <Field label="Spacing"><InputRange value={value} onChange={next => {
      setValue(next);
      setUpdates(previous => [...previous, `${receiver}:${next}`]);
    }} min={0} max={3} step={0.25} unit="px" /></Field>
    <button onClick={() => setValue(2.75)}>Replace range</button>
    <output data-value>{value}</output><output data-updates>{JSON.stringify(updates)}</output>
  </>;
}

function value() { return container.querySelector('[data-value]')!.textContent; }
function updates(): string[] { return JSON.parse(container.querySelector('[data-updates]')!.textContent!); }

describe('color draft boundaries', () => {
  it.each(['', '#', '#12', '#12345', 'rgb(', 'rgba(1,2,3,', 'not-a-color', 'url(https://example.test/color)'])
  ('keeps incomplete or invalid draft %j local and restores the committed color on blur', async draft => {
    await act(async () => root.render(<ColorConsumer />));
    const text = input('text');
    await act(async () => { text.focus(); change(text, draft); });
    expect(text.value).toBe(draft);
    await frame();
    expect(value()).toBe('#112233');
    expect(updates()).toEqual([]);
    expect(input('color').value).toBe('#112233');
    await act(async () => text.blur());
    expect(text.value).toBe('#112233');
    expect(updates()).toEqual([]);
  });

  it.each([
    ['  #AbC  ', '#AAbbCC'],
    ['#abcd', 'rgba(170,187,204,0.8666666666666667)'],
    ['#10203080', 'rgba(16,32,48,0.5019607843137255)'],
    ['rgba(12,34,56,0.4)', 'rgba(12,34,56,0.4)'],
    ['rgb(10% 20% 30% / 40%)', 'rgb(10% 20% 30% / 40%)'],
    ['hsl(120deg 50% 25% / .5)', 'hsl(120deg 50% 25% / .5)'],
    ['hsla(120,50%,25%,0.5)', 'hsla(120,50%,25%,0.5)'],
    ['ReBeccAPurple', 'ReBeccAPurple'],
    ['transparent', 'transparent'],
    ['currentColor', 'currentColor'],
  ])('publishes accepted CSS color %j through the consumer as %j', async (draft, expected) => {
    await act(async () => root.render(<ColorConsumer />));
    const text = input('text');
    await act(async () => { text.focus(); change(text, draft); });
    expect(text.value).toBe(draft);
    expect(value()).toBe('#112233');
    await frame();
    expect(value()).toBe(expected);
    // Parent feedback must not replace the text being edited.
    expect(text.value).toBe(draft);
    await act(async () => text.blur());
    expect(text.value).toBe(expected);
  });

  it('flushes and normalizes a valid Enter draft before the next frame', async () => {
    await act(async () => root.render(<ColorConsumer />));
    const text = input('text');
    await act(async () => { text.focus(); change(text, ' #abc '); });
    await act(async () => text.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
    expect(value()).toBe('#aabbcc');
    expect(text.value).toBe('#aabbcc');
    expect(document.activeElement).not.toBe(text);
    const committed = updates();
    await frame();
    expect(updates()).toEqual(committed);
  });

  it('restores an invalid Enter draft without changing the consumer', async () => {
    await act(async () => root.render(<ColorConsumer initial="rgba(12,34,56,0.4)" />));
    const text = input('text');
    await act(async () => { text.focus(); change(text, 'rgba('); });
    await act(async () => text.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
    expect(value()).toBe('rgba(12,34,56,0.4)');
    expect(text.value).toBe('rgba(12,34,56,0.4)');
    expect(updates()).toEqual([]);
    expect(input('color').value).toBe('#000000');
  });

  it.each(['blur', 'Enter'])('settles a queued valid color followed by an invalid draft consistently on %s', async finish => {
    await act(async () => root.render(<ColorConsumer />));
    const text = input('text');
    await act(async () => { text.focus(); change(text, '#abcdef'); change(text, '#ab'); });
    expect(value()).toBe('#112233');
    expect(text.value).toBe('#ab');
    await act(async () => {
      if (finish === 'blur') text.blur();
      else text.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(value()).toBe('#abcdef');
    expect(text.value).toBe('#abcdef');
    expect(input('color').value).toBe('#abcdef');
    expect(updates()).toEqual(['first:#abcdef']);
    await frame();
    expect(value()).toBe('#abcdef');
    expect(text.value).toBe('#abcdef');
    expect(updates()).toEqual(['first:#abcdef']);
  });

  it('retains an incomplete draft while an earlier valid preview commits and restores that preview on blur', async () => {
    await act(async () => root.render(<ColorConsumer />));
    const text = input('text');
    await act(async () => { text.focus(); change(text, 'rgba(12,34,56,.4)'); change(text, 'rgba(12,'); });
    await frame();
    expect(value()).toBe('rgba(12,34,56,.4)');
    expect(text.value).toBe('rgba(12,');
    await act(async () => text.blur());
    expect(value()).toBe('rgba(12,34,56,.4)');
    expect(text.value).toBe('rgba(12,34,56,.4)');
    expect(updates()).toEqual(['first:rgba(12,34,56,.4)']);
  });

  it.each(['pointerup', 'blur'])('flushes the latest picker input on %s and cancels its pending frame', async finish => {
    await act(async () => root.render(<StrictMode><ColorConsumer initial="transparent" /></StrictMode>));
    const picker = input('color');
    await act(async () => { picker.focus(); change(picker, '#aabbcc'); change(picker, '#334455'); });
    expect(input('text').value).toBe('#334455');
    expect(value()).toBe('transparent');
    await act(async () => {
      if (finish === 'blur') picker.blur();
      else picker.dispatchEvent(new Event(finish, { bubbles: true }));
    });
    expect(value()).toBe('#334455');
    expect(updates()).toEqual(['first:#334455']);
    await frame();
    expect(updates()).toEqual(['first:#334455']);
  });

  it('sends queued color to the latest consumer callback after a rerender', async () => {
    await act(async () => root.render(<ColorConsumer />));
    await act(async () => change(input('text'), '#abcdef'));
    await act(async () => root.render(<ColorConsumer receiver="latest" />));
    await frame();
    expect(value()).toBe('#abcdef');
    expect(updates()).toEqual(['latest:#abcdef']);
  });

  it('synchronizes idle color text and picker when the consumer replaces the value', async () => {
    await act(async () => root.render(<ColorConsumer />));
    await act(async () => container.querySelector('button')!.click());
    expect(input('text').value).toBe('rebeccapurple');
    expect(input('color').value).toBe('#000000');
    expect(updates()).toEqual([]);
  });

  it('does not replay a superseded queued color after an external reset during an incomplete draft', async () => {
    await act(async () => root.render(<ColorConsumer />));
    const text = input('text');
    await act(async () => { text.focus(); change(text, '#abcdef'); change(text, '#ab'); });
    // Programmatic replacement models an async import/reset arriving while focus stays in the editor.
    await act(async () => container.querySelector('button')!.click());
    expect(value()).toBe('rebeccapurple');
    expect(text.value).toBe('rebeccapurple');
    await act(async () => text.blur());
    expect(value()).toBe('rebeccapurple');
    expect(text.value).toBe('rebeccapurple');
    await frame();
    expect(value()).toBe('rebeccapurple');
    expect(text.value).toBe('rebeccapurple');
  });

  it.each(['text', 'color'])('preserves an external reset over queued valid %s input when its frame arrives', async type => {
    await act(async () => root.render(<ColorConsumer />));
    const editor = input(type);
    await act(async () => { editor.focus(); change(editor, '#abcdef'); });
    await act(async () => container.querySelector('button')!.click());
    expect(value()).toBe('rebeccapurple');
    expect(input('text').value).toBe('rebeccapurple');
    await frame();
    expect(value()).toBe('rebeccapurple');
    expect(input('text').value).toBe('rebeccapurple');
    expect(input('color').value).toBe('#000000');
    expect(updates()).toEqual([]);
  });
});

describe('range interaction boundaries', () => {
  it.each(['keyup', 'blur', 'pointercancel'])('flushes the final fractional range value on %s', async finish => {
    await act(async () => root.render(<RangeConsumer />));
    const range = input('range');
    await act(async () => {
      range.focus();
      if (finish === 'pointercancel') range.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      change(range, '2.25');
      change(range, '2.5');
    });
    expect(value()).toBe('1.5');
    expect(range.parentElement!.textContent).toBe('2.5px');
    await act(async () => {
      if (finish === 'blur') range.blur();
      else if (finish === 'keyup') range.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight', bubbles: true }));
      else range.dispatchEvent(new Event(finish, { bubbles: true }));
    });
    expect(value()).toBe('2.5');
    expect(updates()).toEqual(['first:2.5']);
    await frame();
    expect(updates()).toEqual(['first:2.5']);
    await act(async () => container.querySelector('button')!.click());
    expect(range.value).toBe('2.75');
    expect(range.parentElement!.textContent).toBe('2.75px');
  });

  it.each([['0', 'Home'], ['3', 'End']])('commits range boundary %s when keyboard editing ends with %s', async (next, key) => {
    await act(async () => root.render(<RangeConsumer />));
    const range = input('range');
    await act(async () => {
      range.focus();
      change(range, next);
      range.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
    });
    expect(value()).toBe(next);
    expect(range.parentElement!.textContent).toBe(`${next}px`);
    expect(updates()).toEqual([`first:${next}`]);
  });

  it('keeps pointer draft stable across consumer feedback until the gesture ends', async () => {
    await act(async () => root.render(<RangeConsumer />));
    const range = input('range');
    await act(async () => {
      range.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      change(range, '2');
    });
    await frame();
    expect(value()).toBe('2');
    await act(async () => change(range, '2.25'));
    await act(async () => root.render(<RangeConsumer receiver="latest" />));
    expect(range.value).toBe('2.25');
    await act(async () => range.dispatchEvent(new Event('pointerup', { bubbles: true })));
    expect(value()).toBe('2.25');
    expect(updates()).toEqual(['first:2', 'latest:2.25']);
  });

  it('sends queued range input to the latest consumer callback', async () => {
    await act(async () => root.render(<RangeConsumer />));
    await act(async () => change(input('range'), '1.75'));
    await act(async () => root.render(<RangeConsumer receiver="latest" />));
    await frame();
    expect(value()).toBe('1.75');
    expect(updates()).toEqual(['latest:1.75']);
  });

  it.each(['frame', 'pointerup', 'pointercancel', 'blur'])('preserves an external reset over a pending pointer draft on %s', async finish => {
    await act(async () => root.render(<RangeConsumer />));
    const range = input('range');
    await act(async () => {
      range.focus();
      range.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      change(range, '2');
    });
    await act(async () => container.querySelector('button')!.click());
    expect(value()).toBe('2.75');
    expect(range.value).toBe('2.75');
    expect(range.parentElement!.textContent).toBe('2.75px');
    if (finish === 'frame') await frame();
    else await act(async () => {
      if (finish === 'blur') range.blur();
      else range.dispatchEvent(new Event(finish, { bubbles: true }));
    });
    expect(value()).toBe('2.75');
    expect(range.value).toBe('2.75');
    await frame();
    expect(value()).toBe('2.75');
    expect(range.value).toBe('2.75');
  });

  it('does not replay pending keyboard input over a replacement value', async () => {
    await act(async () => root.render(<RangeConsumer />));
    const range = input('range');
    await act(async () => { range.focus(); change(range, '2'); });
    await act(async () => container.querySelector('button')!.click());
    expect(range.value).toBe('2.75');
    await frame();
    expect(value()).toBe('2.75');
    expect(range.parentElement!.textContent).toBe('2.75px');
    expect(updates()).toEqual([]);
  });
});

describe.each([
  { field: 'fontSize' as const, imported: 60, min: 10, max: 32, step: 1, native: '32' },
  { field: 'lineHeight' as const, imported: 0.75, min: 1, max: 2.5, step: 0.1, native: '1' },
  { field: 'letterSpacing' as const, imported: -2, min: 0, max: 5, step: 0.5, native: '0' },
])('imported $field outside the editor range', ({ field, imported, min, max, step, native }) => {
  function ImportedConsumer() {
    const [config, setConfig] = useState(() => normalizeOverlayConfig({ [field]: imported }));
    return <><InputRange value={config[field]} min={min} max={max} step={step}
      onChange={next => setConfig(previous => ({ ...previous, [field]: next }))} />
      <output data-config>{JSON.stringify(config)}</output></>;
  }

  it.each(['blur', 'keyup', 'pointerup', 'pointercancel'])('preserves the imported value on %s without any edit', async finish => {
    await act(async () => root.render(<ImportedConsumer />));
    const range = input('range');
    expect(range.value).toBe(native);
    expect(range.parentElement!.textContent).toBe(String(imported));
    await act(async () => {
      range.focus();
      if (finish === 'pointerup' || finish === 'pointercancel') {
        range.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      }
      if (finish === 'blur') range.blur();
      else if (finish === 'keyup') range.dispatchEvent(new KeyboardEvent('keyup', { key: 'Tab', bubbles: true }));
      else range.dispatchEvent(new Event(finish, { bubbles: true }));
    });
    await frame();
    expect(JSON.parse(container.querySelector('[data-config]')!.textContent!)[field]).toBe(imported);
    expect(range.parentElement!.textContent).toBe(String(imported));
  });

  it('commits a real edit from the imported value when keyboard input ends', async () => {
    await act(async () => root.render(<ImportedConsumer />));
    const range = input('range');
    await act(async () => {
      range.focus();
      change(range, String(min + step));
      range.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight', bubbles: true }));
    });
    expect(JSON.parse(container.querySelector('[data-config]')!.textContent!)[field]).toBe(min + step);
    expect(range.parentElement!.textContent).toBe(String(min + step));
    await frame();
    expect(JSON.parse(container.querySelector('[data-config]')!.textContent!)[field]).toBe(min + step);
  });
});

describe('pending control lifecycle', () => {
  it.each(['text', 'color', 'range'])('keeps an external replacement after focused %s blurs without any queued draft', async type => {
    await act(async () => root.render(type === 'range' ? <RangeConsumer /> : <ColorConsumer />));
    const editor = input(type);
    await act(async () => {
      editor.focus();
      if (type === 'range') editor.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    });
    await act(async () => container.querySelector('button')!.click());
    expect(value()).toBe(type === 'range' ? '2.75' : 'rebeccapurple');
    expect(input(type === 'range' ? 'range' : 'text').value).toBe(type === 'range' ? '2.75' : 'rebeccapurple');
    await act(async () => editor.blur());
    await frame();
    expect(value()).toBe(type === 'range' ? '2.75' : 'rebeccapurple');
    expect(input(type === 'range' ? 'range' : 'text').value).toBe(type === 'range' ? '2.75' : 'rebeccapurple');
  });

  it.each(['text', 'color', 'range'])('discards queued %s input when the control unmounts in StrictMode', async type => {
    const received: Array<string | number> = [];
    await act(async () => root.render(<StrictMode>{type === 'range'
      ? <InputRange value={1} min={0} max={3} onChange={next => received.push(next)} />
      : <InputColor value="#112233" onChange={next => received.push(next)} />}</StrictMode>));
    await act(async () => change(input(type), type === 'range' ? '2' : '#abcdef'));
    await act(async () => root.render(null));
    await frame();
    expect(received).toEqual([]);
  });
});

describe('metadata control consumers', () => {
  it('updates fractional border width and transparent background independently through shared controls', async () => {
    function Consumer() {
      const [config, setConfig] = useState<OverlayConfig>({ ...DEFAULT_CONFIG, eventLabelBorderWidth: 0, eventLabelBg: '#112233' });
      return <><EventLabelControls config={config} onUpdate={(key, next) => setConfig(previous => ({ ...previous, [key]: next }))} />
        <output data-config>{JSON.stringify(config)}</output></>;
    }
    await act(async () => root.render(<Consumer />));
    const find = (label: string, type: string) => [...container.querySelectorAll<HTMLInputElement>(`input[type="${type}"]`)]
      .find(element => document.getElementById(element.getAttribute('aria-labelledby')!)?.textContent === label)!;
    const range = find('Толщина рамки подписи', 'range');
    const text = find('Подложка события', 'text');
    await act(async () => { change(range, '0.75'); text.focus(); change(text, 'transparent'); });
    await act(async () => { range.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight', bubbles: true })); text.blur(); });
    const config = JSON.parse(container.querySelector('[data-config]')!.textContent!);
    expect(config).toMatchObject({ eventLabelBorderWidth: 0.75, eventLabelBg: 'transparent', eventLabelColor: DEFAULT_CONFIG.eventLabelColor });
    expect(range.parentElement!.textContent).toBe('0.75px');
    expect(text.value).toBe('transparent');
    await frame();
    expect(JSON.parse(container.querySelector('[data-config]')!.textContent!)).toEqual(config);
  });
});

it('binds boolean and enum input to exactly its field while retaining focus and accessible labels', async () => {
  const edits: Array<[keyof OverlayConfig, unknown]> = [];
  function Form() {
    const [config, set] = useState({ ...DEFAULT_CONFIG, hideBots: false, messagePattern: 'none' as OverlayConfig['messagePattern'] });
    const { toggleField, selectField } = bindConfigFields(config, (key, value) => {
      edits.push([key, value]);
      set(before => ({ ...before, [key]: value }));
    });
    return <>{toggleField('hideBots', 'Скрывать ботов')}{selectField('messagePattern', 'Паттерн', commonSelectChoices.messagePattern)}</>;
  }
  await act(async () => root.render(<Form />));
  const toggle = container.querySelector<HTMLButtonElement>('[role="switch"]')!;
  const select = container.querySelector('select')!;
  expect(toggle.getAttribute('aria-label')).toBe('Скрывать ботов');
  expect(document.getElementById(select.getAttribute('aria-labelledby')!)?.textContent).toBe('Паттерн');
  expect(Array.from(select.options, option => [option.value, option.text])).toEqual(commonSelectChoices.messagePattern.map(x => [x.value, x.label]));
  await act(async () => toggle.click());
  select.focus();
  await act(async () => { select.value = 'diagonal'; select.dispatchEvent(new Event('change', { bubbles: true })); });
  expect(edits).toEqual([['hideBots', true], ['messagePattern', 'diagonal']]);
  expect(toggle.getAttribute('aria-checked')).toBe('true');
  expect(select.value).toBe('diagonal');
  expect(document.activeElement).toBe(select);
});
