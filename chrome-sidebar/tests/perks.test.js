import test from 'node:test';
import assert from 'node:assert/strict';
import {perkSentence,perkKind,perkSubjects,perkDue,perkList,perkGroups,mergePerks,validatePerks} from '../src/perk-data.js';
const id=n=>`00000000-0000-4000-8000-00000000000${n}`;
const card={id:id(1),kind:'card',name:'Synthetic Platinum (-61007)',source:'Synthetic Bank',value:'5x flights',state:'available',secretHint:'1007'};
const second={...card,id:id(2),name:'Synthetic Platinum (-72005)',secretHint:'2005'};
const credit=(n,name,value,extra={})=>({id:id(n),kind:'benefit',name,value,source:card.name,card:card.id,state:'available',cadence:'',...extra});
const now=new Date('2026-12-28T12:00:00');

test('a saved benefit reads as a sentence about the owner, built from its own fields',()=>{
  const say=(...args)=>perkSentence(credit(3,...args));
  assert.equal(say('Dunkin credit','$7 per month',{cadence:'monthly'}),'You get $7 a month at Dunkin');
  assert.equal(say('Hotel credit','$600',{cadence:'annual'}),'You get $600 a year in hotel credit');
  assert.equal(say('Uber Cash','$15 per month',{cadence:'monthly'}),'You get $15 a month at Uber');
  assert.equal(say('Global Entry credit','$120 every four years'),'You get $120 every four years for Global Entry');
  assert.equal(perkSentence({kind:'membership',name:'Priority Pass Select',value:'Two guests free'}),'You can get into Priority Pass Select: Two guests free');
  assert.equal(perkSentence({kind:'membership',name:'Cell phone protection',value:'Up to $800 a claim'}),'You’re covered by cell phone protection: Up to $800 a claim');
  assert.equal(perkSentence({kind:'membership',name:'Hilton Honors Gold status',value:'Gold status'}),'You have Hilton Honors Gold status');
  assert.deepEqual([perkKind({kind:'membership',name:'Centurion Lounge access',value:''}),perkKind(credit(3,'Hertz discount','20% off')),perkKind(credit(3,'Trip delay insurance','$500 per trip'))],['lounge','discount','protection']);
});
test('each product is looked up once, by its public name and never with an account digit',()=>{
  const subjects=perkSubjects([card,second,{id:id(4),kind:'membership',name:'Museum membership',source:'Synthetic Museum',value:'Free entry',state:'available',card:''},
    {...card,id:id(5),name:'Old Card (-9999)',secretHint:'9999',state:'cancelled'},credit(6,'Uber Cash','$15')]);
  assert.deepEqual(subjects.map(s=>s.name),['Synthetic Platinum','Synthetic Museum Museum membership']);
  assert.doesNotMatch(JSON.stringify(subjects),/61007|72005|1007|2005/);
});
test('a product is due weekly, a failed lookup the next day, and a renamed card at once',()=>{
  const subject={id:id(1),name:'Synthetic Platinum'},at=days=>new Date(now-days*86400000).toISOString();
  assert.equal(perkDue(subject,null,+now),true);
  assert.equal(perkDue(subject,{subject:'Synthetic Platinum',checkedAt:at(3),attemptedAt:at(3)},+now),false);
  assert.equal(perkDue(subject,{subject:'Synthetic Platinum',checkedAt:at(8),attemptedAt:at(8)},+now),true);
  assert.equal(perkDue(subject,{subject:'Synthetic Platinum',checkedAt:'',attemptedAt:at(.5)},+now),false);
  assert.equal(perkDue(subject,{subject:'Synthetic Platinum',checkedAt:'',attemptedAt:at(2)},+now),true);
  assert.equal(perkDue(subject,{subject:'Synthetic Gold',checkedAt:at(1),attemptedAt:at(1)},+now),true);
});
test('a perk keeps the day it was first seen, and only a later arrival is new',()=>{
  const old=validatePerks([{name:'Dunkin credit',sentence:'You get $7 a month at Dunkin’',kind:'money'}],'2026-10-01T00:00:00.000Z');
  const next=validatePerks([{name:'Dunkin',sentence:'You get $7 a month at Dunkin’',kind:'money'},{name:'TWA Hotel',sentence:'You get 20% off at the TWA Hotel',kind:'discount'},{name:'Blank'}],'2026-12-20T00:00:00.000Z');
  const {perks,added}=mergePerks(old,next);
  assert.deepEqual(perks.map(p=>p.firstSeen.slice(0,10)),['2026-10-01','2026-12-20']);
  assert.deepEqual(added.map(p=>p.name),['TWA Hotel']);
  const doc={id:card.id,subject:'Synthetic Platinum',kind:'card',since:'2026-10-01T00:00:00.000Z',checkedAt:'2026-12-20T00:00:00.000Z',perks};
  assert.deepEqual(perkList({entries:[card],documents:[doc],now}).filter(r=>r.isNew).map(r=>r.name),['TWA Hotel']);
});
test('a looked-up perk and the wallet entry for it are one line, and each account keeps its own credit',()=>{
  const perks=validatePerks([{name:'Uber Cash',sentence:'You get $15 a month at Uber if you add the card to your account',kind:'money',amount:15,cadence:'monthly',enroll:true,merchant:'Uber'},
    {name:'Ended offer',sentence:'You get 10% off at Synthetic Shop',kind:'discount',ends:'2026-12-01'}],'2026-12-20T00:00:00.000Z');
  const doc={id:card.id,subject:'Synthetic Platinum',kind:'card',since:'2026-12-20T00:00:00.000Z',checkedAt:'2026-12-20T00:00:00.000Z',perks};
  const entries=[card,second,credit(3,'Uber Cash credit','$15 per month',{cadence:'monthly',remaining:'$4'}),credit(4,'Uber Cash','$15 per month',{card:second.id,cadence:'monthly',state:'used'}),credit(5,'Own note','$20')];
  const rows=perkList({entries,documents:[doc],now});
  assert.deepEqual(rows.map(r=>[r.source,r.left,r.used]),[[card.name,'',false],[card.name,'$4',false],[second.name,'',true]]);
  assert.equal(rows[1].days,3,'a monthly credit ends with its month');
  assert.equal(rows.some(r=>r.name==='Ended offer'),false);
  assert.equal(rows[1].enroll,false,'the wallet knows it is already enrolled');
  assert.deepEqual(perkGroups(rows,'uber').map(g=>[g.key,g.rows.length]),[['money',2]]);
});
