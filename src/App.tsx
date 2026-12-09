import { useState } from 'react';
import { ConfiguratorV2, readEditorStartup } from './components/ConfiguratorV2';
import { OverlayPage, parseConfigFromSearch } from './components/OverlayPage';

export default function App() {
  const [entry] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'overlay'
      ? { mode: 'overlay' as const, config: parseConfigFromSearch(params) }
      : { mode: 'editor' as const, workspace: readEditorStartup(params) };
  });

  if (entry.mode === 'overlay') return <OverlayPage config={entry.config} />;
  return <ConfiguratorV2 initialWorkspace={entry.workspace} onLaunchOverlay={(_config, href) => window.open(href, '_blank')} />;
}
