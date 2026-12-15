import { useState } from 'react';
import { Grid2X2, Search, X, Check, Plus } from 'lucide-react';
import { OBJECTS, type Scene, type Role } from '../model';
import { Thumb } from './Thumb';

type Key = (typeof OBJECTS)[number]['key'];
type LibraryProps = {
  scene: Scene;
  mode: 'idea' | 'objects';
  libraryRole: Role;
  setLibraryRole: (role: Role) => void;
  isPicked: (key: Key) => boolean;
  toggleObject: (key: Key) => void;
  add: (key: Key) => void;
};
export function ObjectLibrary({
  scene,
  mode,
  libraryRole,
  setLibraryRole,
  isPicked,
  toggleObject,
  add,
}: LibraryProps) {
  const [query, setQuery] = useState('');
  const filtered = OBJECTS.filter((o) =>
    (o.name + ' ' + o.tags)
      .toLowerCase()
      .replaceAll('ё', 'е')
      .includes(query.toLowerCase().replaceAll('ё', 'е')),
  );
  return (
    <div className="library-panel">
      <div className="library-heading">
        <h3>Библиотека объектов</h3>
        <Grid2X2 size={15} />
      </div>
      <label className="search-box">
        <Search size={15} />
        <input
          aria-label="Найти объект"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Найти что-то своё"
        />
        {query && (
          <button aria-label="Очистить поиск" onClick={() => setQuery('')}>
            <X size={13} />
          </button>
        )}
      </label>
      <div className="library-roles" aria-label="Виды объектов">
        {(
          [
            ['main', 'Главные'],
            ['background', 'Фоновые'],
          ] as const
        ).map(([role, label]) => (
          <button
            key={role}
            aria-pressed={libraryRole === role}
            onClick={() => setLibraryRole(role)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="object-grid">
        {filtered.map((o) => (
          <button
            key={o.key}
            className={`object-card ${mode === 'objects' && isPicked(o.key) ? 'picked' : ''}`}
            onClick={() => (mode === 'objects' ? toggleObject(o.key) : add(o.key))}
            title={mode === 'objects' ? 'Изменить список названий' : 'Добавить на холст'}
            aria-label={`${mode === 'objects' ? 'Выбрать' : 'Добавить'} ${o.name}${libraryRole === 'background' ? ' — фоновый' : ''}`}
            aria-pressed={mode === 'objects' ? isPicked(o.key) : undefined}
          >
            <div className="object-image">
              <Thumb
                objectKey={o.key}
                detail={scene.detail}
                role={libraryRole}
                palette={scene.palette}
              />
            </div>
            <span>{o.name}</span>
            <span className="object-add">
              {mode === 'objects' && isPicked(o.key) ? <Check size={12} /> : <Plus size={12} />}
            </span>
          </button>
        ))}
      </div>
      {!filtered.length && (
        <p className="empty-search">
          Такого объекта пока нет.<button onClick={() => setQuery('')}>Показать все объекты</button>
        </p>
      )}
    </div>
  );
}
