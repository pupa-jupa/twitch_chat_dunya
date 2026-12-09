import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG } from '../types/chat';
import { bindConfigFields } from './boundConfigFields';
import { Field, InputColor, InputRange } from './ConfiguratorControls';
import type { NumberKey } from '../utils/normalizeOverlayConfig';

describe('config field binding', () => {
  it('reads and writes the same key for every numeric field, with caller-owned bounds and formatting', () => {
    const update = vi.fn();
    const { rangeField } = bindConfigFields(DEFAULT_CONFIG, update);
    const keys = Object.keys(DEFAULT_CONFIG).filter(k => typeof DEFAULT_CONFIG[k as keyof typeof DEFAULT_CONFIG] === 'number') as NumberKey[];
    for (const key of keys) {
      const field = rangeField(key, 'Координата', -25, 33, 0.25, 'px', 'подсказка');
      expect(field.type).toBe(Field);
      expect(field.props).toMatchObject({ label: 'Координата', hint: 'подсказка' });
      const input = field.props.children;
      expect(input.type).toBe(InputRange);
      expect(input.props).toMatchObject({ value: DEFAULT_CONFIG[key], min: -25, max: 33, step: .25, unit: 'px' });
      input.props.onChange(2.25);
      expect(update).toHaveBeenLastCalledWith(key, 2.25);
    }
    expect(update).toHaveBeenCalledTimes(keys.length);
  });

  it('sends colors without numeric coercion and preserves fractional steps where the editor requests them', () => {
    const update = vi.fn(), settings = { ...DEFAULT_CONFIG, textColor: 'rebeccapurple', fontSize: 16.5 };
    const { colorField, rangeField } = bindConfigFields(settings, update);
    const color = colorField('textColor', 'Цвет');
    expect(color.type).toBe(Field);
    expect(color.props.children.type).toBe(InputColor);
    expect(color.props.children.props.value).toBe('rebeccapurple');
    color.props.children.props.onChange('rgba(1,2,3,0.5)');
    expect(update).toHaveBeenCalledExactlyOnceWith('textColor', 'rgba(1,2,3,0.5)');
    expect(rangeField('fontSize', 'Шрифт', 10, 32).props.children.props.step).toBe(1);
    expect(rangeField('fontSize', 'Шрифт', 10, 18, .5).props.children.props.value).toBe(16.5);
  });
});
