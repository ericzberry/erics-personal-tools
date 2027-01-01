import test from 'node:test';
import assert from 'node:assert/strict';
import {encryptSettings,decryptSettings} from '../src/ai-settings.js';
import {lookUpNext,sweepPerks,perks} from '../src/perks.js';
import {researchPurchase} from '../src/purchases.js';
import {REWARDS_WALLET_ID} from '../src/rewards.js';
const id=n=>`00000000-0000-4000-8000-00000000000${n}`,page='https://issuer.example/benefits';
const wallet=[{id:id(1),kind:'card',name:'Synthetic Platinum (-61007)',source:'Synthetic Bank',value:'5x',state:'available',secretHint:'1007'}];
// The few statements this module runs, over plain maps.
async function setup(entries=wallet){
  const env={SETTINGS_ENCRYPTION_KEY:'ab'.repeat(32)},docs=new Map();
  const connection=await encryptSettings({name:'Synthetic',provider:'openai',baseUrl:'',apiFormat:'responses',apiKey:'synthetic-key'},id(9),env);
  const state={wallet:await encryptSettings(entries,REWARDS_WALLET_ID,env)};
  env.DB={prepare:sql=>{let args=[];const statement={bind:(...values)=>{args=values;return statement;},
    first:async()=>/rewards_wallet/.test(sql)?{value:state.wallet}:/ai_connections/.test(sql)?{value:connection}:null,
    all:async()=>({results:/perk_documents/.test(sql)?[...docs.values()].map(row=>({...row})):/FROM ai_connections/.test(sql)?[{id:id(9)}]:[]}),
    run:async()=>{
      if(/^INSERT/.test(sql)){const [key,value,revision,updated_at]=args;if(docs.has(key))return {meta:{changes:0}};docs.set(key,{id:key,value,revision,updated_at});return {meta:{changes:1}};}
      if(/^UPDATE/.test(sql)){const [value,revision,updated_at,key,base]=args;if(docs.get(key)?.revision!==base)return {meta:{changes:0}};docs.set(key,{id:key,value,revision,updated_at});return {meta:{changes:1}};}
      if(/^DELETE/.test(sql)){docs.delete(args[0]);return {meta:{changes:1}};}
      throw Error(sql);}};return statement;}};
  return {env,docs,state};
}
const reply=(value,sent=[],sources=[{url:page}])=>async(url,init)=>{
  if(url.endsWith('/models'))return Response.json({data:[{id:'gpt-5-mini'}]});
  sent.push(String(init.body));
  return Response.json({status:'completed',output:[{type:'web_search_call',action:{sources}},{type:'message',content:[{type:'output_text',text:JSON.stringify(value)}]}]});
};
const found=names=>({url:page,perks:names.map(name=>({name,sentence:`You get $5 at ${name}`,kind:'money',amount:5,url:'https://unopened.example/x'}))});
test('one due product is looked up by its public name, kept encrypted, and not asked for again',async()=>{
  const {env,docs}=await setup(),sent=[];
  const first=await lookUpNext(env,{fetcher:reply(found(['Alpha','Beta']),sent)});
  assert.equal(first.record.perks.length,2);assert.equal(first.added,0,'a first lookup announces nothing');
  assert.equal(first.record.perks[0].url,'','a link the search never opened is dropped');
  assert.match(sent[0],/Synthetic Platinum/);assert.doesNotMatch(sent[0],/61007|1007/);
  assert.doesNotMatch(docs.get(id(1)).value,/Alpha|Platinum/);
  assert.equal((await lookUpNext(env,{fetcher:async()=>{throw Error('not due');}})).record,null);
});
test('a later lookup counts what is new, and a failed one keeps the last good list',async()=>{
  const {env,docs}=await setup(),start=new Date('2026-12-01T00:00:00Z'),later=days=>new Date(+start+days*86400000);
  await lookUpNext(env,{now:start,fetcher:reply(found(['Alpha']))});
  const failed=await lookUpNext(env,{now:later(8),fetcher:reply(found(['Alpha']),[],[{url:'https://elsewhere.example/'}])});
  assert.match(failed.record.error,/No page/);assert.equal(failed.record.perks.length,1);
  assert.equal((await lookUpNext(env,{now:later(8.5),fetcher:reply(found(['Alpha']))})).record,null,'a failure waits a day');
  const next=await lookUpNext(env,{now:later(10),fetcher:reply(found(['Alpha','Beta']))});
  assert.equal(next.added,1);assert.equal(next.record.error,'');
  assert.equal(next.record.perks[0].firstSeen,start.toISOString());
  assert.equal((await decryptSettings(docs.get(id(1)).value,`perks:${id(1)}`,env)).since,start.toISOString());
});
test('a card that left the wallet takes its perks with it, and a sweep never throws',async()=>{
  const {env,docs,state}=await setup();
  await lookUpNext(env,{fetcher:reply(found(['Alpha']))});
  state.wallet=await encryptSettings([],REWARDS_WALLET_ID,env);
  assert.equal((await sweepPerks(env,{fetcher:async()=>{throw Error('offline');}})).record,null);
  assert.equal(docs.size,0);
  assert.equal((await sweepPerks({DB:{prepare(){throw Error('no table');}}})).record,null);
});
test('the route lists documents and looks up only on a POST',async()=>{
  const {env}=await setup();await lookUpNext(env,{fetcher:reply(found(['Alpha']))});
  const json=(value,status=200)=>Response.json(value,{status}),call=(path,method='GET')=>perks(new Request(`https://tools.example${path}`,{method}),env,json);
  assert.equal((await (await call('/v1/perks/snapshot')).json()).records[0].subject,'Synthetic Platinum');
  assert.equal((await call('/v1/perks/next')).status,405);
  assert.equal((await (await call('/v1/perks/next','POST')).json()).remaining,0);
});
test('a price search keeps only prices from pages it opened and sends no saved person',async()=>{
  const sent=[],connection={provider:'openai',apiKey:'synthetic-key',people:[{name:'Synthetic Person',role:'Partner'}]};
  const options=[{seller:'Alpha',price:10,url:'https://alpha.example/p'},{seller:'Beta',price:5,url:'https://beta.example/p'}];
  const result=await researchPurchase(connection,{purchase:'gift for Synthetic Person'},reply({item:'Thing',category:'Other',options},sent,[{url:'https://alpha.example/p?utm_source=openai'}]));
  assert.deepEqual(result.options.map(o=>o.seller),['Alpha']);
  assert.doesNotMatch(sent[0],/Partner/);
  await assert.rejects(researchPurchase(connection,{purchase:'thing'},reply({options},[],[])),error=>error.status===502&&/No current price/.test(error.message));
  await assert.rejects(researchPurchase(connection,{purchase:''},reply({})),error=>error.status===400);
});
test('a card’s annual fee is read with its perks, and a lookup that does not find it keeps the last one',async()=>{
  const {env}=await setup(),start=new Date('2026-12-01T00:00:00Z'),later=new Date(+start+8*86400000),sent=[];
  const first=await lookUpNext(env,{now:start,fetcher:reply({...found(['Alpha']),fee:95},sent)});
  assert.equal(first.record.fee,95);assert.match(sent[0],/fee is the yearly fee/);
  assert.equal((await lookUpNext(env,{now:later,fetcher:reply({...found(['Alpha']),fee:null})})).record.fee,95);
  const {env:other}=await setup();
  assert.equal((await lookUpNext(other,{fetcher:reply(found(['Alpha']))})).record.fee,null,'not stated is not free');
});
