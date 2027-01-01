import {PlanningView,TrustGroup,HeldFigure,ExemptionFigures,ExemptionPosition,RecordRun,EarlierYears,DraftReview,AttachmentCard,RecordFields,giftDetail} from './components/planning.js';
import {Stack,Note,Notice,Button,RowAction,RecordRow,ActionGroup,Amount,Link,EDIT_GLYPH,DELETE_GLYPH,setStatus} from './components/ui.js';
import {attachFileDrop} from './components/file-drop.js';
import {DOCUMENT_TYPES,MAX_DOCUMENT,readPlanningDocument} from './planning-document.js';
import {normalizePlanning,planningDrafts,trustViews,heldInTrust,portfoliosFor,giftsOf,returnsOf,
  exemptionsFor,exemptionPositions,driveFileId,driveFileUrl} from './planning-data.js';
import {portfoliosOf} from './finance-data.js';
import {readStatement} from './statement-text.js';
import {aiConnections} from './ai-connection.js';
import {mountVaultGate,vaultReason} from './vault-gate.js';

const localDay=()=>{const now=new Date();return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);};
// `finance` is the Net worth store, read and never written: what a trust holds
// is that ledger's answer. `openFinance` is how this host turns to it.
export function mountPlanning(root,{credentials,offline,finance,remote,upload,download,openFinance=null,onSettings=()=>{},vault,today=localDay}={}){
  const gate=mountVaultGate(root,{id:'planning-vault',title:'Financial planning',...(vault?{vault}:{}),
    onChange:unlocked=>{unlocked?refresh():clear();}});
  gate.content.replaceChildren(PlanningView());
  const $=id=>gate.content.querySelector(`#planning-${id}`);
  const ai=aiConnections({load:async token=>(await remote(token,'/v1/ai-connections')).connections,need:'to read a document'});
  let records=[],ledger=[],loaded=false,busy=false,generation=0,activeToken='';
  // `source` is the file or link being read, `review` what came of it, and
  // `forms` the fields open on a record or on a review being corrected.
  let source=null,review=null,forms=null;
  const open=new Set();
  const status=(text,tone='',target='status')=>setStatus($(target),text,tone);
  const action=(label,handler,variant='secondary',props={})=>{
    const button=Button(label,{variant,size:'compact',disabled:busy,...props});
    button.addEventListener('click',handler);
    return button;
  };
  const rowAction=(glyph,label,handler,danger=false)=>RowAction(glyph,label,handler,{danger,disabled:busy||!loaded});

  async function run(operation,target='status'){
    if(busy)return false;
    busy=true;const current=++generation;render();
    try{
      const token=await credentials.get();
      if(!token)throw Error('Open Settings to connect this device.');
      if(activeToken&&activeToken!==token){clear();throw Error('Connection changed. Open this section again.');}
      activeToken=token;
      const live=()=>{if(current!==generation)throw Object.assign(Error('superseded'),{superseded:true});};
      await operation(token,live);live();
      return true;
    }catch(error){
      if(error.superseded||current!==generation)return false;
      status(vaultReason(error),'error',target);
      return false;
    }finally{if(current===generation){busy=false;render();}}
  }
  const take=result=>{records=result.records;loaded=true;status(result.syncMessage||'','alert');};
  async function refresh(){
    if(!gate.unlocked()||busy||review||forms)return;
    await run(async(token,live)=>{
      const result=await offline.request(token,'/v1/planning');live();
      take(result);
      // A ledger that cannot be read costs the totals, not the trusts.
      try{const assets=await finance.request(token,'/v1/finance');live();ledger=assets.records;}
      catch(error){if(error.superseded)throw error;status(`Net worth could not be read. ${error.message}`,'alert');}
    });
  }

  // --- Reading
  async function read(given){
    review=null;forms=null;source=given;
    return run(async(token,live)=>{
      status('Reading…','progress','read-status');
      const id=await ai.id(token);live();
      let file=given.file||null;
      if(given.driveId){
        try{file=await download(token,`/v1/drive/document?id=${encodeURIComponent(given.driveId)}`);}
        catch(error){throw error.status===409?Error('Connect Google Drive in Taxes, then read this again.'):error;}
        live();
      }
      let body={today:today()},note='',doc=null;
      if(file){
        doc={id:given.driveId||'',name:file.name};source={...given,name:file.name};render();
        const content=await readPlanningDocument(file,{readStatement});live();
        note=content.note||'';
        if(content.kind==='text')body.text=content.text;
        else if(content.kind==='image')body.image=content.image;
        else{
          status('Reading the scan…','progress','read-status');
          body.scan=(await upload(token,`/v1/ai-connections/${id}/planning-scan`,{file:new File([file],'document.pdf',{type:'application/pdf'})})).scan;live();
        }
        // Where a dropped file already sits in Drive. Not knowing is no reason
        // to stop: the link can be given in the review.
        if(!doc.id)try{
          const found=await remote(token,'/v1/drive/find',{method:'POST',value:{name:file.name,size:file.size}});
          if(found.files?.length===1)doc.id=found.files[0].id;
        }catch{}
        live();
      }else body={...body,text:given.note,note:true};
      const answer=await remote(token,`/v1/ai-connections/${id}/planning-intake`,{method:'POST',value:body,timeoutMs:130000});live();
      const reading=parseAnswer(answer);
      const drafts=planningDrafts(reading,records,{doc});
      if(!drafts.length)throw Error(reading.unread||'That names no trust, gift or gift tax return.');
      review={drafts,missing:[note,reading.unread].filter(Boolean).join(' ')};
      status('','','read-status');
      $('add').open=true;
    },'read-status');
  }
  // The Worker already reduced the answer; what comes back is checked again
  // against the record rules before it is offered.
  const parseAnswer=answer=>({kind:Number(answer.kind)||9,trust:answer.trust||null,gifts:answer.gifts||[],returns:answer.returns||[],unread:answer.unread||''});
  async function save(entries){
    const values=entries.map(({value,links={}})=>{
      const docs=(value.docs||[]).map((doc,index)=>{
        if(!links[index])return doc;
        const id=driveFileId(links[index]);
        if(!id)throw Error('That is not a Google Drive link.');
        return {...doc,id};
      });
      return {...normalizePlanning({...value,docs}),id:value.id||crypto.randomUUID(),revision:value.revision??null};
    });
    return run(async(token,live)=>{
      for(const value of values){take(await offline.request(token,`/v1/planning/${value.id}`,{method:'PUT',value}));live();open.add(value.id);}
      source=null;review=null;forms=null;$('note').value='';
      status('','','read-status');status('','','file-status');$('add').open=false;
    },'read-status');
  }
  const attempt=work=>{try{return work();}catch(error){status(error.message,'error','read-status');return null;}};
  function edit(values){
    forms=values.map((value,index)=>RecordFields(value,{prefix:`planning-edit-${index}`,
      portfolios:value.row==='trust'?portfoliosOf(ledger):[]}));
    $('add').open=true;status('','','read-status');render();
    $('review').querySelector('input,textarea')?.focus();
  }
  // A trust linked by its name shows that link ticked, so leaving it alone
  // keeps it.
  const editable=record=>record.row==='trust'?{...record,portfolios:portfoliosFor(record,ledger).map(portfolio=>portfolio.number)}:record;
  function discard(){source=null;review=null;forms=null;status('','','read-status');status('','','file-status');render();}

  // --- Rendering
  function renderReview(){
    const node=$('review');
    node.hidden=!(source&&(busy||review))&&!review&&!forms;
    if(node.hidden){node.replaceChildren();return;}
    if(forms){
      // Redrawing would lose what is being typed; only the buttons change.
      if(node.dataset.forms!=='open')node.replaceChildren(...forms.flatMap(form=>form.nodes),Stack([],{className:'planning-review-actions'}));
      node.dataset.forms='open';
      node.querySelector('.planning-review-actions').replaceChildren(ActionGroup([
        action('Save',()=>attempt(()=>save(forms.map(form=>{const {record,links}=form.read();return {value:record,links};}))?.catch?.(error=>status(error.message,'error','read-status'))),'primary'),
        action('Cancel',()=>{forms=null;if(!review)discard();else render();})],{compact:true}));
      return;
    }
    delete node.dataset.forms;
    node.replaceChildren(...[
      source?.name?AttachmentCard({label:source.name,detail:'',note:'',onRemove:discard}):null,
      ...(review?[review.missing?Notice(review.missing,{tone:'alert'}):null,...DraftReview(review.drafts),
        ActionGroup([action('Save',()=>save(review.drafts.map(({value})=>({value}))).catch(error=>status(error.message,'error','read-status')),'primary'),
          action('Edit',()=>edit(review.drafts.map(({value})=>editable(value)))),action('Discard',discard)],{compact:true})]:[])
    ].filter(Boolean));
  }
  // A record's own verbs, and what each one asks before it acts.
  function verbs(record,name){
    const confirm=Stack([Note(`Permanently delete “${name}” from all devices?`),ActionGroup([
      action('Delete',()=>run(async token=>take(await offline.request(token,`/v1/planning/${record.id}`,{method:'DELETE',value:record}))),'danger'),
      action('Keep it',()=>{confirm.hidden=true;})],{compact:true})],{hidden:true});
    const decide=record.conflict?ActionGroup([
      action('Keep my change',()=>run(async token=>take(await offline.resolve(token,record.id,'local')))),
      action('Use cloud version',()=>run(async token=>take(await offline.resolve(token,record.id,'cloud'))))],{compact:true}):null;
    return {extra:[decide,confirm].filter(Boolean),actions:[
      rowAction(EDIT_GLYPH,`Edit ${name}`,()=>{review=null;source=null;edit([editable(record)]);}),
      rowAction(DELETE_GLYPH,`Delete ${name}`,event=>{event?.currentTarget?.closest('details')?.setAttribute('open','');confirm.hidden=false;},true)]};
  }
  const waiting=record=>record.pending?(record.conflict?'Conflict':'Waiting to sync'):'';
  function renderTrusts(){
    const day=today(),views=trustViews(records,ledger,{today:day});
    $('held').replaceChildren(...(views.length>1?heldInTrust(views,ledger,{today:day}).map(HeldFigure):[]));
    $('trusts').replaceChildren(...(views.length?views.map(view=>{
      const key=view.trust.id||`p${view.portfolios[0]?.number}`;
      return TrustGroup({view,open:open.has(key),onToggle:on=>{if(on)open.add(key);else open.delete(key);},onOpenLedger:openFinance,
        ...(view.trust.id?verbs(view.trust,view.trust.name):{})});
    }):[Note(loaded?'No trusts yet.':'Connect in Settings to load your records.')]));
  }
  function renderExemptions(){
    const day=today(),figures=exemptionsFor(day),positions=exemptionPositions(records,{today:day});
    const gifts=giftsOf(records).map(gift=>RecordRow({title:`${gift.donor} to ${gift.to}`,figure:Amount(gift.amount),meta:waiting(gift),detail:giftDetail(gift),...verbs(gift,`gift to ${gift.to}`)}));
    const returns=returnsOf(records).map(entry=>{
      const name=`${entry.year} gift tax return`,doc=entry.docs?.[0];
      return RecordRow({title:`${entry.donor} · ${name}`,figure:Amount(entry.used),meta:waiting(entry),detail:`Exemption used through ${entry.year}`,
        ...(doc?.id?{notes:[]}:{}),...(({actions,extra})=>({actions,extra:[doc?.id?Link(doc.name,driveFileUrl(doc.id)):null,...extra]}))(verbs(entry,name))});
    });
    $('exemptions').replaceChildren(...[
      ...(positions.length?positions.map(position=>ExemptionPosition(position,figures)):loaded?[Note('No gifts or gift tax returns recorded.')]:[]),
      ExemptionFigures(figures),
      RecordRun('Gifts',gifts),RecordRun('Gift tax returns',returns),EarlierYears(figures.year)].filter(Boolean));
  }
  function render(){
    renderTrusts();renderExemptions();renderReview();
    const shut=busy||!loaded;
    for(const key of ['drop','note','read'])$(key).disabled=shut;
    $('actions').replaceChildren(...(loaded||activeToken?[]:[action('Connection settings',onSettings)]));
  }
  attachFileDrop({zone:$('drop'),input:$('file'),status:$('file-status'),accept:DOCUMENT_TYPES,maxBytes:MAX_DOCUMENT,
    onFile:async file=>{await read({file,name:file.name});return '';}});
  $('form').addEventListener('submit',event=>{
    event.preventDefault();
    const note=$('note').value.trim();
    if(busy||!loaded||!note)return;
    const driveId=attempt(()=>driveFileId(note));
    if(driveId===null)return;
    if(!driveId&&/^https?:\/\/\S+$/.test(note)){status('That is not a link to a document in Google Drive.','alert','read-status');return;}
    read(driveId?{driveId}:{note});
  });
  function clear(){
    generation++;busy=false;records=[];ledger=[];loaded=false;activeToken='';source=null;review=null;forms=null;open.clear();ai.forget();
    $('note').value='';$('add').open=false;
    for(const target of ['status','read-status','file-status'])status('','',target);
    render();
  }
  clear();
  if(gate.unlocked())refresh();
  const reload=()=>{if(!document.hidden)refresh();};
  window.addEventListener('online',reload);
  document.addEventListener('visibilitychange',reload);
  credentials.subscribe?.(()=>{clear();refresh();});
  // A search result opens the trust it names, or the tab its record is on.
  const show=({id}={})=>{
    const record=records.find(entry=>entry.id===id);
    if(!record)return;
    if(record.row==='trust')open.add(id);
    gate.content.querySelector(`#planning-tabs-${record.row==='trust'?'trusts':'exemptions'}-tab`)?.click();
    render();
  };
  return {refresh,show,clear,isDirty:()=>!!(review||forms),stop(){generation++;gate.stop();window.removeEventListener('online',reload);document.removeEventListener('visibilitychange',reload);}};
}
