import {TaxHistoryView,ReadingProgress,YearChart,FigureGroups,CheckList,FigureEditor} from './components/tax-history.js';
import {Button,Note,setStatus} from './components/ui.js';
import {mountVaultGate} from './vault-gate.js';
import {aiConnections} from './ai-connection.js';
import {readStatement} from './statement-text.js';
import {plainAmount} from './money.js';
import {taxTypeFromName} from './tax-data.js';
import {filedDocuments,unreadDocuments,taxPassages,withoutIdentity,parseFigureReading,recordFrom,unreadableRecord,normalizeTaxFigures,taxRecordId,
  countedFigures,taxTable,taxYearSeries,findFigures,knownSources,secondDimension,linesFor,kindFor} from './tax-history-data.js';

// Several documents at once, because each is mostly waiting; few enough that
// stopping stops. Three refusals in a row are the service, not the documents.
const AT_ONCE=3,GIVE_UP_AFTER=3;
const PATH='/v1/tax-figures';

// `download` is the host's way to fetch a filed document. Reading happens on
// the device, so without it the figures are shown and nothing can be read.
export function mountTaxHistory(root,{credentials,offline,remote,download=null,vault}={}){
  const gate=mountVaultGate(root,{id:'tax-vault',title:'History',...(vault?{vault}:{}),onChange:unlocked=>{unlocked?refresh():conceal();}});
  gate.content.replaceChildren(TaxHistoryView());
  const $=id=>gate.content.querySelector(`#tax-history-${id}`);
  const connection=aiConnections({load:async token=>(await remote(token,'/v1/ai-connections')).connections,need:'to read figures off your documents.'});
  let records=[],documents=[],loaded=false,generation=0,editing=null,saving=false,run=null,missed=new Map();
  const view={kind:'income',by:'year',then:'line'},opened=new Set();
  const status=(text,tone='')=>setStatus($('status'),text,tone);
  const unread=()=>unreadDocuments(documents,records).filter(file=>!missed.has(file.id));
  async function token(){
    const value=await credentials.get();
    if(!value)throw Error('Open Settings to connect this device.');
    return value;
  }

  async function refresh(){
    if(!gate.unlocked())return;
    const current=++generation;
    try{
      const key=await token(),result=await offline.request(key,PATH);
      if(current!==generation)return;
      records=result.records;loaded=true;
      status(result.syncMessage);render();
      // What is filed is a live listing. Without it the saved figures stand,
      // and there is only nothing new to offer.
      if(!download||globalThis.navigator?.onLine===false)return;
      const years=(await remote(key,'/v1/drive/filed?year=all',{timeoutMs:60000})).years||[];
      if(current!==generation)return;
      documents=filedDocuments(years);render();
    }catch(error){if(current===generation&&!loaded){status(error.message,'error');render();}}
  }

  // --- Reading
  async function readOne(key,file,connectionId,signal){
    const save=async record=>{
      if(signal.stopped)return;
      const id=await taxRecordId(file.id),previous=records.find(one=>one.id===id);
      const result=await offline.request(key,`${PATH}/${id}`,{method:'PUT',value:{...record,revision:previous?.revision??null}});
      if(!signal.stopped)records=result.records;
    };
    const document=await download(key,`/v1/drive/file?id=${encodeURIComponent(file.id)}`,{name:file.name});
    let read;
    try{read=await readStatement(document);}
    catch(error){return save(unreadableRecord(file,error.message));}
    const image=read.image?.dataUrl||'',whole=read.text||'';
    if(!image&&!whole.trim())return save(unreadableRecord(file,read.note||'No text came out of this file.'));
    const {text}=taxPassages(whole,taxTypeFromName(file.name));
    if(signal.stopped)return;
    const answer=await remote(key,`/v1/ai-connections/${connectionId}/tax-figures`,{method:'POST',timeoutMs:130000,maxBytes:1400000,
      value:{...(text?{text}:{}),...(image?{image}:{}),name:withoutIdentity(file.name),year:file.year,known:knownSources(records)}});
    const figures=parseFigureReading(answer);
    return save(recordFrom(figures,file,whole));
  }
  async function readAll(){
    if(run)return;
    const queue=unread(),signal=run={stopped:false,done:0,total:queue.length};
    let refused=0,last='';
    status('');render();
    try{
      const key=await token(),id=await connection.id(key);
      await Promise.all(Array.from({length:AT_ONCE},async()=>{
        while(queue.length&&!signal.stopped){
          const file=queue.shift();
          try{await readOne(key,file,id,signal);refused=0;}
          catch(error){
            if(signal.stopped)return;
            missed.set(file.id,file.name);last=error.message;
            if(++refused>=GIVE_UP_AFTER){signal.stopped=true;signal.gaveUp=true;}
          }
          signal.done++;
          if(run===signal)render();
        }
      }));
      if(run!==signal)return;
      const count=missed.size;
      status(count?`${count} document${count===1?'':'s'} couldn’t be read. ${last}`:'',count?'error':'');
      // They were not read, so they are offered again.
      missed.clear();
    }catch(error){if(run===signal)status(error.message,'error');}
    finally{if(run===signal){run=null;render();}}
  }
  function stop(){if(run){run.stopped=true;run=null;missed.clear();render();}}

  // --- Correcting
  function edit(record){
    editing={record,draft:{...record,amounts:Object.fromEntries(record.figures.map(([code,cents])=>[code,String(cents/100)]))}};
    status('');render();$('editor').scrollIntoView?.({block:'nearest'});
  }
  async function store(record,value,say){
    if(saving)return;
    saving=true;render();
    try{
      const result=await offline.request(await token(),`${PATH}/${record.id}`,{method:'PUT',value:{...normalizeTaxFigures(value),revision:record.revision}});
      records=result.records;editing=null;status(result.syncMessage);
    }catch(error){say(error.message);return;}
    finally{saving=false;render();}
  }
  const editorError=text=>{editing.error=text;};
  function save(){
    const {record,draft}=editing;
    editing.error='';
    const figures=linesFor(draft.type).flatMap(line=>{
      const typed=plainAmount(draft.amounts[line.code]??'');
      return typed&&typed!=='-'?[[line.code,Math.round(Number(typed)*100)]]:[];
    });
    return store(record,{...draft,figures,check:''},editorError);
  }

  // --- Drawing
  function renderEditor(){
    $('editor').hidden=!editing;
    if(!editing){$('editor').replaceChildren();return;}
    const {draft}=editing;
    $('editor').replaceChildren(FigureEditor({draft,lines:linesFor(draft.type),busy:saving,
      onChange:(field,value,code)=>{if(field==='amount')draft.amounts[code]=value;else draft[field]=value;},
      onType:value=>{draft.type=value;renderEditor();},onSave:save,onCancel:()=>{editing=null;render();}}));
    setStatus($('editor').querySelector('#tax-edit-message'),editing.error||'',editing.error?'error':'');
  }
  function renderFigures(){
    const figures=countedFigures(records);
    $('figures').hidden=!figures.length;
    if(!figures.length){$('table').replaceChildren();return;}
    const then=secondDimension(view.kind,view.by,view.then);
    $('kind').value=view.kind;$('by').value=view.by;$('then').value=then;
    const found=findFigures(figures,$('search').value),series=taxYearSeries(found,view.kind);
    $('chart').hidden=series.length<2;
    $('chart').replaceChildren(...(series.length<2?[]:[YearChart(series,`${kindFor(view.kind).label} by year`)]));
    const table=taxTable(found,{...view,then});
    $('table').replaceChildren(...(table.length?FigureGroups(table,{opened,onEdit:edit,busy:saving}):[Note($('search').value.trim()?'Nothing matches that.':'Nothing recorded yet.')]));
  }
  function render(){
    if(!gate.unlocked())return;
    const waiting=run?0:unread().length;
    $('reading').hidden=!run;
    $('reading').replaceChildren(...(run?ReadingProgress({...run,onStop:stop}):[]));
    const read=Button(`Read ${waiting} document${waiting===1?'':'s'}`,{variant:records.length?'secondary':'primary',size:'compact',disabled:saving});
    read.addEventListener('click',readAll);
    $('actions').replaceChildren(...(waiting?[read]:[]));
    const check=records.filter(record=>record.check&&!record.deleting&&record.id!==editing?.record.id);
    const open=$('check').querySelector('details')?.open??false;
    $('check').hidden=!check.length;
    $('check').replaceChildren(...(check.length?[CheckList(check,{onEdit:edit,busy:saving,
      onAccept:record=>store(record,{...record,check:''},text=>status(text,'error'))})]:[]));
    if(check.length)$('check').querySelector('details').open=open;
    renderEditor();renderFigures();
  }
  for(const key of ['kind','by','then'])$(key).addEventListener('change',()=>{view[key]=$(key).value;opened.clear();renderFigures();});
  $('search').addEventListener('input',renderFigures);

  // Locked, nothing stays on the page. A reading under way carries on: it
  // writes to the store and draws nothing.
  function conceal(){
    generation++;editing=null;
    for(const id of ['table','chart','check','editor','actions'])$(id).replaceChildren();
    for(const id of ['figures','check','editor','chart'])$(id).hidden=true;
  }
  function clear(){
    stop();conceal();records=[];documents=[];loaded=false;missed.clear();connection.forget();opened.clear();$('search').value='';
    if(gate.unlocked())status('');
  }
  if(gate.unlocked())refresh();
  return {refresh,clear,isDirty:()=>!!editing,find(query){$('search').value=query;renderFigures();},stop(){stop();gate.stop();}};
}
