import { useEffect, useMemo, useState } from 'react';
import type { OverlayConfig } from '../types/chat';
import { CONFIG_ENUMS } from '../types/configEnums';

type Theme = OverlayConfig['catTheme'];

function readTheme(key?: string) {
  if (!key) return;
  try {
    const saved = window.localStorage.getItem(key);
    return CONFIG_ENUMS.catTheme.find(theme => theme === saved);
  } catch {
    return;
  }
}

export function useCatThemeSwitch(config: OverlayConfig, storageKey?: string) {
  const enabled = config.layoutTemplate === 'catBubble';
  const [selected, setSelected] = useState<Theme | undefined>(() => enabled ? readTheme(storageKey) : undefined);
  const theme = selected ?? config.catTheme;

  useEffect(() => {
    if (!enabled) return;
    const choose = (next: Theme) => {
      setSelected(next);
      if (storageKey) {
        try {
          window.localStorage.setItem(storageKey, next);
        } catch {
          return;
        }
      }
    };
    const keydown = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey || event.ctrlKey || event.shiftKey || event.metaKey || event.isComposing) return;
      if (event.key === '1' || event.code === 'Digit1' || event.code === 'Numpad1') choose('pearl');
      if (event.key === '2' || event.code === 'Digit2' || event.code === 'Numpad2') choose('newyear');
    };
    const toggle = () => choose(theme === 'pearl' ? 'newyear' : 'pearl');
    window.addEventListener('keydown', keydown);
    window.addEventListener('dblclick', toggle);
    return () => {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('dblclick', toggle);
    };
  }, [enabled, storageKey, theme]);

  return useMemo(() => !enabled || theme === config.catTheme ? config : { ...config, catTheme: theme },
    [enabled, config, theme]);
}
