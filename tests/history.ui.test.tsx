import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useSceneHistory } from '../src/useSceneHistory';
import { useAutosave, initial } from '../src/sceneStorage';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
});

it('bounds history at 50 changes and invalidates redo only on a real edit', () => {
  const { result } = renderHook(useSceneHistory);
  for (let i = 1; i <= 52; i++) act(() => result.current.update({ title: String(i) }));
  for (let i = 0; i < 50; i++) act(() => result.current.undo());
  expect(result.current.scene.title).toBe('2');
  expect(result.current.canUndo).toBe(false);
  act(() => result.current.update({ title: '2' }));
  expect(result.current.canRedo).toBe(true);
  act(() => result.current.redo());
  expect(result.current.scene.title).toBe('3');
  act(() => result.current.update({ title: 'new branch' }));
  expect(result.current.canRedo).toBe(false);
});

it('records multiple drag previews as a single action', () => {
  const { result } = renderHook(useSceneHistory);
  const start = result.current.scene;
  act(() => result.current.preview({ ...start, title: 'dragging' }));
  act(() => result.current.preview({ ...start, title: 'dropped' }));
  act(() => result.current.remember(start));
  act(() => result.current.undo());
  expect(result.current.scene).toBe(start);
  expect(result.current.canUndo).toBe(false);
  act(() => result.current.redo());
  expect(result.current.scene.title).toBe('dropped');
});

it('recovers from corrupt storage and saves only the latest settled edit', () => {
  vi.useFakeTimers();
  localStorage.setItem('ochen-studio-v2', '{');
  const scene = initial();
  const { rerender } = renderHook(useAutosave, { initialProps: scene });
  act(() => vi.advanceTimersByTime(300));
  rerender({ ...scene, title: 'saved' });
  act(() => vi.advanceTimersByTime(200));
  expect(localStorage.getItem('ochen-studio-v2')).toBe('{');
  act(() => vi.advanceTimersByTime(200));
  expect(initial().title).toBe('saved');
});
