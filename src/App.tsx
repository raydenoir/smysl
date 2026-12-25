import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  Download,
  Minus,
  MousePointer2,
  Scan,
  Plus,
  Redo2,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import {
  adaptScene,
  EXAMPLES,
  EXAMPLE_FORMATS,
  fitScene,
  insertLayer,
  placeNewLayer,
  PALETTES,
  parsePalette,
  scaleScene,
  uid,
  validateScene,
  type Layer,
  type Layout,
} from './model';
import { MAX_SCENE_SCALE, MIN_SCENE_SCALE } from './layout';
import { download, exportSVG } from './svg';
import { useSceneAssets } from './useSceneAssets';
import { backgroundArtwork } from './backgrounds';
import { IdeaCard } from './components/IdeaCard';
import { Hint } from './components/Hint';
import { useComposition } from './useComposition';
import { CompositionForm } from './components/CompositionForm';
import { SelectionFeedback } from './components/SelectionFeedback';
import { Thumb } from './components/Thumb';
import { ObjectLibrary } from './components/ObjectLibrary';
import { SceneCanvas } from './components/SceneCanvas';
import { SceneSettings } from './components/SceneSettings';
import { LayerInspector } from './components/LayerInspector';
import { WorkspaceHelp } from './components/WorkspaceHelp';
import { useSceneHistory } from './useSceneHistory';
import { useLayerDrag } from './useLayerDrag';
import { restoreScene, useAutosave } from './sceneStorage';
const ideaGridStyle = {
  '--idea-columns': EXAMPLE_FORMATS.map(
    ({ width, height }) => `minmax(0, ${width / height}fr)`,
  ).join(' '),
} as CSSProperties;
export default function App() {
  const history = useSceneHistory();
  const { scene, sceneRef, commit, update, canUndo, canRedo } = history;
  const saveStatus = useAutosave(scene);
  const drag = useLayerDrag(history, selectLayer);
  const assets = useSceneAssets(scene);
  const [selected, setSelected] = useState<string | null>(null);
  const layout: Layout = scene.layout;
  const [toast, setToast] = useState('');
  const [mobilePanel, setMobilePanel] = useState<'create' | 'settings'>('create');
  const [showHelp, setShowHelp] = useState(false);
  const [customPalettes, setCustomPalettes] = useState<typeof PALETTES>([]);
  const paletteInput = useRef<HTMLInputElement>(null),
    projectInput = useRef<HTMLInputElement>(null);
  const compositionScale = scene.layers[0]?.size;
  const current = scene.layers.find((l) => l.id === selected);
  const notify = (text: string) => setToast(text);
  const form = useComposition(history, () => setSelected(null), notify);
  const {
    mode,
    libraryRole,
    setLibraryRole,
    isPicked,
    toggleObject,
    selection,
    clearSuggestion,
    openExample,
    busy,
    editPrompt,
  } = form;
  function selectLayer(id: string) {
    setSelected(id);
  }
  function openMobilePanel(panel: typeof mobilePanel) {
    setMobilePanel(panel);
    if (window.matchMedia('(max-width: 760px)').matches) {
      requestAnimationFrame(() =>
        document.getElementById(`${panel}-panel`)?.scrollIntoView({ block: 'start' }),
      );
    }
  }
  function adapt(patch: Parameters<typeof adaptScene>[1]) {
    try {
      const source = sceneRef.current;
      const next = adaptScene(source, patch);
      if (next === source) return;
      commit(next);
      if (next.layers[0]?.size !== source.layers[0]?.size)
        notify('Общий масштаб подогнан. Можно отменить.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Не удалось изменить расположение. Сцена сохранена.');
    }
  }
  function adjustScale(factor: number) {
    const source = sceneRef.current;
    if (!source.layers.length) return;
    const size = Math.max(
      MIN_SCENE_SCALE,
      Math.min(MAX_SCENE_SCALE, source.layers[0].size * factor),
    );
    try {
      commit(scaleScene(source, size));
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Не удалось изменить масштаб.');
    }
  }
  function changeLayer(patch: Partial<Layer>) {
    if (
      !current ||
      !Object.entries(patch).some(([key, value]) => current[key as keyof Layer] !== value)
    )
      return;
    update({
      layers: sceneRef.current.layers.map((l) => (l.id === selected ? { ...l, ...patch } : l)),
    });
  }

  function navigate(action: 'undo' | 'redo') {
    if (action === 'undo' ? !canUndo : !canRedo) return;
    history[action]();
    clearSuggestion(action);
    setSelected(null);
  }
  const undo = () => navigate('undo');
  const redo = () => navigate('redo');
  function remove() {
    if (current) {
      update({ layers: sceneRef.current.layers.filter((l) => l.id !== selected) });
      setSelected(null);
      notify('Объект удалён. Можно отменить.');
    }
  }
  function duplicate() {
    if (!current) return;
    if (scene.layers.length >= 60) {
      notify('На холсте уже 60 объектов. Удалите лишние.');
      return;
    }
    const copy = { ...current, id: uid(), x: current.x + 0.035, y: current.y + 0.035 };
    try {
      const next = insertLayer(scene, copy, scene.layers.indexOf(current) + 1);
      commit(next);
      setSelected(copy.id);
      notify(
        next.layers[0].size < current.size
          ? 'Копия добавлена, общий масштаб подогнан. Можно отменить.'
          : 'Копия добавлена',
      );
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Не удалось добавить копию.');
    }
  }
  function reorder(direction: number) {
    const layers = [...scene.layers],
      index = layers.findIndex((l) => l.id === selected),
      next = index + direction;
    if (index < 0 || next < 0 || next >= layers.length) return;
    [layers[index], layers[next]] = [layers[next], layers[index]];
    update({ layers });
  }
  function add(key: string) {
    if (scene.layers.length >= 60) {
      notify('На холсте уже 60 объектов. Удалите лишние.');
      return;
    }
    const layer: Layer = {
      id: uid(),
      key,
      role: libraryRole,
      x: 0.5,
      y: 0.5,
      size: scene.layers[0]?.size ?? 1,
      rotation: 0,
    };
    try {
      const next = placeNewLayer(scene, layer);
      commit(next);
      setSelected(layer.id);
      notify(
        next.layers[0].size < layer.size
          ? 'Объект добавлен, общий масштаб подогнан. Можно отменить.'
          : 'Объект на холсте',
      );
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Не удалось добавить объект.');
    }
  }
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 4000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (showHelp || e.defaultPrevented || e.isComposing) return;
      if (
        e.target instanceof Element &&
        e.target.closest(
          'input, textarea, select, [contenteditable], [role="dialog"], .palette-options, .palette-picker[aria-expanded=true], .idea-review',
        )
      )
        return;
      if (e.key === 'Escape') {
        setSelected(null);
        setShowHelp(false);
      }
      const command = (e.ctrlKey || e.metaKey) && !e.altKey;
      const key = e.key.toLowerCase();
      if (command && (e.code === 'KeyZ' || key === 'z')) {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
        return;
      }
      if (command && !e.shiftKey && (e.code === 'KeyD' || key === 'd')) {
        e.preventDefault();
        duplicate();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        remove();
      }
      if (current && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        changeLayer({
          x:
            current.x +
            (['ArrowLeft', 'ArrowRight'].includes(e.key)
              ? (e.key === 'ArrowLeft' ? -step : step) / scene.width
              : 0),
          y:
            current.y +
            (['ArrowUp', 'ArrowDown'].includes(e.key)
              ? (e.key === 'ArrowUp' ? -step : step) / scene.height
              : 0),
        });
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });
  async function importPalette(file?: File) {
    if (!file) return;
    try {
      if (file.size > 100000) throw Error('Файл палитры слишком большой.');
      const p = parsePalette(await file.text());
      setCustomPalettes((old) => [...old, p]);
      update({ palette: p });
      notify('Палитра загружена и применена');
    } catch (e) {
      notify(
        e instanceof SyntaxError
          ? 'Файл палитры должен быть в формате JSON.'
          : e instanceof Error
            ? e.message
            : 'Не удалось прочитать палитру',
      );
    }
  }
  async function importProject(file?: File) {
    if (!file) return;
    try {
      if (file.size > 300000) throw Error('Файл проекта слишком большой.');
      const data = JSON.parse(await file.text());
      if (!validateScene(data)) throw Error('Этот файл не похож на проект «Смысл».');
      commit(restoreScene(data));
      editPrompt(data.prompt);
      setSelected(null);
      notify('Проект открыт');
    } catch (e) {
      notify(
        e instanceof SyntaxError
          ? 'Файл проекта должен быть в формате JSON.'
          : e instanceof Error
            ? e.message
            : 'Не удалось открыть проект',
      );
    }
  }
  const backgroundSettings = useMemo(
    () => ({
      background: scene.background,
      backgroundTexture: scene.backgroundTexture,
      backgroundPattern: scene.backgroundPattern,
      palette: scene.palette,
      detail: scene.detail,
    }),
    [
      scene.background,
      scene.backgroundTexture,
      scene.backgroundPattern,
      scene.palette,
      scene.detail,
    ],
  );
  const decoration = useMemo(
    () => backgroundArtwork({ ...backgroundSettings, width: scene.width, height: scene.height }),
    [backgroundSettings, scene.width, scene.height],
  );
  const backgroundPreview = useMemo(
    () =>
      backgroundArtwork({ ...backgroundSettings, width: 100, height: 100 }, 'preview-decoration'),
    [backgroundSettings],
  );
  return (
    <div className="app-shell">
      <header className="topbar">
        <a
          href="#"
          className="brand"
          onClick={(e) => {
            e.preventDefault();
            setShowHelp(true);
          }}
          aria-label="Смысл — о мастерской"
        >
          <span className="brand-icon">
            <Sparkles size={23} strokeWidth={1.7} />
          </span>
          смысл<span className="brand-dot">.</span>
        </a>
        <div className="header-divider" />
        <span className="product-name">Мастерская иллюстраций</span>
        <div className="header-actions">
          <span className="save-state">
            <span
              className={saveStatus.startsWith('Сохранено') ? 'status-dot' : 'status-dot pending'}
            />
            {saveStatus}
          </span>
          <button className="quiet-button help-button" onClick={() => setShowHelp(true)}>
            Как это работает <ArrowUpRight size={14} />
          </button>
          <span className="avatar">С</span>
        </div>
      </header>
      <div className="intro-row">
        <div>
          <div className="eyebrow">ИЗ ИДЕИ — В ИЛЛЮСТРАЦИЮ</div>
          <h1>
            Хорошие мысли заслуживают <em>картинки.</em>
          </h1>
        </div>
        <div className="intro-note">
          <span className="tiny-star">✳</span>
          <span>
            Соберите свой замысел
            <br />
            из готовых векторных объектов.
          </span>
        </div>
      </div>
      <nav className="mobile-tabs" aria-label="Панели редактора">
        <button
          className={mobilePanel === 'create' ? 'active' : ''}
          aria-pressed={mobilePanel === 'create'}
          aria-controls="create-panel"
          onClick={() => openMobilePanel('create')}
        >
          Идея и объекты
        </button>
        <button
          className={mobilePanel === 'settings' ? 'active' : ''}
          aria-pressed={mobilePanel === 'settings'}
          aria-controls="settings-panel"
          onClick={() => openMobilePanel('settings')}
        >
          Настройки и экспорт
        </button>
      </nav>
      <main className="workspace">
        <aside
          id="create-panel"
          className={`create-panel ${mobilePanel === 'create' ? 'mobile-visible' : ''}`}
        >
          <CompositionForm form={form} scene={scene} />
          <ObjectLibrary
            mode={mode}
            role={libraryRole}
            onRoleChange={setLibraryRole}
            isPicked={isPicked}
            onChoose={mode === 'objects' ? toggleObject : add}
            thumbnail={(key) => (
              <Thumb objectKey={key} detail={scene.detail} role={libraryRole} palette={scene.palette} />
            )}
          />
        </aside>
        <section
          id="illustration-editor"
          className="canvas-panel"
          aria-label="Редактор иллюстрации"
        >
          <div className="canvas-toolbar">
            <div className="project-label">
              <span className="project-dot" />
              <span>{scene.title}</span>
            </div>
            <div className="history-buttons">
              <button
                aria-label="Отменить действие"
                title="Отменить · Ctrl+Z"
                disabled={!canUndo}
                onClick={undo}
              >
                <Undo2 size={17} />
              </button>
              <button
                aria-label="Повторить действие"
                title="Повторить · Ctrl+Shift+Z"
                disabled={!canRedo}
                onClick={redo}
              >
                <Redo2 size={17} />
              </button>
              <span />
              <button
                aria-label="Снять выделение"
                title="Снять выделение · Esc"
                onClick={() => setSelected(null)}
              >
                <Scan size={16} />
              </button>
            </div>
          </div>
          <div className={`canvas-area ${scene.height > scene.width ? 'portrait' : ''}`}>
            <div className="artboard-label">
              <span>ВАША КОМПОЗИЦИЯ</span>
              <span>
                {scene.width} × {scene.height} px
              </span>
            </div>

            <SceneCanvas
              scene={scene}
              assets={assets}
              drag={drag}
              selected={selected}
              selectLayer={setSelected}
              busy={busy}
              decoration={decoration}
            />
            <div className="canvas-caption">
              <span>
                <MousePointer2 size={13} />
                {selected
                  ? 'Перетаскивайте объект или откройте настройки'
                  : 'Нажмите на объект, чтобы настроить его'}
              </span>
              {selection?.applied && <SelectionFeedback selection={selection} layers={scene.layers} />}
            </div>
          </div>
          <div className="canvas-bottom">
            <label className="layout-picker" htmlFor="layout">
              Раскладка
              <select
                id="layout"
                value={layout}
                onChange={(e) => adapt({ layout: e.target.value as Layout })}
              >
                <option value="balanced">Собранно</option>
                <option value="diagonal">По диагонали</option>
                <option value="editorial">Под заголовок</option>
                <option value="cropped">Фон за краем</option>
              </select>
            </label>
            <div className="composition-fit">
              <div
                className="composition-scale-control"
                role="group"
                aria-label="Масштаб композиции"
              >
                <button
                  type="button"
                  aria-label="Уменьшить композицию"
                  title="Уменьшить композицию"
                  disabled={compositionScale === undefined || compositionScale <= MIN_SCENE_SCALE}
                  onClick={() => adjustScale(1 / 1.1)}
                >
                  <Minus size={14} />
                </button>
                <output aria-label="Масштаб композиции">
                  {compositionScale === undefined ? '—' : `${Math.round(compositionScale * 100)}%`}
                </output>
                <button
                  type="button"
                  aria-label="Увеличить композицию"
                  title="Увеличить композицию"
                  disabled={compositionScale === undefined || compositionScale >= MAX_SCENE_SCALE}
                  onClick={() => adjustScale(1.1)}
                >
                  <Plus size={14} />
                </button>
              </div>
              <Hint label="О пропорциях объектов">
                Масштаб меняет размеры всей группы, сохраняя пропорции. «Подогнать» вписывает группу
                в холст с полями.
              </Hint>
              <button
                className="fit-button"
                disabled={!scene.layers.length}
                onClick={() => {
                  try {
                    const next = fitScene(sceneRef.current);
                    if (next !== sceneRef.current) {
                      commit(next);
                      notify('Композиция подогнана с сохранением пропорций. Можно отменить.');
                    } else notify('Композиция уже помещается с полями.');
                  } catch (e) {
                    notify(e instanceof Error ? e.message : 'Не удалось подогнать композицию.');
                  }
                }}
              >
                Подогнать
              </button>
            </div>
          </div>
        </section>
        <aside
          id="settings-panel"
          className={`settings-panel ${mobilePanel === 'settings' ? 'mobile-visible' : ''}`}
        >
          <div className="settings-scroll">
            <div className="panel-heading">
              <h2>Последние штрихи</h2>
              <SlidersHorizontal size={16} />
            </div>

            <SceneSettings
              scene={scene}
              adapt={adapt}
              update={update}
              customPalettes={customPalettes}
              backgroundPreview={backgroundPreview}
              onUpload={() => paletteInput.current?.click()}
            />
            <LayerInspector
              scene={scene}
              selected={selected}
              selectLayer={selectLayer}
              changeLayer={changeLayer}
              reorder={reorder}
              duplicate={duplicate}
              remove={remove}
            />
          </div>
          <div className="export-area">
            <button
              className="export-button"
              disabled={!scene.layers.length || !assets.ready}
              onClick={() => {
                try {
                  download(exportSVG(scene), 'smysl-illustration.svg', 'image/svg+xml');
                  notify('SVG готов. Все объекты остаются векторными.');
                } catch {
                  notify('Не удалось подготовить SVG. Попробуйте ещё раз.');
                }
              }}
            >
              <Download size={16} />
              Скачать SVG
              <ArrowUpRight size={15} />
            </button>
            <div className="project-actions">
              <button
                onClick={() =>
                  download(JSON.stringify(scene, null, 2), 'smysl-project.json', 'application/json')
                }
              >
                Сохранить проект
              </button>
              <button onClick={() => projectInput.current?.click()}>Открыть</button>
            </div>
          </div>
        </aside>
      </main>
      <section className="examples-section">
        <div className="examples-heading">
          <div>
            <span className="eyebrow">НЕМНОГО ВДОХНОВЕНИЯ</span>
            <h2>А если начать вот так?</h2>
          </div>
          <span>
            Готовые замыслы, которые можно сделать своими <ArrowDown size={14} />
          </span>
        </div>
        <div className="idea-grid" style={ideaGridStyle}>
          {EXAMPLES.map((example, i) => (
            <IdeaCard key={example.title} index={i} disabled={busy} onChoose={openExample} />
          ))}
        </div>
      </section>
      <footer>
        <span className="footer-brand">смысл.</span>
        <span>Мастерская сохраняет геометрию исходных объектов.</span>
        <button onClick={() => setShowHelp(true)}>
          О мастерской <ArrowUpRight size={12} />
        </button>
      </footer>
      {toast && (
        <div className="toast" role="status">
          <Check size={15} />
          {toast}
          <button onClick={() => setToast('')} aria-label="Закрыть уведомление">
            <X size={14} />
          </button>
        </div>
      )}
      {showHelp && <WorkspaceHelp onClose={() => setShowHelp(false)} />}
      <input
        ref={paletteInput}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          void importPalette(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={projectInput}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          void importProject(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </div>
  );
}
