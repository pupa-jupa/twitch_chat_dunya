import { useState } from 'react';
import type { OverlayConfig } from '../types/chat';
import type { KikuEditTarget } from '../utils/kikuComposition';
import {
  KIKU_CARD_LAYERS, KIKU_SCENE_LAYERS, KIKU_LAYER_FIELDS,
  getKikuLayerOrder, moveKikuLayer, normalizeKikuLayerOrder,
  type KikuLayerId, type KikuLayerMove, type KikuLayerScope,
} from '../utils/kikuLayers';

interface Props {
  scope: KikuLayerScope;
  config: OverlayConfig;
  selectedTarget: KikuEditTarget;
  editing: boolean;
  onUpdate: (key: keyof OverlayConfig, value: OverlayConfig[keyof OverlayConfig]) => void;
  onSelectTarget?: (target: KikuEditTarget) => void;
  onEditingChange?: (enabled: boolean) => void;
}

/** The visible list follows the conventional foreground-first layer stack. */
export function KikuLayerPanel({ scope, config, selectedTarget, editing, onUpdate, onSelectTarget, onEditingChange }: Props) {
  const [announcement, setAnnouncement] = useState('');
  const field = KIKU_LAYER_FIELDS[scope];
  const order = getKikuLayerOrder(scope, config[field]);
  const metadata = scope === 'card' ? KIKU_CARD_LAYERS : KIKU_SCENE_LAYERS;
  const label = (id: KikuLayerId) => metadata.find(layer => layer.id === id)!.label;
  // The flower is independently positioned inside the atomic message layer.
  const selectedLayer = selectedTarget === 'flower' ? 'body' : selectedTarget;
  const selectedIndex = order.indexOf(selectedLayer);
  const title = scope === 'card' ? 'Слои карточки' : 'Слои сцены';
  const select = (id: KikuLayerId) => {
    onSelectTarget?.(id);
    if (!editing) onEditingChange?.(true);
  };
  const move = (id: KikuLayerId, direction: KikuLayerMove) => {
    select(id);
    const value = moveKikuLayer(scope, config[field], id, direction);
    onUpdate(field, value);
    setAnnouncement(`${label(id)}: слой ${getKikuLayerOrder(scope, value).indexOf(id) + 1} из ${order.length}, считая от переднего плана.`);
  };

  return <section className="kiku-layer-panel" aria-label={title}>
    <h3>{title}</h3>
    <p className="kiku-control-hint">Выше в списке — ближе к зрителю. Выберите слой, чтобы выделить его в превью.</p>
    <div className="kiku-layer-depth">Передний план <span aria-hidden="true">↑</span></div>
    <ol className="kiku-layer-list" aria-label={title}>
      {order.map((id, index) => <li key={id} data-layer-id={id} data-selected={id === selectedLayer}>
        <button type="button" className="kiku-layer-select" aria-label={`Выбрать слой: ${label(id)}`}
          aria-pressed={id === selectedLayer} onClick={() => select(id)}
          onKeyDown={event => {
            if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
              event.preventDefault();
              move(id, event.key === 'ArrowUp' ? 'up' : 'down');
            }
          }}>
          <span className="kiku-layer-rank" aria-hidden="true">{index + 1}</span>
          <span>{label(id)}</span>
        </button>
        <button type="button" className="kiku-layer-step" aria-label={`${label(id)}: выше`} title="Выше на один слой"
          disabled={index === 0} onClick={() => move(id, 'up')}>↑</button>
        <button type="button" className="kiku-layer-step" aria-label={`${label(id)}: ниже`} title="Ниже на один слой"
          disabled={index === order.length - 1} onClick={() => move(id, 'down')}>↓</button>
      </li>)}
    </ol>
    <div className="kiku-layer-depth">Задний план <span aria-hidden="true">↓</span></div>
    <div className="kiku-actions-row kiku-layer-actions">
      <button type="button" disabled={selectedIndex <= 0} onClick={() => move(selectedLayer, 'front')}>На передний план</button>
      <button type="button" disabled={selectedIndex < 0 || selectedIndex === order.length - 1} onClick={() => move(selectedLayer, 'back')}>На задний план</button>
      <button type="button" onClick={() => {
        onUpdate(field, normalizeKikuLayerOrder(scope, undefined));
        setAnnouncement(`${title}: восстановлен исходный порядок. Координаты сохранены.`);
      }}>Исходный порядок</button>
    </div>
    <p className="kiku-control-hint">{scope === 'card' ? 'Имя и его плашка — один слой; сообщение и его фон — другой. Порядок одинаков для всех карточек.' : 'Порядок рамки и области чата действует в прозрачной сцене.'} Alt + ↑ / ↓ меняет слой с клавиатуры.</p>
    <span className="kiku-layer-announcement" role="status" aria-live="polite" aria-atomic="true">{announcement}</span>
  </section>;
}
