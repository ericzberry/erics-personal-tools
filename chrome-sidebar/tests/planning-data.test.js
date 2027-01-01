import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizePlanning,exemptionsFor,exemptionPositions,driveFileId,namedLike,trustViews,heldInTrust,parsePlanningReading,mergeTrust,planningDrafts,EXEMPTIONS} from '../src/planning-data.js';
import {markRef} from '../src/finance-data.js';

const portfolio=(number,name,kind=5)=>({id:`p${number}`,row:'portfolio',revision:'r',number,name,kind,currency:'USD'});
const mark=(portfolio,cls,asOf,amount)=>{const value={row:'mark',portfolio,class:cls,asOf,amount,firm:0};return {...value,id:markRef(value),revision:'r'};};
const trust=(name,extra={})=>normalizePlanning({row:'trust',name,...extra});
const term=(text,date='2021-04-12')=>({text,at:'§ 1',date});

test('the exemption in force is the year’s own, and the newest stands until the next is published',()=>{
  assert.equal(exemptionsFor('2026-12-31').lifetime,15000000);
  assert.deepEqual(exemptionsFor('2027-01-01'),{year:2027,lifetime:15480000,annual:20000,newYork:7590000});
  assert.equal(exemptionsFor('2030-01-01').year,EXEMPTIONS[0].year);
});
test('a taxpayer number in a document is not kept',()=>{
  const saved=trust('Synthetic Trust',{terms:{grantor:term('Alex, 123-45-6789, and the trust, 12-3456789.')}});
  assert.doesNotMatch(JSON.stringify(saved),/6789/);
});
test('a Drive link gives up its id, and a folder or another site is refused',()=>{
  const id='1AbCdEfGhIjKlMnOp';
  for(const link of [`https://drive.google.com/file/d/${id}/view?usp=sharing`,`https://docs.google.com/document/d/${id}/edit`,`https://drive.google.com/open?id=${id}`])assert.equal(driveFileId(link),id);
  assert.equal(driveFileId('https://example.com/d/1AbCdEfGhIjKlMnOp'),'');
  assert.equal(driveFileId('I gave $19,000'),'');
  assert.throws(()=>driveFileId(`https://drive.google.com/drive/folders/${id}`),/folder/);
  assert.throws(()=>trust('Synthetic Trust',{docs:[{id:'../etc',name:'x'}]}),/Drive link/);
});
test('a trust finds its portfolio however the bank shortened it, and never guesses between two',()=>{
  const entries=[portfolio(1,'Sample AB 21 Irrevocable Trust'),portfolio(2,'Sample CD Irrevocable Trust')];
  assert.deepEqual(namedLike('Sample AB 2021 Irrevocable Family Trust',entries).map(entry=>entry.number),[1]);
  assert.deepEqual(namedLike('Sample AB 2024 Irrevocable Trust',entries),[]);
  assert.deepEqual(namedLike('The Sample Trust',entries),[]);
  assert.deepEqual(namedLike('Sample AB CD Trust',[portfolio(1,'Sample AB Trust'),portfolio(2,'Sample CD Trust')]),[]);
});
test('a trust shows everything it holds from the ledger, once, and a trust with no document is still listed',()=>{
  const ledger=[portfolio(1,'Sample AB 21 Trust'),portfolio(2,'Sample CD Trust'),portfolio(3,'Own money',1),
    mark(1,10,'2026-12-01',100),mark(1,9,'2026-12-20',50),mark(2,10,'2026-12-01',7),mark(3,10,'2026-12-01',1000)];
  const options={today:'2027-01-01'},records=[{id:'t',...trust('Sample AB 2021 Trust')},{id:'u',...trust('Sample Living Trust',{portfolios:[1]})}];
  const views=trustViews(records,ledger,options);
  assert.deepEqual(views.map(view=>[view.trust.name,view.totals[0]?.total]),[['Sample AB 2021 Trust',150],['Sample Living Trust',150],['Sample CD Trust',7]]);
  assert.deepEqual(views[0].totals[0].classes.map(entry=>[entry.id,entry.total]).sort(),[['10',100],['9',50]].map(([id,total])=>[views[0].totals[0].classes.find(entry=>String(entry.id)===id).id,total]).sort());
  assert.equal(heldInTrust(views,ledger,options)[0].total,157,'a portfolio two trusts name is counted once');
  assert.deepEqual(trustViews([{id:'t',...trust('Unheld Example Trust')}],[],options)[0].totals,[],'no figure is not a total of zero');
});
test('what is left counts from the newest return and adds only later gifts',()=>{
  const records=[{row:'return',donor:'Alex Q. Sample',year:2022,used:4e6,gst:1e6,docs:[]},{row:'return',donor:'Alex Sample',year:2024,used:9e6,gst:null,docs:[]},
    {row:'gift',donor:'Alex Sample Jr.',to:'A trust',date:'2024-05-01',amount:3e6,used:3e6,gst:null},
    {row:'gift',donor:'Alex Sample',to:'A trust',date:'2025-05-01',amount:1e6,used:981000,gst:1e6}];
  const [position,...rest]=exemptionPositions(records,{today:'2027-01-01'});
  assert.equal(rest.length,0);
  assert.deepEqual(position.lifetime,{used:9981000,unstated:0,remaining:5499000});
  assert.equal(position.gst.unstated,1,'a return that leaves GST blank has not said it is zero');
  assert.deepEqual(exemptionPositions([],{today:'2027-01-01'}),[],'nothing recorded is not a full exemption');
});
test('whoever made an irrevocable trust is listed with nothing recorded, never as unused',()=>{
  const by=(text,revocable=1)=>({id:text,...trust('Sample Example Trust',{revocable,terms:{grantor:term(text)}})});
  const names=records=>exemptionPositions(records,{today:'2027-01-01'}).map(position=>[position.donor,position.recorded]);
  assert.deepEqual(names([by('Alex Sample creates the trust.'),by('Alex Q. Sample'),by('Blair Example Sample and Casey Sample')]),
    [['Alex Sample',false],['Blair Example Sample',false],['Casey Sample',false]]);
  assert.deepEqual(names([by('Alex Sample',2),by('The person named in Schedule A')]),[],'a revocable trust uses no exemption, and no name is guessed');
  assert.deepEqual(names([by('Alex Sample'),{row:'gift',donor:'Alex Sample',to:'A trust',date:'2025-05-01',amount:1,used:1,gst:null}]),[['Alex Sample',true]]);
});
test('a reading keeps what it was asked for, and arithmetic is done here',()=>{
  const read=parsePlanningReading({document:'return',trust:null,gifts:[{donor:'A',to:'B',date:'bad',amount:1}],
    returns:[{donor:'Alex Sample',year:2024,prior:4000000,current:'1,250,000',gstPrior:null,gstCurrent:null},{donor:'Blair',year:2024,prior:null,current:null}]});
  assert.equal(read.kind,6);assert.deepEqual(read.gifts,[]);
  assert.deepEqual(read.returns.map(entry=>[entry.used,entry.gst]),[[5250000,null]]);
  assert.throws(()=>parsePlanningReading(null));
});
test('a later document governs the terms it states, whichever was handed over first',()=>{
  const agreement=trust('Sample AB 2021 Trust',{date:'2021-04-12',revocable:1,docs:[{id:'agreement-file-id',name:'Agreement',kind:1,date:'2021-04-12'}],terms:{trustees:term('Blair'),law:term('Delaware')}});
  const amendment=trust('Sample AB 2021 Trust',{date:'2023-02-01',docs:[{id:'amendment-file-id',name:'Amendment',kind:2,date:'2023-02-01'}],terms:{trustees:term('Casey','2023-02-01')}});
  for(const merged of [mergeTrust(agreement,amendment),mergeTrust(amendment,agreement)]){
    assert.equal(merged.terms.trustees.text,'Casey');assert.equal(merged.terms.law.text,'Delaware');
    assert.equal(merged.date,'2021-04-12');assert.equal(merged.revocable,1);assert.equal(merged.docs.length,2);
  }
  assert.equal(mergeTrust(agreement,agreement).docs.length,1,'the same document twice is one document');
});
test('a document about a saved trust changes that record rather than adding another',()=>{
  const saved={id:'t',revision:'r1',...trust('Sample AB 2021 Trust',{portfolios:[4]})};
  const reading=parsePlanningReading({document:'amendment',trust:{name:'The Sample AB 2021 Irrevocable Trust',date:'2023-02-01',terms:[{id:'law',text:'Nevada',at:'§ 2'}]},
    gifts:[],returns:[]});
  const [draft]=planningDrafts(reading,[saved],{doc:{id:'amendment-file-id',name:'Amendment.pdf'}});
  assert.equal(draft.value.id,'t');assert.equal(draft.value.revision,'r1');assert.deepEqual(draft.value.portfolios,[4]);
  assert.deepEqual(draft.value.docs,[{id:'amendment-file-id',name:'Amendment.pdf',kind:2,date:'2023-02-01'}]);
});
