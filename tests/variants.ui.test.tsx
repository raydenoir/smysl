import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../src/App';
import { loadAsset } from '../src/assets';
import { OBJECTS } from '../src/model';
import { type Interpretation, interpretVariants } from '../src/interpret';
import * as svg from '../src/svg';

beforeAll(async () => {
  await Promise.all(OBJECTS.flatMap(({ key }) =>
    (['main', 'background'] as const).map(role => loadAsset(key, 'L', role))));
});
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const prompt = '  Почитаем вместе?  ';
const idea = () => screen.getByRole('textbox', { name: 'О чём ваша иллюстрация?' });
const button = (name: string) => screen.getByRole('button', { name });
const canvas = () => screen.getByRole('region', { name: 'Редактор иллюстрации' }).querySelector('.artboard svg')!;
const reply = (data: unknown) => new Response(JSON.stringify(data));
function proposal(...keys: string[]): Interpretation {
  return {
    method: 'sets-v6', source: 'semantic', confidence: 'tentative',
    matches: keys.map(key => ({
      key, name: OBJECTS.find(object => object.key === key)!.name, role: 'main', reason: key, supporting: false,
    })),
  };
}
const original = proposal('book', 'pen');
const variants = [proposal('phone', 'lamp'), proposal('headphones')];

it('keeps the explicit multi-theme choice for the initial answer and alternatives', async () => {
  const multi = (value: Interpretation) => ({...value, method:'sets-v6-multi'});
  vi.mocked(fetch).mockResolvedValueOnce(reply(multi(original)))
    .mockResolvedValueOnce(reply({variants: variants.map(multi)}));
  render(<App/>);
  fireEvent.change(idea(), { target: { value: prompt } });
  fireEvent.click(screen.getByLabelText('В замысле несколько тем'));
  fireEvent.click(button('Подобрать образы'));
  fireEvent.click(await screen.findByRole('button',{name:'Другие варианты'}));
  await screen.findByRole('button',{name:/Телефон, Лампа/});
  const requests=vi.mocked(fetch).mock.calls.map(([,init])=>JSON.parse(String(init?.body)));
  expect(requests).toEqual([{prompt,multipleThemes:true},{prompt,variants:true,multipleThemes:true}]);
});

async function review(result = original) {
  vi.mocked(fetch).mockResolvedValueOnce(reply(result));
  const view = render(<App/>);
  fireEvent.change(idea(), { target: { value: prompt } });
  fireEvent.click(button('Подобрать образы'));
  await screen.findByRole('region', { name: 'Образы для сборки' });
  return view;
}

it('loads alternatives on demand, keeps each draft and preserves the original for feedback', async () => {
  const user = userEvent.setup();
  const save = vi.spyOn(svg, 'download').mockImplementation(() => {});
  await review();
  const before = canvas().innerHTML;
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledWith('/api/interpret', expect.objectContaining({ body: JSON.stringify({ prompt }) }));
  vi.mocked(fetch).mockResolvedValueOnce(reply({ variants }));
  await user.click(screen.getByLabelText('Оставить Ручка'));
  await user.click(button('Другие варианты'));
  const options = within(screen.getByRole('group', { name: 'Варианты подбора' }));
  const first = await options.findByRole('button', { name: /Книга, Ручка/ });
  expect(first.getAttribute('aria-pressed')).toBe('true');
  expect(document.activeElement).toBe(first);
  expect(fetch).toHaveBeenLastCalledWith('/api/interpret', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ prompt, variants: true }),
  }));
  const second = options.getByRole('button', { name: /Телефон, Лампа/ });
  await user.click(second);
  await user.selectOptions(screen.getByLabelText('Роль объекта Телефон'), 'background');
  await user.click(screen.getByLabelText('Оставить Лампа'));
  await user.click(options.getByRole('button', { name: /Наушники/ }));
  expect(screen.getByLabelText('Оставить Наушники')).toBeTruthy();
  await user.click(first);
  expect(screen.getByLabelText<HTMLInputElement>('Оставить Ручка').checked).toBe(false);
  await user.click(second);
  expect(screen.getByLabelText<HTMLSelectElement>('Роль объекта Телефон').value).toBe('background');
  expect(screen.getByLabelText<HTMLInputElement>('Оставить Лампа').checked).toBe(false);
  expect(canvas().innerHTML).toBe(before);
  await user.click(button('Собрать с этими образами'));
  expect(screen.queryByRole('group', { name: 'Варианты подбора' })).toBeNull();
  expect(canvas().querySelectorAll('.canvas-object')).toHaveLength(1);
  await user.click(button('Оценить подбор'));
  await user.click(screen.getByRole('radio', { name: 'Отчасти' }));
  await user.selectOptions(screen.getByLabelText('Что добавить к оценке?'), 'canvas');
  await user.click(button('Скачать оценку в JSON'));
  expect(JSON.parse(save.mock.calls[0][0])).toMatchObject({
    prompt, method: 'sets-v6', proposal: [{ key: 'book', role: 'main' }, { key: 'pen', role: 'main' }],
    corrected: [{ key: 'phone', role: 'background' }],
  });
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('keeps the first proposal editable on failure, retry and an empty response', async () => {
  await review();
  vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 503 })).mockResolvedValueOnce(reply({ variants: [] }));
  fireEvent.click(button('Другие варианты'));
  expect((await screen.findByRole('alert')).textContent).toContain('Не удалось загрузить');
  fireEvent.click(screen.getByLabelText('Оставить Ручка'));
  fireEvent.click(button('Попробовать ещё раз'));
  await screen.findByText('Других вариантов не нашлось');
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.click(button('Собрать с этими образами'));
  expect(canvas().querySelectorAll('.canvas-object')).toHaveLength(1);
  expect(fetch).toHaveBeenCalledTimes(3);
});

it('retains edits made while waiting and ignores an expired reply after retry', async () => {
  await review();
  let finish!: (response: Response) => void;
  const alternative = proposal('lamp');
  alternative.matches[0].role = 'background';
  vi.mocked(fetch).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce(reply({ variants: [alternative] }));
  vi.useFakeTimers();
  try {
    fireEvent.click(button('Другие варианты'));
    fireEvent.click(screen.getByLabelText('Оставить Ручка'));
    act(() => { vi.advanceTimersByTime(120000); });
  } finally { vi.useRealTimers(); }
  fireEvent.click(button('Попробовать ещё раз'));
  const option = await screen.findByRole('button', { name: /Лампа \(фон\)/ });
  await act(async () => { finish(reply({ variants })); });
  expect(screen.getByLabelText<HTMLInputElement>('Оставить Ручка').checked).toBe(false);
  expect(within(screen.getByRole('group', { name: 'Варианты подбора' })).getAllByRole('button')).toHaveLength(2);
  fireEvent.click(option);
  expect(screen.getByLabelText<HTMLSelectElement>('Роль объекта Лампа').value).toBe('background');
});

it.each(['prompt change', 'cancel', 'accept', 'unmount'])('aborts pending variants on %s and ignores late replies', async action => {
  const view = await review();
  let finish!: (response: Response) => void;
  vi.mocked(fetch).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  fireEvent.click(button('Другие варианты'));
  fireEvent.click(button('Ищем другие варианты…'));
  expect(fetch).toHaveBeenCalledTimes(2);
  const signal = vi.mocked(fetch).mock.calls[1][1]!.signal!;
  expect(signal.aborted).toBe(false);
  if (action === 'prompt change') fireEvent.change(idea(), { target: { value: 'Смена замысла' } });
  if (action === 'cancel') fireEvent.click(button('Отменить подбор'));
  if (action === 'accept') fireEvent.click(button('Собрать с этими образами'));
  if (action === 'unmount') view.unmount();
  expect(signal.aborted).toBe(true);
  await act(async () => { finish(reply({ variants })); });
  expect(screen.queryByRole('group', { name: 'Варианты подбора' })).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('does not request or offer alternative sets for other methods', async () => {
  await review({ ...original, method: 'cpu-v5' });
  expect(screen.queryByRole('button', { name: 'Другие варианты' })).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('rejects invalid batches of alternatives in full', async () => {
  for (const data of [original, { variants: null }, { variants: [...variants, original] },
    { variants: [original, proposal()] }, { variants: [{ ...original, method: 'cpu-v5' }] },
    { variants: [{ ...original, matches: [{ ...original.matches[0], key: 'unknown' }] }] }]) {
    vi.mocked(fetch).mockResolvedValueOnce(reply(data));
    await expect(interpretVariants(prompt, new AbortController().signal)).rejects.toThrow('некорректные варианты');
  }
});
