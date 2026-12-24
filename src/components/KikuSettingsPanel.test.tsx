// @vitest-environment jsdom
import { act, useState, type ComponentProps } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, type OverlayConfig } from '../types/chat';
import { applyThemePreset } from '../utils/overlayConfigTools';
import { applyKikuSceneMode, resolveEffectiveOverlayConfig } from '../utils/kikuPreset';
import type { KikuEditTarget } from '../utils/kikuComposition';
import { KikuSettingsPanel } from './KikuSettingsPanel';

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
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function Harness({ initial = {}, atomic = true, page }: {
  initial?: Partial<OverlayConfig>; atomic?: boolean; page?: ComponentProps<typeof KikuSettingsPanel>['page'];
}) {
  const [config, setConfig] = useState(() => ({
    ...applyThemePreset(DEFAULT_CONFIG, 'kiku'),
    kikuNameplateOffsetX: 15, kikuNameplateOffsetY: -10,
    kikuBodyOffsetX: 8, kikuBodyOffsetY: 9,
    ...initial,
  }));
  const [selected, setSelected] = useState<KikuEditTarget>('chat');
  const [editing, setEditing] = useState(false);
  const effective = resolveEffectiveOverlayConfig(config);
  return <>
    <KikuSettingsPanel config={effective}
      onUpdate={(key, value) => setConfig(current => ({ ...current, [key]: value }))}
      onPatch={atomic ? patch => setConfig(current => ({ ...current, ...patch })) : undefined}
      onSceneModeChange={mode => setConfig(current => applyKikuSceneMode(current, mode))}
      editing={editing} onEditingChange={setEditing} selectedTarget={selected} onSelectTarget={setSelected}
      page={page} />
    <output data-state>{JSON.stringify({ config: effective, raw: config, selected, editing })}</output>
  </>;
}

async function mount(props: Parameters<typeof Harness>[0] = {}) {
  await act(async () => root.render(<Harness {...props} />));
}

function state(): { config: OverlayConfig; raw: OverlayConfig; selected: KikuEditTarget; editing: boolean } {
  return JSON.parse(container.querySelector('[data-state]')!.textContent!);
}

function control<T extends HTMLInputElement | HTMLSelectElement>(label: string, type?: string): T {
  const found = [...container.querySelectorAll<T>('input,select')].find(element => {
    if (type && element.getAttribute('type') !== type) return false;
    const accessibleName = element.getAttribute('aria-label') ?? element.getAttribute('aria-labelledby')
      ?.split(' ').map(id => document.getElementById(id)?.textContent).join(' ');
    return accessibleName === label || accessibleName?.startsWith(`${label}(`);
  });
  if (!found) throw new Error(`Missing ${type ?? ''} control: ${label}`);
  return found;
}

function button(label: string, scope: ParentNode = container): HTMLButtonElement {
  const found = [...scope.querySelectorAll<HTMLButtonElement>('button')].find(element =>
    element.textContent?.trim() === label || element.getAttribute('aria-label') === label);
  if (!found) throw new Error(`Missing button: ${label}`);
  return found;
}

async function click(label: string, scope?: ParentNode) {
  await act(async () => button(label, scope).click());
}

async function input(label: string, value: string, type?: string) {
  const element = control<HTMLInputElement>(label, type);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  return element;
}

async function range(label: string, value: string) {
  const element = await input(label, value, 'range');
  await act(async () => element.dispatchEvent(new Event('pointerup', { bubbles: true })));
}

async function select(label: string, value: string) {
  await act(async () => {
    const element = control<HTMLSelectElement>(label);
    element.value = value;
    element.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

describe('Kiku scene and composition controls', () => {
  it('normalizes mention logins independently of the shared channel', async () => {
    await mount({ page: 'chat', initial: { channel: 'mixedchannel' } });
    expect(() => control('Twitch канал')).toThrow('Missing');
    await input('Ник для упоминаний', '@Streamer.Name_1');
    expect(state().config).toMatchObject({ channel: 'mixedchannel', streamerName: 'streamername_1' });
    await input('Ник для упоминаний', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ12345');
    expect(state().config.streamerName).toBe('abcdefghijklmnopqrstuvwxy');
  });

  it('switches scene dimensions and offers only the composition controls available in that scene', async () => {
    await mount();
    expect(state().config).toMatchObject({ previewCanvasWidth: 950, previewCanvasHeight: 790 });
    expect(control('Непрозрачность рамки', 'range')).toBeTruthy();
    await click('Рамка и чат');
    await click('Комната');
    expect(state().config).toMatchObject({ kikuSceneMode: 'room', previewCanvasWidth: 1920, previewCanvasHeight: 1080 });
    expect(container.querySelector('[aria-label="Рамка и чат: X"]')).toBeNull();
    expect(control<HTMLInputElement>('Область чата: X').value).toBe('0');
    await mount({ page: 'layout' });
    expect(container.querySelector('[aria-label="Слои сцены"]')).toBeNull();
    await mount();
    expect(container.querySelector('[role="group"][aria-label="Положение чата"]')).toBeNull();
    await click('Только облачка');
    expect(state().config).toMatchObject({ kikuSceneMode: 'bubbles', previewCanvasWidth: 500, previewCanvasHeight: 790 });
    await click('Справа снизу');
    expect(button('Справа снизу').getAttribute('aria-pressed')).toBe('true');
    expect(state().config.chatAnchor).toBe('bottom-right');
    await click('С рамкой');
    expect(state().config).toMatchObject({ previewCanvasWidth: 950, previewCanvasHeight: 790, chatAnchor: 'bottom-right' });
    await mount({ page: 'layout' });
    expect(container.querySelector('section[aria-label="Слои сцены"]')).not.toBeNull();
  });

  it.each([true, false])('edits and resets only the selected coordinates with atomic patch=%s', async atomic => {
    await mount({ atomic });
    await click('Редактировать композицию');
    await click('Плашка имени');
    expect(state()).toMatchObject({ selected: 'nameplate', editing: true });
    await input('Плашка имени: X', '42');
    await input('Плашка имени: Y', '-23');
    expect(state().config).toMatchObject({ kikuNameplateOffsetX: 42, kikuNameplateOffsetY: -23, kikuBodyOffsetX: 8, kikuBodyOffsetY: 9 });
    await click('Сбросить элемент');
    expect(state().config).toMatchObject({ kikuNameplateOffsetX: 0, kikuNameplateOffsetY: 0, kikuBodyOffsetX: 8, kikuBodyOffsetY: 9 });
    expect(control<HTMLInputElement>('Плашка имени: X').value).toBe('0');
  });

  it.each([true, false])('leaves the unedited imported axis intact with atomic patch=%s', async atomic => {
    await mount({ atomic, initial: { kikuFlowerOffsetY: 9.4 } });
    await click('Цветочек');
    await input('Цветочек: X', '12.7');
    expect(state().config).toMatchObject({ kikuFlowerOffsetX: 13, kikuFlowerOffsetY: 9 });
    expect(state().raw).toMatchObject({ kikuFlowerOffsetX: 13, kikuFlowerOffsetY: 9.4 });
  });

  it('bounds and rounds coordinates and restores a cleared draft on blur', async () => {
    await mount();
    await click('Плашка имени');
    await input('Плашка имени: X', '2000');
    expect(state().config.kikuNameplateOffsetX).toBe(200);
    const x = await input('Плашка имени: X', '-12.7');
    expect(state().config.kikuNameplateOffsetX).toBe(-13);
    await act(async () => x.focus());
    await input('Плашка имени: X', '');
    expect(state().config.kikuNameplateOffsetX).toBe(-13);
    expect(x.value).toBe('');
    await act(async () => x.blur());
    expect(x.value).toBe('-13');
    await input('Плашка имени: X', '18');
    await act(async () => x.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
    expect(state().config.kikuNameplateOffsetX).toBe(18);
    expect(state().config.kikuNameplateOffsetY).toBe(-10);
  });

  it('resets all composition offsets while retaining appearance and layer order', async () => {
    await mount({ initial: { kikuFrameOffsetX: 123, kikuChatOffsetY: -34, kikuRoleMarkerOffsetX: 5, kikuPawOffsetY: 6,
      kikuFlowerOffsetX: -9, kikuFlowerOffsetY: 2,
      kikuCardLayerOrder: 'body,nameplate,paw,roleMarker', kikuSceneLayerOrder: 'frame,chat', kikuNameplateWidth: 100 } });
    await click('Сбросить композицию');
    const config = state().config;
    expect([
      config.kikuFrameOffsetX, config.kikuFrameOffsetY, config.kikuChatOffsetX, config.kikuChatOffsetY,
      config.kikuNameplateOffsetX, config.kikuNameplateOffsetY, config.kikuBodyOffsetX, config.kikuBodyOffsetY,
      config.kikuRoleMarkerOffsetX, config.kikuRoleMarkerOffsetY, config.kikuPawOffsetX, config.kikuPawOffsetY,
      config.kikuFlowerOffsetX, config.kikuFlowerOffsetY,
    ]).toEqual(Array(14).fill(0));
    expect(config).toMatchObject({ kikuCardLayerOrder: 'body,nameplate,paw,roleMarker', kikuSceneLayerOrder: 'frame,chat', kikuNameplateWidth: 100 });
  });

  it('selects layers through the panel and enables editing without moving their coordinates', async () => {
    await mount({ page: 'layout' });
    await click('Выбрать слой: Лапка');
    expect(state()).toMatchObject({ selected: 'paw', editing: true });
    await mount();
    expect(control<HTMLInputElement>('Лапка: X').value).toBe('0');
    await mount({ page: 'layout' });
    await click('Плашка имени: выше');
    expect(state()).toMatchObject({ selected: 'nameplate', editing: true,
      config: { kikuNameplateOffsetX: 15, kikuNameplateOffsetY: -10, kikuCardLayerOrder: 'roleMarker,nameplate,paw,body' } });
  });
});

describe('Kiku message and appearance settings', () => {
  it.each([
    ['Размер текста', '16.5', 'fontSize', 16.5, 'text'],
    ['Размер имени', '9.25', 'usernameFontSize', 9.25, 'text'],
    ['Ширина плашки имени', '120', 'kikuNameplateWidth', 120, 'text'],
    ['Скрывать через', '45', 'hideAfter', 45, 'chat'],
    ['Макс. сообщений', '12', 'maxMessages', 12, 'chat'],
    ['Сила свечения', '1.7', 'textGlowIntensity', 1.7, 'effects'],
    ['Обводка текста', '0.8', 'messageTextStrokeWidth', 0.8, 'effects'],
    ['Непрозрачность текста', '60', 'messageTextOpacity', 60, 'effects'],
    ['Непрозрачность рамки', '65', 'kikuFrameOpacity', 65, 'appearance'],
    ['Непрозрачность карточек', '70', 'kikuDecorationOpacity', 70, 'appearance'],
    ['Время показа событий', '2.5', 'eventDurationMultiplier', 2.5, 'chat'],
    ['Длительность анимации', '460', 'animationSpeed', 460, 'effects'],
  ] as const)('applies %s to its intended configuration field', async (label, value, key, expected, page) => {
    await mount({ page });
    await range(label, value);
    expect(state().config[key]).toBe(expected);
    expect(control<HTMLInputElement>(label, 'range').value).toBe(value);
  });

  it('keeps emote-only size within 42 px after increasing the base emote size', async () => {
    await mount({ page: 'text' });
    await range('Увеличение одиночных эмоутов', '2.3');
    expect(state().config.emoteOnlyScale).toBe(2.3);
    await range('Размер эмоутов', '24');
    expect(state().config).toMatchObject({ emoteSize: 24, emoteOnlyScale: 1.75 });
    expect(control<HTMLInputElement>('Увеличение одиночных эмоутов', 'range').max).toBe('1.75');
    expect(control<HTMLInputElement>('Увеличение одиночных эмоутов', 'range').value).toBe('1.75');
    await click('Показывать эмоуты');
    expect(state().config.showEmotes).toBe(false);
  });

  it('retains timestamp and repeat-badge appearance when their controls are toggled off and on', async () => {
    await mount({ page: 'chat', initial: { showTimestamp: false, enableSpamCollapse: false } });
    await click('Показывать время');
    await range('Размер времени', '15');
    await click('Показывать время');
    expect(() => control('Размер времени')).toThrow('Missing');
    await click('Показывать время');
    expect(control<HTMLInputElement>('Размер времени', 'range').value).toBe('15');
    await click('Сжатие повторов');
    await range('Размер счётчика повторов', '17');
    await click('Сжатие повторов');
    expect(() => control('Размер счётчика повторов')).toThrow('Missing');
    await click('Сжатие повторов');
    expect(state().config).toMatchObject({ timestampFontSize: 15, repeatBadgeFontSize: 17 });
    expect(control<HTMLInputElement>('Размер счётчика повторов', 'range').value).toBe('17');
  });

  it('applies flow, filtering, link replacement and motion selections independently', async () => {
    await mount({ page: 'chat', initial: { hideBots: false, hideCommands: false, priorityMode: false, collapseSameUser: false, reducedMotion: false } });
    await select('Направление', 'bottom-to-top');
    await select('Ссылки', 'replace');
    await input('Текст замены ссылки', '[link]');
    for (const label of ['Скрывать ботов', 'Скрывать команды (!)', 'Приоритет событий и ролей', 'Объединять сообщения автора']) await click(label);
    await mount({ page: 'effects' });
    await select('Появление', 'bounceIn');
    await select('Исчезновение', 'shrinkOut');
    await click('Уменьшить движение');
    expect(state().config).toMatchObject({ direction: 'bottom-to-top', linkHandling: 'replace', linkReplacement: '[link]',
      animationIn: 'bounceIn', animationOut: 'shrinkOut', hideBots: true, hideCommands: true, priorityMode: true,
      collapseSameUser: true, reducedMotion: true });
  });

  it('keeps the palette in sync with text controls and omits unrelated backgrounds', async () => {
    await mount({ page: 'palette' });
    expect(() => control('Фон сообщения')).toThrow('Missing');
    expect(() => control('Подложка имени')).toThrow('Missing');
    const text = await input('Цвет текста', '#abc', 'text');
    await act(async () => { text.focus(); text.blur(); });
    await mount({ page: 'text' });
    expect(control<HTMLInputElement>('Цвет текста', 'text').value).toBe('#aabbcc');
  });

  it('changes text, name, mention and event appearance through the real shared controls', async () => {
    await mount({ page: 'text', initial: { nicknameGradient: false, enableShimmer: false, enableSubStyles: false, enableBitsStyles: false, highlightMentions: false } });
    await click('Справа');
    expect(button('Справа').getAttribute('aria-pressed')).toBe('true');
    await select('Акцент в тексте', 'firstWord');
    const color = async (label: string, value: string) => {
      const element = await input(label, value, 'text');
      await act(async () => { element.focus(); element.blur(); });
    };
    await color('Цвет текста', '#123456');
    await color('Цвет имени', '#345678');
    await mount({ page: 'effects' });
    await click('Градиент имени');
    await click('Блик на карточках');
    await color('Второй цвет имени', '#567890');
    await color('Цвет обводки', '#789abc');
    await mount({ page: 'chat' });
    await select('Вид подписи события', 'text');
    for (const label of ['Подписи подписок и подарков', 'Подписи Bits', 'Подсвечивать упоминания']) await click(label);
    await color('Цвет упоминания', '#abcdef');
    await color('Цвет подписи события', '#fedcba');
    await range('Размер подписи события', '15');
    expect(state().config).toMatchObject({ textAlign: 'right', bodyEmphasis: 'firstWord', eventLabelMode: 'text', nicknameGradient: true,
      enableShimmer: true, enableSubStyles: true, enableBitsStyles: true, highlightMentions: true,
      textColor: '#123456', customUsernameColor: '#345678', usernameGradientEnd: '#567890', messageTextStrokeColor: '#789abc',
      mentionColor: '#abcdef', eventLabelColor: '#fedcba', eventLabelFontSize: 15 });
  });
});
