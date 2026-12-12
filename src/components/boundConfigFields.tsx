import type { OverlayConfig } from '../types/chat';
import type { ColorKey, NumberKey } from '../utils/normalizeOverlayConfig';
import { Field, InputColor, InputRange, InputText, RowToggle, Select } from './ConfiguratorControls';

type KeysOf<T> = { [K in keyof OverlayConfig]: OverlayConfig[K] extends T ? K : never }[keyof OverlayConfig];
type Update = <K extends keyof OverlayConfig>(key: K, value: OverlayConfig[K]) => void;

/** Plain JSX factories: no extra component, DOM node, local state or generated ID. */
export function bindConfigFields(config: OverlayConfig, update: Update) {
  return {
    loginField(key: 'channel' | 'streamerName') {
      const channel = key === 'channel';
      return (
        <Field label={channel ? 'Twitch канал' : 'Ник для упоминаний'} hint={channel ? 'без #' : undefined}>
          <InputText value={config[key]} placeholder={channel ? 'например: xqc' : 'имя канала'}
            onChange={value => update(key, value.toLowerCase().replace(/[^a-z0-9_]/gu, '').slice(0, 25))} />
        </Field>
      );
    },
    toggleField(key: KeysOf<boolean>, label: string) {
      return <RowToggle label={label} value={config[key]} onChange={next => update(key, next)} />;
    },
    selectField<K extends KeysOf<string>>(key: K, label: string, options: ReadonlyArray<{ value: NoInfer<OverlayConfig[K]>; label: string }>, hint?: string) {
      return <Field label={label} hint={hint}><Select value={config[key]} onChange={next => update(key, next)} options={options} /></Field>;
    },
    rangeField(key: NumberKey, label: string, min: number, max: number, step = 1, unit = '', hint?: string) {
      return <Field label={label} hint={hint}><InputRange value={config[key]} onChange={value => update(key, value)} min={min} max={max} step={step} unit={unit} /></Field>;
    },
    colorField(key: ColorKey, label: string, hint?: string) {
      return <Field label={label} hint={hint}><InputColor value={config[key]} onChange={value => update(key, value)} /></Field>;
    },
  };
}
