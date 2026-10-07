import { describe, expect, it } from 'vitest';
import { parseConfigFromSearch } from '../components/OverlayPage';
import { DEFAULT_CONFIG } from '../types/chat';
import { readSavedOverlayConfig, saveOverlayConfig } from './configuratorPersistence';
import { normalizeOverlayConfig } from './normalizeOverlayConfig';
import { buildOverlayUrl } from './overlayUrl';

describe('Kiku layer configuration boundaries', () => {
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
    let stored = '';
    const storage = { getItem: () => stored, setItem: (_key: string, value: string) => { stored = value; } };
    const config = { ...DEFAULT_CONFIG, kikuCardLayerOrder: 'body,paw,roleMarker,nameplate', kikuSceneLayerOrder: 'frame,chat' };
    expect(saveOverlayConfig(storage, config)).toBe(true);
    expect(readSavedOverlayConfig(storage)).toMatchObject({ kikuCardLayerOrder: 'body,paw,roleMarker,nameplate', kikuSceneLayerOrder: 'frame,chat' });
  });
});
