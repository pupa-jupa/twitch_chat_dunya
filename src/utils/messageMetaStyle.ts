import type { CSSProperties } from 'react';
import type { OverlayConfig } from '../types/chat';
import { hexToRgba } from './messageStyleEngine';

const INDEPENDENT_TEXT: CSSProperties = {
  WebkitTextStroke: '0px transparent', WebkitTextFillColor: 'currentColor',
  paintOrder: 'stroke fill', textShadow: 'none', letterSpacing: 'normal', textTransform: 'none',
};

export function resolveEventLabelStyle(config: OverlayConfig): CSSProperties {
  const glow = config.eventLabelGlowIntensity;
  const shadow = '0 1px 2px rgba(0,0,0,0.6)';
  return {
    ...INDEPENDENT_TEXT,
    display: 'inline-flex', alignItems: 'center', maxWidth: '100%', boxSizing: 'border-box',
    gap: 4, fontSize: config.eventLabelFontSize, fontWeight: config.eventLabelFontWeight,
    fontFamily: config.fontFamily, lineHeight: 1.2, color: config.eventLabelColor,
    opacity: config.eventLabelOpacity / 100,
    background: hexToRgba(config.eventLabelBg, config.eventLabelBgOpacity / 100),
    border: `${config.eventLabelBorderWidth}px solid ${config.eventLabelBorderColor}`,
    padding: `${config.eventLabelPaddingY}px ${config.eventLabelPaddingX}px`, borderRadius: config.eventLabelRadius,
    marginBottom: 0, whiteSpace: 'normal', overflowWrap: 'anywhere',
    WebkitTextStroke: config.eventLabelTextStrokeWidth > 0
      ? `${config.eventLabelTextStrokeWidth}px ${config.eventLabelTextStrokeColor}` : '0px transparent',
    textShadow: glow > 0 ? `${shadow}, 0 0 ${3 * glow}px ${config.eventLabelGlowColor}, 0 0 ${7 * glow}px ${config.eventLabelGlowColor}` : shadow,
  };
}

export function resolveTimestampStyle(config: OverlayConfig): CSSProperties {
  return { ...INDEPENDENT_TEXT, color: config.timestampColor, fontSize: config.timestampFontSize,
    fontFamily: config.fontFamily, fontWeight: 500, opacity: config.timestampOpacity / 100,
    marginLeft: 6, lineHeight: 1.2, verticalAlign: 'middle', whiteSpace: 'nowrap' };
}

export function resolveRepeatBadgeStyle(config: OverlayConfig): CSSProperties {
  return { ...INDEPENDENT_TEXT, marginLeft: 6, padding: '1px 6px', fontSize: config.repeatBadgeFontSize,
    fontFamily: config.fontFamily, fontWeight: 800, opacity: 1, lineHeight: 1.2,
    background: hexToRgba(config.repeatBadgeBg, config.repeatBadgeBgOpacity / 100), color: config.repeatBadgeColor,
    borderRadius: 10, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', verticalAlign: 'middle',
    animation: config.reducedMotion ? 'none' : 'chatPopIn 0.3s ease-out' };
}
