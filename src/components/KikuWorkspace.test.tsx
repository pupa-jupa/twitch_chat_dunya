import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initialConfig } from '../utils/configuratorModel';
import { KikuSettingsPanel } from './KikuSettingsPanel';
import { ConfiguratorV2 } from './ConfiguratorV2';

afterEach(() => vi.unstubAllGlobals());

function renderWorkspace() {
  vi.stubGlobal('window', { location: { href: 'https://example.test/?theme=kiku', search: '?theme=kiku' } });
  return renderToStaticMarkup(<ConfiguratorV2 onLaunchOverlay={() => {}} />);
}

describe('Kiku workspace', () => {
  it('opens the Kiku scene in the same editor without legacy themes or recipes', () => {
    const html = renderWorkspace();
    for (const label of ['Котики', 'Kiku', 'Twitch канал', 'Сцена', 'Текст', 'Цвета', 'Чат', 'Эффекты', 'Слои',
      'С рамкой', 'Комната', 'Только облачка', 'Редактировать композицию']) {
      expect(html.includes(label), label).toBe(true);
    }
    for (const label of ['Другие темы', 'Kawaii', 'Clean OBS', 'Готовые сочетания', 'Размер имени', 'Скрывать ботов']) {
      expect(html.includes(label), label).toBe(false);
    }
    expect(html.includes('data-kiku-stage="transparent"')).toBe(true);
  });

  it('keeps controls on the right page and offers a single emote size', () => {
    const pages = {
      palette: ['Цвет текста', 'Цвет имени', 'Цвет времени', 'Цвет упоминания'],
      text: ['Размер текста', 'Размер имени', 'Ширина плашки имени', 'Показывать эмоуты'],
      chat: ['Показывать время', 'Скрывать ботов', 'Скрывать команды (!)', 'Подписи событий',
        'Размер подписи события', 'Подложка события', 'Свечение подписи', 'Размер счётчика повторов'],
      effects: ['Появление', 'Исчезновение', 'Уменьшить движение', 'Сила свечения', 'Блик на карточках'],
      layout: ['На передний план', 'Слои сцены'],
    };
    const html = (Object.keys(pages) as (keyof typeof pages)[]).map(page => {
      const content = renderToStaticMarkup(<KikuSettingsPanel page={page} config={initialConfig('kiku')}
        onUpdate={() => undefined} onSceneModeChange={() => undefined} />);
      for (const label of pages[page]) expect(content.includes(label), page + ' / ' + label).toBe(true);
      return content;
    }).join('');
    for (const legacy of ['Readability mode', 'Contrast guard', 'Preview width', 'Twitch канал']) {
      expect(html.includes(legacy), legacy).toBe(false);
    }
    expect([...html.matchAll(/<input[^>]*type="range"[^>]*min="14"[^>]*max="24"[^>]*>/gu)]).toHaveLength(1);
  });
});
