import type { OverlayConfig } from '../types/chat';
import { bindConfigFields } from './boundConfigFields';
export interface MessageMetaControlsProps {
  config: OverlayConfig;
  onUpdate: (key: keyof OverlayConfig, value: OverlayConfig[keyof OverlayConfig]) => void;
}
/** Shared controls for all renderers; the owning panel supplies its section. */
export function EventLabelControls(props: MessageMetaControlsProps) {
  const { rangeField, colorField } = bindConfigFields(props.config, props.onUpdate);
  const isKiku = props.config.theme === 'kiku';
  return <>
    {rangeField('eventLabelFontSize', 'Размер подписи события', 8, isKiku ? 16 : 24, 1, 'px')}
    {rangeField('eventLabelFontWeight', 'Жирность подписи события', 400, 900, 100)}
    {colorField('eventLabelColor', 'Цвет подписи события')}
    {rangeField('eventLabelOpacity', 'Прозрачность подписи события', 0, 100, 1, '%')}
    {colorField('eventLabelBg', 'Подложка события')}
    {rangeField('eventLabelBgOpacity', 'Прозрачность подложки события', 0, 100, 1, '%')}
    {colorField('eventLabelBorderColor', 'Цвет рамки подписи')}
    {rangeField('eventLabelBorderWidth', 'Толщина рамки подписи', 0, 3, 0.25, 'px')}
    {rangeField('eventLabelTextStrokeWidth', 'Обводка подписи', 0, 2, 0.1, 'px')}
    {colorField('eventLabelTextStrokeColor', 'Цвет обводки подписи')}
    {rangeField('eventLabelGlowIntensity', 'Свечение подписи', 0, 3, 0.1)}
    {colorField('eventLabelGlowColor', 'Цвет свечения подписи')}
    {rangeField('eventLabelPaddingX', 'Отступ подписи по X', 0, isKiku ? 8 : 20, 1, 'px')}
    {rangeField('eventLabelPaddingY', 'Отступ подписи по Y', 0, isKiku ? 4 : 12, 1, 'px')}
    {rangeField('eventLabelRadius', 'Скругление подписи', 0, 24, 1, 'px')}
  </>;
}

export function TimestampControls(props: MessageMetaControlsProps) {
  const { rangeField, colorField } = bindConfigFields(props.config, props.onUpdate);
  return <>
    {rangeField('timestampFontSize', 'Размер времени', 8, 20, 1, 'px')}
    {colorField('timestampColor', 'Цвет времени')}
    {rangeField('timestampOpacity', 'Прозрачность времени', 0, 100, 1, '%')}
  </>;
}

export function RepeatBadgeControls(props: MessageMetaControlsProps) {
  const { rangeField, colorField } = bindConfigFields(props.config, props.onUpdate);
  return <>
    {rangeField('repeatBadgeFontSize', 'Размер счётчика повторов', 8, 20, 1, 'px')}
    {colorField('repeatBadgeColor', 'Цвет счётчика повторов')}
    {colorField('repeatBadgeBg', 'Подложка счётчика')}
    {rangeField('repeatBadgeBgOpacity', 'Прозрачность подложки счётчика', 0, 100, 1, '%')}
  </>;
}
