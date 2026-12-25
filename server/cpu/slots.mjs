import { namedObjects } from '../prompt-objects.mjs';

// These are token features, not decisions. The same verb can refer to an
// object on either side. Anonymising nouns keeps syntax independent of topic.
export const symbols = [
  ['neither', /^ни$/],
  ['not', /^(не|нет)$/],
  ['without', /^(без|кроме|никак|исключая|минус)/],
  ['instead', /^вместо$/],
  ['replace', /^(замен|замещ|поменя|обменя|смени|меня[ейт])/],
  ['remove', /^(убра|убир|убер|выки|вычер|удал|исключ|исчез|отказ|отбра|избав|отмен|проща|откаж|опуст|скры|зачерк|выброс|обой|обход|устран|забу|отброс)/],
  ['ban', /^(запрещ|запрет|нельзя|лишн|ненуж|неумест|долой|прочь|отмен|хватит$|меша|зря$|никак)/],
  ['keep', /^(остав|остал|оста[ею]|оставл|сохран|верн|оставш|удерж|пусть|остан)/],
  ['only', /^(только|единствен|именно|одн[уоия]|один|лишь|строго|достаточ)/],
  ['need', /^(нуж|надо|хоч|хотел|подход|будет|будут|нрав|умест|видеть|годит|годят|стоит|долж|можно|хват)/],
  ['draw', /^(добав|рис|нарис|покаж|показы|изобр|включ|постав|помест|располож|размест|встав|бер[ие]|возьм|брать|полож|использ|став|сдел|пуска|вози|давай|изобраз|выбер|выбир)/],
  ['move', /^(двин|сдвин|перене|перемест|перево|убирайся|отнес|вывед|отправ|отодвин|спря|вынес|вын[ое]|переки|увед|размест)/],
  ['foreground', /^(передн|перв|главн|вперед|сперед|центр|ближ|основн|крупн|цветн)/],
  ['back', /^(задн|втор|сзади|позади|дальн|дальше|за$|глубин|фонов|задник|вдали|вдалек)/],
  ['ground', /^фон(а|ом|е|у)?$/],
  ['plane', /^план([аеу]|ом)?$/],
  ['contrast', /^(а|но|зато|однако|тогда|лучше)$/],
  ['list', /^(и|или|либо|плюс|еще|[+]|также|вместе)$/],
  ['with', /^(с|со|вместе|рядом|возле|около|под|над|между)$/],
  ['onto', /^(на|в|во|к|для|как|роль|качестве)$/],
  ['from', /^(от|из|у|про|об|о)$/],
  ['pronoun', /^(он|он[иао]|е[ег]|их|ним|ними|ней|туда|там|тут|здесь|мне|сюда)/],
  ['filler', /^(пожалуйста|даже|точно|больше|очень|совсем|тоже|нигде|вообще|бы|быть|пожалуй|просто|сейчас|вообще|снова|совершенно)$/],
  ['adj', /(ое|ого|ых|ую|ые|ом|ий|ая|ой|яя|ые|ый|ему|ие|ыми)$/],
  ['comma', /^,$/], ['stop', /^[.!?;\n]$/], ['dash', /^[-—–:]$/],
];
export const vocabulary=['unknown','object',...symbols.map(([name])=>name)];
const cache = new Map();
export function scan(text){
  return (text.toLowerCase().replaceAll('ё','е').match(/[\p{L}\d]+|[,;.!?:+\n—–-]/gu)??[]).map(word=>{
    if(!cache.has(word)){
      if(cache.size>=2048)cache.delete(cache.keys().next().value);
      const key=namedObjects(word)[0];
      const symbol=key?'object':symbols.find(([,pattern])=>pattern.test(word))?.[0]??'unknown';
      cache.set(word,{symbol,key});
    }
    return cache.get(word);
  });
}

const sigmoid = x=>1/(1+Math.exp(-x));
function direction(ids, params, reverse){
  const n=params.hh[0].length;
  let previous=new Float64Array(n);
  const output=[];
  for(let t=0;t<ids.length;t++){
    const i=reverse?ids.length-1-t:t;
    const vectors=params.ih[ids[i]];
    const affine=params.hh.map((row,j)=>{
      let sum=params.bias[j];
      for(let k=0;k<n;k++)sum+=row[k]*previous[k];
      return sum;
    });
    const state=new Float64Array(n);
    for(let k=0;k<n;k++){
      const reset=sigmoid(vectors[k]+affine[k]);
      const update=sigmoid(vectors[n+k]+affine[n+k]);
      const candidate=Math.tanh(vectors[2*n+k]+reset*affine[2*n+k]);
      state[k]=candidate+update*(previous[k]-candidate);
    }
    output[i]=state;
    previous=state;
  }
  return output;
}
export function sequence(ids,model){
  const left=direction(ids,model.forward,false), right=direction(ids,model.reverse,true);
  return ids.map((_,i)=>{
    const state=[...left[i],...right[i]];
    const scores=model.out.map((row,j)=>row.reduce((s,x,k)=>s+x*state[k],model.bias[j]));
    const top=Math.max(...scores);
    const exps=scores.map(s=>Math.exp(s-top));
    const sum=exps.reduce((a,b)=>a+b,0);
    return exps.map(x=>x/sum);
  });
}
export function slots(text, model){
  const parts=scan(text);
  if(!parts.some(p=>p.key))return [];
  const probs=sequence(parts.map(p=>vocabulary.indexOf(p.symbol)),model);
  return parts.flatMap(({key},i)=>{
    if(!key)return [];
    const [main,back,ban]=probs[i];
    return [{key,main,back,ban}];
  });
}
