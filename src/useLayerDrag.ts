import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { Scene, Layer } from './model';
import type { SceneHistory } from './useSceneHistory';
export function useLayerDrag(
  { scene, preview: setScene, editVersion, remember }: SceneHistory,
  selectLayer: (id: string) => void,
) {
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{
    id: string;
    pointerId: number;
    startX: number;
    startY: number;
    x: number;
    y: number;
    before: Scene;
    moved: boolean;
  } | null>(null);
  function point(e: ReactPointerEvent) {
    const svg = svgRef.current!,
      p = svg.createSVGPoint();
    p.x = e.clientX;
    p.y = e.clientY;
    return p.matrixTransform(svg.getScreenCTM()!.inverse());
  }
  function startDrag(e: ReactPointerEvent<SVGGElement>, l: Layer) {
    if (e.button !== 0 || drag.current) return;
    e.stopPropagation();
    selectLayer(l.id);
    editVersion.current++;
    const p = point(e);
    drag.current = {
      id: l.id,
      pointerId: e.pointerId,
      startX: p.x,
      startY: p.y,
      x: l.x,
      y: l.y,
      before: scene,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function moveDrag(e: ReactPointerEvent) {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const p = point(e);
    if (Math.abs(p.x - d.startX) + Math.abs(p.y - d.startY) < 2 && !d.moved) return;
    d.moved = true;
    setScene((s) => ({
      ...s,
      layers: s.layers.map((l) =>
        l.id === d.id
          ? {
              ...l,
              x: Math.max(0, Math.min(1, d.x + (p.x - d.startX) / s.width)),
              y: Math.max(0, Math.min(1, d.y + (p.y - d.startY) / s.height)),
            }
          : l,
      ),
    }));
  }
  function endDrag(e: ReactPointerEvent, cancel = false) {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    if (cancel) setScene(d.before);
    else if (d.moved) {
      remember(d.before);
    }
    drag.current = null;
  }

  return { svgRef, startDrag, moveDrag, endDrag };
}
