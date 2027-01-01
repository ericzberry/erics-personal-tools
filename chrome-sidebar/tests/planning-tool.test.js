import test from 'node:test';
import assert from 'node:assert/strict';
import {deflateRawSync} from 'node:zlib';
import {parseHTML} from 'linkedom';
import {mountPlanning} from '../src/planning.js';
import {docxText,readPlanningDocument} from '../src/planning-document.js';
import {parsePlanningReading,normalizePlanning} from '../src/planning-data.js';
import {markRef} from '../src/finance-data.js';

const settle=async(done,ms=1500)=>{const end=Date.now()+ms;while(!done()){if(Date.now()>end)throw Error('did not settle');await new Promise(resolve=>setTimeout(resolve,5));}};
function docx(xml,{stored=false}={}){
  const name=Buffer.from('word/document.xml'),raw=Buffer.from(xml),body=stored?raw:deflateRawSync(raw);
  const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50,0);local.writeUInt16LE(8,6);local.writeUInt16LE(stored?0:8,8);local.writeUInt16LE(name.length,26);
  const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(stored?0:8,10);central.writeUInt32LE(body.length,20);central.writeUInt32LE(raw.length,24);central.writeUInt16LE(name.length,28);
  const start=30+name.length+body.length,end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(1,10);end.writeUInt32LE(start,16);
  return new Uint8Array(Buffer.concat([local,name,body,central,name,end]));
}
test('a Word agreement gives up its words, and not the ones struck out of a draft',async()=>{
  const xml='<w:document><w:body><w:p><w:r><w:t>Article I</w:t><w:tab/><w:t xml:space="preserve">Smith &amp; Co. </w:t></w:r></w:p><w:p><w:del><w:r><w:delText>struck</w:delText></w:r></w:del><w:r><w:t>Kept&#8217;s</w:t></w:r></w:p></w:body></w:document>';
  for(const stored of [true,false])assert.equal(await docxText(docx(xml,{stored})),'Article I Smith & Co. \nKept’s');
  await assert.rejects(docxText(new Uint8Array(40)),/could not be opened/);
});
test('a PDF with no text on it is a scan, sent as itself',async()=>{
  const file=new File(['%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R>>endobj\ntrailer<</Root 1 0 R>>'],'signed.pdf');
  const read=await readPlanningDocument(file,{});
  assert.equal(read.kind,'scan');assert.equal(read.file,file);
  await assert.rejects(readPlanningDocument(new File(['x'],'a.exe'),{}),/Use/);
});

const ANSWER=parsePlanningReading({document:'agreement',trust:{name:'Sample AB 2021 Irrevocable Trust',date:'2021-04-12',revocable:'irrevocable',taxed:'grantor',
  terms:[{id:'trustees',text:'Blair Sample',at:'Article IX'},{id:'law',text:'Delaware',at:'Article XIV'}]},gifts:[],returns:[],unread:''});
function harness({records=[],ledger=[],download,remote,unlocked=true}={}){
  const {document,window}=parseHTML('<html><body><main></main></body></html>');
  Object.assign(globalThis,{document,window,Event:window.Event,Node:window.Node,HTMLElement:window.HTMLElement,CSS:{escape:String}});
  const calls=[],saved=[];let open=unlocked;
  const vault={idleMs:900000,available:()=>true,unlocked:()=>open,touch(){},lock(){open=false;},async key(){throw Error('locked');},async unlockWithRecoveryCode(){},recoveryCode:()=>'EV1'};
  const tool=mountPlanning(document.querySelector('main'),{vault,today:()=>'2027-01-01',credentials:{get:async()=>'token'},
    finance:{request:async()=>{calls.push(['finance']);return {records:ledger};}},
    offline:{request:async(token,path,{method,value}={})=>{
      calls.push(['planning',method||'GET']);
      if(method){records=records.filter(record=>record.id!==path.split('/')[3]);saved.push({method,value});}
      if(method==='PUT')records=[...records,{...value,revision:'next'}];
      return {records};}},
    remote:remote||(async(token,path,options)=>{calls.push([path,options?.value]);
      return path.endsWith('/planning-intake')?ANSWER:path==='/v1/drive/find'?{files:[]}:{connections:[{id:'c1',name:'Synthetic',provider:'openai',hasApiKey:true}]};}),
    upload:async(token,path,{file})=>{calls.push([path,file.name]);return {scan:'file-synthetic'};},
    download:download||(async(token,path)=>{calls.push([path]);return new File(['Agreement text'],'Agreement.txt',{type:'text/plain'});})});
  const $=id=>document.getElementById(`planning-${id}`);
  const press=(root,label)=>[...root.querySelectorAll('button')].find(button=>button.textContent===label||button.getAttribute('aria-label')===label).click();
  return {document,tool,calls,saved,$,press,submit:text=>{$('note').value=text;$('form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));}};
}
const LEDGER=[{id:'p1',row:'portfolio',revision:'r',number:1,name:'Sample AB 21 Irrevocable Trust',kind:5,currency:'USD'},
  (value=>({...value,id:markRef(value),revision:'r'}))({row:'mark',portfolio:1,class:10,asOf:'2026-12-28',amount:12480233.18,firm:0})];

test('nothing is fetched or shown while the section is locked',async()=>{
  const h=harness({ledger:LEDGER,unlocked:false});
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.deepEqual(h.calls,[]);h.tool.stop();
});
test('a Drive link is read, reviewed, and saved with its link and the trust’s assets beside it',async()=>{
  const h=harness({ledger:LEDGER});
  await settle(()=>h.$('trusts').textContent.includes('Sample AB 21'));
  h.submit('https://drive.google.com/file/d/1SyntheticDriveFile/view');
  await settle(()=>h.$('review').textContent.includes('Blair Sample'));
  assert.ok(h.calls.some(([path])=>path==='/v1/drive/document?id=1SyntheticDriveFile'));
  const sent=h.calls.find(([path])=>path.endsWith('/planning-intake'))[1];
  assert.deepEqual(sent,{today:'2027-01-01',text:'Agreement text'},'the ledger and the saved trusts stay on the device');
  assert.equal(h.saved.length,0,'reading saves nothing');
  h.press(h.$('review'),'Save');
  await settle(()=>h.saved.length===1&&h.$('review').hidden);
  assert.equal(h.saved[0].value.docs[0].id,'1SyntheticDriveFile');
  const text=h.$('trusts').textContent;
  assert.match(text,/\$12,480,233/);assert.match(text,/Article XIV/);
  assert.equal(h.$('trusts').querySelectorAll('.portfolio-group').length,1,'the record takes the ledger entry’s place');
  assert.match(h.$('trusts').querySelector('a').href,/drive\.google\.com\/open\?id=1SyntheticDriveFile/);
  h.tool.stop();
});
test('an edit keeps what it does not touch, and an emptied term is taken out',async()=>{
  const record={id:'t1',revision:'r1',...normalizePlanning({...ANSWER.trust,docs:[{id:'',name:'Agreement.pdf',kind:1}]})};
  const h=harness({records:[record],ledger:LEDGER});
  await settle(()=>h.$('trusts').textContent.includes('Blair'));
  h.press(h.$('trusts'),'Edit Sample AB 2021 Irrevocable Trust');
  h.document.getElementById('planning-edit-0-term-law').value='';
  h.document.getElementById('planning-edit-0-doc-0').value='https://drive.google.com/file/d/1SyntheticDriveFile/view';
  h.press(h.$('review'),'Save');
  await settle(()=>h.saved.length===1);
  const {value}=h.saved[0];
  assert.equal(value.id,'t1');assert.equal(value.revision,'r1');assert.deepEqual(Object.keys(value.terms),['trustees']);
  assert.equal(value.terms.trustees.at,'Article IX');assert.equal(value.docs[0].id,'1SyntheticDriveFile');assert.deepEqual(value.portfolios,[1]);
  h.tool.stop();
});
test('a failed reading says why and keeps the note; a folder link is refused before anything is sent',async()=>{
  const h=harness({download:async()=>{throw Object.assign(Error('no'),{status:409});}});
  await settle(()=>h.$('trusts').textContent.includes('No trusts yet'));
  h.submit('https://drive.google.com/drive/folders/1SyntheticFolder');
  assert.match(h.$('read-status').textContent,/folder/);
  h.submit('https://drive.google.com/file/d/1SyntheticDriveFile/view');
  await settle(()=>/Connect Google Drive in Taxes/.test(h.$('read-status').textContent));
  assert.match(h.$('note').value,/1SyntheticDriveFile/);assert.equal(h.saved.length,0);
  h.tool.stop();
});
test('deleting asks first',async()=>{
  const h=harness({records:[{id:'g1',revision:'r1',...normalizePlanning({row:'gift',donor:'Alex Sample',to:'A trust',date:'2025-03-02',amount:100})}]});
  await settle(()=>h.$('exemptions').textContent.includes('Alex Sample'));
  assert.match(h.$('exemptions').textContent,/Not stated/);
  h.press(h.$('exemptions'),'Delete gift to A trust');
  assert.equal(h.saved.length,0);
  h.press(h.$('exemptions'),'Delete');
  await settle(()=>h.saved.length===1);assert.equal(h.saved[0].method,'DELETE');
  h.tool.stop();
});
