import {InfoView,InfoRows} from './components/info.js';
import {Note,Button,setStatus} from './components/ui.js';
import {INFO_SOURCES,infoRecords,findInfo} from './info-data.js';
import {mountVaultGate} from './vault-gate.js';
import {mountCapture} from './capture.js';
export function mountInfo(root,{credentials,stores,remote,onOpen=()=>{},onSettings=()=>{},vault,clipboard=globalThis.navigator?.clipboard}={}){
  const gate=mountVaultGate(root,{id:'info-vault',title:'Info',...(vault?{vault}:{}),onChange:open=>open?refresh():clear()});
  gate.content.replaceChildren(InfoView());
  const $=id=>gate.content.querySelector(`#info-${id}`);
  let rows=[],busy=false,generation=0;
  const capture=mountCapture($('capture'),{id:'info-note',credentials,stores,remote,onSaved:()=>refresh()});
  const add=Button('Add',{variant:'primary',size:'compact'});
  add.addEventListener('click',()=>{$('add').hidden=!$('add').hidden;add.setAttribute('aria-expanded',String(!$('add').hidden));if(!$('add').hidden)$('capture').querySelector('input').focus();});
  add.setAttribute('aria-controls','info-add');add.setAttribute('aria-expanded','false');
  $('manual').addEventListener('click',()=>onOpen({tool:$('manual-kind').value,create:true}));
  const retry=Button('Refresh',{variant:'secondary',size:'compact'});retry.addEventListener('click',refresh);
  const settings=Button('Settings',{variant:'secondary',size:'compact'});settings.addEventListener('click',onSettings);
  $('actions').append(add,retry,settings);retry.hidden=true;settings.hidden=true;
  function render(){
    const found=findInfo(rows,'',$('filter').value);
    $('records').replaceChildren(...(found.length?InfoRows(found,onOpen,copy):[Note(rows.length?'No matching information. Choose another kind.':'No saved information in the sources available.')]));
  }
  async function copy(row){
    try{await clipboard.writeText(row.value);setStatus($('status'),`Copied ${row.title}`,'success');}
    catch{setStatus($('status'),'Copy failed. Select the number instead.','error');}
  }
  function clear(){generation++;busy=false;rows=[];capture.clear();$('coverage').replaceChildren();$('records').replaceChildren();setStatus($('status'),'');}
  async function refresh(){
    if(busy||!gate.unlocked())return;
    busy=true;retry.disabled=true;const current=++generation;setStatus($('status'),'Loading saved information…','progress');
    try{
      const token=await credentials.get();if(!token)throw Error('Connect this device in Settings.');
      const results=await Promise.allSettled(INFO_SOURCES.map(async name=>stores[name].request(token,`/v1/${name}`)));
      if(current!==generation||!gate.unlocked())return;
      const data={},coverage=[];
      results.forEach((result,i)=>{const name=INFO_SOURCES[i];if(result.status==='fulfilled'){data[name]=result.value.records;if(result.value.syncMessage)coverage.push(`${name}: ${result.value.syncMessage}`);}else coverage.push(`${name} unavailable: ${result.reason?.message||'Try Refresh.'}`);});
      retry.hidden=!coverage.length;settings.hidden=!coverage.length;rows=infoRecords(data);render();$('coverage').replaceChildren(...coverage.map(text=>Note(text)));
      setStatus($('status'),'');
    }catch(error){if(current===generation){retry.hidden=false;settings.hidden=false;setStatus($('status'),error.message,'error');}}
    finally{if(current===generation){busy=false;retry.disabled=false;}}
  }
  $('filter').addEventListener('change',render);
  credentials.subscribe?.(()=>{clear();refresh();});
  globalThis.addEventListener?.('online',refresh);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
  if(gate.unlocked())refresh();
  return {refresh,clear};
}
// Open a result inside the existing editor's list, preserving its normal edit,
// reveal and conflict controls. No private values pass through navigation.
export function focusInfoRecord(root,row){
  const field=root?.querySelector('input[type="search"]');
  if(field){field.value=row.create?'':row.query||'';field.dispatchEvent(new Event('input',{bubbles:true}));field.focus();}
  if(row.create){const editor=root?.querySelector('details[id$="-editor"]');if(editor){editor.open=true;editor.querySelector('input')?.focus();}}
}
// Bring one saved record into view in the tool that keeps it. The tool may still
// be reading its records, and reading them again replaces its rows, so the row
// is waited for and held until the list settles or the owner moves on.
export async function revealRecord(root,id,{wait=10000,hold=2000,sleep=ms=>new Promise(done=>setTimeout(done,ms))}={}){
  const field=root?.querySelector('input[type="search"]');
  if(field?.value){field.value='';field.dispatchEvent(new Event('input',{bubbles:true}));}
  const find=()=>[...root.querySelectorAll('[data-record]')].find(node=>node.dataset.record===id);
  let row=null;
  for(let spent=0,held=0;root&&spent<wait&&held<hold;spent+=100){
    const now=find();
    if(now&&now!==row){
      if(row&&document.activeElement&&document.activeElement!==document.body)return true;
      row=now;
      for(let node=row.parentElement;node&&node!==root;node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;
      row.setAttribute('tabindex','-1');row.scrollIntoView?.({block:'center'});row.focus({preventScroll:true});
    }
    if(row)held+=100;
    await sleep(100);
  }
  return !!row;
}
