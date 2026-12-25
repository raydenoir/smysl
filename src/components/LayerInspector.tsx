import { ArrowUp, ArrowDown, Layers, Copy, Trash2, Check } from 'lucide-react';
import { OBJECTS, type Scene, type Detail, type Layer } from '../model';
import { Thumb } from './Thumb';
type Props = {
  scene: Scene;
  selected: string | null;
  selectLayer: (id: string) => void;
  changeLayer: (patch: Partial<Layer>) => void;
  reorder: (direction: number) => void;
  duplicate: () => void;
  remove: () => void;
};
export function LayerInspector({
  scene,
  selected,
  selectLayer,
  changeLayer,
  reorder,
  duplicate,
  remove,
}: Props) {
  const current = scene.layers.find((l) => l.id === selected);
  const colorChoice =
    current?.key === 'lamp' && current.role === 'background'
      ? ['Тёмная тень', 'Светлая тень']
      : current?.key === 'wallet' && current.role === 'main'
        ? ['Исходная', 'Первый цвет палитры']
        : null;
  const currentName = OBJECTS.find((o) => o.key === current?.key)?.name;
  return (
    <div className="layer-controls">
      <div className="section-label">
        <Layers size={14} /> {currentName ?? 'Объект'}
        <span>{scene.layers.length}</span>
      </div>
      <div className="object-inspector" role="region" aria-label="Настройки выбранного объекта">
        {current ? (
          <>
            <div className="object-actions">
              <button
                aria-label="Поднять слой"
                disabled={scene.layers.at(-1)?.id === selected}
                onClick={() => reorder(1)}
                title="На слой выше"
              >
                <ArrowUp size={16} />
              </button>
              <button
                aria-label="Опустить слой"
                disabled={scene.layers[0]?.id === selected}
                onClick={() => reorder(-1)}
                title="На слой ниже"
              >
                <ArrowDown size={16} />
              </button>
              <button
                aria-label="Дублировать объект"
                onClick={duplicate}
                title="Дублировать · Ctrl+D"
              >
                <Copy size={16} />
              </button>
              <button
                aria-label="Удалить объект"
                className="delete-button"
                onClick={remove}
                title="Удалить · Delete"
              >
                <Trash2 size={16} />
              </button>
            </div>
            <div className="transform-grid">
              <label>
                Поворот, °
                <input
                  key={current.id}
                  aria-label="Поворот объекта"
                  type="number"
                  min="-180"
                  max="180"
                  defaultValue={current.rotation}
                  onChange={(e) => {
                    const angle = e.currentTarget.valueAsNumber;
                    if (angle >= -180 && angle <= 180) changeLayer({ rotation: angle });
                  }}
                  onBlur={(e) => {
                    e.currentTarget.value = String(current.rotation);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                  }}
                />
              </label>
              <label>
                Набор объекта
                <select
                  value={current.detail ?? ''}
                  onChange={(e) =>
                    changeLayer({ detail: (e.target.value || undefined) as Detail | undefined })
                  }
                >
                  <option value="">Из сцены · {scene.detail}</option>
                  <option value="S">S · Малый</option>
                  <option value="L">L · Крупный</option>
                </select>
              </label>
            </div>
            <div className="role-toggle">
              <button
                className={current.role === 'main' ? 'active' : ''}
                aria-pressed={current.role === 'main'}
                onClick={() => changeLayer({ role: 'main' })}
              >
                Главный
              </button>
              <button
                className={current.role === 'background' ? 'active' : ''}
                aria-pressed={current.role === 'background'}
                onClick={() => changeLayer({ role: 'background' })}
              >
                Фоновый
              </button>
            </div>
            {colorChoice && (
              <label className="object-color">
                Окраска
                <select
                  value={current.color ?? ''}
                  onChange={(e) =>
                    changeLayer({ color: e.target.value === 'alternate' ? 'alternate' : undefined })
                  }
                >
                  <option value="">{colorChoice[0]}</option>
                  <option value="alternate">{colorChoice[1]}</option>
                </select>
              </label>
            )}
          </>
        ) : (
          <p className="muted-hint">Выберите объект на холсте — здесь появятся его настройки.</p>
        )}
      </div>
      <details className="layers-disclosure">
        <summary>Слои ({scene.layers.length})</summary>
        <div className="layer-list">
          {[...scene.layers].reverse().map((l) => (
            <button
              className={selected === l.id ? 'active' : ''}
              key={l.id}
              onClick={() => selectLayer(l.id)}
            >
              <span className="layer-mini">
                <Thumb
                  objectKey={l.key}
                  detail={l.detail ?? scene.detail}
                  role={l.role}
                  palette={scene.palette}
                  color={l.color}
                />
              </span>
              <span>{OBJECTS.find((o) => o.key === l.key)?.name}</span>
              {selected === l.id ? (
                <Check size={12} />
              ) : (
                <span className="layer-role">{l.role === 'background' ? 'фон' : ''}</span>
              )}
            </button>
          ))}
        </div>
      </details>
    </div>
  );
}
