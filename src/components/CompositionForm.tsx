import { Lightbulb, LoaderCircle, Sparkles } from 'lucide-react';
import type { useComposition } from '../useComposition';
export function CompositionForm({ form }: { form: ReturnType<typeof useComposition> }) {
  const {
    mode,
    setMode,
    prompt,
    setPrompt,
    objectNames,
    setObjectNames,
    namedObjects,
    picked,
    busy,
    error,
    setError,
    interpretation,
    waitingApproval,
    generate,
    tryLexical,
    compose,
    cancelAnalysis,
  } = form;
  return (
    <div className="create-scroll">
      <div className="panel-heading">
        <h2>С чего начнём?</h2>
        <Lightbulb size={17} />
      </div>
      <div className="segmented" aria-label="Способ создания">
        <button
          className={mode === 'idea' ? 'active' : ''}
          aria-pressed={mode === 'idea'}
          onClick={() => {
            cancelAnalysis();
            setMode('idea');
          }}
        >
          По замыслу
        </button>
        <button
          className={mode === 'objects' ? 'active' : ''}
          aria-pressed={mode === 'objects'}
          onClick={() => {
            cancelAnalysis();
            setMode('objects');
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
            aria-describedby={error ? 'compose-error' : undefined}
            maxLength={200}
            value={prompt}
            onChange={(e) => {
              cancelAnalysis();
              setPrompt(e.target.value);
            }}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') generate();
            }}
            placeholder="Например, большие идеи рождаются в команде"
          />
          <div className="input-note">
            <span>Ctrl / ⌘ + Enter</span>
            <span>{prompt.length}/200</span>
          </div>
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
              setObjectNames(e.target.value);
              setError('');
            }}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') generate();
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
      <button className="generate-button" disabled={busy} onClick={() => generate()}>
        {busy ? <LoaderCircle className="spin" size={17} /> : <Sparkles size={17} />}{' '}
        {busy ? 'Подбираем образы…' : 'Собрать композицию'}
      </button>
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
      {mode === 'idea' && interpretation && interpretation.matches.length > 0 && (
        <section className="interpretation" aria-label="Почему выбраны эти объекты">
          <details open={waitingApproval || undefined}>
            <summary>{waitingApproval ? 'Проверить трактовку' : 'Почему эти образы'}</summary>
            <p>
              {interpretation.source === 'lexical'
                ? 'Подбор по знакомым словам. Проверьте, подходит ли он к вашей мысли.'
                : waitingApproval
                  ? 'Связь неочевидна. Проверьте образы перед сборкой.'
                  : 'Основные образы и детали, которые поддерживают сюжет.'}
            </p>
            <ul>
              {interpretation.matches.map((m) => (
                <li key={m.key}>
                  <strong>
                    {m.name}
                    {m.role === 'background' ? ' · фоновый образ' : ''}
                  </strong>
                  <span>{m.reason}</span>
                </li>
              ))}
            </ul>
            {waitingApproval && (
              <button
                className="accept-interpretation"
                onClick={() => {
                  try {
                    compose(
                      interpretation.matches.map((m) => m.key),
                      undefined,
                      interpretation,
                    );
                    setError('');
                  } catch (e) {
                    setError(e instanceof Error ? e.message : 'Не удалось собрать композицию.');
                  }
                }}
              >
                Собрать с этими образами
              </button>
            )}
          </details>
        </section>
      )}
      {mode === 'idea' && error && !busy && (
        <button className="lexical-button" onClick={tryLexical}>
          Подобрать по знакомым словам
        </button>
      )}
    </div>
  );
}
