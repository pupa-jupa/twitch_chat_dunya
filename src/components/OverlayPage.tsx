import { OverlayConfig, DEFAULT_CONFIG } from '../types/chat';
import { isConfigEnumValue, normalizeOverlayConfig } from '../utils/normalizeOverlayConfig';
import { applyVisualAssetPack } from '../utils/chatSkinAssets';
import { applyMessageStylePreset } from '../utils/messageStyleEngine';
import { applySceneProfile, applyStylePack, applyThemePreset, resolveEffectiveOverlayConfig } from '../utils/overlayConfigTools';
import { ChatOverlay } from './ChatOverlay';
import { KikuStage } from './KikuStage';
import { useChatFonts } from '../hooks/useChatFonts';
import { useCatThemeSwitch } from '../hooks/useCatThemeSwitch';

interface Props {
  config: OverlayConfig;
}

export function OverlayPage({ config }: Props) {
  const effectiveConfig = useCatThemeSwitch(resolveEffectiveOverlayConfig(config));
  useChatFonts(effectiveConfig);

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        overflow: 'hidden',
        background: 'transparent',
        userSelect: effectiveConfig.layoutTemplate === 'catBubble' ? 'none' : undefined,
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

export function readConfigFields(search: string | URLSearchParams) {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search;
  const explicitConfig: Partial<OverlayConfig> = {};
  const explicit = explicitConfig as Record<string, unknown>;

  for (const key of Object.keys(DEFAULT_CONFIG) as Array<keyof OverlayConfig>) {
    const value = params.get(key);
    if (value === null) continue;
    const defaultValue = DEFAULT_CONFIG[key];
    if (typeof defaultValue === 'number') {
      if (value.trim() && Number.isFinite(Number(value))) explicit[key] = Number(value);
    } else if (typeof defaultValue === 'boolean') {
      if (value === 'true' || value === '1') explicit[key] = true;
      if (value === 'false' || value === '0') explicit[key] = false;
    } else {
      explicit[key] = value;
    }
  }

  return explicitConfig;
}

export function parseConfigFromSearch(search: string | URLSearchParams): OverlayConfig {
  const explicitConfig = readConfigFields(search);
  let config = { ...DEFAULT_CONFIG };
  if (isConfigEnumValue('theme', explicitConfig.theme)) config = applyThemePreset(config, explicitConfig.theme!);
  if (isConfigEnumValue('sceneProfile', explicitConfig.sceneProfile)) config = applySceneProfile(config, explicitConfig.sceneProfile!);
  if (isConfigEnumValue('stylePack', explicitConfig.stylePack)) config = applyStylePack(config, explicitConfig.stylePack!);
  if (isConfigEnumValue('visualAssetPack', explicitConfig.visualAssetPack)) config = applyVisualAssetPack(config, explicitConfig.visualAssetPack!);
  if (isConfigEnumValue('messageStylePreset', explicitConfig.messageStylePreset)) config = applyMessageStylePreset(config, explicitConfig.messageStylePreset!);

  return resolveEffectiveOverlayConfig(normalizeOverlayConfig(explicitConfig, config));
}
