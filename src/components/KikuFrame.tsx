import type { ReactNode } from 'react';
import overlayVectorUrl from '../assets/kiku/kiku-overlay-vectors.svg';
import type { OverlayConfig } from '../types/chat';

function kikuPreserveAspectRatio(anchor: OverlayConfig['chatAnchor']): string {
  const x = anchor.endsWith('right') ? 'xMax' : anchor.endsWith('left') ? 'xMin' : 'xMid';
  const y = anchor.startsWith('bottom') ? 'YMax' : anchor.startsWith('top') ? 'YMin' : 'YMid';
  return `${x}${y} meet`;
}

function KikuOverlayVector({ config, children }: { config: OverlayConfig; children: ReactNode }) {
  return (
    <svg
      className="kiku-overlay-vector"
      viewBox="110 160 950 790"
      preserveAspectRatio={kikuPreserveAspectRatio(config.chatAnchor)}
      role="img"
      aria-label="Original Kiku chat overlay"
    >
      <image
        className="kiku-overlay-vector-artwork"
        href={overlayVectorUrl}
        width="1920"
        height="1080"
        opacity={config.kikuFrameOpacity / 100}
        aria-hidden="true"
      />
      <foreignObject x="270" y="323" width="430" height="454" overflow="hidden">
        <div className="kiku-frame-message-list">{children}</div>
      </foreignObject>
    </svg>
  );
}

interface Props {
  config: OverlayConfig;
  children: ReactNode;
}

export function KikuFrame({ config, children }: Props) {
  const mode = config.kikuSceneMode === 'room' || config.kikuSceneMode === 'bubbles'
    ? config.kikuSceneMode
    : 'transparent';

  return (
    <div className={`kiku-chat-frame kiku-chat-frame--${mode}`} data-kiku-frame={mode}>
      {mode === 'transparent'
        ? <KikuOverlayVector config={config}>{children}</KikuOverlayVector>
        : <div className={`kiku-frame-message-list kiku-frame-message-list--${mode}`}>{children}</div>}
    </div>
  );
}
