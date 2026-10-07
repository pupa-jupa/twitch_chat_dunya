import type { OverlayConfig } from '../types/chat';
import { Field, InputColor, InputRange } from './ConfiguratorControls';
export interface MessageMetaControlsProps {
  config: OverlayConfig;
  onUpdate: (key: keyof OverlayConfig, value: OverlayConfig[keyof OverlayConfig]) => void;
}
type NumberField = { [K in keyof OverlayConfig]: OverlayConfig[K] extends number ? K : never }[keyof OverlayConfig];
type ColorField = 'eventLabelColor' | 'eventLabelBg' | 'eventLabelBorderColor' | 'eventLabelTextStrokeColor'
  | 'eventLabelGlowColor' | 'timestampColor' | 'repeatBadgeColor' | 'repeatBadgeBg';

function NumberControl({ config, onUpdate, field, label, min, max, step = 1, unit = '' }: MessageMetaControlsProps & {
  field: NumberField; label: string; min: number; max: number; step?: number; unit?: string;
}) {
  return <Field label={label}><InputRange value={config[field]} onChange={value => onUpdate(field, value)} min={min} max={max} step={step} unit={unit} /></Field>;
}
function ColorControl({ config, onUpdate, field, label }: MessageMetaControlsProps & { field: ColorField; label: string }) {
  return <Field label={label}><InputColor value={config[field]} onChange={value => onUpdate(field, value)} /></Field>;
}

/** Shared controls for all renderers; the owning panel supplies its section. */
export function EventLabelControls(props: MessageMetaControlsProps) {
  const isKiku = props.config.theme === 'kiku';
  return <>
    <NumberControl {...props} field="eventLabelFontSize" label="Размер подписи события" min={8} max={isKiku ? 16 : 24} unit="px" />
    <NumberControl {...props} field="eventLabelFontWeight" label="Жирность подписи события" min={400} max={900} step={100} />
    <ColorControl {...props} field="eventLabelColor" label="Цвет подписи события" />
    <NumberControl {...props} field="eventLabelOpacity" label="Прозрачность подписи события" min={0} max={100} unit="%" />
    <ColorControl {...props} field="eventLabelBg" label="Подложка события" />
    <NumberControl {...props} field="eventLabelBgOpacity" label="Прозрачность подложки события" min={0} max={100} unit="%" />
    <ColorControl {...props} field="eventLabelBorderColor" label="Цвет рамки подписи" />
    <NumberControl {...props} field="eventLabelBorderWidth" label="Толщина рамки подписи" min={0} max={3} step={0.25} unit="px" />
    <NumberControl {...props} field="eventLabelTextStrokeWidth" label="Обводка подписи" min={0} max={2} step={0.1} unit="px" />
    <ColorControl {...props} field="eventLabelTextStrokeColor" label="Цвет обводки подписи" />
    <NumberControl {...props} field="eventLabelGlowIntensity" label="Свечение подписи" min={0} max={3} step={0.1} />
    <ColorControl {...props} field="eventLabelGlowColor" label="Цвет свечения подписи" />
    <NumberControl {...props} field="eventLabelPaddingX" label="Отступ подписи по X" min={0} max={isKiku ? 8 : 20} unit="px" />
    <NumberControl {...props} field="eventLabelPaddingY" label="Отступ подписи по Y" min={0} max={isKiku ? 4 : 12} unit="px" />
    <NumberControl {...props} field="eventLabelRadius" label="Скругление подписи" min={0} max={24} unit="px" />
  </>;
}

export function TimestampControls(props: MessageMetaControlsProps) {
  return <>
    <NumberControl {...props} field="timestampFontSize" label="Размер времени" min={8} max={20} unit="px" />
    <ColorControl {...props} field="timestampColor" label="Цвет времени" />
    <NumberControl {...props} field="timestampOpacity" label="Прозрачность времени" min={0} max={100} unit="%" />
  </>;
}

export function RepeatBadgeControls(props: MessageMetaControlsProps) {
  return <>
    <NumberControl {...props} field="repeatBadgeFontSize" label="Размер счётчика повторов" min={8} max={20} unit="px" />
    <ColorControl {...props} field="repeatBadgeColor" label="Цвет счётчика повторов" />
    <ColorControl {...props} field="repeatBadgeBg" label="Подложка счётчика" />
    <NumberControl {...props} field="repeatBadgeBgOpacity" label="Прозрачность подложки счётчика" min={0} max={100} unit="%" />
  </>;
}
