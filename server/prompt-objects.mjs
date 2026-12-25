// Whole forms only: «монетизация» and «ручкой двери» are not catalog requests.
const forms = new Map(), genitive = new Set();
// A leading space includes the stem itself as a form (zero ending).
function register(key, stem, endings, afterBez) {
  for (const ending of endings.split(' ')) forms.set(stem + ending, key);
  for (const ending of afterBez.split(' ')) genitive.add(stem + ending);
  forms.set(key, key);
}
for (const [key, stem] of [
  ['phone', 'телефон'], ['phone', 'смартфон'], ['puzzle', 'пазл'],
  ['phone', 'айфон'], ['phone', 'мобильник'],
  ['flowers', 'букет'], ['lamp', 'светильник'], ['envelope', 'конверт'],
  ['laptop','ноут'], ['laptop','компьютер'], ['chip','чип'], ['chip','процессор'],
  ['robot','робот'], ['diploma','диплом'], ['diploma','сертификат'], ['plane','самолет'],
  ['plane','авиалайнер'], ['compass','компас'], ['suitcase','чемодан'], ['shield','щит'],
]) register(key, stem, ' а у е ом ы ов ам ами ах', 'а ов');
for (const [key, stem] of [['laptop','ноутбук'], ['chart','график'], ['trophy','кубк']])
  register(key, stem, ' а у е ом и ов ам ами ах', 'а ов');
register('key','ключ',' а у е ом и ей ам ами ах','а ей');
register('wallet','бумажник',' а у е ом и ов ам ами ах','а ов');
for (const [key, stem] of [
  ['plane','самолетик'], ['calendar','календарик'], ['robot','роботик'],
  ['shield','щиток'], ['key','ключик'], ['suitcase','чемоданчик'], ['cup','стаканчик'],
]) register(key, stem, ' а у е ом и ов ам ами ах','а ов');
register('cloud','облак','о а у е ом ов ам ами ах','а ов');
register('trophy','трофе','й я ю е ем и ев ям ями ях','я ев');
for (const [key, stem] of [['briefcase','портфел'], ['calendar','календар']])
  register(key, stem, 'ь я ю е ем и ей ям ями ях', 'я ей');
register('headphones', 'наушник', ' а у е ом и ов ам ами ах', 'а ов');
register('book', 'учебник', ' а у е ом и ов ам ами ах', 'а ов');
register('clock', 'будильник', ' а у е ом и ов ам ами ах', 'а ов');
register('clock', 'час', 'ы ов ам ами ах', 'ов');
register('target', 'мишен', 'ь и ью ей ям ями ях', 'и ей');
for (const [key, stem] of [
  ['book', 'книг'], ['book', 'книжк'], ['folder', 'папк'], ['pen', 'ручк'],
  ['phone', 'мобилк'], ['lamp', 'лампочк'], ['coin', 'монетк'],
  ['bank','копилк'], ['card','кредитк'], ['cup','чашк'], ['cup','кружк'],
]) register(key, stem, 'а и у е ой ою ам ами ах', 'и');
for (const [key, stem] of [
  ['coin', 'монет'], ['lamp', 'ламп'], ['headphones', 'гарнитур'],
  ['chip','микросхем'], ['diploma','грамот'], ['card','карт'], ['chart','диаграмм'],
]) register(key, stem, ' а ы у е ой ою ам ами ах', ' ы');
register('wallet', 'кошельк', 'а у е ом и ов ам ами ах', 'а ов');
register('flowers', 'цвет', 'ы ов ам ами ах ка ку ке ком ки ков кам ками ках', 'ов ка ков');
for (const [key, word] of [
  ['book', 'книг'], ['book', 'книжек'], ['folder', 'папок'], ['pen', 'ручек'], ['phone', 'мобилок'],
  ['lamp', 'лампочек'], ['coin', 'монеток'], ['wallet', 'кошелек'], ['wallet', 'портмоне'],
  ['flowers', 'цветок'], ['flowers', 'flower'], ['headphones', 'headphone'],
  ['trophy','кубок'], ['bank','копилок'], ['card','кредиток'], ['cup','чашек'], ['cup','кружек'],
]) register(key, word, '', '');

// Singular «час» and «часа» are durations. Plural «часы» is ambiguous.
function timeUnit(words, i) {
  const before = words[i - 1], after = words[i + 1];
  if (/^(пик|приема|работы|ожидания|отдыха|учебы|сна|дня|ночи|утра|вечера|подряд|напролет)$/.test(after)) return true;
  if (/^(\d|дву|тре[хм]|четыр|пят[ьи]|шест[ьи]|сем[ьи]|вос[ье]|девят|десят|одиннадц|двенадц|двадц|тридц|сорок|нескольк|скольк|много|пару|пары|считанн|рабочи|учебны|свободны)/.test(before)) return true;
  return words[i] === 'часами' && !/^(с|со|над|под|между|за|дополни|[а-я]+ыми)$/.test(before) && !forms.has(before);
}

// A single omitted character in a long, explicitly requested noun. Abstain on
// ambiguous repairs and never make an edit to a valid catalog word.
const clipped = new Map();
for (const [word, key] of forms) {
  if (word.length < 7 || !/^[а-я]+$/.test(word)) continue;
  for (let i = 1; i < word.length - 1; i++) {
    const short = word.slice(0, i) + word.slice(i + 1);
    clipped.set(short, clipped.has(short) && clipped.get(short) !== key ? undefined : key);
  }
}

function tokenize(prompt, catalog) {
  const words = prompt.toLowerCase().replaceAll('ё', 'е').match(/[\p{L}\d]+|[,;.!?:+\n—–-]/gu) ?? [];
  return words.map((word, i) => {
    const requested = isCommand(words[i-1]) || /^(без|только|вместо|никаких|лишь)$/.test(words[i-1]);
    let key = forms.get(word) ?? (requested ? clipped.get(word) : undefined);
    if (catalog && !catalog.has(key)) key = undefined;
    const context = [words[i - 1], words[i + 1]];
    // Restrict disambiguation to the current clause, never across a list.
    const nearby = words.slice(Math.max(0, i - 4), i).reverse().join(' ').split(/[,;.!?]/)[0]
      + ' ' + words.slice(i + 1, i + 5).join(' ').split(/[,;.!?]/)[0];
    if (key === 'clock' && word.startsWith('час') && timeUnit(words, i)) key = undefined;
    if (key === 'pen' && /(?:^| )(зонт|сковород|кастрюл|чайник|холодильник|съемн|коляск|чашк|мебельн|балконн)/.test(nearby)) key = undefined;
    if (key === 'card' && /(?:^| )(пешеход|туристическ|квартал|район|парк|улиц|проезд|побереж|рельеф|историческ|европ|росси|материк|континент|маршрут|созвезд|высот|расклад)/.test(nearby)) key = undefined;
    if (key === 'card' && /(?:таро|аркан|колода)/.test(words.join(' ')) && !/банковск|платежн|дебетов/.test(nearby)) key = undefined;
    if (key === 'key' && /(?:^| )(водой|стру[яий]|ледян|бьющ|пробива|чистейш|источник|горн|кипит|кипел|сантехн)/.test(nearby)) key = undefined;
    if (key === 'shield' && /(?:^| )(прибор|электрич|распределительн|рекламн|билборд|пожарн|баскетбол|строительн|дорожн)/.test(nearby)) key = undefined;
    if (key === 'folder' && /(?:^| )(сына|дочку|мамк|папочк|с детьми|малыша)/.test(nearby)) key = undefined;
    if (key === 'cup' && word === 'кружка' && /(?:^| )(афиш|заняти|участник|руководител|расписани|открыти|программирован|робототех)/.test(nearby)) key = undefined;
    if (key === 'card' && /(?:^| )(географ|картограф|страны|мира|местност|город|дорог|маршрут|сокровищ|путешеств|играль|таро|мастей|колод|памяти|сим |звездн|метро|настольн|погоды)/.test(nearby)) key = undefined;
    if (key === 'chart' && word.startsWith('график') && /(?:^| )(работ|смен|прием|дежур|рейсов|отпуск|гибк|распис|посещен|движен)/.test(nearby)) key = undefined;
    if (key === 'key' && /(?:^| )(скрипич|музыкальн|нотн|гаечн|разводн|родник|воды|бьет|забила?|забили|журавлин|успех|побед|понимани)/.test(nearby)) key = undefined;
    if (key === 'cup' && word.startsWith('кружк') && /(?:^| )(детск|шахмат|вокал|танц|рисован|лепки|школьн|по интересам)/.test(nearby)) key = undefined;
    if (key === 'briefcase' && /(?:^| )(инвестиц|акций|облигаций|бумаг)/.test(nearby)) key = undefined;
    if (key === 'pen' && (words[i - 1] === 'до' || /(?:^| )(двер|оконн|окн|шкаф|комод|кран|выдвижн|сумк|чемодан|кружк|малыш|ребенк)/.test(nearby))) key = undefined;
    if (key === 'envelope' && /(?:^| )(новорожден|выписк|младен|коляск|зимн|пелен)/.test(nearby)) key = undefined;
    if (key === 'flowers' && /^цвет(ов|ами|ах)$/.test(word)
      && (context.some(w => /^\d/.test(w))
        || /(?:^| )(палитр|гамм|оттенк|эмал|сочетани|таблиц|подбор|флаг|бренд|фирменн|разн|ярк|краск)/.test(nearby))) key = undefined;
    return { word, key };
  });
}

const negative = /^(без|кроме|вместо|никак(их|ой|ого)|ни|нельзя|запрещен(ы|а|о)?|убрать|убери(те)?|убираем|отменяем|вычеркни(те)?|удали(те|ть|м)?|исключи(те|ть|м)?|замени(те|ть|м|ла|л)?|поменяй(те)?|избегай(те)?|лишн(ий|яя|ие|ее))$/;
const commands = new Set([
  'добавь', 'добавляй', 'используй', 'покажи', 'показывай', 'поставь', 'оставь', 'включи', 'включай', 'берём', 'берем', 'оставляем', 'нужен',
  'бери', 'рисуй', 'помести', 'возьми', 'размести', 'ставь', 'вставляй', 'сделай', 'собери', 'нарисуй', 'изобрази',
].flatMap(word => [word, word + 'те']));
function isCommand(word) {
  return commands.has(word) || /^(добавить|добавлять|использовать|показывать|изображать|рисовать|брать|вставлять|включать|ставить|должно|нуж(ен|на|но|ны)|надо|хочу|подход(ит|ят)|подойд(ет|ут)|умест(ен|на|ны)|нрав(ится|ятся))$/.test(word);
}
const filler = /^(пожалуйста|давай(те)?|мне|нам|ни|никак(их|ой|ого|ие|ая)|было|будет|быть|видеть|добавить|изображать|изображений|изображения|виде|лишн[а-я]+|[а-я]+(ую|ых|ого|ой|ыми|ая|ый|ые|ое))$/;
const link = /^(и|или|либо|ни|,|\+)$/;
const money = /^(деньги|деньгах|денег|деньгами|денежн[а-я]+|финанс(ы|ов|ах|ов[а-я]+))$/;

// Scope exclusions to a noun list. In «без лампы, книга и ручка» the case
// change starts a new request. Conjunctions allow e.g. «без лампы и монет».
function excludeList(tokens, start, step, excluded, checkCase) {
  let i = start, found = false;
  while (tokens[i]) {
    while (tokens[i] && !tokens[i].key && !money.test(tokens[i].word) && filler.test(tokens[i].word)) i += step;
    const token = tokens[i];
    if (!token || token.skip) break;
    if (!token.key && !money.test(token.word)) {
      // Unknown elements can occur inside an otherwise explicit list.
      if ((!checkCase && step !== -1) || !/^[а-я]+$/.test(token.word) || !/^(и|или|либо)$/.test(tokens[i + step]?.word)) break;
      i += 2 * step;
      continue;
    }
    if ((found || start !== i) && checkCase && token.key && !token.indirect && !genitive.has(token.word) && !/^[a-z]+$/.test(token.word)) break;
    if (token.key) excluded.add(token.key);
    else {
      for (const key of ['coin', 'wallet', 'bank', 'card']) excluded.add(key);
      if (/^(денежн|финансов[а-я])/.test(token.word) && /^(символ|образ|тем|знак|атрибут|элемент|мотив)/.test(tokens[i + step]?.word)) i += step;
    }
    found = true;
    for (let j = start; j !== i + step; j += step) tokens[j].skip = true;
    i += step;
    start = i;
    if (step === -1) while (tokens[i] && !tokens[i].key && /(?:ую|ого|ой|ые|ый|ая|ыми|ых)$/.test(tokens[i].word)) tokens[i--].skip = true;
    if (step === -1 && tokens[i]?.word === ',') break;
    if (!link.test(tokens[i]?.word)) break;
    while (link.test(tokens[i]?.word)) i += step;
  }
  return found;
}

function applyExclusions(tokens) {
  // In a prohibition, a topic noun may name the symbol indirectly. Keep the
  // positive reading for the classifier, where it is evidence, not a command.
  const indirect = [
    ['phone', /^(звонк|связи|общения)/], ['folder', /^(документ|архив|файл|бумаг)/],
    ['headphones', /^(музык|звук|аудио)/], ['envelope', /^(письм|писем|почт[уыа]|открытк)/],
    ['pen', /^(записей|надписей|чернил)/], ['target', /^мишен/],
  ];
  for (const token of tokens) {
    if (token.key) continue;
    const alias = indirect.find(([, pattern]) => pattern.test(token.word));
    if (alias) { token.key = alias[0]; token.indirect = true; }
  }
  const excluded = new Set();
  for (let i = 0; i < tokens.length; i++) {
    const { word, skip } = tokens[i];
    if (skip || (!negative.test(word) && word !== 'не')) continue;
    let start = i + 1;
    if (word === 'не' && tokens[start]?.word === 'только') {
      tokens[i].skip = tokens[start].skip = true;
      continue;
    }
    const verb = isCommand(tokens[start]?.word);
    if (word === 'не' && verb) start++;
    const unsuitable = word === 'не' && tokens[start]?.word === 'в' && tokens[start + 1]?.word === 'тему';
    if (unsuitable) start += 2;
    if (word === 'нельзя' && verb) start++;
    if (['про', 'о', 'об', ':'].includes(tokens[start]?.word)) start++;
    const genitiveList = /^(без|вместо|кроме|никак)/.test(word);
    let before = i - 1;
    if (word === 'нельзя' && isCommand(tokens[before]?.word)) before--;
    while (/^(я|мы|бы|тоже|здесь|тут|уже|больше|лучше|пожалуй|—|-)$/.test(tokens[before]?.word)) before--;
    // A short locative adjunct may separate the subject from its rejection.
    if (!tokens[before]?.key && (/^лишн|^убер|^удал/.test(word) || verb)) {
      for (let j = before; j >= Math.max(0, i - 5) && !link.test(tokens[j].word); j--) {
        if (tokens[j].key || /^[.;!?]$/.test(tokens[j].word)) break;
        if (/^(из|в|на|с|для)$/.test(tokens[j].word) && tokens[j - 1]?.key) { before = j - 1; break; }
      }
    }
    const replacement = /^замени/.test(word) && tokens[before]?.key;
    const found = (!replacement && excludeList(tokens, start, 1, excluded, genitiveList))
      || (!genitiveList && (verb || unsuitable || word !== 'не') && excludeList(tokens, before, -1, excluded, false));
    if (found) {
      for (let j = i; j < start; j++) tokens[j].skip = true;
      if (tokens[before]?.skip) {
        for (let j = before + 1; j < i; j++) tokens[j].skip = true;
        let left = before;
        while (tokens[left - 1]?.skip) left--;
        if (tokens[left - 1]?.word === 'с' && /^(идею|вариант|версию)$/.test(tokens[left - 2]?.word)) {
          tokens[left - 1].skip = tokens[left - 2].skip = true;
        }
      }
    }
    else if (word === 'не' && ['про', 'о', 'об'].includes(tokens[i + 1]?.word)) {
      const end = tokens.findIndex((t, j) => j >= start && /^(а|но|[,;.!?])$/.test(t.word));
      for (let j = i; j < (end < 0 ? tokens.length : end); j++) {
        tokens[j].skip = true;
        if (tokens[j].key) excluded.add(tokens[j].key);
      }
    }
  }
  for (const token of tokens) if (token.indirect) token.key = undefined;
  return excluded;
}

function markRoles(tokens) {
  const background = new Set();
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].skip) continue;
    const phrase = tokens.slice(i, i + 4).map(t => t.word).join(' ');
    const role = /^(на (?:втором( плане)?|второй план|заднем( плане)?|задний план|фоне|фон)|в (?:качестве|роли) фона|как фон|фонов[а-я]+|фоном|фон|позади|сзади)(?= |$)/.exec(phrase)?.[0];
    if (!role) continue;
    const end = i + role.split(' ').length;
    let before = i - 1;
    while (/^(?:[—–:-]|пусть|будет|будут|можно|отправить|отправь|сделать|поставить|поместить|оставить|перенести|перенеси|отодвинь|отнести)$/.test(tokens[before]?.word) || isCommand(tokens[before]?.word)) before--;
    let after = end;
    while (/^(?:[—–:-]|пусть|будет|будут|поместить|оставить|нужна|нужен|банковск[а-я]+)$/.test(tokens[after]?.word) || isCommand(tokens[after]?.word)) after++;
    const target = tokens[after]?.key ? after : before;
    if (tokens[target]?.key) {
      if (!tokens[target].skip) background.add(tokens[target].key);
      if (target === after) {
        for (let j = target + 2; tokens[j - 1]?.word === 'и' && tokens[j]?.key && !tokens[j].skip; j += 2) background.add(tokens[j].key);
      }
      for (let j = i; j < end; j++) tokens[j].skip = true;
    }
  }
  return background;
}

const connector = /^(и|или|но|а|ни|зато|на|в|с|со|из|к|для|у|рядом|плюс|еще|только|строго|лишь|как|про|о|об|[^\p{L}\d])$/u;
const instruction = /^(пожалуйста|мне|нам|давай(те)?|пусть|будет|будут|композици[юя]|иллюстраци[юя]|главн[а-я]+|основн[а-я]+|объект[а-я]*|первом|переднем|плане|впереди|спереди|настольн[а-я]+|шариков[а-я]+|почтов[а-я]+|настенн[а-я]+)$/;

export function parsePrompt(prompt, catalog) {
  const tokens = tokenize(prompt, catalog);
  const excluded = applyExclusions(tokens);
  const background = markRoles(tokens);
  const included = [...new Set(tokens.map(t => t.key).filter(key => key && !excluded.has(key)))];
  for (const key of excluded) background.delete(key);
  let only = false;
  const words = [];
  for (const [i, { word, skip, key }] of tokens.entries()) {
    if (skip || key) continue;
    if (included.length && /^(только|лишь|строго)$/.test(word) && !tokens[i + 1]?.skip
      && !/^(для|на|когда|если|при|по|чтобы|в)$/.test(tokens[i+1]?.word)) only = true;
    if (included.length && /^(больше ничего|ничего больше)$/.test(word + ' ' + tokens[i + 1]?.word)) {
      only = tokens[i + 1].skip = true;
      continue;
    }
    if (included.length && /^(план|плане)$/.test(word) && /^(передн|перв|задн|втор)/.test(tokens[i-1]?.word)) continue;
    if ((included.length || !words.length) && (instruction.test(word) || isCommand(word)
      || /^(банковск|кредитн|дебетов|делово|дорожны|платежн)/.test(word) && tokens[i + 1]?.key)) continue;
    words.push(word);
  }
  if (words.length !== tokens.length) {
    while (connector.test(words[0])) words.shift();
    while (connector.test(words.at(-1))) words.pop();
  }
  const topic = words.join(' ').replace(/ ([,;.!?:])/g, '$1').replace(/ - /g, '-');
  return { included, excluded, background, topic, only };
}

export function namedObjects(prompt) {
  return [...new Set(tokenize(prompt).map(t => t.key).filter(Boolean))];
}

export function excludedObjects(prompt) {
  return applyExclusions(tokenize(prompt));
}
