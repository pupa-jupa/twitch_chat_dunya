import type { OverlayConfig } from './chat';

// Each small named group is one unit of the preset vocabulary; missing groups remain absent.
function fields<const K extends readonly (keyof OverlayConfig)[]>(...keys: K) {
  return (...values: { [I in keyof K]: OverlayConfig[K[I]] }) =>
    Object.fromEntries(keys.map((key, i) => [key, values[i]])) as Pick<OverlayConfig, K[number]>;
}

export const themeSurface = fields('messageStylePreset', 'bubbleBackgroundMode', 'textColor', 'messageBg');
export const fill = fields('bubbleBackgroundMode', 'messageBg', 'messageBgOpacity');
export const gradient = fields('messageGradientStart', 'messageGradientEnd', 'messageGradientAngle');
export const bubbleGeometry = fields('messageBorderRadius', 'messagePadding', 'messageBorderWidth', 'messageBorderLeft');
export const themeEdge = fields('messageBgOpacity', 'messageBorderRadius', 'messageBorderWidth');
export const outline = fields('messageBorderColor', 'messageBorderWidth', 'messageBorderLeft');
export const bubbleSpacing = fields('messageBorderRadius', 'messagePadding');
export const ink = fields('textColor', 'customUsernameColor');
export const accent = fields('accentVariant', 'accentColorSource');
export const typefaces = fields('fontFamily', 'fontWeight', 'usernameFontWeight');
export const typeface = fields('fontFamily', 'fontWeight');
export const nickCase = fields('usernameFontWeight', 'usernameTextTransform', 'usernameLetterSpacing');
export const sceneAnchor = fields('chatAnchor', 'safeAreaX', 'safeAreaY');
export const sceneLayout = fields('density', 'layoutTemplate');
export const sceneFrame = fields('chatFrameStyle', 'chatFrameOpacity', 'chatFramePadding');
export const viewport = fields('previewCanvasWidth', 'previewCanvasHeight');
export const quietPattern = { messagePattern: 'none', animatedGradient: false, particleMode: 'off' } as const satisfies Partial<OverlayConfig>;
export const softHierarchy = { usernameColorCorrection: 'soften', motionPreset: 'soft', roleStyleIntensity: 'low' } as const satisfies Partial<OverlayConfig>;
