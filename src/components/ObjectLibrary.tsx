import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react';
import { searchLibrary, type Role } from '../model';

const categories = [
  { title: 'Работа', keys: ['briefcase', 'folder', 'pen', 'laptop', 'clock', 'calendar', 'target', 'chart'] },
  { title: 'Учёба', keys: ['book', 'diploma', 'pen', 'lamp', 'puzzle', 'trophy'] },
  { title: 'Финансы', keys: ['coin', 'wallet', 'bank', 'card', 'chart'] },
  { title: 'Техника', keys: ['phone', 'laptop', 'chip', 'cloud', 'robot', 'headphones'] },
  { title: 'Защита', keys: ['shield', 'key', 'cloud'] },
  { title: 'Общение', keys: ['phone', 'envelope', 'headphones', 'puzzle', 'flowers'] },
  { title: 'Поездки', keys: ['plane', 'suitcase', 'compass'] },
  { title: 'Отдых', keys: ['cup', 'headphones', 'book', 'flowers', 'puzzle'] },
];

interface Props {
  mode: 'objects' | 'idea';
  role: Role;
  onRoleChange: (role: Role) => void;
  onChoose: (key: string) => void;
  isPicked: (key: string) => boolean;
  thumbnail: (key: string) => ReactNode;
}

export function ObjectLibrary({ mode, role, onRoleChange, onChoose, isPicked, thumbnail }: Props) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const listMode = mode === 'objects';
  const filtered = useMemo(() => {
    const keys = categories.find(item => item.title === category)?.keys;
    const results = searchLibrary(query);
    return keys ? results.filter(item => keys.includes(item.key)) : results;
  }, [category, query]);
  useLayoutEffect(() => {
    if (grid.current) grid.current.scrollTop = 0;
  }, [category, query]);

  function clearSearch(resetCategory: boolean) {
    setQuery('');
    if (resetCategory) setCategory('');
    search.current?.focus();
  }

  return <section className="library-panel" aria-label="Библиотека объектов">
    <div className="library-heading">
      <h3>Библиотека <span aria-live="polite" aria-atomic="true">{filtered.length}</span></h3>
      <div className="library-category">
        <select aria-label="Категория объектов" value={category} onChange={event => setCategory(event.target.value)}>
          <option value="">Все темы</option>
          {categories.map(({ title }) => <option key={title} value={title}>{title}</option>)}
        </select>
        <ChevronDown size={13} aria-hidden="true"/>
      </div>
    </div>
    <div className="search-box">
      <Search size={15} aria-hidden="true"/>
      <input ref={search} aria-label="Найти объект" maxLength={200} value={query} onChange={event => setQuery(event.target.value)}
        onKeyDown={event => { if (event.key === 'Escape') clearSearch(false); }} placeholder="Название или тема"/>
      {query && <button aria-label="Очистить поиск" onClick={() => clearSearch(false)}><X size={14}/></button>}
    </div>
    <div className="library-roles" role="group" aria-label="Виды объектов">
      {([['main', 'Главные'], ['background', 'Фоновые']] as const).map(([value, label]) =>
        <button key={value} aria-pressed={role === value} onClick={() => onRoleChange(value)}>{label}</button>)}
    </div>
    <div className="object-grid" ref={grid} role="group"
      aria-label={listMode ? 'Выбрать для списка' : 'Добавить на холст'}>
      {filtered.map(({ key, name }) => {
        const picked = listMode && isPicked(key);
        const action = listMode ? 'Выбрать' : 'Добавить';
        const title = listMode ? picked ? 'Убрать из списка' : 'Добавить в список' : 'Добавить на холст';
        return <button key={key} className={`object-card${picked ? ' picked' : ''}`} onClick={() => onChoose(key)}
          title={title} aria-label={`${action} ${name}${role === 'background' ? ' — фоновый' : ''}`}
          aria-pressed={listMode ? picked : undefined}>
          <div className="object-image">{thumbnail(key)}</div>
          <span>{name}</span>
          <span className="object-add" aria-hidden="true">{picked ? <Check size={12}/> : <Plus size={12}/>}</span>
        </button>;
      })}
      {!filtered.length && <div className="empty-search">
        {category ? 'В этой теме совпадений нет.' : 'Такого объекта пока нет.'}
        <button onClick={() => clearSearch(true)}>Показать все объекты</button>
      </div>}
    </div>
  </section>;
}
