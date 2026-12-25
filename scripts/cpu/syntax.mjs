import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { vocabulary, sequence } from '../../server/cpu/slots.mjs';
import { read } from '../learning/data.mjs';

// A symbolic grammar over grammatical functions. No user text or object
// identities enter the sequence tagger. M, B and X denote labelled nouns.
const verbs=[
  'M','M','draw M','keep M','need M','move M','only M','M keep','M need',
  'foreground M','foreground dash M','onto foreground plane M','M onto foreground plane',
  'M draw onto foreground plane','M move foreground','M dash foreground','need only M',
  'draw M with M','M with M','M list M','M with M with M','M comma M list M',
  'draw M with M','only M list M','M keep foreground','keep only M',
  'M onto ground B','M comma onto ground B','M with M comma back B',
  'M list B onto ground','M contrast B onto back plane','M onto foreground comma B back',
  'M onto foreground plane comma onto back B','M list M onto foreground comma contrast B onto ground',
  'M dash foreground comma B dash back','foreground M comma onto ground B',
  'B ground onto M','B keep ground','B draw back','move B onto ground',
  'B onto back plane','B back','ground dash B','onto ground B','ground B',
  'B move onto back plane','back B','onto back B','back plane dash B',
  'M comma back pronoun B','onto back plane draw B','B list B onto ground',
  'M move foreground comma B list B back','draw B ground','B need only onto ground',
  'M foreground comma B ground','onto ground draw B list B',
  'M replace not need','M remove not need','not remove M','M not remove','not replace M',
  'not only M contrast list M','not only M comma contrast list M','not remove M list M',
  'M not move','M only onto foreground plane','M list M need foreground',
];
const negative=[
  'without X','without X','without X list X','without X comma X list X','ban X',
  'only without X','without X list without X','not X','not X list not X','not X comma not X',
  'remove X','remove X list X','X remove','X not need','X not draw','X draw not need',
  'X list X not need','X not keep','X ban','X list X ban','X from unknown remove',
  'X not need','X not draw','not draw X','not need X','not need draw X','X ban draw',
  'not draw X list X','X not need draw','X comma filler comma not draw',
  'from X remove','from X unknown remove','remove from X','remove without X',
  'ban draw X','X list X remove','X remove from unknown','X not move',
  'X move not need','X not onto unknown','X unknown not need','remove X from unknown',
  'without X list X list X','not X comma not X not need','instead X M',
  'X replace onto M','replace X onto M','replace X M','X replace M',
  'M instead X','instead X draw M','not X contrast M','not X comma contrast M',
  'M comma contrast not X','keep M instead X','X not need comma keep M',
  'M list M without X','M with M without X list X','M comma without X',
  'remove X comma M keep','M comma X remove','X remove comma M keep',
  'M list M comma X ban','M with M comma without X','only M comma without X',
  'M contrast X replace M','M keep comma X replace onto M','instead X B onto ground',
  'neither X','neither only X','neither X neither X','neither X comma neither X not need',
  'without X comma neither X','neither X list X','neither X comma neither X',
  'from M replace X onto M','with M replace X onto M','from M remove X',
  'instead X onto back plane draw B','instead X onto ground draw B',
  'draw M instead X','replace X onto M list M','X replace onto M comma keep M',
  'not need X list X','M comma X not need','M X draw not need',
];
const joins=['comma','stop','stop','comma contrast','comma contrast','contrast','list','comma dash'];
let seed=93061;
const random=()=>{ seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32; };
const pick=options=>options[Math.floor(random()*options.length)];
const rows=[];
for(let i=0;i<9600;i++){
  const positive=pick(verbs), ban=pick(negative), join=pick(joins);
  const template=pick([positive,ban,positive+' '+join+' '+ban,ban+' '+join+' '+positive,
    positive+' '+join+' '+pick(verbs),positive+' '+join+' '+ban+' '+pick(joins)+' '+pick(verbs)]);
  const x=[],y=[];
  function append(symbol,tag=-1){
    const value=vocabulary.indexOf(symbol);
    assert.ok(value>=0,symbol);
    x.push(value);y.push(tag);
  }
  for(const s of template.split(' ')){
    if(random()<.18)append(pick(['unknown','filler','pronoun','unknown','adj']));
    if(['M','B','X'].includes(s)){
      if(random()<.25)append('adj');
      append('object',['M','B','X'].indexOf(s));
    }else append(s);
  }
  if(random()<.42)append('stop');
  rows.push({x,y});
}
mkdirSync('.cache/cpu',{recursive:true});
writeFileSync('.cache/cpu/syntax.json',JSON.stringify({rows,vocabulary}));
execFileSync(process.env.PYTHON||'python',['scripts/cpu/syntax.py'],{stdio:'inherit'});
const {check,...model}=read('.cache/cpu/gru.json');
let max=0;
for(const [i,answer] of check.entries()){
  const prediction=sequence(rows[i].x,model);
  for(const [j,label] of answer.entries()) for(let k=0;k<3;k++)max=Math.max(max,Math.abs(label[k]-prediction[j][k]));
}
console.log('GRU parity error',max);
assert.ok(max<.00001);
writeFileSync('.cache/cpu/slots.json',JSON.stringify({...model,vocabulary,samples:rows.length})+'\n');
