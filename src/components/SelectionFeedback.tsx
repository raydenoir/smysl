import { useState } from 'react';
import { Download, MessageSquareText, X } from 'lucide-react';
import type { Interpretation } from '../interpret';
import { OBJECTS, type Layer, type Scene } from '../model';
import { download } from '../svg';
import { Dialog } from './Dialog';
import './SelectionFeedback.css';

export interface Selection {
  prompt: string;
  result: Interpretation;
  // The scene reference marks the undo boundary. Never export the scene itself.
  applied: Scene | null;
}

type Choice = Pick<Layer, 'key' | 'role'>;
type Rating = 'good' | 'partial' | 'poor';
type Variant = 'omit' | 'canvas' | 'manual' | 'empty';
const names = new Map(OBJECTS.map(({ key, name }) => [key, name]));
const sortedObjects = [...OBJECTS].sort((a, b) => a.name.localeCompare(b.name, 'ru'));
const choices = (items: Choice[]): Choice[] => items.map(({ key, role }) => ({ key, role }));
const describe = (items: Choice[]) => items.map(({ key, role }) =>
  names.get(key) + (role === 'background' ? ' (фон)' : '')).join(', ');

export function SelectionFeedback({ selection, layers }: { selection: Selection; layers: Layer[] }) {
  const [open, setOpen] = useState(false);
  return <>
    <button className="feedback-trigger" type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <MessageSquareText size={14} aria-hidden="true"/>Оценить подбор
    </button>
    {open && <FeedbackForm selection={selection} layers={layers} close={() => setOpen(false)}/>}
  </>;
}

function FeedbackForm({ selection, layers, close }: { selection: Selection; layers: Layer[]; close: () => void }) {
  const { prompt, result, applied } = selection;
  const [rating, setRating] = useState<Rating>();
  const [variant, setVariant] = useState<Variant>('omit');
  const [manual, setManual] = useState(() => choices(applied ? layers : result.matches));
  const [error, setError] = useState(false);
  const corrected = variant === 'omit' ? null : variant === 'empty' ? []
    : variant === 'canvas' ? choices(layers) : manual;
  const canSave = rating && (variant !== 'manual' || manual.length > 0);

  function save() {
    if (!canSave) return;
    const data = {
      schemaVersion: 1, prompt, source: result.source, method: result.method,
      confidence: result.confidence, proposal: choices(result.matches), rating, corrected,
    };
    try {
      download(JSON.stringify(data, null, 2), 'smysl-feedback.json', 'application/json');
      close();
    } catch { setError(true); }
  }

  return <Dialog titleId="feedback-title" onClose={close}>
    <button className="modal-close" aria-label="Закрыть оценку" onClick={close}><X size={20}/></button>
    <div className="feedback-form">
      <h2 id="feedback-title">Как вам подбор?</h2>
      <div className="feedback-summary">
        <p>«{prompt}»</p>
        <p><strong>Подбор до правок</strong> · {describe(result.matches) || 'Подходящих образов не нашлось'}</p>
      </div>
      <fieldset>
        <legend>{result.matches.length ? 'Образы и их роли передают замысел?' : 'Согласны, что в библиотеке нет подходящих образов?'}</legend>
        <div className="feedback-rating">
          {([['good', 'Да'], ['partial', 'Отчасти'], ['poor', 'Нет']] as const).map(([value, label]) =>
            <label key={value}>
              <input type="radio" name="rating" value={value} checked={rating === value} onChange={() => setRating(value)}/>
              {label}
            </label>)}
        </div>
      </fieldset>
      <label className="feedback-variant">Что добавить к оценке?
        <select value={variant} onChange={event => setVariant(event.target.value as Variant)}>
          <option value="omit">Без своего варианта</option>
          {applied && layers.length > 0 && <option value="canvas">Взять состав с холста</option>}
          <option value="manual">Указать свои объекты и роли</option>
          <option value="empty">В библиотеке ничего не подходит</option>
        </select>
      </label>
      {variant === 'canvas' && <p className="feedback-summary">{describe(layers)}</p>}
      {variant === 'manual' && <div className="feedback-edit">
        <p>Эти правки останутся в оценке. Холст сохранится как есть.</p>
        {manual.map(({ key, role }, index) => {
          const label = `${names.get(key)} · ${index + 1}`;
          return <div key={index} className="feedback-row">
            <span>{names.get(key)}</span>
            <select aria-label={`Роль для оценки · ${label}`} value={role} onChange={event => {
              const next = event.target.value as Choice['role'];
              setManual(items => items.map((item, i) => i === index ? { ...item, role: next } : item));
            }}>
              <option value="main">Главный</option>
              <option value="background">Фоновый</option>
            </select>
            <button type="button" aria-label={`Убрать из оценки · ${label}`}
              onClick={() => setManual(items => items.filter((_, i) => i !== index))}><X size={15}/></button>
          </div>;
        })}
        <select aria-label="Добавить объект к оценке" disabled={manual.length >= 60} value=""
          onChange={event => setManual([...manual, { key: event.target.value, role: 'main' }])}>
          <option value="" disabled>Добавить объект…</option>
          {sortedObjects.map(({ key, name }) => <option value={key} key={key}>{name}</option>)}
        </select>
        {!manual.length && <p role="status">Добавьте объект или выберите «В библиотеке ничего не подходит».</p>}
      </div>}
      <p className="feedback-privacy">В файл войдут текст запроса, исходные образы, метод и уверенность подбора, оценка и выбранный вами вариант. Мастерская никуда не отправляет оценку.</p>
      {error && <p role="alert">Не удалось подготовить файл. Попробуйте ещё раз.</p>}
      <button type="button" className="feedback-save" disabled={!canSave} onClick={save}>
        <Download size={15} aria-hidden="true"/>Скачать оценку в JSON
      </button>
    </div>
  </Dialog>;
}
