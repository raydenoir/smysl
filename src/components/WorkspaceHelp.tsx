import { Sparkles, X } from 'lucide-react';
import { Dialog } from './Dialog';
import { OBJECTS, PALETTES } from '../model';
import { download } from '../svg';
export function WorkspaceHelp({ onClose }: { onClose: () => void }) {
  return (
    <Dialog titleId="help-title" onClose={onClose}>
      <button className="modal-close" aria-label="Закрыть справку" onClick={onClose}>
        <X size={20} />
      </button>
      <Sparkles size={30} />
      <h2 id="help-title">Как устроена мастерская</h2>
      <p>
        В библиотеке {OBJECTS.length} готовых векторных объектов. Начните с замысла или составьте свой список.
      </p>
      <ol>
        <li>
          Опишите идею, например «Учёба в своём темпе, будильник на фоне, без ручки». По умолчанию
          можно проверить состав и роли перед сборкой. Если снять флажок «Уточнить перед сборкой»,
          уверенные варианты будут собираться сразу.
        </li>
        <li>
          Если предметы уже известны, выберите «Из объектов». Введите названия через запятую или
          добавьте их из библиотеки. В режиме «По замыслу» нажатие на карточку сразу добавит объект
          на холст.
        </li>
        <li>Поправьте расположение и цвета. Скачайте SVG или сохраните проект.</li>
      </ol>
      <p className="help-note">
        Сложную метафору мастерская может понять иначе. Если связь с предметами слабая, вы сможете
        проверить подбор или уточнить замысел. Через «Оценить подбор» можно сохранить отдельный JSON
        с запросом, предложением и своим вариантом. Оценка никуда не отправляется.
      </p>
      <p className="help-note">
        Для своей палитры загрузите JSON с полями name, background и objects. В каждом массиве — 4 цвета #RRGGBB.{' '}
        <button
          onClick={() =>
            download(
              JSON.stringify(PALETTES[0], null, 2),
              'palette-example.json',
              'application/json',
            )
          }
        >
          Скачать образец
        </button>
      </p>
      <div className="shortcuts">
        <span>Ctrl Z — отменить</span>
        <span>Ctrl D — копия</span>
        <span>Delete — удалить</span>
        <span>Стрелки — сдвинуть</span>
      </div>
    </Dialog>
  );
}
