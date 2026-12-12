import { useRef, type ReactNode } from 'react';
import roomBackdrop from '../assets/kiku/kiku-room.webp';
import type { OverlayConfig } from '../types/chat';
import type { KikuEditingProps } from '../utils/kikuComposition';
import { KikuEditHandle } from './KikuEditHandle';

interface Props extends KikuEditingProps {
  config: OverlayConfig;
  children: ReactNode;
}

export function KikuStage({ config, children, ...editing }: Props) {
  const roomRef = useRef<HTMLDivElement>(null);
  if (config.theme !== 'kiku') return <>{children}</>;

  const mode = config.kikuSceneMode;

  if (mode !== 'room') return (
    <div className={`kiku-stage kiku-stage--${mode}`} data-kiku-stage={mode} data-kiku-anchor={config.chatAnchor}
      style={{ padding: `${config.safeAreaY}px ${config.safeAreaX}px` }}>
      <div className={`kiku-${mode}-canvas`}>{children}</div>
    </div>
  );

  return (
    <div className="kiku-stage kiku-stage--room" data-kiku-stage="room">
      <div
        ref={roomRef}
        className="kiku-room-canvas"
        style={{ backgroundImage: `url(${roomBackdrop})` }}
      >
        <div className="kiku-room-chat-slot" style={{ left: `${14.0625 + config.kikuChatOffsetX / 1920 * 100}%`, top: `${29.9074 + config.kikuChatOffsetY / 1080 * 100}%`, overflow: editing.kikuEditor?.enabled ? 'visible' : undefined }}>
          {children}
          {editing.kikuEditor?.enabled && editing.onUpdateConfig &&
            <KikuEditHandle {...editing} config={config} target="chat" coordinateRef={roomRef} sourceSize={{ width: 1920, height: 1080 }} bounds={{ x: 270, y: 323, width: 430, height: 454 }} />}
        </div>
      </div>
    </div>
  );
}
