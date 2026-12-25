import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, X } from 'lucide-react';
import type { Interpretation } from '../interpret';
import type { Role } from '../model';
import './InterpretationPanel.css';

type Match = Interpretation['matches'][number];
export type Proposal = Omit<Interpretation, 'source'> & { source: Interpretation['source'] | 'preset' };

interface Props {
  result: Proposal;
  thumbnail: (match: Match) => ReactNode;
  onAccept?: (matches: Match[]) => void;
  onCancel: () => void;
}

export function InterpretationPanel({ result, thumbnail, onAccept, onCancel }: Props) {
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
  return <ReviewChoices result={result} thumbnail={thumbnail} onAccept={onAccept} onCancel={onCancel}/>;
}

function ReviewChoices({ result, thumbnail, onAccept, onCancel }: Required<Props>) {
  const [choices, setChoices] = useState(() => result.matches.map(match => ({ match, included: true })));
  const selected = choices.filter(item => item.included).map(item => item.match);
  const heading = useRef<HTMLHeadingElement>(null);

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
    setChoices(items => items.map((item, i) => {
      if (i !== index) return item;
      const match = patch.role ? { ...item.match, role: patch.role } : item.match;
      return { included: patch.included ?? item.included, match };
    }));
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
