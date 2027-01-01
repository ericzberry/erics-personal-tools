import {AttentionView,AttentionRow} from './components/attention.js';
import {Button,Note,setStatus} from './components/ui.js';
import {attentionItems,ATTENTION_SOURCES} from './attention-data.js';
import {attentionDetail} from './attention-detail.js';
import {attentionPlace} from './attention-place.js';
import {localDate} from './reminder-data.js';
import {mountVaultGate} from './vault-gate.js';
export function mountAttention(root,{credentials,stores,context={},onOpen=()=>{},onSettings=()=>{},setUp=null,vault,automatic=true}={}){
  const settings=Button('Connection settings',{variant:'secondary',size:'compact'});settings.addEventListener('click',onSettings);
  const gate=mountVaultGate(root,{id:'attention-vault',automatic,title:'Needs attention',lockedDetail:'Unlock to review attention items from your private records.',...(vault?{vault}:{}),onChange:open=>open?refresh():clear()});
  gate.content.replaceChildren(AttentionView());
  const $=id=>gate.content.querySelector(`#attention-${id}`);
  let generation=0,busy=false,unreachable=false;
  // Rows stay open when the list is read again under them.
  const opened=new Set();
  // A benefit is opened in a tab beside this list, so what it has to
  // say outlasts the list being read again when the owner comes back.
  let notice=null,running=null;
  const say=(text='',tone='')=>{notice=text?{text,tone}:null;setStatus($('status'),text,tone);};
  async function goSetUp(target){
    running?.abort();const run=running=new AbortController();
    const result=await setUp(target,{signal:run.signal,onProgress:text=>{if(running===run)say(text,'progress');}}).catch(error=>({message:error.message}));
    if(running!==run)return;
    running=null;say(result.message||'',result.message?'alert':'');
  }
  // Connection settings is the way out of a problem, so it is there only while
  // this device has no token or not one source answered (UI-37). Otherwise the
  // list is read again each time Today is opened, and offers no Refresh (UI-64).
  function renderActions(){$('actions').replaceChildren(...(unreachable?[settings]:[]));}
  function clear(){generation++;opened.clear();running?.abort();running=null;notice=null;busy=false;unreachable=false;renderActions();$('records').replaceChildren();$('coverage').replaceChildren();setStatus($('status'),'');}
  async function refresh(){
    if(busy||!gate.unlocked())return;
    busy=true;const current=++generation;setStatus($('status'),'Checking saved records…','progress');
    try{
      const token=await credentials.get();if(!token){unreachable=true;throw Error('Open Settings to connect this device.');}
      if(current!==generation||!gate.unlocked())return;
      // `context` is what the rows are explained with and answered by. Without it
      // the list is still whole, so a failure there is not an unavailable source.
      const [results,extra]=await Promise.all([
        Promise.allSettled(Object.entries(stores).map(async([name,store])=>({name,...await store.request(token,`/v1/${name}`)}))),
        Promise.allSettled(Object.entries(context).map(async([name,store])=>[name,(await store.request(token,`/v1/${name}`)).records]))]);
      if(current!==generation||!gate.unlocked())return;
      const data=Object.fromEntries(extra.filter(r=>r.status==='fulfilled').map(r=>r.value)),coverage=[];let failures=0;
      results.forEach((r,i)=>{const name=Object.keys(stores)[i];if(r.status==='fulfilled'){data[name]=r.value.records;if(r.value.syncMessage)coverage.push(`${ATTENTION_SOURCES[name]}: ${r.value.syncMessage}`);}else{failures++;coverage.push(`${ATTENTION_SOURCES[name]} unavailable: ${r.reason?.message||'Try refreshing.'}`);}});
      unreachable=failures===results.length&&results.length>0;
      const items=attentionItems(data);
      $('coverage').replaceChildren(...coverage.map(text=>Note(text)));
      $('records').replaceChildren(...(items.length?items.map(item=>{
        const subtitle=[item.reason,item.when,item.pending?'Waiting to sync':''].filter(Boolean).join(' · '),detail=attentionDetail(item,data,{today:localDate()});
        // Pressing a row goes to where it is dealt with (UI-73). The record is
        // that place whenever nothing outside is, and is otherwise one more way on.
        const place=attentionPlace(item,data,{today:localDate(),url:detail.url,tabs:!!setUp}),away=!!(place.benefit||place.url);
        const show=()=>onOpen(item.tool,item.recordId,item.destination,item.view);
        const open=away?Button(`Show in ${item.tool==='rewards'?'Rewards':ATTENTION_SOURCES[item.tool]}`,{variant:'secondary',size:'compact'}):null;
        open?.addEventListener('click',show);
        return AttentionRow({title:item.title,subtitle,detail,open,href:place.url||'',
          onPress:place.benefit?()=>goSetUp(place.benefit):away?null:show,
          expanded:opened.has(item.id),onToggle:shown=>shown?opened.add(item.id):opened.delete(item.id)});
      }):[Note(failures?'No attention items in the sources that could be checked. Other sources are unavailable.':'Nothing needs attention in the saved records checked.')]));
      // Items waiting and sources that could not be checked are both things to
      // act on; a clean, complete check is the only success here.
      setStatus($('status'),failures?'Some saved information could not be checked.':notice?.text||'',failures?'alert':notice?.tone||'');
    }catch(error){if(current===generation)setStatus($('status'),error.message,'error');}
    finally{if(current===generation){busy=false;renderActions();}}
  }
  renderActions();
  if(gate.unlocked())refresh();
  window.addEventListener('online',refresh);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});credentials.subscribe?.(()=>{clear();refresh();});
  return {refresh,clear};
}
