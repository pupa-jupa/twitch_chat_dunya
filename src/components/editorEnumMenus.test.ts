import { describe, expect, it } from 'vitest';
import { CONFIG_ENUMS } from '../types/configEnums';
import { editorMenus } from './editorEnumMenus';

describe('editor menu labels and persisted values', () => {
  it('keeps the wire order for every shared menu, including translated labels', () => {
    for (const [name, menu] of Object.entries(editorMenus)) {
      const key = name as keyof typeof CONFIG_ENUMS;
      expect(menu.map(option => option.value), name).toEqual(CONFIG_ENUMS[key]);
      expect(menu.every(option => /[а-яё]/iu.test(option.label)), name).toBe(true);
    }
  });

  it('separates localized labels without storing display text as a selection', () => {
    expect(editorMenus.textAlign).toEqual([
      { value: 'left', label: 'Слева' }, { value: 'center', label: 'По центру' }, { value: 'right', label: 'Справа' },
    ]);
    expect(editorMenus.animationOut.find(option => option.value === 'shrinkOut')?.label).toBe('Сжатие');
    expect(editorMenus.animationIn.find(option => option.value === 'bounceIn')?.label).toBe('Пружина');
  });
});
