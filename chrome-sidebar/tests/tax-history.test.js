import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {mountTaxes} from '../src/taxes.js';
import {normalizeTaxFigures,taxRecordId,filedDocuments,unreadDocuments,withoutIdentity,taxPassages,printed,parseFigureReading,recordFrom,
  countedFigures,taxTable,taxYearSeries,findFigures,totalOf,lineFor,MAX_FIGURE_TEXT} from '../src/tax-history-data.js';

const code=id=>lineFor(id).code;
let at=0;
const record=(year,type,source,figures,extra={})=>{
  const file=`synthetic-file-${++at}`;
  return {id:file,...normalizeTaxFigures({file,name:`${type} - ${source}.pdf`,year,taxpayer:'berry',type,source,
    figures:Object.entries(figures).map(([id,dollars])=>[code(id),Math.round(dollars*100)]),...extra})};
};
const total=(records,kind='income')=>totalOf(countedFigures(records).filter(figure=>figure.line.kind===kind));

test('a record keeps only the lines its document can state, in whole cents',()=>{
  const kept=record('2024','w2','Employer',{wages:100,federal_withheld:20});
  assert.deepEqual(kept.figures,[[1,10000],[40,2000]]);
  assert.deepEqual(normalizeTaxFigures({...kept,figures:[[code('mortgage_interest'),100],[1,0]]}).figures,[]);
  assert.throws(()=>normalizeTaxFigures({...kept,figures:[[1,1.5]]}),/not an amount/);
  assert.throws(()=>normalizeTaxFigures({...kept,year:'24'}),/four-digit/);
  assert.deepEqual(normalizeTaxFigures(normalizeTaxFigures(kept)),normalizeTaxFigures(kept));
});
test('a document is one record wherever it is read',async()=>{
  const id=await taxRecordId('synthetic-file-1');
  assert.match(id,/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
  assert.equal(id,await taxRecordId('synthetic-file-1'));
  assert.notEqual(id,await taxRecordId('synthetic-file-2'));
});
test('what is unread is what has no record, or was replaced since',()=>{
  const documents=filedDocuments([{year:'2026',files:[{id:'aaaaaaaaaa1',name:'1099 - Schwab.pdf',print:'one'}],groups:[
    {name:'Berry EA 2024 Family Trust',files:[],groups:[{name:'Filings',files:[{id:'aaaaaaaaaa2',name:'K-1 - Fund.pdf',print:'two'},
      {id:'aaaaaaaaaa3',name:'Form 5498 - Schwab.pdf'},{id:'aaaaaaaaaa4',name:'K-1 - Fund.docx'}]}]}]}]);
  assert.equal(documents[1].taxpayer,'ea-2024');
  assert.deepEqual(unreadDocuments(documents,[]).map(file=>file.id),['aaaaaaaaaa1','aaaaaaaaaa2']);
  assert.deepEqual(unreadDocuments(documents,[{file:'aaaaaaaaaa1',print:'one'},{file:'aaaaaaaaaa2',print:'older'}]).map(file=>file.id),['aaaaaaaaaa2']);
});
test('identity numbers never leave, and a long package is cut to the passages that state figures',()=>{
  assert.equal(withoutIdentity('SSN 123-45-6789, 123 45 6789, EIN 12-3456789, 1,284.00'),'SSN [SSN], [SSN], EIN [EIN], 1,284.00');
  const filler='General instructions about ordinary dividends and nothing stated.\n'.repeat(900);
  const {text,trimmed}=taxPassages(`Partner: Synthetic\n${filler}Schedule K-1\n6a Ordinary dividends 1,284.00\n${filler}`,'k1');
  assert.equal(trimmed,true);assert.ok(text.length<=MAX_FIGURE_TEXT);
  assert.match(text,/^Partner: Synthetic/);assert.match(text,/1,284\.00/);
});
test('an amount the document never printed is a reason to look',()=>{
  assert.ok(printed(128400,'dividends 1,284.00'));assert.ok(printed(-50000,'loss (500)'));assert.ok(printed(50000,'$500.'));
  assert.equal(printed(128400,'dividends 11,284.00'),false);
  const document={id:'synthetic-file-x',name:'K-1 - Fund.pdf',year:'2024',taxpayer:''};
  const reading=parseFigureReading({type:'k1',issuer:'Fund',year:'2024',taxpayer:'berry',figures:{interest:500,ordinary_dividends:77,wages:9,long_term_gain:'12'}});
  assert.deepEqual(reading.figures.map(([line])=>lineFor(line).id),['interest','ordinary_dividends']);
  assert.equal(recordFrom(reading,document,'interest 500').check,'Not printed as one amount: Dividends.');
  assert.equal(recordFrom(reading,document,'interest 500 dividends 77').check,'');
  assert.match(recordFrom({...reading,year:'2023'},document,'500 77').check,/says 2023/);
});
test('the same income filed twice is added once',()=>{
  const estimate=record('2024','k1','Vista',{interest:90},{status:'estimate'}),final=record('2024','k1','Vista',{interest:100});
  assert.equal(total([estimate]),9000,'an estimate counts until the final arrives');
  assert.equal(total([estimate,final]),10000);
  const first=record('2024','1099','Schwab',{interest:10},{account:'1111'}),fixed=record('2024','1099','Schwab',{interest:12},{account:'1111',status:'corrected'}),other=record('2024','1099','Schwab',{interest:5},{account:'2222'});
  assert.equal(total([first,fixed,other]),1700);
  assert.equal(total([final,record('2024','k1','vista',{interest:100})]),10000,'a second copy');
  const paid=quarter=>record('2024','payment-proof','Federal',{federal_estimate_paid:50},{quarter});
  assert.equal(total([paid('q1'),paid('q2')],'paid'),10000,'equal instalments are two payments');
  assert.equal(total([paid('q1'),paid('q1')],'paid'),5000);
  const returned=[record('2024','return','Federal',{federal_total_tax:40}),record('2024','return','Federal and New York',{federal_total_tax:40,ny_total_tax:8})];
  assert.deepEqual(countedFigures(returned).filter(figure=>!figure.why).map(figure=>figure.cents).sort(),[4000,800]);
});
test('totals leave out what is already inside another line, and never add a return',()=>{
  const records=[record('2024','1099','Schwab',{ordinary_dividends:100,qualified_dividends:60,tax_exempt_interest:7}),record('2023','k1','Vista',{long_term_gain:-30}),
    record('2024','return','Federal',{federal_agi:500,federal_total_tax:90})];
  const figures=countedFigures(records),table=taxTable(figures,{kind:'income',by:'year',then:'line'});
  assert.deepEqual(table.map(group=>[group.label,group.total]),[['2024',10000],['2023',-3000]]);
  assert.deepEqual(table[0].rows.map(row=>row.label),['Tax-exempt interest','Dividends','Qualified dividends']);
  assert.deepEqual(taxTable(figures,{kind:'income',by:'asset',then:'year'}).map(group=>group.label),['Schwab','Vista']);
  const returns=taxTable(figures,{kind:'returns',by:'year',then:'asset'});
  assert.equal(returns[0].total,null);assert.deepEqual(returns[0].rows.map(row=>row.total),[50000,9000],'a return reads line by line');
  assert.deepEqual(taxYearSeries(figures,'income'),[{year:'2023',cents:-3000},{year:'2024',cents:10000}]);
  assert.equal(findFigures(figures,'vista 2023').length,1);
});

// --- The tool
const settle=async check=>{for(let i=0;i<800;i++){await new Promise(resolve=>setTimeout(resolve,1));if(check())return;}throw Error('Timed out.');};
function setup(){
  const {document,window}=parseHTML('<html><body><main></main></body></html>');
  globalThis.document=document;globalThis.window=window;
  const descriptor=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value');
  Object.defineProperty(window.HTMLSelectElement.prototype,'value',{configurable:true,get:descriptor.get,
    set(value){for(const option of this.options){if(option.value===value)option.setAttribute('selected','');else option.removeAttribute('selected');}}});
  return document.querySelector('main');
}
function host({locked=false,answer}={}){
  const sent=[],saved=[];
  const remote=async(_token,path,options={})=>{
    if(path==='/v1/drive/status')return {connected:true,configured:true};
    if(path==='/v1/drive/filed?year=all')return {years:[{year:'2024',groups:[],files:[{id:'synthetic-a',name:'1099 - Schwab.txt',print:'p'},{id:'synthetic-b',name:'K-1 - Fund.txt',print:'q'}]}]};
    if(path.startsWith('/v1/drive/filed'))return {year:'2025',files:[],groups:[]};
    if(path==='/v1/ai-connections')return {connections:[{id:'one',hasApiKey:true}]};
    if(path.endsWith('/tax-figures')){sent.push(options.value);return answer(options.value);}
    return {};
  };
  const figures={async request(_token,path,options={}){
    if(options.method==='PUT'){const id=path.split('/').at(-1);saved.unshift({...normalizeTaxFigures(options.value),id,revision:String(Math.random())});
      const seen=new Set();for(let i=0;i<saved.length;i++){if(seen.has(saved[i].id))saved.splice(i--,1);else seen.add(saved[i].id);}}
    return {records:[...saved],syncMessage:''};
  }};
  const root=setup();
  const tool=mountTaxes(root,{credentials:{get:async()=>'token'},remote,upload:async()=>({}),figures,
    vault:{unlocked:()=>!locked,available:()=>false,touch(){},lock(){},key:async()=>{}},
    download:async(_token,_path,{name})=>new File([`SSN 123-45-6789\nOrdinary dividends 1,284.00\n${name}`],name)});
  return {root,tool,sent,saved,$:id=>root.querySelector(`#tax-history-${id}`)};
}
test('the filed documents are read on a press, and a total opens to what it rests on',async()=>{
  const h=host({answer:value=>value.name.startsWith('K-1')?{type:'k1',issuer:'Fund',taxpayer:'berry',figures:{ordinary_dividends:999}}:{type:'1099',issuer:'Schwab',taxpayer:'berry',figures:{ordinary_dividends:1284}}});
  await settle(()=>h.$('actions').textContent==='Read 2 documents');
  assert.equal(h.sent.length,0,'nothing is sent before it is asked for');
  h.$('actions').querySelector('button').click();
  await settle(()=>h.saved.length===2&&h.$('reading').hidden);
  assert.doesNotMatch(h.sent[0].text,/123-45-6789/);
  assert.equal(h.$('actions').textContent,'');
  assert.match(h.$('table').querySelector('summary').textContent,/2024.*\$2,283/);
  assert.equal(h.$('table').querySelector('details[open]'),null,'a year starts shut');
  assert.ok(h.$('table').querySelector('a[href*="synthetic-a"]'));
  assert.match(h.$('check').textContent,/K-1 - Fund.*Not printed as one amount: Dividends/);
  h.$('check').querySelector('[aria-label="Edit K-1 - Fund.txt"]').click();
  assert.equal(h.$('editor').querySelector('#tax-edit-status').value,'final');
  const ids=[...h.root.querySelectorAll('[id]')].map(node=>node.id);assert.equal(new Set(ids).size,ids.length,'every id is used once');
  const box=h.$('editor').querySelector('#tax-edit-ordinary_dividends');
  box.value='1000';box.dispatchEvent(new window.Event('input'));
  [...h.$('editor').querySelectorAll('button')].find(button=>button.textContent==='Save').click();
  await settle(()=>h.$('editor').hidden);
  assert.match(h.$('table').querySelector('summary').textContent,/\$2,284/);assert.equal(h.$('check').hidden,true);
  h.tool.stop();
});
test('a service that refuses stops the run and says so, and the documents are offered again',async()=>{
  const h=host({answer:()=>{throw Error('The provider is unavailable.');}});
  await settle(()=>h.$('actions').querySelector('button'));
  h.$('actions').querySelector('button').click();
  await settle(()=>/couldn’t be read/.test(h.$('status').textContent));
  assert.match(h.$('status').textContent,/^2 documents couldn’t be read\. The provider is unavailable\./);
  assert.equal(h.$('actions').textContent,'Read 2 documents');assert.equal(h.saved.length,0);
  h.tool.stop();
});
test('locked, the history shows nothing and asks for nothing',async()=>{
  const h=host({locked:true,answer:()=>({})});
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(h.root.querySelector('#tax-vault-content').hidden,true);assert.equal(h.$('actions').textContent,'');
  h.tool.stop();
});
