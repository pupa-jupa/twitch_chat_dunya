import { useRef, type ReactNode } from 'react';
import overlayVectorUrl from '../assets/kiku/kiku-overlay-vectors.svg';
import type { OverlayConfig } from '../types/chat';
import type { KikuEditingProps } from '../utils/kikuComposition';
import { KikuEditHandle } from './KikuEditHandle';
import { getKikuLayerOrder, type KikuLayerId } from '../utils/kikuLayers';

function kikuPreserveAspectRatio(anchor: OverlayConfig['chatAnchor']): string {
  const x = anchor.endsWith('right') ? 'xMax' : anchor.endsWith('left') ? 'xMin' : 'xMid';
  const y = anchor.startsWith('bottom') ? 'YMax' : anchor.startsWith('top') ? 'YMin' : 'YMid';
  return `${x}${y} meet`;
}

function KikuOverlayVector({ config, children, ...editing }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const layers: Partial<Record<KikuLayerId, ReactNode>> = {
    frame: <image
      className="kiku-overlay-vector-artwork"
      href={overlayVectorUrl}
      width="1920"
      height="1080"
      style={{ opacity: config.kikuFrameOpacity / 100 }}
      aria-hidden="true"
    />,
    chat: <foreignObject x={270 + config.kikuChatOffsetX} y={323 + config.kikuChatOffsetY} width="430" height="454" overflow="hidden">
      <div className="kiku-frame-message-list">{children}</div>
    </foreignObject>,
  };
  const layerOrder = [...getKikuLayerOrder('scene', config.kikuSceneLayerOrder)].reverse();
  const handles = editing.kikuEditor?.enabled && editing.onUpdateConfig ? ([
    { target: 'frame', bounds: { x: 110, y: 160, width: 950, height: 790 } },
    { target: 'chat', bounds: { x: 270 + config.kikuChatOffsetX, y: 323 + config.kikuChatOffsetY, width: 430, height: 454 } },
  ] as const).slice().sort((a, b) => Number(a.target === editing.kikuEditor?.selectedTarget) - Number(b.target === editing.kikuEditor?.selectedTarget)) : [];
  return (
    <svg
      ref={svgRef}
      className="kiku-overlay-vector"
      viewBox="110 160 950 790"
      preserveAspectRatio={kikuPreserveAspectRatio(config.chatAnchor)}
      role={editing.kikuEditor?.enabled ? 'group' : 'img'}
      aria-label="Original Kiku chat overlay"
    >
      <g data-kiku-composition="frame" transform={`translate(${config.kikuFrameOffsetX} ${config.kikuFrameOffsetY})`}>
        {layerOrder.map(layer => <g key={layer} data-kiku-layer-scope="scene" data-kiku-layer={layer}>{layers[layer]}</g>)}
        {handles.map(handle => <KikuEditHandle key={handle.target} {...editing} config={config} target={handle.target} coordinateRef={svgRef} bounds={handle.bounds} />)}
      </g>
    </svg>
  );
}

interface Props extends KikuEditingProps {
  config: OverlayConfig;
  children: ReactNode;
}

export function KikuFrame({ config, children, ...editing }: Props) {
  const frameRef = useRef<HTMLDivElement>(null);
  const mode = config.kikuSceneMode === 'room' || config.kikuSceneMode === 'bubbles'
    ? config.kikuSceneMode
    : 'transparent';

  return (
    <div ref={frameRef} className={`kiku-chat-frame kiku-chat-frame--${mode}`} data-kiku-frame={mode}>
      {mode === 'transparent'
        ? <KikuOverlayVector config={config} {...editing}>{children}</KikuOverlayVector>
        : mode === 'bubbles'
          ? <div style={{ width: '100%', height: '100%', display: 'flex', justifyContent: config.chatAnchor.endsWith('right') ? 'flex-end' : 'flex-start', transform: `translate(${config.kikuChatOffsetX / 500 * 100}%, ${config.kikuChatOffsetY / 790 * 100}%)`, position: 'relative' }}>
              <div className="kiku-frame-message-list kiku-frame-message-list--bubbles">{children}</div>
              {editing.kikuEditor?.enabled && editing.onUpdateConfig &&
                <KikuEditHandle {...editing} config={config} target="chat" coordinateRef={frameRef} sourceSize={{ width: 500, height: 790 }} bounds={{ x: 0, y: 0, width: 500, height: 790 }} />}
            </div>
          : <div className="kiku-frame-message-list kiku-frame-message-list--room">{children}</div>}
    </div>
  );
}
