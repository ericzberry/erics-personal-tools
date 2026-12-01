import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {readFile} from 'node:fs/promises';
import {normalizeClearing} from '../src/clearing.js';
test('Clearing records hold a known kind and an object or null',()=>{
  assert.deepEqual(normalizeClearing({kind:'session',data:null,changedAt:5}),{kind:'session',data:null,changedAt:5});
  assert.deepEqual(normalizeClearing({data:{count:2}},{kind:'count',data:{count:1},changedAt:1}),{kind:'count',data:{count:2},changedAt:1});
  for(const bad of [{kind:'other',data:null},{kind:'pause',data:[1]},{kind:'pause',data:'x'},{kind:'pause',data:{s:'x'.repeat(17000)}},{kind:'pause',data:null,changedAt:-1}])assert.throws(()=>normalizeClearing(bad));
});
test('the Clearing token opens Clearing records and nothing else',async()=>{
  const {outputFiles}=await build({entryPoints:[new URL('../src/index.js',import.meta.url).pathname],bundle:true,format:'esm',write:false,platform:'browser'});
  const owner='synthetic-owner-token-'.repeat(3),scoped='synthetic-clearing-token-'.repeat(3);
  const mf=new Miniflare(convertV4MiniflareOptions({modules:true,compatibilityDate:'2026-09-08',script:outputFiles[0].text,d1Databases:['DB'],bindings:{API_TOKEN:owner,CLEARING_TOKEN:scoped,SETTINGS_ENCRYPTION_KEY:'ab'.repeat(32)}}));
  try{
    const db=await mf.getD1Database('DB');
    for(const file of ['../clearing-schema.sql','../travel-schema.sql'])await db.exec(await readFile(new URL(file,import.meta.url),'utf8').then(s=>s.replace(/\n/g,' ')));
    const id='c1ea0000-0000-4000-8000-000000000002';
    const call=(path,method='GET',value,auth=scoped)=>mf.dispatchFetch(`http://localhost${path}`,{method,headers:{Authorization:`Bearer ${auth}`,'Content-Type':'application/json'},body:value?JSON.stringify(value):undefined});
    assert.equal((await call('/v1/clearing/snapshot','GET',undefined,'wrong-'.repeat(8))).status,401);
    assert.equal((await call('/v1/travel')).status,401,'the scoped token opens nothing else');
    const pause={kind:'pause',data:{sites:['x.com'],start:'08:00'},changedAt:10,revision:null};
    const saved=await (await call(`/v1/clearing/${id}`,'PUT',pause)).json();
    assert.ok(saved.record.revision);
    const row=await db.prepare('SELECT value FROM clearing_records WHERE id = ?').bind(id).first();
    assert.ok(!row.value.includes('x.com'),'stored encrypted');
    const snap=await (await call('/v1/clearing/snapshot','GET',undefined,owner)).json();
    assert.deepEqual(snap.records.map(r=>[r.id,r.kind,r.data.sites[0],r.changedAt]),[[id,'pause','x.com',10]]);
    assert.equal((await call(`/v1/clearing/${id}`,'PUT',pause)).status,409);
    assert.equal((await call(`/v1/clearing/${id}`,'PUT',{...pause,data:null,changedAt:11,revision:saved.record.revision})).status,200);
  }finally{await mf.dispose();}
});
