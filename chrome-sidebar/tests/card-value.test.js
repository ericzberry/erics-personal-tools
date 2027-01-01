import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {creditUse,sameUse,useKey,useNow,cardValue} from '../src/card-value.js';
import {validateWalletRecord} from '../src/wallet-data.js';
import {perkDue,publishedFee} from '../src/perk-data.js';
import {resolutionFor} from '../src/reward-opportunities.js';
import {mountRewards} from '../src/rewards-tool.js';

// Synthetic throughout: no card, credit or figure here is anyone's.
const id=n=>`${String(n).repeat(8)}-1111-4111-8111-111111111111`;
const NOW=new Date(2027,1,10),JAN=new Date(2027,0,20);
const card=(n,name,hint,extra={})=>({id:id(n),kind:'card',name,source:'Synthetic Bank',value:'',state:'available',secretHint:hint,updatedAt:'2026-09-01T12:00:00.000Z',...extra});
const credit=(n,name,holder,extra={})=>({id:id(n),kind:'benefit',name,source:'Synthetic Platinum',card:id(holder),value:'$25 a month',cadence:'monthly',remaining:'',state:'available',updatedAt:'2027-02-05T12:00:00.000Z',...extra});
const row=(remaining,extra={})=>({remaining,period:25,cadence:'monthly',notes:'',...extra});

test('each reading leaves what was used in its own period, and a second reading replaces it',()=>{
  const entry=credit(3,'Streaming credit',1);
  const jan=validateWalletRecord(creditUse({entryId:entry.id,card:id(1),entry,row:row(10),now:JAN}));
  assert.deepEqual(jan,{kind:'use',key:`${entry.id}:2027`,card:id(1),seen:15,uses:{'01':15}});
  const feb=creditUse({entryId:entry.id,card:id(1),entry,row:row(20),record:jan,now:NOW});
  assert.deepEqual(feb.uses,{'01':15,'02':5});
  const again=creditUse({entryId:entry.id,card:id(1),entry,row:row(0),record:feb,now:NOW});
  assert.deepEqual(again.uses,{'01':15,'02':25});
  assert.ok(sameUse(again,creditUse({entryId:entry.id,card:id(1),entry,row:row(0),record:again,now:NOW})),'nothing new is nothing to write');
});
test('a reading that cannot say what was used leaves no record',()=>{
  const entry=credit(3,'Streaming credit',1,{value:'$300 a year, $25 a month'});
  assert.equal(creditUse({entryId:entry.id,entry,row:row(10,{period:null}),now:NOW}),null,'two figures in the terms');
  assert.equal(creditUse({entryId:entry.id,entry,row:row(40),now:NOW}),null,'more left than there is');
  assert.equal(creditUse({entryId:entry.id,entry:null,row:row(10,{cadence:''}),now:NOW}),null,'no period');
});
test('a yearly credit still spent from last year is not this year’s saving',()=>{
  const entry=credit(3,'Travel credit',1,{value:'$300 a year',cadence:'annual',remaining:'$100',updatedAt:'2026-11-01T12:00:00.000Z'});
  const yearly=(remaining,record,extra={})=>creditUse({entryId:entry.id,entry:{...entry,...extra},row:{remaining,period:300,cadence:'annual',notes:''},record,now:JAN});
  const first=yearly(100);assert.deepEqual([first.uses,first.seen],[{'01':0},200]);
  const more=yearly(50,first);assert.equal(more.uses['01'],50);
  const over=yearly(280,more,{notes:'Resets each account anniversary.'});assert.equal(over.uses['01'],70,'a new card year adds to the same calendar year');
  assert.equal(yearly(250).uses['01'],50,'it reset in January');
  assert.equal(yearly(0,null,{remaining:''}).uses['01'],300);
  assert.equal(yearly(0,null,{remaining:'',notes:'Card anniversary year'}).uses['01'],0,'when it was used is not known');
});
test('fees and uses are checked before they are kept',()=>{
  assert.equal(validateWalletRecord({kind:'fee',key:id(1),amount:'0'}).amount,0);
  for(const amount of ['',null,-1,'x'])assert.throws(()=>validateWalletRecord({kind:'fee',key:id(1),amount}));
  for(const bad of [{key:id(1),uses:{}},{key:`${id(1)}:2027`,uses:{13:1}},{key:`${id(1)}:2027`,uses:{'01':-1}},{key:`${id(1)}:2027`}])
    assert.throws(()=>validateWalletRecord({kind:'use',seen:0,...bad}));
  assert.deepEqual([publishedFee('695'),publishedFee(0),publishedFee(null),publishedFee(''),publishedFee(-5)],[695,0,null,null,null]);
  const subject={name:'Synthetic Platinum',kind:'card'},doc={subject:'Synthetic Platinum',attemptedAt:'2027-02-05T00:00:00Z',checkedAt:'2027-02-08T00:00:00Z'};
  assert.equal(perkDue(subject,doc,+NOW),true,'never asked for a fee');
  assert.equal(perkDue(subject,{...doc,fee:null},+NOW),false,'asked, and the page did not say');
  assert.equal(perkDue({...subject,kind:'membership'},doc,+NOW),false);
});
test('what to use now follows the period: a credit used last month is back',()=>{
  const entries=[card(1,'Synthetic Platinum','1111'),card(2,'Synthetic Closed','2222',{state:'cancelled'}),
    credit(3,'Streaming credit',1,{remaining:'$0',state:'used',updatedAt:'2027-01-20T12:00:00.000Z'}),
    credit(4,'Dining credit',1,{value:'$100 a quarter',cadence:'quarterly',remaining:'$62.50'}),
    credit(5,'Ride credit',1,{remaining:'$0',state:'used'}),
    credit(6,'Closed credit',2)];
  const rows=useNow({entries,now:NOW});
  assert.deepEqual(rows.map(item=>[item.name,item.figure,item.hint]),[['Streaming credit','$25 allowance','1111'],['Dining credit','$62.50 left','1111']]);
  const records=[resolutionFor(rows[0],'not_useful',{now:NOW})];
  assert.deepEqual(useNow({entries,records,now:NOW}).map(item=>item.name),['Dining credit']);
});
test('each card’s fee stands against its own credits, and what is unknown stays unknown',()=>{
  const entries=[card(1,'Synthetic Platinum','1111'),card(2,'Synthetic Platinum','2222'),card(7,'Synthetic Free','3333'),card(8,'Synthetic Closed','4444',{state:'cancelled'}),
    credit(3,'Streaming credit',1),credit(4,'Streaming credit',2),credit(5,'Closed credit',8)];
  const use=(n,holder,uses,year=2027)=>({kind:'use',key:`${id(n)}:${year}`,card:id(holder),seen:0,uses});
  const documents=[{id:id(1),subject:'Synthetic Platinum',kind:'card',fee:95,perks:[]}];
  const records=[use(3,1,{'01':25,'02':10}),use(3,1,{12:25},2026),use(5,8,{'01':500})];
  const value=cardValue({entries,documents,records,now:NOW});
  assert.deepEqual([value.saved,value.read,value.tracked],[35,1,2]);
  const by=hint=>value.cards.find(item=>item.hint===hint);
  assert.deepEqual([by('1111').fee,by('1111').used,by('1111').left,by('1111').allowance],[95,35,60,300]);
  assert.deepEqual([by('2222').fee,by('2222').used,by('2222').left],[95,null,null]);
  assert.equal(by('3333').fee,null);assert.equal(by('4444'),undefined);
  const set=cardValue({entries,documents,records:[...records,{kind:'fee',key:id(2),amount:0}],now:NOW});
  assert.deepEqual(set.cards.filter(item=>item.product==='Synthetic Platinum').map(item=>item.fee),[95,0]);
  assert.equal(cardValue({entries,now:NOW}).saved,null);
});
test('Rewards opens on Now, and a fee typed there is kept for that card',async()=>{
  const {document,window}=parseHTML('<html><body><main></main></body></html>');globalThis.document=document;globalThis.window=window;
  const native=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value');
  Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get:native.get,set(value){for(const option of this.options)option.selected=option.value===value;}});
  const entries=[card(1,'Synthetic Platinum','1111'),credit(3,'Streaming credit',1,{updatedAt:new Date().toISOString()})];
  let kept=[{id:id(9),revision:'a',kind:'use',key:useKey(id(3)),card:id(1),seen:5,uses:{'01':5}}];
  const tool=mountRewards(document.querySelector('main'),{credentials:{get:async()=>'token'},offline:{request:async()=>({records:entries})},
    wallet:{request:async(token,path,options)=>{if(options?.method)kept=[...kept,{...options.value,id:path.split('/').at(-1),revision:'b'}];return {records:kept};}},
    perks:{request:async()=>({records:[{id:id(1),subject:'Synthetic Platinum',kind:'card',fee:95,checkedAt:new Date().toISOString(),attemptedAt:new Date().toISOString(),perks:[]}]})}});
  try{
    await tool.refresh();const $=name=>document.getElementById(name);
    assert.equal($('rewards-tabs-now-tab').getAttribute('aria-selected'),'true');
    assert.match($('now-saved').textContent,/\$5Card credits used in/);
    assert.match($('now-use').textContent,/Streaming credit/);
    assert.match($('now-cards').textContent,/\$5 back.*\$95 annual fee · \$90 to go · \$300 a year in credits/);
    [...document.querySelectorAll('#now-cards button')].find(node=>/Set the annual fee/.test(node.getAttribute('aria-label'))).click();
    $(`card-fee-${id(1)}`).value='120';
    [...document.querySelectorAll('#now-cards button')].find(node=>node.textContent==='Save fee').click();
    for(let i=0;i<50&&!kept.some(record=>record.kind==='fee');i++)await new Promise(done=>setTimeout(done,2));
    assert.equal(kept.find(record=>record.kind==='fee').amount,120);
    assert.match($('now-cards').textContent,/\$120 annual fee · \$115 to go/);
    tool.scope('memberships');assert.equal($('rewards-tabs-now-tab').hidden,true);
  }finally{tool.stop();Object.defineProperty(window.HTMLSelectElement.prototype,'value',native);}
});
