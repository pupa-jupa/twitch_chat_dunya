import type { OverlayConfig } from '../types/chat';
import { applyVisualAssetPack, VISUAL_ASSET_PACK_OPTIONS } from '../utils/chatSkinAssets';
import { applySceneProfile, applyStylePack } from '../utils/overlayConfigTools';
import { applyMessageStylePreset } from '../utils/messageStyleEngine';
import { ButtonGrid } from './ConfiguratorControls';

type PresetKey = 'sceneProfile' | 'stylePack' | 'visualAssetPack' | 'messageStylePreset';
type Update = (patch: (previous: OverlayConfig) => OverlayConfig) => void;
function choices<const T extends string>(values: Record<T, string>) {
  return (Object.keys(values) as T[]).map(value => ({ value, label: values[value] }));
}
/** One owner for the field, ordered visible choices and the operation behind each choice. */
function picker<K extends PresetKey>(key: K, options: { value: NoInfer<OverlayConfig[K]>; label: string }[],
  apply: (config: OverlayConfig, value: NoInfer<OverlayConfig[K]>) => OverlayConfig) {
  return (config: OverlayConfig, update: Update) =>
    <ButtonGrid value={config[key]} options={options} onChange={value => update(prev => apply(prev, value))} />;
}
export const THEME_OPTIONS: { value: OverlayConfig['theme']; label: string }[] = choices({
  dark: 'Dark', glass: 'Glass', neon: 'Neon', minimal: 'Minimal', retro: 'Retro', light: 'Light', kawaii: 'Kawaii', kiku: 'Kiku',
});
export const presetPickers = {
  scene: picker('sceneProfile', choices({
    custom: 'Custom', gameplay: 'Gameplay', chatting: 'Chatting', brb: 'BRB',
    horizontal: 'Ticker',
  }), applySceneProfile),
  style: picker('stylePack', choices({
    none: 'None', softStudio: 'Studio', sterileBroadcast: 'Sterile', cozyCafe: 'Cafe',
    lofiDusk: 'Lo-fi', botanicalGlass: 'Botanic', editorialInk: 'Editorial', pastelCloud: 'Pastel',
  }), applyStylePack),
  bubble: picker('messageStylePreset', choices({
    classic: 'Classic', glassRibbon: 'Glass', neonFrame: 'Glow', softPill: 'Soft',
    minimalInk: 'Ink', terminal: 'Mono',
  }), applyMessageStylePreset),
  assets: picker('visualAssetPack', VISUAL_ASSET_PACK_OPTIONS, applyVisualAssetPack),
};
