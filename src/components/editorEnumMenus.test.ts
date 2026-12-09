import { describe, expect, it } from 'vitest';
import { CONFIG_ENUMS } from '../types/configEnums';
import { editorMenus } from './editorEnumMenus';

describe('editor menu labels and persisted values', () => {
  it('keeps the wire order for every shared menu, including translated Kiku variants', () => {
    const variants: Record<string, keyof typeof CONFIG_ENUMS> = {
      standardAnimationOut: 'animationOut', kikuTextAlign: 'textAlign', kikuBodyEmphasis: 'bodyEmphasis',
      kikuEventLabelMode: 'eventLabelMode', kikuAnimationIn: 'animationIn',
    };
    for (const [name, menu] of Object.entries(editorMenus)) {
      const key = variants[name] ?? name as keyof typeof CONFIG_ENUMS;
      expect(menu.map(option => option.value), name).toEqual(CONFIG_ENUMS[key]);
      expect(menu.every(option => option.label.trim().length > 0), name).toBe(true);
    }
  });

  it('separates localized labels without storing display text as a selection', () => {
    expect(editorMenus.textAlign.map(option => option.label)).toEqual(['Left', 'Center', 'Right']);
    expect(editorMenus.kikuTextAlign).toEqual([
      { value: 'left', label: 'Слева' }, { value: 'center', label: 'По центру' }, { value: 'right', label: 'Справа' },
    ]);
    expect(editorMenus.standardAnimationOut.find(option => option.value === 'shrinkOut')?.label).toBe('Shrink');
    expect(editorMenus.kikuAnimationIn.find(option => option.value === 'bounceIn')?.label).toBe('Пружина');
  });
});
