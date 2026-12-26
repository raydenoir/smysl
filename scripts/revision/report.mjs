import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { copyHandler } from '../evaluation/copy.mjs';

const titles = {
  main: 'Общие запросы', pairs: 'Две неявные темы', single: 'Одна тема с отвлекающими словами',
  blind: 'Прежняя основная выборка', stress: 'Прежний стресс-тест',
};
const number = n => (100 * n).toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const delta = n => (n > 0 ? '+' : '') + number(n);
const cell = m => `<td><b>${m.hits} / ${m.n}</b><small>${number(m.strict)}%</small></td>`;
function difference({ change, interval95: [lo, hi], wins, losses }) {
  return `<td><b>${delta(change)} п. п.</b><small>от ${delta(lo)} до ${delta(hi)}</small>
    <small>Исправлено ${wins} · новых ошибок ${losses}</small></td>`;
}
function table(data, keys) {
  return `<div class="scroll" tabindex="0" role="region" aria-label="Сравнение методов"><table>
    <thead><tr><th>Запросы</th><th>Словарь</th><th>По умолчанию</th><th>С флажком</th>
      <th>К обычному режиму</th><th>К словарю</th></tr></thead><tbody>${keys.map(key => {
    const { metrics: { rules, previous, current }, vsRules, vsPrevious } = data[key];
    for (const [base, pair] of [[previous, vsPrevious], [rules, vsRules]]) {
      assert.equal(base.n, current.n);
      assert.equal(current.hits - base.hits, pair.wins - pair.losses);
      assert.equal(pair.change, (current.hits - base.hits) / current.n);
    }
    return `<tr><th scope="row">${titles[key]}<small>Семейств — ${vsRules.groups}</small></th>
      ${cell(rules)}${cell(previous)}${cell(current)}${difference(vsPrevious)}${difference(vsRules)}</tr>`;
  }).join('')}</tbody></table></div>`;
}

function resume({ main, pairs, single }) {
  const { previous, current } = main.metrics;
  const change = ({ metrics }) => `с ${metrics.previous.hits} до ${metrics.current.hits}`;
  return 'Для редактора иллюстраций автоматизировал оценку подбора предметов по тексту. ' +
    'На трёх синтетических выборках засчитывал только полностью верный первый ответ. ' +
    'Разницу между режимами оценил парным бутстрэпом по семействам запросов. ' +
    `Из ${current.n} общих запросов базовый режим верно обработал ${previous.hits}, новый — ${current.hits}. ` +
    `На ${pairs.metrics.current.n} заголовках с двумя неявными темами число верных ответов выросло ${change(pairs)}, ` +
    `а на ${single.metrics.current.n} заголовках с одной темой и отвлекающими словами снизилось ${change(single)}. ` +
    'Поэтому сохранил базовый режим по умолчанию. Подбор нескольких тем пользователь включает сам.';
}

export function renderReport(data) {
  const { main, pairs, single } = data;
  const gain = r => r.metrics.current.hits - r.metrics.previous.hits;
  // This interpretation belongs to the published experiment.
  assert.ok(gain(pairs) > 0 && pairs.metrics.current.hits >= 45 && gain(single) < -2);
  assert.ok(main.metrics.current.strict < .9 && main.metrics.previous.strict < .9);
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Смысл · Подбор нескольких тем</title>
<style>
*{box-sizing:border-box}body{max-width:1180px;width:92%;margin:24px auto 60px;background:#f8f7f3;color:#262336;font:16px/1.5 "Segoe UI",sans-serif;font-variant-numeric:tabular-nums}
header{border-bottom:1px solid;padding-bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
header b{font-size:24px}h1,h2{letter-spacing:-.04em;line-height:1.08;text-wrap:balance}
h1{font-size:clamp(35px,5vw,58px);max-width:24ch;margin:36px 0 16px}h2{font-size:28px;margin:36px 0 12px}
p{max-width:90ch;margin:12px 0}.lead{font-size:19px;max-width:75ch}
.pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:14px;margin:24px 0}
article{background:#262336;color:white;border-radius:20px;padding:24px}article+article{color:#262336;background:#ffe5a0}
strong{display:block;font-size:39px;letter-spacing:-.04em;color:#d9ceff}article+article strong{color:inherit}
.scroll{overflow:auto;border:1px solid #d9d7d0;border-radius:15px;background:white;margin:16px 0}
table{width:100%;border-collapse:collapse;font-size:15px;text-align:right}th,td{padding:14px;vertical-align:top;white-space:nowrap}
tr+tr,tbody{border-top:1px solid #d9d7d0}th:first-child{text-align:left;white-space:normal;min-width:144px}
tr>:nth-child(4){background:#eee9fc}small{display:block;color:#625e67;font-size:13px;font-weight:400}
#resume{background:#eee9fc;border-radius:20px;padding:clamp(16px,3vw,26px);margin-top:32px;break-inside:avoid}
#resume div{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
#resume h2{margin:0}#resumeText{margin:16px 0 0;user-select:all}
#copy{font:inherit;font-weight:600;background:#262336;color:white;border:1px solid;border-radius:12px;padding:10px 16px;min-height:44px;cursor:pointer}
#copy:hover{background:#5940a0}:focus-visible{outline:3px solid #5940a0;outline-offset:3px}
#copyState:not(:empty){font-size:15px;color:#403956;margin-top:12px}
@media print{body{width:100%;font-size:11pt}th,td,small{font-size:8pt;padding:4px;white-space:normal}.scroll{overflow:visible}article{color:#262336;background:#eee9fc}strong{color:inherit}tr,article{break-inside:avoid}#copy,#copyState{display:none}}
</style></head>
<body><header><b>Смысл</b><span>Проверка подбора иллюстраций</span></header>
<main><h1>Когда помогает флажок «В замысле несколько тем»?</h1>
<p class="lead">По умолчанию редактор использует v6. Флажок включает выбор набора с наивысшей оценкой модели без ручных поправок. Решение принимает человек. Редактор сам режимы не переключает.</p>
<div class="pair"><article>Две неявные темы<strong>${pairs.metrics.previous.hits} → ${pairs.metrics.current.hits} из ${pairs.metrics.current.n}</strong>
С флажком верных пар стало больше на ${gain(pairs)}. Ориентир в 45 пар достигнут.</article>
<article>Одна тема с отвлекающими словами<strong>${single.metrics.previous.hits} → ${single.metrics.current.hits} из ${single.metrics.current.n}</strong>
С флажком ошибок стало больше на ${-gain(single)} при допустимой разнице в две ошибки.</article></div>
<h2>Три новые выборки</h2>
<p>На общих запросах доля полностью верных ответов составила ${number(main.metrics.previous.strict)}% по умолчанию,
${number(main.metrics.current.strict)}% с флажком и ${number(main.metrics.rules.strict)}% у словаря. Оба режима остались ниже цели в 90%.</p>
<p>В каждой строке показано число верных ответов. Два последних столбца показывают разницу для режима с флажком в процентных пунктах и парный 95%-й интервал.</p>
${table(data, ['main', 'pairs', 'single'])}
<h2>Повторная проверка</h2>
<p>Эти запросы уже использовали для оценки предыдущей версии. Их результаты были известны до изменения алгоритма.</p>
${table(data, ['blind', 'stress'])}
<h2>Как считали</h2>
<p>На каждом синтетическом запросе проверяли первый ответ каждого метода без ручного выбора альтернатив. Требовалось покрыть все обязательные группы, соблюсти роли и запреты, избежать лишних предметов. Отказ засчитывали только там, где он ожидался.</p>
<p>Для интервалов 5 000 раз выбирали семейства запросов с возвращением, сохраняя пары ответов. Выборки оценивали раздельно. Как часто люди будут включать флажок и какой результат получат на реальных запросах, эта проверка не показывает.</p>
<section id="resume" aria-labelledby="resumeTitle">
  <div><h2 id="resumeTitle">Для резюме</h2><button id="copy" type="button" aria-controls="resumeText">Скопировать текст</button></div>
  <p id="resumeText">${resume(data)}</p>
  <small id="copyState" role="status" aria-atomic="true"></small>
</section>
</main>
<script>
document.getElementById('copy').onclick = ${copyHandler};
</script>
</body></html>`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = '.cache/revision/';
  const data = JSON.parse(await readFile(dir + 'results.json', 'utf8'));
  await writeFile(dir + 'report.html', renderReport(data));
  console.log(dir + 'report.html');
}
