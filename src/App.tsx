import { useState, useEffect } from 'react';
import { OverlayConfig } from './types/chat';
import { ConfiguratorV2 } from './components/ConfiguratorV2';
import { OverlayPage, parseConfigFromUrl } from './components/OverlayPage';
import { buildOverlayUrl } from './utils/overlayUrl';

type AppMode = 'configurator' | 'overlay';

function getInitialMode(): AppMode {
  const params = new URLSearchParams(window.location.search);
  if (params.get('mode') === 'overlay') return 'overlay';
  return 'configurator';
}

export default function App() {
  const [mode] = useState<AppMode>(getInitialMode);
  const [overlayConfig, setOverlayConfig] = useState<OverlayConfig | null>(null);

  useEffect(() => {
    if (mode === 'overlay') {
      // Parse config from URL when in overlay mode
      setOverlayConfig(parseConfigFromUrl());
    }
  }, [mode]);

  // If running as overlay (from URL param), show overlay directly
  if (mode === 'overlay' && overlayConfig) {
    return <OverlayPage config={overlayConfig} />;
  }

  // If user launched overlay from configurator (new tab), show overlay
  if (mode === 'overlay' && !overlayConfig) {
    return (
      <div style={{
        width: '100vw', height: '100vh', background: 'transparent',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: '#fff', fontSize: 14,
      }}>
        Загрузка оверлея...
      </div>
    );
  }

  return (
    <ConfiguratorV2
      onLaunchOverlay={(config) => {
        window.open(buildOverlayUrl(window.location.href, config), '_blank');
      }}
    />
  );
}
