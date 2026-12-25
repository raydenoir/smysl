import { useEffect, useRef } from 'react';
import { Lightbulb, LoaderCircle, Sparkles } from 'lucide-react';
import type { Scene } from '../model';
import type { useComposition } from '../useComposition';
import { InterpretationPanel } from './InterpretationPanel';
import { SelectionFeedback } from './SelectionFeedback';
import { Thumb } from './Thumb';

export function CompositionForm({ form, scene }: { form: ReturnType<typeof useComposition>; scene: Scene }) {
  const {
    mode,
    changeMode,
    prompt,
    editPrompt,
    objectNames,
    editNames,
    namedObjects,
    picked,
    busy,
    error,
    previewFirst,
    setPreviewFirst,
    multipleThemes,
    setMultipleThemes,
    selection,
    interpretation,
    waitingApproval,
    generate,
    tryLexical,
    acceptSuggestion,
    cancelAnalysis,
  } = form;
  const createScroll = useRef<HTMLDivElement>(null);
  const idea = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!error || waitingApproval) return;
    const panel = createScroll.current;
    if (panel && panel.scrollHeight > panel.clientHeight) panel.scrollTop = panel.scrollHeight;
  }, [error, waitingApproval]);

  return (
    <div className="create-scroll" ref={createScroll}>
      <div className="panel-heading">
        <h2>С чего начнём?</h2>
        <Lightbulb size={17} />
      </div>
      <div className="segmented" role="group" aria-label="Способ создания">
        <button
          className={mode === 'idea' ? 'active' : ''}
          aria-pressed={mode === 'idea'}
          onClick={() => {
            changeMode('idea');
          }}
        >
          По замыслу
        </button>
        <button
          className={mode === 'objects' ? 'active' : ''}
          aria-pressed={mode === 'objects'}
          onClick={() => {
            changeMode('objects');
          }}
        >
          Из объектов
        </button>
      </div>
      {mode === 'idea' ? (
        <>
          <label className="field-label" htmlFor="idea">
            О чём ваша иллюстрация?
          </label>
          <textarea
            id="idea"
            ref={idea}
            aria-describedby={error ? 'compose-error' : undefined}
            maxLength={200}
            value={prompt}
            onChange={(e) => {
              editPrompt(e.target.value);
            }}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                generate();
              }
            }}
            placeholder="Учёба в своём темпе, будильник на фоне, без ручки"
          />
          <div className="input-note idea-note">
            <span>Ctrl / ⌘ + Enter</span>
            <span>{prompt.length}/200</span>
          </div>
          {!waitingApproval && (
            <label className="idea-review-option" title="Для заголовков, где важны сразу несколько тем. В локальном режиме E5">
              <input type="checkbox" checked={multipleThemes} disabled={busy}
                onChange={(e) => setMultipleThemes(e.target.checked)} />
              В замысле несколько тем
            </label>
          )}
          {!waitingApproval && (
            <label className="idea-review-option">
              <input
                type="checkbox"
                checked={previewFirst}
                disabled={busy}
                onChange={(e) => setPreviewFirst(e.target.checked)}
              />
              Уточнить перед сборкой
            </label>
          )}
        </>
      ) : (
        <div className="names-input">
          <label className="field-label" htmlFor="object-names">
            Какие объекты собрать?
          </label>
          <textarea
            id="object-names"
            maxLength={500}
            value={objectNames}
            aria-describedby={`names-note names-result${error ? ' compose-error' : ''}`}
            aria-invalid={!!error}
            onChange={(e) => {
              editNames(e.target.value);
            }}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                generate();
              }
            }}
            placeholder="Книга, лампа (фон), ручка"
          />
          <p id="names-note" className="names-note">
            До 6 названий через запятую. Для фонового объекта добавьте «(фон)».
          </p>
          <div id="names-result" className="names-result" aria-live="polite">
            {namedObjects.entries.length > 0 && (
              <>
                <span>
                  Найдено: {picked.length} из {namedObjects.entries.length}
                </span>
                {namedObjects.unknown.length > 0 && (
                  <p>
                    Не найдены: {namedObjects.unknown.join(', ')}. Исправьте название или удалите
                    его из списка.
                  </p>
                )}
                {namedObjects.tooMany && (
                  <p>В списке больше 6 объектов. Сократите его перед сборкой.</p>
                )}
              </>
            )}
          </div>
        </div>
      )}
      {!waitingApproval && (
        <button className="generate-button" disabled={busy} onClick={generate}>
          {busy ? <LoaderCircle className="spin" size={17} /> : <Sparkles size={17} />}
          {busy ? 'Подбираем образы…' : mode === 'idea' && previewFirst ? 'Подобрать образы' : 'Собрать композицию'}
        </button>
      )}
      {error && (
        <div className="inline-error" id="compose-error" role="alert">
          {error}
        </div>
      )}
      {busy && (
        <div className="analysis-progress" role="status">
          <p>Ищем связь между вашим замыслом и образами библиотеки. </p>
          <button onClick={cancelAnalysis}>Отменить подбор</button>
        </div>
      )}
      {mode === 'idea' && interpretation && (
        <InterpretationPanel
          result={interpretation}
          prompt={selection?.prompt ?? prompt}
          thumbnail={(match) => (
            <Thumb objectKey={match.key} detail={scene.detail} role={match.role} palette={scene.palette} />
          )}
          onAccept={waitingApproval ? acceptSuggestion : undefined}
          onCancel={() => {
            cancelAnalysis();
            idea.current?.focus();
          }}
        />
      )}
      {mode === 'idea' && prompt.trim() && error && !busy && !waitingApproval && selection?.result.source !== 'lexical' && (
        <button className="lexical-button" onClick={tryLexical}>
          Подобрать по знакомым словам
        </button>
      )}
      {selection && !selection.applied && <SelectionFeedback selection={selection} layers={scene.layers} />}
    </div>
  );
}
