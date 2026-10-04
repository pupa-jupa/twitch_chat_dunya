import { OverlayConfig, DEFAULT_CONFIG } from '../types/chat';
import { applyVisualAssetPack } from '../utils/chatSkinAssets';
import { applyMessageStylePreset } from '../utils/messageStyleEngine';
import { applySceneProfile, applyStylePack, applyThemePreset, resolveEffectiveOverlayConfig } from '../utils/overlayConfigTools';
import { ChatOverlay } from './ChatOverlay';
import { KikuStage } from './KikuStage';

interface Props {
  config: OverlayConfig;
}

export function OverlayPage({ config }: Props) {
  const effectiveConfig = resolveEffectiveOverlayConfig(config);

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        overflow: 'hidden',
        background: 'transparent',
        margin: 0,
        padding: 0,
      }}
    >
      <KikuStage config={effectiveConfig}>
        <ChatOverlay config={effectiveConfig} isPreview={false} />
      </KikuStage>
    </div>
  );
}

// Parse config from URL search params
export function parseConfigFromUrl(): OverlayConfig {
  return parseConfigFromSearch(window.location.search);
}

export function parseConfigFromSearch(search: string): OverlayConfig {
  const params = new URLSearchParams(search);
  const explicitConfig: Partial<OverlayConfig> = {};

  const str = (key: keyof OverlayConfig) => {
    const v = params.get(key as string);
    if (v !== null) (explicitConfig as Record<string, unknown>)[key] = v;
  };
  const num = (key: keyof OverlayConfig) => {
    const v = params.get(key as string);
    if (v === null || v.trim() === '') return;
    const value = Number(v);
    if (Number.isFinite(value)) (explicitConfig as Record<string, unknown>)[key] = value;
  };
  const bool = (key: keyof OverlayConfig) => {
    const v = params.get(key as string);
    if (v !== null) (explicitConfig as Record<string, unknown>)[key] = v === 'true';
  };

  // String params
  str('channel');
  str('direction');
  str('fontFamily');
  str('fontWeight');
  str('textColor');
  str('usernameColor');
  str('customUsernameColor');
  str('timestampColor');
  str('messageBg');
  str('messageStylePreset');
  str('bubbleBackgroundMode');
  str('messageGradientStart');
  str('messageGradientEnd');
  str('messageShadow');
  str('messageBorderColor');
  str('textShadow');
  str('glowColor');
  str('animationIn');
  str('animationOut');
  str('theme');
  str('textAlign');
  str('layoutStyle');
  str('layoutTemplate');
  str('density');
  str('sceneProfile');
  str('stylePack');
  str('visualAssetPack');
  str('chatAnchor');
  str('chatFrameStyle');
  str('chatFrameBg');
  str('chatFrameBorderColor');
  str('usernameFontWeight');
  str('usernameTextTransform');
  str('usernamePillBg');
  str('usernameColorCorrection');
  str('usernameGradientEnd');
  str('messageTextStrokeColor');
  str('messagePattern');
  str('accentVariant');
  str('accentColorSource');
  str('messageDecorationPreset');
  str('messageDecorationCustomUrl');
  str('messageDecorationPosition');
  str('bubbleSkinPreset');
  str('bubbleSkinCustomUrl');
  str('chatFrameDecorationPreset');
  str('chatFrameDecorationCustomUrl');
  str('chatFrameDecorationPosition');
  str('bodyEmphasis');
  str('readabilityMode');
  str('longWordMode');
  str('roleStyleIntensity');
  str('badgeStyle');
  str('badgePosition');
  str('motionPreset');
  str('revealSequence');
  str('particleMode');
  str('linkHandling');
  str('linkReplacement');
  str('mentionColor');
  str('streamerName');
  str('eventCardTemplate');
  str('eventLabelMode');
  str('kikuSceneMode');
  // Role highlight colors
  str('subHighlightColor');
  str('modHighlightColor');
  str('vipHighlightColor');

  // Numeric params
  num('maxMessages');
  num('hideAfter');
  num('safeAreaX');
  num('safeAreaY');
  num('chatFrameOpacity');
  num('chatFrameRadius');
  num('chatFramePadding');
  num('previewCanvasWidth');
  num('previewCanvasHeight');
  num('fontSize');
  num('lineHeight');
  num('letterSpacing');
  num('messageBgOpacity');
  num('messageGradientAngle');
  num('messageGradientSpeed');
  num('messagePadding');
  num('messageBorderRadius');
  num('messageGap');
  num('messageBorderWidth');
  num('badgeSize');
  num('animationSpeed');
  num('emoteSize');
  num('maxMessageWidth');
  num('backdropBlur');
  num('textGlowIntensity');
  num('messageTextStrokeWidth');
  num('messageMaxLines');
  num('messageTextOpacity');
  num('messageDecorationSize');
  num('messageDecorationOpacity');
  num('messageDecorationOffsetX');
  num('messageDecorationOffsetY');
  num('bubbleSkinOpacity');
  num('bubbleSkinOutset');
  num('bubbleSkinOffsetX');
  num('bubbleSkinOffsetY');
  num('chatFrameDecorationSize');
  num('chatFrameDecorationOpacity');
  num('chatFrameDecorationOffsetX');
  num('chatFrameDecorationOffsetY');
  num('minReadableFontSize');
  num('usernameFontSize');
  num('usernameLetterSpacing');
  num('usernamePillOpacity');
  num('badgeOpacity');
  num('eventDurationMultiplier');
  num('emoteOnlyScale');
  num('kikuFrameOpacity');
  num('kikuDecorationOpacity');
  num('kikuNameplateWidth');

  // Boolean params
  bool('showTimestamp');
  bool('showBadges');
  bool('showEmotes');
  bool('hideBots');
  bool('hideCommands');
  bool('messageBorderLeft');
  bool('messageBackgroundNoise');
  bool('animatedGradient');
  bool('cornerAccent');
  bool('underlineUsername');
  bool('usernameOnSeparateLine');
  bool('usernamePill');
  bool('contrastGuard');
  bool('reducedMotion');
  bool('enableSpamCollapse');
  bool('enableRainbowBorder');
  bool('enableParticles');
  bool('nicknameGradient');
  bool('highlightSubs');
  bool('highlightMods');
  bool('highlightVips');
  bool('highlightMentions');
  bool('collapseSameUser');
  bool('priorityMode');
  bool('enableSubStyles');
  bool('enableModStyles');
  bool('enableBroadcasterStyle');
  bool('enableBitsStyles');
  bool('enableShimmer');
  bool('heroEvents');
  bool('showDiagnostics');
  bool('enableMessageTilt');

  let config = { ...DEFAULT_CONFIG };
  const requestedTheme = explicitConfig.theme;
  const requestedScene = explicitConfig.sceneProfile;
  const requestedStylePack = explicitConfig.stylePack;
  const requestedVisualAssets = explicitConfig.visualAssetPack;
  const requestedMessagePreset = explicitConfig.messageStylePreset;

  if (requestedTheme) config = applyThemePreset(config, requestedTheme);
  if (requestedScene) config = applySceneProfile(config, requestedScene);
  if (requestedStylePack) config = applyStylePack(config, requestedStylePack);
  if (requestedVisualAssets) config = applyVisualAssetPack(config, requestedVisualAssets);
  if (requestedMessagePreset) config = applyMessageStylePreset(config, requestedMessagePreset);

  return resolveEffectiveOverlayConfig({
    ...config,
    ...explicitConfig,
  });
}
