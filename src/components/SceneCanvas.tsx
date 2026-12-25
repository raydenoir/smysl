import { LoaderCircle, Sparkles } from 'lucide-react';
import { assetReady } from '../assets';
import { artwork, geometry } from '../svg';
import { OBJECTS, type Scene } from '../model';
import { Artboard } from './Artboard';
import type { useSceneAssets } from '../useSceneAssets';
import type { useLayerDrag } from '../useLayerDrag';
type Props = {
  scene: Scene;
  assets: ReturnType<typeof useSceneAssets>;
  drag: ReturnType<typeof useLayerDrag>;
  selected: string | null;
  selectLayer: (id: string | null) => void;
  busy: boolean;
  decoration: string;
};
export function SceneCanvas({
  scene,
  assets,
  drag,
  selected,
  selectLayer,
  busy,
  decoration,
}: Props) {
  const { svgRef, moveDrag, endDrag, startDrag } = drag;
  const hasArtwork = scene.layers.some((layer) =>
    assetReady(layer.key, layer.detail ?? scene.detail, layer.role),
  );
  return (
    <Artboard width={scene.width} height={scene.height} busy={busy}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${scene.width} ${scene.height}`}
        role="group"
        aria-label={scene.title}
        aria-busy={!assets.ready}
        onPointerDown={() => selectLayer(null)}
        onPointerMove={moveDrag}
        onPointerUp={(e) => endDrag(e)}
        onPointerCancel={(e) => endDrag(e, true)}
        onLostPointerCapture={(e) => endDrag(e, true)}
      >
        {scene.background && (
          <rect width={scene.width} height={scene.height} fill={scene.palette.background[0]} />
        )}
        {scene.background && scene.backgroundTexture && (
          <g dangerouslySetInnerHTML={{ __html: decoration }} />
        )}
        {scene.layers.map((l) => {
          if (!assetReady(l.key, l.detail ?? scene.detail, l.role)) return null;
          const g = geometry(l, scene),
            isSelected = l.id === selected;
          return (
            <g
              key={l.id}
              className="canvas-object"
              transform={`translate(${l.x * scene.width} ${l.y * scene.height}) rotate(${l.rotation})`}
              onPointerDown={(e) => startDrag(e, l)}
              tabIndex={0}
              role="button"
              aria-label={`Выбрать ${OBJECTS.find((o) => o.key === l.key)?.name}`}
              aria-pressed={isSelected}
              onFocus={() => selectLayer(l.id)}
              onClick={() => selectLayer(l.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  selectLayer(l.id);
                }
              }}
            >
              <rect
                x={-g.width / 2}
                y={-g.height / 2}
                width={g.width}
                height={g.height}
                fill="transparent"
              />
              <g
                aria-hidden="true"
                pointerEvents="none"
                transform={`translate(${-g.width / 2} ${-g.height / 2}) scale(${g.scale})`}
                dangerouslySetInnerHTML={{ __html: artwork(l, scene.detail, scene.palette) }}
              />
              {isSelected && (
                <g className="selection" pointerEvents="none">
                  <rect
                    x={-g.width / 2 - 6}
                    y={-g.height / 2 - 6}
                    width={g.width + 12}
                    height={g.height + 12}
                  />
                </g>
              )}
            </g>
          );
        })}
      </svg>
      {!assets.ready && (
        <div
          className={`asset-state ${hasArtwork ? 'asset-state-partial' : ''}`}
          role={assets.error ? 'alert' : 'status'}
        >
          {assets.error ? (
            <>
              <p>{assets.error}</p>
              <button onClick={assets.retry}>Повторить загрузку</button>
            </>
          ) : (
            <>
              <LoaderCircle className="spin" size={24} />
              <p>Загружаем векторные объекты…</p>
            </>
          )}
        </div>
      )}
      {!scene.layers.length && (
        <div className="empty-canvas">
          <Sparkles size={32} />
          <h3>Здесь появится ваша идея</h3>
          <p>Опишите замысел или добавьте объект из библиотеки.</p>
        </div>
      )}
    </Artboard>
  );
}
