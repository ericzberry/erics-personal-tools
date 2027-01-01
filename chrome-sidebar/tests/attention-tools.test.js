import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {mountSubscriptions} from '../src/subscriptions.js';
import {mountAttention} from '../src/attention.js';
import {attentionItems} from '../src/attention-data.js';
import {attentionDetail} from '../src/attention-detail.js';
import {attentionPlace} from '../src/attention-place.js';
import {revealRecord} from '../src/info.js';
import {rewardOpportunities,resolutionFor} from '../src/reward-opportunities.js';
import {normalizeSubscription} from '../src/subscription-data.js';
const settle=async fn=>{for(let i=0;i<500;i++){await new Promise(r=>setTimeout(r,1));if(fn())return;}throw Error('Did not settle');};
const vault={unlocked:()=>true,available:()=>true,borrowed:()=>true,touch(){}};
const credentials={get:async()=>'synthetic-token'};
function setup(){const {document,window}=parseHTML('<html><body><main></main></body></html>');globalThis.document=document;globalThis.window=window;const descriptor=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value');Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get(){return [...this.options].find(o=>o.hasAttribute('selected'))?.value||'';},set(value){for(const option of this.options)option.removeAttribute('selected');[...this.options].find(o=>o.value===value)?.setAttribute('selected','');}});return {document,window,root:document.querySelector('main')};}
test('attention shows partial source failure without claiming everything is clear',async()=>{
  const {root}=setup();mountAttention(root,{vault,credentials,stores:{reminders:{request:async()=>({records:[]})},subscriptions:{request:async()=>{throw Error('Unavailable');}}}});
  await settle(()=>root.textContent.includes('Some saved information could not be checked.'));
  assert.match(root.textContent,/Subscriptions unavailable/);assert.match(root.textContent,/Other sources are unavailable/);
});
test('subscriptions preserve rejected edits, accept decimal prices, and exclude review candidates from totals',async()=>{
  const {root,window}=setup();let fail=false,writes=0;
  let records=[{...normalizeSubscription({name:'Synthetic Stream',currency:'USD',amount:12.99,cycle:'monthly',state:'Review'}),id:'one',revision:'r'}];
  const offline={request:async(t,p,o={})=>{if(o.method){writes++;if(fail)throw Error('Could not save');records=[{...normalizeSubscription(o.value),id:'one',revision:'next'}];}return {records};}};
  mountSubscriptions(root,{vault,credentials,offline,remote:async()=>({connections:[]})});
  await settle(()=>root.textContent.includes('Save an AI connection in Settings')&&!root.querySelector('#subscriptions-save').disabled);
  // Reading a statement never asks which saved connection should do it.
  assert.equal(root.querySelector('#subscriptions-connection'),null);
  assert.equal(root.querySelector('#subscriptions-total').textContent,'');assert.ok(root.querySelector('#subscriptions-amount').hasAttribute('data-money'),'the price is a money box, which takes cents and commas (UI-50)');
  // Confirming a possible subscription opens it with its status already Active.
  [...root.querySelectorAll('button')].find(b=>b.textContent==='Confirm').click();
  assert.equal(root.querySelector('#subscriptions-cycle').value,'monthly');assert.equal(root.querySelector('#subscriptions-state').value,'Active');
  root.querySelector('#subscriptions-name').value='Edited name';fail=true;
  root.querySelector('form').dispatchEvent(new window.Event('submit',{cancelable:true}));await settle(()=>root.textContent.includes('Could not save'));
  assert.equal(root.querySelector('#subscriptions-name').value,'Edited name');
  fail=false;root.querySelector('form').dispatchEvent(new window.Event('submit',{cancelable:true}));await settle(()=>writes===2&&!root.querySelector('#subscriptions-save').disabled);
  assert.equal(records[0].name,'Edited name');assert.equal(records[0].cycle,'monthly');assert.equal(records[0].state,'Active');assert.match(root.querySelector('#subscriptions-total').textContent,/155.88/);
});
test('locking during an in-flight read prevents late private data from repopulating',async()=>{
  const {root}=setup();let finish;const wait=new Promise(r=>{finish=r;});let open=true;
  const tool=mountSubscriptions(root,{vault:{...vault,unlocked:()=>open},credentials,offline:{request:async()=>wait}});
  await settle(()=>root.querySelector('#subscriptions-save').disabled);open=false;tool.clear();finish({records:[{...normalizeSubscription({name:'Private old data',currency:'USD'}),id:'one'}]});await new Promise(r=>setTimeout(r,10));
  assert.ok(!root.textContent.includes('Private old data'));
});

test('review actions preserve terms and show failed acknowledgment beside the records',async()=>{
  const {root}=setup();let fail=false;
  let records=[{...normalizeSubscription({name:'Canceled example',currency:'USD',state:'Canceled',canceledOn:'2026-01-01',charges:[{on:'2026-02-01',amount:20,description:'TEST'}]}),id:'one'}];
  mountSubscriptions(root,{vault,credentials,offline:{request:async(t,p,o={})=>{if(o.method){if(fail)throw Error('Review was not saved');records=[{...normalizeSubscription(o.value),id:'one'}];}return {records};}},remote:async()=>({connections:[]})});
  const button=()=>[...root.querySelectorAll('button')].find(b=>b.textContent==='Mark charges reviewed');
  await settle(()=>button()&&!button().disabled);fail=true;button().click();
  await settle(()=>root.querySelector('#subscriptions-status').textContent==='Review was not saved');
  assert.equal(records[0].reviewedCharges.length,0);fail=false;button().click();
  await settle(()=>!button());assert.equal(records[0].state,'Canceled');assert.equal(records[0].reviewedCharges.length,1);
});
test('attention offers Connection settings only when nothing could be reached',async()=>{
  const labels=root=>[...root.querySelectorAll('#attention-actions button')].map(b=>b.textContent);
  let {root}=setup();mountAttention(root,{vault,credentials,stores:{reminders:{request:async()=>({records:[]})}}});
  await settle(()=>root.textContent.includes('Nothing needs attention'));
  assert.deepEqual(labels(root),[],'a list read again on every visit offers no Refresh');
  ({root}=setup());mountAttention(root,{vault,credentials,stores:{reminders:{request:async()=>{throw Error('Unauthorized');}}}});
  await settle(()=>root.textContent.includes('Other sources are unavailable'));
  assert.deepEqual(labels(root),['Connection settings']);
  ({root}=setup());mountAttention(root,{vault,credentials:{get:async()=>''},stores:{reminders:{request:async()=>({records:[]})}}});
  await settle(()=>root.textContent.includes('Open Settings to connect this device.'));
  assert.deepEqual(labels(root),['Connection settings']);
});

test('attention routes expiring documents to Travel and membership conflicts to Info',async()=>{
  const {root}=setup();const opened=[];
  mountAttention(root,{vault,credentials,onOpen:(...args)=>opened.push(args),stores:{travel:{request:async()=>({records:[{id:'passport',name:'Test passport',category:'Passport',expires:'2020-01-01'},{id:'airline',name:'Test airline',category:'Airline',conflict:{}}]})}}});
  await settle(()=>root.querySelectorAll('#attention-records .record-row').length===2);
  for(const row of root.querySelectorAll('#attention-records .record-row'))row.querySelector('button').click();
  assert.deepEqual(opened.map(args=>args.slice(0,3)),[['travel','passport','documents'],['travel','airline','travel']]);
});

const CARD='11111111-1111-4111-8111-111111111111';
const rewards=[{id:CARD,kind:'card',name:'Synthetic Reserve Card',source:'Synthetic Bank',value:'',state:'available',secretHint:'1111',url:'https://issuer.example/card'},
  {id:'club',kind:'benefit',name:'Synthetic Sky Club Visits',source:'Synthetic Bank',value:'15 visits a year',state:'available',card:CARD,due:'2027-01-31',notes:'Same-day flight needed'}];
const perks=[{id:CARD,subject:'Synthetic Reserve Card',kind:'card',checkedAt:'2026-12-30T00:00:00Z',attemptedAt:'2026-12-30T00:00:00Z',
  perks:[{name:'Synthetic Sky Club access',sentence:'You can get into Synthetic Sky Clubs if you’re flying Synthetic Airlines that day',kind:'lounge',url:'https://issuer.example/club'}]}];
test('a benefit row names its card, and its arrow opens to what it is and how to use it',()=>{
  const data={rewards,perks},[item]=attentionItems(data,{today:'2027-01-01'});
  assert.equal(item.title,'Use Synthetic Sky Club Visits within 30 days');
  assert.equal([item.reason,item.when].filter(Boolean).join(' · '),'Synthetic Reserve Card •••• 1111 · ends Jan 31','the date is said once');
  const detail=attentionDetail(item,data,{today:'2027-01-01',now:new Date('2027-01-01T12:00:00')});
  assert.match(detail.lead,/if you’re flying Synthetic Airlines that day/);
  assert.equal(detail.url,'https://issuer.example/club');
  assert.deepEqual(detail.facts,[['Includes','15 visits a year'],['Notes','Same-day flight needed']]);
  // With nothing looked up, the wallet's own words still answer.
  const alone=attentionDetail(item,{rewards},{today:'2027-01-01',now:new Date('2027-01-01T12:00:00')});
  assert.match(alone.lead,/Synthetic Sky Club Visits/);assert.equal(alone.url,'https://issuer.example/card');
});
test('a stale portfolio says what to do and which figures are old, not only whose it is',()=>{
  const finance=[{id:'p1',row:'portfolio',number:1,name:'Synthetic Person',kind:1,currency:'USD'},{id:'1-3-20260921',row:'mark',portfolio:1,class:3,asOf:'2026-09-21',amount:5}];
  const [item]=attentionItems({finance},{today:'2027-01-01'});
  assert.equal(item.title,'Update net worth for Synthetic Person');
  assert.equal(item.reason,'Newest figure is from Sep 21, 2026, 102 days ago');
  assert.deepEqual(attentionDetail(item,{finance},{today:'2027-01-01'}).facts.map(fact=>fact[1]),['Sep 21, 2026']);
});
test('an answer given in Rewards holds here, and missing context hides nothing',async()=>{
  const {root}=setup();
  const due=new Date(Date.now()+10*86400000).toISOString().slice(0,10),soon=rewards.map(entry=>entry.due?{...entry,due}:entry);
  const opened=[],stores={rewards:{request:async()=>({records:soon})}};
  const tool=mountAttention(root,{vault,credentials,stores,onOpen:(...args)=>opened.push(args),context:{wallet:{request:async()=>{throw Error('offline');}},perks:{request:async()=>({records:perks})}}});
  await settle(()=>root.querySelectorAll('#attention-records .record-row').length>0);
  assert.equal(root.querySelector('#attention-coverage').textContent,'');
  const toggle=root.querySelector('.record-row-toggle');
  assert.equal(toggle.getAttribute('aria-expanded'),'false');toggle.click();assert.equal(toggle.getAttribute('aria-expanded'),'true');
  root.querySelector('.record-row-content button').click();
  assert.deepEqual(opened,[['rewards','club','rewards',{query:'Synthetic Sky Club Visits',scope:'cards'}]]);
  await settle(()=>!root.textContent.includes('Checking saved records'));await tool.refresh();
  assert.notEqual(root.querySelector('.record-row-toggle'),toggle);
  assert.equal(root.querySelector('.record-row-toggle').getAttribute('aria-expanded'),'true','a row stays open when the list is read again');
  const [item]=rewardOpportunities({entries:soon},{now:new Date()}).urgent;
  assert.equal(attentionItems({rewards:soon,wallet:[resolutionFor(item,'not_useful')]}).length,0);
});

const unset=[{...rewards[0],source:'American Express'},{id:'gold',kind:'membership',name:'Example Honors Gold Status',source:'American Express',value:'Gold status',state:'activation',card:CARD}];
test('a benefit to set up goes to where it is set up, and says how that went',async()=>{
  let {root}=setup();const asked=[];let finish;
  const stores=records=>({rewards:{request:async()=>({records})}});
  const tool=mountAttention(root,{vault,credentials,stores:stores(unset),setUp:(target,{onProgress})=>{asked.push(target);onProgress('Opening Example…');return new Promise(done=>{finish=done;});}});
  await settle(()=>root.querySelector('.record-row-press'));await settle(()=>!root.textContent.includes('Checking'));
  const row=root.querySelector('.record-row-press');
  assert.equal(row.hasAttribute('aria-expanded'),false);row.click();
  assert.deepEqual([asked[0].issuer,asked[0].digits,asked[0].name],['amex','1111','Example Honors Gold Status']);
  assert.match(root.querySelector('#attention-status').textContent,/Opening Example/);
  finish({message:'Amex did not list it.'});await settle(()=>/did not list/.test(root.querySelector('#attention-status').textContent));
  await tool.refresh();assert.match(root.querySelector('#attention-status').textContent,/did not list/,'coming back to the list does not wipe it');
  // A phone cannot work a tab, so there it is a link to the issuer's page.
  ({root}=setup());mountAttention(root,{vault,credentials,stores:stores(unset)});
  await settle(()=>root.querySelector('.record-row-toggle'));
  assert.equal(root.querySelector('a.record-row-press').getAttribute('href'),'https://global.americanexpress.com/card-benefits/view-all');
  // Any other issuer's benefit opens its own page, with or without a host that can.
  const other=[rewards[0],{...unset[1],source:'Synthetic Bank',url:'https://issuer.example/enroll'}];
  ({root}=setup());mountAttention(root,{vault,credentials,stores:stores(other),setUp:async()=>{throw Error('not used');}});
  await settle(()=>root.querySelector('.record-row-toggle'));
  assert.equal(root.querySelector('a.record-row-press').getAttribute('href'),'https://issuer.example/enroll');
});

test('every row goes to where it is dealt with',()=>{
  const today='2027-01-01',place=(tool,record,more={},options={tabs:true})=>{
    const data={[tool]:[record,...(more.beside||[])]},item=attentionItems(data,{today}).find(row=>row.recordId===record.id);
    assert.ok(item,`${tool} row`);return attentionPlace(item,data,{today,...options});
  };
  // A credit to use opens the same way a benefit to set up does, on its card.
  const visits={...rewards[1],source:'American Express'},card={...rewards[0],source:'American Express'};
  assert.deepEqual([place('rewards',visits,{beside:[card]}).benefit.issuer,place('rewards',visits,{beside:[card]}).benefit.digits],['amex','1111']);
  assert.match(place('rewards',visits,{beside:[card]},{tabs:false}).url,/americanexpress\.com\/card-benefits/);
  assert.equal(place('rewards',{...rewards[1],url:'https://issuer.example/club'},{beside:[rewards[0]]}).url,'https://issuer.example/club');
  // Net worth goes to the firm holding most of it, where this host can read it.
  const person={id:'p1',row:'portfolio',number:1,name:'Synthetic Person',kind:1,currency:'USD'};
  const mark=(firm,amount)=>({id:`1-3-${firm}`,row:'mark',portfolio:1,class:3,asOf:'2026-09-21',amount,firm});
  const firms=[mark(1,5),mark(2,900)];
  const site=place('finance',person,{beside:firms}).url;
  assert.match(site,/^https:\/\//);assert.notEqual(site,place('finance',person,{beside:[mark(1,900),mark(2,5)]}).url);
  assert.equal(place('finance',person,{beside:firms},{tabs:false}).url,'');
  assert.equal(place('finance',person,{beside:[{...mark(0,5),firm:undefined}]}).url,'','no firm known: Net worth itself');
  // A renewal goes to who charges for it; a question about a charge is the record's.
  const plan={...normalizeSubscription({name:'Synthetic Stream',currency:'USD',cycle:'monthly',state:'Active',renewal:'2027-01-05',url:'https://stream.example/account'}),id:'s'};
  assert.equal(place('subscriptions',plan).url,'https://stream.example/account');
  assert.ok(!place('subscriptions',{...plan,state:'Review'}).url);assert.ok(!place('subscriptions',{...plan,conflict:{}}).url);
  assert.deepEqual(place('reminders',{id:'r',kind:'Birthday',title:'Birthday',date:'2000-01-03',every:12,notice:14}),{});
});
test('a row whose place is its record opens there, with nothing else to press',async()=>{
  const {root}=setup();const opened=[];
  const soon=new Date(Date.now()+3*86400000).toISOString().slice(0,10);
  mountAttention(root,{vault,credentials,setUp:async()=>{throw Error('not used');},onOpen:(...args)=>opened.push(args),stores:{reminders:{request:async()=>({records:[{id:'r',kind:'Birthday',title:'Synthetic birthday',date:`2000${soon.slice(4)}`,every:12,notice:14}]})}}});
  await settle(()=>root.querySelector('#attention-records button'));
  assert.equal(root.querySelectorAll('#attention-records button').length,1);root.querySelector('#attention-records button').click();
  assert.deepEqual(opened[0].slice(0,2),['reminders','r']);
});
test('opening on a record waits for it, clears a search hiding it and survives the list being read again',async()=>{
  const {root,document}=setup();
  root.innerHTML='<input type="search" value="old"><details><div id="list"></div></details>';
  const draw=()=>{root.querySelector('#list').innerHTML='<p data-record="a"></p><p data-record="b"></p>';};
  const focused=[];document.defaultView.HTMLElement.prototype.focus=function(){focused.push(this.dataset.record);};
  globalThis.Event=document.defaultView.Event;let ticks=0;
  const found=await revealRecord(root,'b',{wait:3000,hold:500,sleep:async()=>{ticks++;if(ticks===3||ticks===5)draw();}});
  assert.equal(found,true);assert.deepEqual(focused,['b','b']);assert.equal(root.querySelector('input').value,'');assert.equal(root.querySelector('details').open,true);
  assert.equal(await revealRecord(root,'gone',{wait:300,sleep:async()=>{}}),false);
});
