import type { ReactNode } from 'react';
import roomBackdrop from '../assets/kiku/kiku-room.webp';
import type { OverlayConfig } from '../types/chat';

interface Props {
  config: OverlayConfig;
  children: ReactNode;
}

export function KikuStage({ config, children }: Props) {
  if (config.theme !== 'kiku') return <>{children}</>;

  const mode = config.kikuSceneMode === 'room' || config.kikuSceneMode === 'bubbles'
    ? config.kikuSceneMode
    : 'transparent';

  if (mode !== 'room') {
    const isRight = config.chatAnchor.endsWith('right');
    const isTop = config.chatAnchor.startsWith('top');
    const isBottom = config.chatAnchor.startsWith('bottom');

    return (
      <div
        className={`kiku-stage kiku-stage--${mode}`}
        data-kiku-stage={mode}
        data-kiku-anchor={config.chatAnchor}
        style={{
          padding: `${config.safeAreaY}px ${config.safeAreaX}px`,
          justifyContent: isRight ? 'flex-end' : 'flex-start',
          alignItems: isTop ? 'flex-start' : isBottom ? 'flex-end' : 'center',
        }}
      >
        <div className={mode === 'bubbles' ? 'kiku-bubbles-canvas' : 'kiku-transparent-canvas'}>
          {children}
        </div>
      </div>
    );
  }

  return (
    <div className="kiku-stage kiku-stage--room" data-kiku-stage="room">
      <div
        className="kiku-room-canvas"
        style={{ backgroundImage: `url(${roomBackdrop})` }}
      >
        <div className="kiku-room-chat-slot">{children}</div>
      </div>
    </div>
  );
}
