import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePrompt, excludedObjects, namedObjects } from '../server/prompt-objects.mjs';

test('literal catalog forms preserve order, deduplicate and cover inflections', () => {
  const prompt = 'Смартфоном, книгами, пазлами, монеткой, наушником, светильником, букетом, папками, ручками, кошельком, будильником, конвертами и мишенью. Телефон!';
  const expected = ['phone', 'book', 'puzzle', 'coin', 'headphones', 'lamp', 'flowers', 'folder', 'pen', 'wallet', 'clock', 'envelope', 'target'];
  assert.deepEqual(namedObjects(prompt), expected);
  assert.deepEqual(parsePrompt(prompt).included, expected);
  assert.equal(parsePrompt(prompt).topic, '');
  assert.deepEqual(namedObjects('BOOK, Pen, смартфон, кошелёк, кошелек, портмоне'), ['book', 'pen', 'phone', 'wallet']);
});

test('homonyms and accidental substrings are not literal item requests', () => {
  for (const prompt of [
    'Ручка двери и дверная ручка', 'Дойти до ручки', 'Палитра цветов бренда',
    'Монетизация творчества', 'Сочетание цветов', 'Одной рукой узла не завязать',
    'Сломанная выдвижная ручка сумки', 'Тёплый конверт для выписки', 'Таблица цветов краски',
  ]) assert.deepEqual(namedObjects(prompt), [], prompt);
});

test('duration, time of day and abstract goals remain available to semantic retrieval', () => {
  for (const prompt of [
    'Через два часа', 'К шести часам', 'Как учиться по 5 часов в день', 'Смена в восемь часов',
    'Часы работы', 'В часы пик', 'Можно говорить часами', 'Как достичь цели',
  ]) {
    assert.deepEqual(namedObjects(prompt), [], prompt);
    assert.equal(parsePrompt(prompt).topic, prompt.toLowerCase(), prompt);
  }
  assert.deepEqual(namedObjects('Часы, конверт, мишени'), ['clock', 'envelope', 'target']);
  assert.deepEqual(namedObjects('Открытка с часами и будильником'), ['clock']);
});

test('mixed requests retain the subject separately from required and prohibited objects', () => {
  const parsed = parsePrompt('Инвестиции в образование с лампой, без монет и кошелька');
  assert.deepEqual(parsed, {
    topic: 'инвестиции в образование', only: false,
    included: ['lamp'], excluded: new Set(['coin', 'wallet']), background: new Set(),
  });
  assert.equal(parsePrompt('Собери иллюстрацию про путешествия без телефона').topic, 'путешествия');
  assert.equal(parsePrompt('Не про деньги, а про вдохновение').topic, 'вдохновение');
  assert.equal(parsePrompt('Не об учебе, а о дружбе').topic, 'дружбе');
  assert.equal(parsePrompt('Услышать себя и не отвлекаться на шум').topic, 'услышать себя и не отвлекаться на шум');
});

test('list exclusions stop at contrast, commands or case changes and override repeated mentions', () => {
  for (const [prompt, included, excluded] of [
    ['Без монет, смартфона и наушников, но с книгой', ['book'], ['coin', 'phone', 'headphones']],
    ['Без лампы, книга и ручка', ['book', 'pen'], ['lamp']],
    ['Никаких кошельков, вместо монеты добавь папку', ['folder'], ['wallet', 'coin']],
    ['Без копилок и кошельков, с телефоном', ['phone'], ['bank', 'wallet']],
    ['Не лампа, а цветы', ['flowers'], ['lamp']],
    ['Не добавляй телефон и букет, оставь папку', ['folder'], ['phone', 'flowers']],
    ['Нужна только книга, без денег', ['book'], ['coin', 'wallet', 'bank', 'card']],
    ['Книга и лампа. Лампу не используй', ['book'], ['lamp']],
    ['Книга и ручка, лампу не добавляй', ['book', 'pen'], ['lamp']],
    ['Не нужны никакие лампы и книги', [], ['lamp', 'book']],
    ['Без часов, конверта и мишени, нужна книга', ['book'], ['clock', 'envelope', 'target']],
    ['Будильник вместо мишени', ['clock'], ['target']],
    ['Монет и кошелька не надо, нужны только наушники', ['headphones'], ['coin', 'wallet']],
    ['Замени телефон на светильник', ['lamp'], ['phone']],
    ['Лампу поменяй на кошелёк', ['wallet'], ['lamp']],
    ['Книга вместо телефона', ['book'], ['phone']],
    ['Книга и будильник, телефон не подходит', ['book', 'clock'], ['phone']],
    ['Без писем и документов', [], ['envelope', 'folder']],
    ['Не нужны ни кошелёк, ни монеты', [], ['wallet', 'coin']],
    ['Без денежных символов', [], ['coin', 'wallet', 'bank', 'card']],
  ]) {
    const parsed = parsePrompt(prompt);
    assert.deepEqual(parsed.included, included, prompt);
    assert.deepEqual(parsed.excluded, new Set(excluded), prompt);
    assert.deepEqual(excludedObjects(prompt), parsed.excluded);
    assert.equal(parsed.topic, '', prompt);
  }
});

test('strict lists and “not only” are distinct', () => {
  for (const prompt of ['Только книга и ручка', 'Книга и ручка, больше ничего', 'Оставь лишь книгу и ручку']) {
    assert.equal(parsePrompt(prompt).only, true, prompt);
    assert.equal(parsePrompt(prompt).topic, '', prompt);
  }
  const mixed = parsePrompt('Не только книга, но и ручка');
  assert.equal(mixed.only, false);
  assert.deepEqual(mixed.included, ['book', 'pen']);
  assert.equal(mixed.topic, '');
  assert.equal(parsePrompt('Только без лампы, нужна книга').only, false);
});

test('explicit background roles apply to named objects and respect exclusions', () => {
  for (const [prompt, roles] of [
    ['Телефон, лампа (фон), книга', ['lamp']],
    ['Фоновая лампа и основная книга', ['lamp']],
    ['Книга, на заднем плане — монета', ['coin']],
    ['На фоне — монета и лампа, впереди книга', ['coin', 'lamp']],
    ['Книга на фоне лампы', ['lamp']],
    ['Монета, книга на заднем плане', ['book']],
    ['Книга и лампа (фон), но без лампы', []],
  ]) assert.deepEqual(parsePrompt(prompt).background, new Set(roles), prompt);
});
