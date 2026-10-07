import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfiguratorV2 } from './ConfiguratorV2';

afterEach(() => vi.unstubAllGlobals());

function renderWorkspace() {
  vi.stubGlobal('window', { location: { href: 'https://example.test/?theme=kiku', search: '?theme=kiku' } });
  return renderToStaticMarkup(<ConfiguratorV2 onLaunchOverlay={() => {}} />);
}

describe('Kiku workspace', () => {
  it('provides channel, composition, typography, behavior, effects and export on one page', () => {
    const html = renderWorkspace();
    for (const control of [
      'Twitch канал', 'Режим сцены', 'Размер текста', 'Размер имени', 'Ширина плашки имени',
      'Показывать эмоуты', 'Показывать время', 'Скрывать ботов', 'Скрывать команды (!)',
      'Появление', 'Исчезновение', 'Уменьшить движение', 'Сила свечения',
      'Блик на карточках', 'Редактировать композицию', 'Export JSON', 'Import JSON',
      'Порядок слоёв', 'На передний план', 'Слои сцены', 'Подписи событий',
      'Размер подписи события', 'Подложка события', 'Свечение подписи', 'Размер счётчика повторов',
    ]) {
      expect(html.includes(control), `Kiku workspace is missing ${control}`).toBe(true);
    }
    expect(html.includes('Настройки Kiku')).toBe(true);
    expect(html.includes('>Поведение</button>')).toBe(false);
    expect(html.includes('Точная настройка и диагностика')).toBe(false);
  });

  it('never offers generic readability controls or conflicting emote sizes in Kiku', () => {
    const html = renderWorkspace();
    expect(html.includes('Readability mode')).toBe(false);
    expect(html.includes('Contrast guard')).toBe(false);
    expect(html.includes('Preview width')).toBe(false);
    const emoteRange = /<input[^>]*type="range"[^>]*min="14"[^>]*max="24"[^>]*>/gu;
    expect([...html.matchAll(emoteRange)]).toHaveLength(1);
  });
});
