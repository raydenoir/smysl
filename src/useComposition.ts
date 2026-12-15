import { useEffect, useRef, useState } from 'react';
import {
  arrangeChoices,
  exampleScene,
  matchObjects,
  matchesSavingsExample,
  OBJECTS,
  parseObjectNames,
  SAVINGS_EXAMPLE,
  type Role,
} from './model';
import { interpretIdea, type Interpretation } from './interpret';
import type { SceneHistory } from './useSceneHistory';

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
  const [interpretation, setInterpretation] = useState<Interpretation | null>(null);
  const [waitingApproval, setWaitingApproval] = useState(false);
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
    setInterpretation(null);
    setWaitingApproval(false);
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
  function compose(keys: string[], analysis?: Interpretation) {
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
    commit({
      ...source,
      title: name,
      prompt: mode === 'objects' ? objectNames : prompt,
      layers,
    });
    clearSelection();
    setWaitingApproval(false);
    notify('Композиция готова. Можно подвигать объекты и добавить свои штрихи.');
    revealCanvas();
  }
  function tryLexical() {
    const matches = matchObjects(prompt).slice(0, 6);
    if (!matches.length) {
      setError(
        'По знакомым словам тоже ничего не нашлось. Укажите названия объектов или попробуйте другой замысел.',
      );
      return;
    }
    const result: Interpretation = {
      source: 'lexical',
      confidence: 'tentative',
      matches: matches.map((m) => ({
        ...m,
        role: 'main',
        reason: 'Совпадение со знакомыми словами и ассоциациями.',
        supporting: false,
      })),
    };
    setInterpretation(result);
    setWaitingApproval(true);
    setError('');
  }
  async function generate() {
    if (busy) return;
    setError('');
    setWaitingApproval(false);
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
        setInterpretation(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Не удалось собрать композицию.');
      }
      return;
    }
    if (!prompt.trim()) {
      setError('Расскажите, о чём должна быть иллюстрация.');
      return;
    }
    if (matchesSavingsExample(prompt)) {
      openExample(SAVINGS_EXAMPLE);
      return;
    }
    const request = new AbortController();
    analysisRequest.current = request;
    const version = editVersion.current;
    const timeout = setTimeout(() => request.abort(), 120000);
    setBusy(true);
    setInterpretation(null);
    try {
      const result = await interpretIdea(prompt, request.signal);
      if (analysisRequest.current !== request) return;
      setInterpretation(result);
      if (!result.matches.length) {
        setError(
          'В этой библиотеке не нашлось уверенного образа для замысла. Попробуйте уточнить мысль или укажите названия объектов. Холст сохранён.',
        );
        return;
      }
      if (result.confidence === 'tentative' || version !== editVersion.current) {
        setWaitingApproval(true);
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
            ? 'Подбор занял слишком много времени. Холст сохранён; можно повторить попытку.'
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

  function acceptSuggestion() {
    if (!interpretation || !waitingApproval) return;
    try {
      compose(
        interpretation.matches.map((m) => m.key),
        interpretation,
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
    cancelAnalysis();
    setMode(next);
  }

  function editNames(text: string) {
    setError('');
    setObjectNames(text);
  }

  function clearSuggestion() {
    setInterpretation(null);
    setWaitingApproval(false);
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
