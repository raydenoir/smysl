import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { interpretVariants, type Interpretation } from '../interpret';
import type { Role } from '../model';
import './InterpretationPanel.css';

type Match = Interpretation['matches'][number];
export type Proposal = Omit<Interpretation, 'source'> & { source: Interpretation['source'] | 'preset' };

interface Props {
  result: Proposal;
  prompt: string;
  thumbnail: (match: Match) => ReactNode;
  onAccept?: (matches: Match[]) => void;
  onCancel: () => void;
}

export function InterpretationPanel({ result, prompt, thumbnail, onAccept, onCancel }: Props) {
  if (!onAccept) return (
    <section className="idea-review" aria-label="Почему выбраны эти объекты">
      <details>
        <summary>Почему эти образы <ChevronDown size={15} aria-hidden="true"/></summary>
        <ul>
          {result.matches.map(match => (
            <li key={match.key}>
              <div className="idea-review-heading">
                <span className="idea-review-thumb">{thumbnail(match)}</span>
                <div>
                  <strong>{match.name}</strong>
                  <span>{match.role === 'background' ? 'Фоновый' : 'Главный'}</span>
                </div>
              </div>
              <p>{match.reason}</p>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
  return <ReviewChoices key={prompt} result={result} prompt={prompt} thumbnail={thumbnail} onAccept={onAccept} onCancel={onCancel}/>;
}

function draft({ matches }: Proposal) {
  return {
    name: matches.map(({ name, role }) => role === 'background' ? name + ' (фон)' : name).join(', '),
    choices: matches.map(match => ({ match, included: true })),
  };
}

const variantAction = {
  idle: 'Другие варианты',
  loading: 'Ищем другие варианты…',
  empty: 'Других вариантов не нашлось',
  error: 'Попробовать ещё раз',
};

function ReviewChoices({ result, prompt, thumbnail, onAccept, onCancel }: Required<Props>) {
  const [drafts, setDrafts] = useState(() => [draft(result)]);
  const [current, setCurrent] = useState(0);
  const [status, setStatus] = useState<keyof typeof variantAction>('idle');
  const hasVariants = drafts.length > 1;
  const { choices } = drafts[current];
  const selected = choices.filter(item => item.included).map(item => item.match);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (status !== 'loading') return;
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
      setStatus('error');
    }, 120000);
    interpretVariants(prompt, controller.signal, result.method === 'sets-v6-multi').then(variants => {
      if (controller.signal.aborted) return;
      setDrafts(existing => [...existing, ...variants.map(draft)]);
      setStatus(variants.length ? 'idle' : 'empty');
    }).catch(() => {
      if (!controller.signal.aborted) setStatus('error');
    });
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [prompt, status, result.method]);

  useEffect(() => {
    // Leave focus on the canvas if a late answer arrived during a manual edit.
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest('.create-scroll')) return;
    const title = heading.current;
    if (!title) return;
    title.focus({ preventScroll: true });
    const panel = title.closest('.create-scroll');
    if (panel && panel.scrollHeight > panel.clientHeight) {
      panel.scrollTop += title.getBoundingClientRect().top - panel.getBoundingClientRect().top - 12;
    } else title.scrollIntoView({ block: 'nearest' });
  }, []);

  function change(index: number, patch: { included?: boolean; role?: Role }) {
    const updated = choices.map((item, i) => {
      if (i !== index) return item;
      const match = patch.role ? { ...item.match, role: patch.role } : item.match;
      return { included: patch.included ?? item.included, match };
    });
    setDrafts(existing => existing.map((item, i) => i === current ? { ...item, choices: updated } : item));
  }

  const hint = result.source === 'lexical' ? 'Подобрали по знакомым словам. Какие образы оставить?'
    : result.source === 'preset' ? 'Образы из примера в вашем формате и палитре.'
    : result.confidence === 'tentative' ? 'У замысла может быть несколько прочтений. Что оставим?'
    : 'Можно убрать лишнее и выбрать роль каждого объекта.';

  return (
    <section className="idea-review idea-review-draft" aria-labelledby="review-title"
      onKeyDown={event => {
        if (event.key === 'Escape' && !(event.target instanceof HTMLSelectElement)) onCancel();
      }}>
      <header>
        <h3 ref={heading} id="review-title" tabIndex={-1} aria-describedby="review-hint">Образы для сборки</h3>
        <button type="button" onClick={onCancel} aria-label="Отменить подбор"><X size={15}/></button>
      </header>
      <p id="review-hint">{hint}</p>
      {(result.method === 'sets-v6' || result.method === 'sets-v6-multi') && (
        <div className="idea-variants" role="group" aria-label="Варианты подбора" aria-live="polite">
          {drafts.map(({ name }, index) => (
            <button type="button" key={index}
              aria-pressed={hasVariants ? current === index : undefined}
              aria-disabled={status === 'loading' || status === 'empty'}
              onClick={() => {
                if (hasVariants) setCurrent(index);
                else if (status === 'idle' || status === 'error') setStatus('loading');
              }}>
              {hasVariants ? <><span>{index + 1}</span>{name}</> : variantAction[status]}
            </button>
          ))}
        </div>
      )}
      {status === 'error' && <p role="alert">Не удалось загрузить другие варианты. Ваш выбор сохранён.</p>}
      <ul>
        {choices.map(({ match, included }, index) => (
          <li key={match.key} data-included={included}>
            <div className="idea-review-heading">
              <label>
                <input type="checkbox" checked={included} aria-label={`Оставить ${match.name}`}
                  aria-describedby={`reason-${match.key}`} onChange={event => change(index, { included: event.target.checked })}/>
                <span className="idea-review-thumb">{thumbnail(match)}</span>
                <strong>{match.name}</strong>
              </label>
              <div className="idea-review-role">
                <select aria-label={`Роль объекта ${match.name}`} disabled={!included} value={match.role}
                  onChange={event => change(index, { role: event.target.value as Role })}>
                  <option value="main">Главный</option>
                  <option value="background">Фоновый</option>
                </select>
                <ChevronDown size={12} aria-hidden="true"/>
              </div>
            </div>
            <p id={`reason-${match.key}`}>{match.reason}</p>
          </li>
        ))}
      </ul>
      <div className="idea-review-actions">
        <p aria-live="polite">{selected.length ? `Выбрано ${selected.length} из ${choices.length}` : 'Выберите хотя бы один объект'}</p>
        <button type="button" disabled={!selected.length} onClick={() => onAccept(selected)}>Собрать с этими образами</button>
      </div>
      <p>Сборка заменит объекты на холсте. Это можно отменить.</p>
    </section>
  );
}
