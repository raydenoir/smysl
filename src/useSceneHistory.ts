import { useRef, useState } from 'react';
import type { Scene } from './model';
import { initial } from './sceneStorage';

const HISTORY_LIMIT = 50;
export function useSceneHistory() {
  const [scene, setScene] = useState<Scene>(initial);
  const [past, setPast] = useState<Scene[]>([]),
    [future, setFuture] = useState<Scene[]>([]);
  const editVersion = useRef(0);
  const sceneRef = useRef(scene);
  sceneRef.current = scene;

  function remember(before: Scene) {
    editVersion.current++;
    setPast((p) => [...p.slice(1 - HISTORY_LIMIT), before]);
    setFuture([]);
  }
  function commit(next: Scene, before = sceneRef.current) {
    if (next === before) return;
    remember(before);
    setScene(next);
  }
  function update(patch: Partial<Scene>) {
    const source = sceneRef.current;
    if (Object.entries(patch).some(([key, value]) => source[key as keyof Scene] !== value))
      commit({ ...source, ...patch });
  }

  function undo() {
    if (!past.length) return;
    editVersion.current++;
    setFuture((f) => [sceneRef.current, ...f]);
    setPast((p) => p.slice(0, -1));
    setScene(past[past.length - 1]);
  }
  function redo() {
    if (!future.length) return;
    editVersion.current++;
    setPast((p) => [...p, sceneRef.current]);
    setFuture((f) => f.slice(1));
    setScene(future[0]);
  }
  return {
    scene,
    sceneRef,
    editVersion,
    update,
    commit,
    undo,
    redo,
    canUndo: !!past.length,
    canRedo: !!future.length,
    preview: setScene,
    remember,
  };
}
export type SceneHistory = ReturnType<typeof useSceneHistory>;
