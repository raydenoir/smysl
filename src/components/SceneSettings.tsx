import { Check, ChevronDown, Upload } from 'lucide-react';
import { PALETTES, type Scene, type adaptScene } from '../model';
import { backgroundPattern } from '../backgrounds';
import { PalettePicker } from './PalettePicker';
import { Hint } from './Hint';
type Props = {
  scene: Scene;
  adapt: (patch: Parameters<typeof adaptScene>[1]) => void;
  update: (patch: Partial<Scene>) => void;
  onUpload: () => void;
  customPalettes: typeof PALETTES;
  backgroundPreview: string;
};
const formats = [
  { name: 'Альбом', w: 1200, h: 800, label: '3:2' },
  { name: 'Квадрат', w: 1000, h: 1000, label: '1:1' },
  { name: 'Обложка', w: 1200, h: 630, label: '1.91:1' },
  { name: 'Портрет', w: 800, h: 1200, label: '2:3' },
  { name: 'История', w: 900, h: 1600, label: '9:16' },
];

export function SceneSettings({
  scene,
  adapt,
  update,
  onUpload,
  customPalettes,
  backgroundPreview,
}: Props) {
  const canvasBackground = !scene.background
    ? 'transparent'
    : scene.backgroundTexture
      ? backgroundPattern(scene)
      : 'plain';
  return (
    <>
      {' '}
      <label className="field-label" htmlFor="format">
        Формат иллюстрации
      </label>
      <div className="select-wrap">
        <select
          id="format"
          value={`${scene.width}x${scene.height}`}
          onChange={(e) => {
            const [width, height] = e.target.value.split('x').map(Number);
            adapt({ width, height });
          }}
        >
          {!formats.some((f) => f.w === scene.width && f.h === scene.height) && (
            <option value={`${scene.width}x${scene.height}`}>
              {scene.width} × {scene.height}
            </option>
          )}
          {formats.map((f) => (
            <option key={f.name} value={`${f.w}x${f.h}`}>
              {f.name} · {f.label}
            </option>
          ))}
        </select>
        <ChevronDown size={14} />
      </div>
      <div className="field-label label-row">
        Набор по умолчанию
        <Hint label="О детализации S и L">
          Набор по умолчанию применяется к слоям с настройкой «Из сцены». Свой набор S или L можно
          выбрать в настройках слоя.
        </Hint>
      </div>
      <div className="detail-toggle">
        {(['S', 'L'] as const).map((d) => (
          <button
            className={scene.detail === d ? 'active' : ''}
            aria-pressed={scene.detail === d}
            key={d}
            onClick={() => adapt({ detail: d })}
          >
            <b>{d}</b>
            <span>{d === 'L' ? 'Крупный набор' : 'Малый набор'}</span>
            {scene.detail === d && <Check size={13} />}
          </button>
        ))}
      </div>
      <div className="field-label label-row">
        Цветовая история
        <button
          className="icon-button"
          aria-label="Загрузить палитру JSON"
          title="Загрузить палитру JSON"
          onClick={onUpload}
        >
          <Upload size={14} />
        </button>
      </div>
      <PalettePicker
        palette={scene.palette}
        options={[
          ...PALETTES,
          ...customPalettes,
          ...(![...PALETTES, ...customPalettes].some((p) => p.key === scene.palette.key)
            ? [scene.palette]
            : []),
        ]}
        onChoose={(palette) => update({ palette })}
      />
      <div className="background-label">
        <label className="field-label" htmlFor="canvas-background">
          Фон иллюстрации
        </label>
        <svg className="background-preview" aria-hidden="true" viewBox="0 0 100 100">
          {scene.background && <rect width="100" height="100" fill={scene.palette.background[0]} />}
          <g dangerouslySetInnerHTML={{ __html: backgroundPreview }} />
        </svg>
      </div>
      <div className="select-wrap">
        <select
          id="canvas-background"
          value={canvasBackground}
          onChange={(e) =>
            update({
              background: e.target.value !== 'transparent',
              backgroundTexture: ['circles', 'corners'].includes(e.target.value),
              ...(['circles', 'corners'].includes(e.target.value)
                ? { backgroundPattern: e.target.value as 'circles' | 'corners' }
                : {}),
            })
          }
        >
          <option value="circles">Лёгкие штрихи</option>
          <option value="corners">Плоскость</option>
          <option value="plain">Сплошной цвет</option>
          <option value="transparent">Прозрачный</option>
        </select>
        <ChevronDown size={14} />
      </div>
    </>
  );
}
