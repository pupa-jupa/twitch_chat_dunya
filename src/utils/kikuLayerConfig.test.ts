import { describe, expect, it } from 'vitest';
import { parseConfigFromSearch } from '../components/OverlayPage';
import { CONFIG_ENUMS } from '../types/configEnums';
import { configuratorConfigReducer, createEditorState, initialConfig } from './configuratorModel';
import { readSavedConfiguratorState, readSavedOverlayConfig, saveOverlayConfig } from './configuratorPersistence';
import { resolveEffectiveOverlayConfig } from './kikuPreset';
import { normalizeOverlayConfig } from './normalizeOverlayConfig';
import { buildOverlayUrl } from './overlayUrl';

function memoryStorage() {
  const stored = new Map<string, string>();
  return { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => { stored.set(key, value); } };
}

describe('Kiku layer configuration boundaries', () => {
  const placements = CONFIG_ENUMS.kikuSceneMode.flatMap(kikuSceneMode =>
    CONFIG_ENUMS.chatAnchor.flatMap(chatAnchor =>
      CONFIG_ENUMS.direction.map(direction => ({ kikuSceneMode, chatAnchor, direction }))));

  it.each(placements)('preserves $kikuSceneMode $chatAnchor $direction through partial import, storage and OBS', placement => {
    const entered = createEditorState('kiku');
    const storage = memoryStorage();
    for (const kikuNameplateWidth of [60, 78, 180]) {
      const input = { ...placement, kikuNameplateWidth, kikuFlowerOffsetY: 9.4,
        kikuCardLayerOrder: 'paw,body', kikuSceneLayerOrder: 'frame', textColor: '#f08', enableShimmer: true };
      const state = configuratorConfigReducer(entered, { type: 'import', input });
      expect(saveOverlayConfig(storage, state.config, state.other)).toBe(true);
      const saved = readSavedConfiguratorState(storage);
      expect(saved).toEqual(state);
      const cats = configuratorConfigReducer(saved, { type: 'select', design: 'cats' });
      expect(cats.config).toEqual(entered.other);
      expect(configuratorConfigReducer(cats, { type: 'select', design: 'kiku' })).toEqual(saved);
      const effective = resolveEffectiveOverlayConfig(saved.config);
      expect(effective).toMatchObject({ ...input, kikuFlowerOffsetY: 9, textColor: '#ff0088',
        kikuCardLayerOrder: 'paw,body,roleMarker,nameplate', kikuSceneLayerOrder: 'frame,chat' });
      expect(resolveEffectiveOverlayConfig(effective)).toEqual(effective);
      const url = new URL(buildOverlayUrl('file:///C:/OBS/index.html', effective));
      expect(parseConfigFromSearch(url.search)).toEqual(effective);
    }
  });

  it('normalizes duplicate, missing and foreign IDs on JSON import', () => {
    const config = normalizeOverlayConfig(JSON.parse('{"kikuCardLayerOrder":"body,body,frame,nameplate","kikuSceneLayerOrder":"frame,paw,frame"}'));
    expect(config).toMatchObject({ kikuCardLayerOrder: 'body,nameplate,roleMarker,paw', kikuSceneLayerOrder: 'frame,chat' });
  });

  it('recovers wrong types to valid defaults', () => {
    const config = normalizeOverlayConfig({ kikuCardLayerOrder: null, kikuSceneLayerOrder: ['frame', 'chat'] });
    expect(config).toMatchObject({ kikuCardLayerOrder: 'roleMarker,paw,nameplate,body', kikuSceneLayerOrder: 'chat,frame' });
  });

  it('parses and round-trips edited orders through an OBS URL', () => {
    const parsed = parseConfigFromSearch('?theme=kiku&kikuCardLayerOrder=paw,body,nameplate,roleMarker&kikuSceneLayerOrder=frame,chat');
    const url = new URL(buildOverlayUrl('file:///C:/OBS/index.html', parsed));
    const reloaded = parseConfigFromSearch(url.search);
    expect(reloaded).toMatchObject({ kikuCardLayerOrder: 'paw,body,nameplate,roleMarker', kikuSceneLayerOrder: 'frame,chat' });
  });

  it('normalizes hand-edited orders in URLs', () => {
    expect(parseConfigFromSearch('?kikuCardLayerOrder=body,body,garbage&kikuSceneLayerOrder=frame')).toMatchObject({
      kikuCardLayerOrder: 'body,roleMarker,paw,nameplate', kikuSceneLayerOrder: 'frame,chat',
    });
  });

  it('preserves layer order through JSON storage save and reload', () => {
    const storage = memoryStorage();
    const config = { ...initialConfig('kiku'), kikuCardLayerOrder: 'body,paw,roleMarker,nameplate', kikuSceneLayerOrder: 'frame,chat' };
    expect(saveOverlayConfig(storage, config)).toBe(true);
    expect(readSavedOverlayConfig(storage)).toMatchObject({ kikuCardLayerOrder: 'body,paw,roleMarker,nameplate', kikuSceneLayerOrder: 'frame,chat' });
  });
});
