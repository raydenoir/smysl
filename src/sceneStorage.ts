import { useEffect, useState } from 'react';
import { migrateSceneScale, newScene, validateScene, type Scene } from './model';
import { backgroundPattern } from './backgrounds';
const STORAGE = 'ochen-studio-v2';
export function restoreScene(scene: Scene): Scene {
  return {
    ...migrateSceneScale(scene),
    backgroundTexture: scene.backgroundTexture ?? true,
    backgroundPattern: backgroundPattern(scene),
  };
}
export function initial(): Scene {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE) || 'null');
    if (validateScene(v)) return restoreScene(v);
  } catch {
    /* Invalid or unavailable storage starts a fresh scene. */
  }
  return newScene();
}

export function useAutosave(scene: Scene) {
  const [saveStatus, setSaveStatus] = useState('Сохранено на устройстве');
  useEffect(() => {
    setSaveStatus('Сохраняю…');
    const t = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE, JSON.stringify(scene));
        setSaveStatus('Сохранено на устройстве');
      } catch {
        setSaveStatus('Автосохранение недоступно');
      }
    }, 400);
    return () => clearTimeout(t);
  }, [scene]);
  return saveStatus;
}
