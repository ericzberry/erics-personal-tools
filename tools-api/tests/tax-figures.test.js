import test from 'node:test';
import assert from 'node:assert/strict';
import {readTaxFigures} from '../src/tax-figures.js';
import {TAX_LINES} from '../../chrome-sidebar/src/tax-history-data.js';
import {chooseTaskModel} from '../src/model-policy.js';

const connection={provider:'openai',apiKey:'synthetic',baseUrl:'https://api.openai.com/v1'};
const fetcher=(answer,seen=[])=>async(url,options={})=>{
  if(String(url).endsWith('/models'))return Response.json({data:[{id:'gpt-5.6-terra'}]});
  seen.push(JSON.parse(options.body));
  return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:answer}]}]});
};
test('a reading returns coded cents, and its instructions name every line once it can hold',async()=>{
  const seen=[];
  const read=await readTaxFigures(connection,{text:'Schedule K-1 interest 10.50',name:'K-1 - Fund.pdf',year:'2024',known:['Fund']},
    fetcher('```json\n{"type":"k1","issuer":"Fund","year":"2024","status":"estimate","figures":{"interest":10.5,"wages":4}}\n```',seen));
  assert.deepEqual(read.figures,[[2,1050]]);assert.equal(read.status,'estimate');
  const sent=JSON.stringify(seen[0]);
  for(const line of TAX_LINES)assert.ok(sent.includes(line.id),line.id);
  await assert.rejects(readTaxFigures(connection,{text:'x'},fetcher('not json')),error=>error.status===502);
  await assert.rejects(readTaxFigures(connection,{},fetcher('{}')),error=>error.status===400);
});
test('the longest document still fits the task’s cost',()=>{
  const choice=chooseTaskModel({provider:'openai',available:['gpt-5.6-terra'],task:'tax.figures',input:{messages:[{content:'x'.repeat(39000)}]}});
  assert.ok(choice.estimatedCost<0.08);
});
