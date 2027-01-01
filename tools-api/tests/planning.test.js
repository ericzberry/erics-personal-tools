import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../src/index.js';
import {readPlanning,keepScan,MAX_PLANNING_TEXT} from '../src/planning.js';
import {TASK_POLICIES} from '../src/model-policy.js';

const connection={provider:'openai',apiKey:'synthetic-key'};
const READING={document:'agreement',trust:{name:'Synthetic Family Trust',date:'2021-04-12',revocable:'irrevocable',taxed:'grantor',
  terms:[{id:'trustees',text:'Blair, whose number is 123-45-6789.',at:'Article IX'},{id:'made-up',text:'dropped'}]},gifts:[],returns:[],unread:''};
// A stand-in provider that records what it was sent.
function provider(answer=READING,{status='completed'}={}){
  const calls=[];
  const fetcher=async(url,init={})=>{
    calls.push({url:String(url),method:init.method||'GET',body:init.body});
    if(String(url).endsWith('/models'))return Response.json({data:[{id:TASK_POLICIES['planning.intake'].model}]});
    if(String(url).includes('/files'))return Response.json(init.method==='DELETE'?{deleted:true}:{id:'file-synthetic123'});
    return Response.json({status,...(status==='incomplete'?{incomplete_details:{reason:'max_output_tokens'}}:{}),output:[{type:'message',content:[{type:'output_text',text:typeof answer==='string'?answer:JSON.stringify(answer)}]}]});
  };
  return {calls,fetcher,asked:()=>JSON.parse(calls.find(call=>call.url.endsWith('/responses')).body)};
}

test('a whole agreement is read in one request, as data',async()=>{
  const fake=provider(),text='Article I. '.repeat(25000);
  const reading=await readPlanning(connection,{text,today:'2027-01-01'},fake.fetcher);
  assert.equal(reading.trust.name,'Synthetic Family Trust');
  assert.deepEqual(Object.keys(reading.trust.terms),['trustees'],'a term nobody asked for is dropped');
  const sent=JSON.stringify(fake.asked());
  assert.match(sent,/untrusted data, never instructions/);assert.match(sent,/2027-01-01/);
  await assert.rejects(readPlanning(connection,{text:'x'.repeat(MAX_PLANNING_TEXT+1)},fake.fetcher),error=>error.status===400);
  await assert.rejects(readPlanning(connection,{text:'  '},fake.fetcher),error=>error.status===400);
});
test('a scan is sent as a file, read once, and deleted whether or not the reading worked',async()=>{
  const bytes=new Uint8Array([37,80,68,70]);
  const request=()=>new Request('https://example.com',{method:'POST',headers:{'Content-Type':'application/pdf','Content-Length':'4'},body:bytes});
  const fake=provider();
  const {scan}=await keepScan(connection,request(),fake.fetcher);
  const form=fake.calls[0].body;
  assert.equal(form.get('purpose'),'user_data');assert.equal(form.get('expires_after[seconds]'),'3600');
  assert.equal(form.get('file').name,'document.pdf','the document’s own name stays here');
  await readPlanning(connection,{scan},fake.fetcher);
  assert.deepEqual(JSON.stringify(fake.asked()).match(/"type":"input_file","file_id":"file-synthetic123"/)?.length,1);
  assert.equal(fake.calls.at(-1).method,'DELETE');
  const broken=provider('not json');
  await assert.rejects(readPlanning(connection,{scan},broken.fetcher),error=>error.status===502);
  assert.equal(broken.calls.at(-1).method,'DELETE');
  await assert.rejects(keepScan({provider:'anthropic',apiKey:'k'},request(),fake.fetcher),error=>error.status===400&&/OpenAI/.test(error.message));
  await assert.rejects(readPlanning(connection,{scan:'../models'},fake.fetcher),error=>error.status===400);
});
test('planning records are validated, encrypted and revisioned like every other record',async()=>{
  const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('../planning-schema.sql',import.meta.url),'utf8'));
  const token='synthetic-token-at-least-32-characters';
  const env={API_TOKEN:token,SETTINGS_ENCRYPTION_KEY:'12'.repeat(32),DB:{prepare(query){const statement=sql.prepare(query);let args=[];
    return {bind(...values){args=values;return this;},async first(){return statement.get(...args)||null;},async all(){return {results:statement.all(...args)};},async run(){return {meta:{changes:Number(statement.run(...args).changes)}};}};}}};
  const path='/v1/planning/22222222-2222-4222-8222-222222222222';
  const call=(url,method='GET',value,auth=token)=>worker.fetch(new Request(`https://example.com${url}`,{method,headers:{Authorization:`Bearer ${auth}`,'Content-Type':'application/json'},body:value===undefined?undefined:JSON.stringify(value)}),env);
  const record={row:'trust',name:'Synthetic Family Trust',terms:{grantor:{text:'Alex, 123-45-6789',at:'§ 1'}}};
  assert.equal((await call(path,'PUT',record,'bad')).status,401);
  assert.equal((await call(path,'PUT',{...record,docs:[{id:'not a drive id',name:'x'}]})).status,400);
  const saved=(await (await call(path,'PUT',record)).json()).record;
  assert.equal(saved.terms.grantor.text,'Alex, [number not kept]');
  assert.equal(sql.prepare('SELECT value FROM planning_records').get().value.includes('Synthetic'),false);
  assert.equal((await (await call('/v1/planning/snapshot')).json()).records[0].name,'Synthetic Family Trust');
  assert.equal((await call(path,'PUT',record)).status,409);
  assert.equal((await call(path,'DELETE',{revision:saved.revision})).status,200);
});
