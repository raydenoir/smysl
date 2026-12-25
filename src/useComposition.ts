import { useEffect, useRef, useState } from 'react';
import {
  arrangeChoices,
  exampleScene,
  matchObjects,
  matchesSavingsExample,
  OBJECTS,
  parseObjectNames,
  SAVINGS_EXAMPLE,
  type Layer,
  type Role,
} from './model';
import { interpretIdea, type Interpretation } from './interpret';
import type { Proposal } from './components/InterpretationPanel';
import type { Selection } from './components/SelectionFeedback';
import type { SceneHistory } from './useSceneHistory';

function sameObjects(applied: Layer[], layers: Layer[]) {
  return applied.length === layers.length && applied.every(({ id, key, role }) =>
    layers.some((layer) => layer.id === id && layer.key === key && layer.role === role),
  );
}

function savingsProposal(): Proposal {
  const reasons: Record<string, string> = {
    wallet: 'Здесь хранится запас на непредвиденные расходы.',
    coin: 'Даже небольшие суммы со временем складываются в резерв.',
    lamp: 'Свет лампы напоминает о спокойствии, которое дают сбережения.',
  };
  return {
    source: 'preset',
    confidence: 'confident',
    matches: exampleScene(SAVINGS_EXAMPLE).layers.map(({ key, role }) => ({
      key,
      role,
      name: OBJECTS.find((object) => object.key === key)!.name,
      reason: reasons[key],
      supporting: role === 'background',
    })),
  };
}

export function useComposition(
  { scene, sceneRef, editVersion, commit }: SceneHistory,
  clearSelection: () => void,
  notify: (text: string) => void,
) {
  const [mode, setMode] = useState<'idea' | 'objects'>('idea');
  const [prompt, setPrompt] = useState(scene.prompt);
  const [libraryRole, setLibraryRole] = useState<Role>('main');
  const [objectNames, setObjectNames] = useState('Книга, лампа, ручка');
  const namedObjects = parseObjectNames(objectNames);
  const picked = namedObjects.keys;
  const isPicked = (key: string) =>
    namedObjects.entries.some((entry) => entry.key === key && entry.role === libraryRole);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [multipleThemes, setMultipleThemes] = useState(false);
  const [previewFirst, setPreviewFirst] = useState(true);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [review, setReview] = useState<{ proposal: Proposal; applied: Layer[] | null } | null>(null);
  const waitingApproval = review?.applied === null;
  const interpretation = review && (!review.applied || sameObjects(review.applied, scene.layers))
    ? review.proposal
    : null;
  const analysisRequest = useRef<AbortController | null>(null);
  function revealCanvas() {
    const editor = document.getElementById('illustration-editor');
    if (!editor) return;
    const { top, bottom } = editor.getBoundingClientRect();
    if (top < 0 || bottom > window.innerHeight) editor.scrollIntoView({ block: 'start' });
  }
  function cancelAnalysis() {
    analysisRequest.current?.abort();
    analysisRequest.current = null;
    setBusy(false);
    setReview(null);
    setSelection(null);
    setError('');
  }
  function toggleObject(key: (typeof OBJECTS)[number]['key']) {
    const name =
      OBJECTS.find((o) => o.key === key)!.name + (libraryRole === 'background' ? ' (фон)' : '');
    if (!isPicked(key) && namedObjects.entries.length >= 6) {
      setError('В списке уже 6 названий. Удалите одно, чтобы добавить другое.');
      return;
    }
    setObjectNames(
      isPicked(key)
        ? namedObjects.entries
            .filter((e) => e.key !== key || e.role !== libraryRole)
            .map((e) => e.input)
            .join(', ')
        : [...namedObjects.entries.map((e) => e.input), name].join(', '),
    );
    setError('');
  }
  function openExample(index: number) {
    cancelAnalysis();
    const next = exampleScene(index);
    commit(next);
    setPrompt(next.prompt);
    setObjectNames(
      next.layers
        .map(
          (l) =>
            OBJECTS.find((o) => o.key === l.key)!.name + (l.role === 'background' ? ' (фон)' : ''),
        )
        .join(', '),
    );
    setMode('idea');
    clearSelection();
    notify('Открыли готовую композицию. Можно изменить её или отменить сборку.');
    revealCanvas();
  }
  function compose(keys: string[], analysis?: Proposal) {
    const source = sceneRef.current;
    const choices = keys.map((key, index) => ({
      key,
      role:
        analysis?.matches.find((m) => m.key === key)?.role ??
        (mode === 'objects' ? namedObjects.entries[index]?.role : 'main') ??
        'main',
    }));
    choices.sort((a, b) => Number(b.role === 'background') - Number(a.role === 'background'));
    const layers = arrangeChoices(choices, source.layout, 0, source);
    const name =
      mode === 'objects'
        ? keys.map((key) => OBJECTS.find((o) => o.key === key)!.name).join(', ')
        : prompt.trim() || 'Новая композиция';
    const next = {
      ...source,
      title: name,
      prompt: mode === 'objects' ? objectNames : prompt,
      layers,
    };
    commit(next);
    setSelection((original) =>
      analysis && analysis.source !== 'preset' && original ? { ...original, applied: next } : null,
    );
    setReview(analysis ? { proposal: analysis, applied: layers } : null);
    clearSelection();
    notify('Композиция готова. Можно подвигать объекты и добавить свои штрихи.');
    revealCanvas();
  }
  function tryLexical() {
    const matches = matchObjects(prompt).slice(0, 6);
    const result: Interpretation = {
      source: 'lexical',
      confidence: 'tentative',
      matches: matches.map((m) => ({
        ...m,
        reason: 'Совпадение со знакомыми словами и ассоциациями.',
        supporting: false,
      })),
    };
    setSelection({ prompt, result, applied: null });
    if (!matches.length) {
      setError(
        'По знакомым словам совпадений нет. Попробуйте выбрать тему в библиотеке или назвать нужные предметы.',
      );
      return;
    }
    setReview({ proposal: result, applied: null });
    setError('');
  }
  async function generate() {
    if (busy || waitingApproval) return;
    setSelection(null);
    setReview(null);
    setError('');
    if (mode === 'objects') {
      if (namedObjects.unknown.length) {
        setError(
          `Не найдены: ${namedObjects.unknown.join(', ')}. Исправьте названия или замените их объектами из библиотеки. Холст пока не изменён.`,
        );
        return;
      }
      if (namedObjects.tooMany) {
        setError(
          'Для новой композиции укажите до 6 объектов. Остальные можно добавить на холст по одному.',
        );
        return;
      }
      const keys = picked;
      if (!keys.length) {
        setError('Введите хотя бы одно название или выберите объект в библиотеке.');
        return;
      }
      try {
        compose(keys);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Не удалось собрать композицию.');
      }
      return;
    }
    if (!prompt.trim()) {
      setError('Расскажите, о чём должна быть иллюстрация.');
      return;
    }
    if (!multipleThemes && matchesSavingsExample(prompt)) {
      if (previewFirst) setReview({ proposal: savingsProposal(), applied: null });
      else openExample(SAVINGS_EXAMPLE);
      return;
    }
    const request = new AbortController();
    analysisRequest.current = request;
    const version = editVersion.current;
    const timeout = setTimeout(() => request.abort(), 120000);
    setBusy(true);
    try {
      const result = await interpretIdea(prompt, request.signal, multipleThemes);
      if (analysisRequest.current !== request) return;
      setSelection({ prompt, result, applied: null });
      if (!result.matches.length) {
        setError(
          'Пока не удалось подобрать образы. Попробуйте назвать хотя бы один предмет или выбрать тему в библиотеке. Холст сохранён.',
        );
        return;
      }
      if (previewFirst || result.confidence === 'tentative' || version !== editVersion.current) {
        setReview({ proposal: result, applied: null });
        if (version !== editVersion.current)
          setError(
            'Пока шёл подбор, вы изменили холст. Посмотрите предложенные образы и решите, собирать ли новую сцену.',
          );
      } else
        compose(
          result.matches.map((m) => m.key),
          result,
        );
    } catch (e) {
      if (analysisRequest.current === request)
        setError(
          request.signal.aborted
            ? 'Подбор занял слишком много времени. Холст сохранён. Можно повторить попытку.'
            : e instanceof Error
              ? e.message
              : 'Не удалось подобрать образы. Холст сохранён.',
        );
    } finally {
      clearTimeout(timeout);
      if (analysisRequest.current === request) {
        analysisRequest.current = null;
        setBusy(false);
      }
    }
  }
  useEffect(
    () => () => {
      analysisRequest.current?.abort();
    },
    [],
  );

  function acceptSuggestion(matches: Proposal['matches']) {
    if (!interpretation || !waitingApproval || !matches.length) return;
    try {
      compose(
        matches.map((m) => m.key),
        { ...interpretation, matches },
      );
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось собрать композицию.');
    }
  }

  function editPrompt(text: string) {
    cancelAnalysis();
    setPrompt(text);
  }

  function changeMode(next: typeof mode) {
    if (next === mode) return;
    cancelAnalysis();
    setMode(next);
  }

  function editNames(text: string) {
    setError('');
    setObjectNames(text);
  }

  function clearSuggestion(action: 'undo' | 'redo') {
    setReview(null);
    if (!selection?.applied || (action === 'undo' && selection.applied === scene)) setSelection(null);
    if (waitingApproval) setError('');
  }
  return {
    mode,
    changeMode,
    prompt,
    editPrompt,
    objectNames,
    editNames,
    namedObjects,
    picked,
    isPicked,
    libraryRole,
    setLibraryRole,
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
    openExample,
    acceptSuggestion,
    cancelAnalysis,
    toggleObject,
    clearSuggestion,
  };
}
