import type { OverlayConfig } from '../types/chat';
import type { ColorKey, NumberKey } from '../utils/normalizeOverlayConfig';
import { Field, InputColor, InputRange } from './ConfiguratorControls';

type Update = <K extends keyof OverlayConfig>(key: K, value: OverlayConfig[K]) => void;

/** Plain JSX factories: no extra component, DOM node, local state or generated ID. */
export function bindConfigFields(config: OverlayConfig, update: Update) {
  return {
    rangeField(key: NumberKey, label: string, min: number, max: number, step = 1, unit = '', hint?: string) {
      return <Field label={label} hint={hint}><InputRange value={config[key]} onChange={value => update(key, value)} min={min} max={max} step={step} unit={unit} /></Field>;
    },
    colorField(key: ColorKey, label: string, hint?: string) {
      return <Field label={label} hint={hint}><InputColor value={config[key]} onChange={value => update(key, value)} /></Field>;
    },
  };
}
