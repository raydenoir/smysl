import { Sparkles, X } from 'lucide-react';
import { Dialog } from './Dialog';
import { PALETTES } from '../model';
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
        Опишите идею или выберите знакомые объекты. Мастерская предложит композицию, а вы добавите
        последние штрихи.
      </p>
      <ol>
        <li>Выберите замысел и нажмите «Собрать».</li>
        <li>Перетаскивайте объекты. Меняйте формат, детали и цвета.</li>
        <li>Скачайте SVG или сохраните проект для продолжения.</li>
      </ol>
      <p className="help-note">
        Сервис сопоставляет замысел с образами библиотеки. При слабой связи мастерская предложит
        проверить трактовку или уточнить запрос. Сложные метафоры могут остаться нераспознанными.
        Новые картинки не генерируются — используются только объекты исходной библиотеки.
      </p>
      <p className="help-note">
        Своя палитра: JSON с полями name, background и objects. В каждом массиве — 4 цвета #RRGGBB.{' '}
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
