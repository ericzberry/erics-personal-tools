import {PersonalView,PersonalGroup,PersonalImages,PersonalImageCard} from './components/personal.js';
import {RecordRow,Button,RowAction,EDIT_GLYPH,DELETE_GLYPH,SHOW_GLYPH,HIDE_GLYPH,COPY_GLYPH,Note,Stack,ActionGroup,MaskedValue,setStatus} from './components/ui.js';
import {normalizePersonal,validatePersonalPayload,groupPersonalRecords,expiringPersonal,personalImageId,personalImageSeal,PERSONAL_SIDES,PERSONAL_IMAGES_PATH} from './personal-data.js';
import {mountVaultGate,vaultReason} from './vault-gate.js';
import {sealSecret,sealBytes,openBytes} from './secret-vault.js';
import {attachFileDrop} from './components/file-drop.js';
import {prepareDocumentImage,DOCUMENT_IMAGE_TYPES,DOCUMENT_IMAGE_SOURCE_BYTES} from './document-image.js';
const sides=Object.keys(PERSONAL_SIDES);
const fields=['category','label','person','hint','expires'];
// A revealed value returns to its hidden form on its own, so an unattended
// screen does not keep a document number on display for the rest of the
// section's idle window.
const REVEAL_MS=60000;

export function mountPersonal(root,{credentials,offline,images:imageStore,prepareImage=prepareDocumentImage,onSettings=()=>{},onChanged=()=>{},vault,clipboard=globalThis.navigator?.clipboard}){
  const gate=mountVaultGate(root,{
    id:'personal-vault',title:'Personal information',
    ...(vault?{vault}:{}),
    onChange:unlocked=>{unlocked?refresh():clear();}
  });
  gate.content.replaceChildren(PersonalView());
  const $=id=>gate.content.querySelector(`#personal-${id}`);
  let records=[],images=new Map(),editing=null,busy=false,loaded=false,activeToken='',generation=0,draft=0,reading=0,revealTimer=null;
  const revealed=new Map();
  // What the editor will do to each side when it is saved: nothing, unless a
  // photo was chosen (`blob`) or the saved one was removed (`removed`).
  const chosen=new Map();
  // Every object URL made here holds a decrypted document in memory for as long
  // as it lives, so each has an owner and goes when that owner is put away.
  const show=blob=>URL.createObjectURL(blob);
  const drop=url=>{if(url)URL.revokeObjectURL(url);};
  const saved=(record,side)=>{const image=images.get(personalImageId(record,side));return image?.deleting?null:image||null;};
  const imagesOf=record=>sides.map(side=>({side,image:saved(record,side)})).filter(entry=>entry.image);
  const openImage=async(record,side)=>new Blob([await openBytes(await gate.key(),personalImageSeal(record,side),saved(record,side).image)],{type:'image/jpeg'});
  const status=(text,tone='')=>setStatus($('status'),text,tone);
  // A record's own verbs, named for the record they would act on rather than
  // repeating one word down a list of them.
  const rowAction=(glyph,label,handler,danger=false)=>
    RowAction(glyph,label,handler,{danger,disabled:busy||!loaded});
  const action=(label,handler,variant='secondary',{enabled=false}={})=>{
    const button=Button(label,{variant,size:'compact',disabled:busy||(!loaded&&!enabled)});
    button.addEventListener('click',handler);
    return button;
  };
  function conceal(id){for(const image of revealed.get(id)?.images||[])drop(image.src);revealed.delete(id);}
  function forget(){for(const id of [...revealed.keys()])conceal(id);clearTimeout(revealTimer);revealTimer=null;}
  function hold(){clearTimeout(revealTimer);revealTimer=setTimeout(()=>{forget();render();},REVEAL_MS);}
  function clearForm(){
    editing=null;draft++;
    for(const key of fields)$(key).value=key==='category'?'Identification':'';
    $('value').value='';$('notes').value='';
    for(const side of sides)choose(side,null);
    $('value-state').hidden=true;$('value-state').textContent='';
    $('editor-title').textContent='New record';
    setStatus($('form-status'),'');
  }
  // One side of the editor: its photo, or the place to drop one.
  function choose(side,next){
    drop(chosen.get(side)?.src);
    if(next)chosen.set(side,next);else chosen.delete(side);
    const src=next?.src;
    $(`${side}-drop`).hidden=!!src;
    $(`${side}-image`).hidden=!src;
    setStatus($(`${side}-status`),'');
    $(`${side}-image`).replaceChildren(...(src?PersonalImageCard({side:PERSONAL_SIDES[side],detail:next.detail,src,
      onRemove:()=>{if(!busy)choose(side,{removed:true});}}):[]));
  }
  // Editing opens the sealed envelope so the value and its notes can both be
  // changed. They are sealed as one payload; prefilling is the only way to edit
  // notes without retyping a value.
  async function edit(record){
    const payload=await gate.open(record.id,record.secret);
    const held=await Promise.all(imagesOf(record.id).map(async({side})=>({side,blob:await openImage(record.id,side)})));
    // The section can lock while a photo is being opened.
    if(!gate.unlocked())return;
    clearForm();
    editing={id:record.id,revision:record.revision};
    for(const {side,blob} of held)choose(side,{src:show(blob),detail:'Saved'});
    for(const key of fields)$(key).value=record[key]||'';
    $('value').value=payload.value;$('notes').value=payload.notes||'';
    $('value-state').hidden=false;
    $('value-state').textContent='This value is decrypted here only while the section is unlocked. Saving re-encrypts it on this device.';
    $('editor-title').textContent=`Editing ${record.label}`;
    $('editor').open=true;$('label').focus();
  }
  async function reveal(record){
    await run(async()=>{
      const payload=await gate.open(record.id,record.secret);
      const opened=await Promise.all(imagesOf(record.id).map(async({side})=>({side,blob:await openImage(record.id,side)})));
      if(!gate.unlocked())return;
      conceal(record.id);
      revealed.set(record.id,{text:[payload.value,payload.notes].filter(Boolean).join(' · '),
        images:opened.map(({side,blob})=>({src:show(blob),label:PERSONAL_SIDES[side],filename:`${record.label} ${PERSONAL_SIDES[side].toLowerCase()}.jpg`}))});
      hold();
    });
  }
  async function copy(record){
    if(!clipboard?.write||typeof ClipboardItem==='undefined'){status('Copy is unavailable in this browser. Use Show value instead.','alert');return;}
    // The clipboard write starts during the click so Safari keeps the gesture.
    await run(async()=>{
      const value=gate.open(record.id,record.secret).then(payload=>{
        if(!payload.value)throw Error(`${record.label} has no number saved.`);
        return new Blob([payload.value],{type:'text/plain'});
      });
      value.catch(()=>{});
      // The browser words its own failure; what stopped the value is the reason.
      try{await clipboard.write([new ClipboardItem({'text/plain':value})]);}
      catch(error){await value;throw error;}
      status('Value copied to the clipboard.','success');
    });
  }
  function render(){
    const query=$('search').value.trim().toLowerCase();
    const visible=records.filter(record=>[record.label,record.category,record.person,record.hint].join(' ').toLowerCase().includes(query));
    const row=record=>{
      const shown=revealed.get(record.id);
      const remove=rowAction(DELETE_GLYPH,`Delete ${record.label}`,()=>{confirmation.hidden=false;yes.focus();},true);
      const yes=action('Delete from all devices',()=>save(record,'DELETE'),'danger');
      const no=action('Keep record',()=>{confirmation.hidden=true;remove.focus();});
      const confirmation=Stack([Note(`Permanently delete “${record.label}” from all devices?`),ActionGroup([yes,no],{compact:true})],{hidden:true});
      const actions=[
        shown
          ?rowAction(HIDE_GLYPH,`Hide ${record.label}`,()=>{conceal(record.id);render();})
          :rowAction(SHOW_GLYPH,`Show ${record.label}`,()=>reveal(record)),
        rowAction(COPY_GLYPH,`Copy the value of ${record.label}`,()=>copy(record)),
        rowAction(EDIT_GLYPH,`Edit ${record.label}`,()=>run(()=>edit(record))),
        remove
      ];
      // A conflict is a question this record is asking, so it stays in words
      // under it until one of the two answers is chosen.
      const decide=record.conflict
        ?[ActionGroup(['local','cloud'].map(choice=>action(choice==='local'?'Keep my change':'Use cloud version',()=>resolve(record.id,choice))),{compact:true})]
        :[];
      const held=imagesOf(record.id);
      for(const side of sides){
        const image=images.get(personalImageId(record.id,side));
        if(image?.conflict)decide.push(Note(`${PERSONAL_SIDES[side]} image changed on another device.`),
          ActionGroup(['local','cloud'].map(choice=>action(choice==='local'?'Keep my change':'Use cloud version',()=>resolveImage(image.id,choice))),{compact:true}));
      }
      const waiting=sides.some(side=>{const image=images.get(personalImageId(record.id,side));return image?.pending&&!image.conflict;});
      const detail=[record.person,record.hint,held.length?`${held.map(({side},at)=>at?PERSONAL_SIDES[side].toLowerCase():PERSONAL_SIDES[side]).join(' and ')} image${held.length===1?'':'s'}`:'',record.expires?`Expires ${record.expires}`:'',record.pending?(record.conflict?'Conflict':record.deleting?'Pending deletion':'Waiting to sync'):waiting?'Image waiting to sync':''].filter(Boolean).join(' · ');
      const entry=RecordRow({title:record.label,detail,actions,extra:[shown?.text?MaskedValue(shown.text):null,shown?.images.length?PersonalImages(shown.images):null,...decide,confirmation]});
      entry.dataset.record=record.id;return entry;
    };
    $('list').replaceChildren(...(visible.length
      ?groupPersonalRecords(visible).map(group=>PersonalGroup(group.category,group.records.map(row)))
      :[Note(!loaded?'Connect in Settings to load your records.':records.length?'No matching records. Clear the search to see all of them.':'No records yet. Add your first one below.')]));
    const expiring=expiringPersonal(records);
    $('expiring').replaceChildren(...expiring.map(record=>RecordRow({
      title:record.label,
      detail:record.days<0?`Expired ${record.expires}`:record.days===0?'Expires today':`Expires in ${record.days} day${record.days===1?'':'s'} · ${record.expires}`,
      actions:[rowAction(EDIT_GLYPH,`Review ${record.label}`,()=>run(()=>edit(record)))]
    })));
    $('expiring').closest('section').hidden=!expiring.length;
    for(const key of [...fields,'value','notes',...sides.map(side=>`${side}-drop`)])$(key).disabled=busy||!loaded;
    $('save').disabled=busy||!loaded;$('cancel').disabled=busy;
    // Beside the title, only what applies: loaded records can be refreshed, and
    // records that never loaded need the connection instead.
    $('actions').replaceChildren(...(loaded?[]:[action('Connection settings',onSettings,'secondary',{enabled:true})]));
  }
  async function run(operation){
    if(busy)return false;
    busy=true;const current=++generation;render();
    try{
      const token=await credentials.get();
      if(!token)throw Error('Open Settings to connect this device.');
      if(activeToken&&activeToken!==token){clear();throw Error('Connection changed. Refresh your records before editing.');}
      activeToken=token;
      const result=await operation(token);
      if(current!==generation)return false;
      if(result?.records){records=result.records;loaded=true;}
      if(result?.images)images=new Map(result.images.map(image=>[image.id,image]));
      if(result?.records||result?.images)status(result.syncMessage||'','alert');
      return true;
    }catch(error){
      if(current!==generation)return false;
      const text=vaultReason(error);
      status(text,'error');setStatus($('form-status'),text,'error');
      return false;
    }finally{busy=false;render();}
  }
  const both=(result,pictures)=>({records:result.records,images:pictures.records,syncMessage:[...new Set([result.syncMessage,pictures.syncMessage])].filter(Boolean).join(' ')});
  const imageRequest=(token,id,method,value)=>imageStore.request(token,`${PERSONAL_IMAGES_PATH}/${id}`,{method,value});
  async function save(record,method='PUT',pictures=[]){
    const success=await run(async token=>{
      const result=await offline.request(token,`/v1/personal/${record.id}`,{method,value:record});
      // The record is saved from here on, so a photo that then fails leaves the
      // editor on this record rather than about to make a second one.
      if(method==='PUT'&&$('editor').open){editing={id:record.id,revision:result.record?.revision??null};records=result.records;}
      let last=null;
      const changes=method==='DELETE'?sides.filter(side=>saved(record.id,side)).map(side=>({side,image:null})):pictures;
      for(const {side,image} of changes){
        const id=personalImageId(record.id,side),revision=images.get(id)?.revision??null;
        if(!image&&!images.has(id))continue;
        last=await imageRequest(token,id,image?'PUT':'DELETE',{...(image?{image}:{}),revision});
        images=new Map(last.records.map(entry=>[entry.id,entry]));
      }
      return last?both(result,last):result;
    });
    if(success)onChanged();
    return success;
  }
  async function resolveImage(id,choice){await run(async token=>{const result=await imageStore.resolve(token,id,choice);return {images:result.records,syncMessage:result.syncMessage};});}
  async function resolve(id,choice){if(await run(token=>offline.resolve(token,id,choice)))onChanged();}
  async function refresh(){
    if(!gate.unlocked())return;
    status('Loading records…','progress');
    await run(async token=>{
      const result=await offline.request(token,'/v1/personal');
      if(!imageStore)return result;
      // Photos that could not be read leave the records they belong to usable.
      try{return both(result,await imageStore.request(token,PERSONAL_IMAGES_PATH));}
      catch(error){return {...result,syncMessage:[result.syncMessage,`Images: ${error.message}`].filter(Boolean).join(' ')};}
    });
  }
  function clear(){
    generation++;records=[];images=new Map();loaded=false;activeToken='';forget();clearForm();
    status('Unlock this section with your passkey to load your records.');
    render();
  }
  for(const side of sides)attachFileDrop({
    zone:$(`${side}-drop`),input:$(`${side}-file`),status:$(`${side}-status`),accept:DOCUMENT_IMAGE_TYPES,maxBytes:DOCUMENT_IMAGE_SOURCE_BYTES,
    onFile:async file=>{
      const during=draft;
      reading++;
      let blob,width,height;
      try{({blob,width,height}=await prepareImage(file));}finally{reading--;}
      // The editor was put away, or the section locked, while it was being read.
      if(during!==draft||!gate.unlocked())return '';
      choose(side,{blob,src:show(blob),detail:`${width}×${height} · ${Math.round(blob.size/1000)} KB`});
      return '';
    }
  });
  $('search').addEventListener('input',render);
  $('cancel').addEventListener('click',()=>{clearForm();$('editor').open=false;});
  $('form').addEventListener('submit',async event=>{
    event.preventDefault();
    if(busy||!loaded)return;
    if(reading){setStatus($('form-status'),'Reading the image. Save again in a moment.','progress');return;}
    try{
      const payload=validatePersonalPayload({value:$('value').value,notes:$('notes').value},{image:sides.some(side=>chosen.get(side)?.src)});
      const id=editing?.id||crypto.randomUUID();
      const secret=await sealSecret(await gate.key(),id,payload);
      const value=normalizePersonal({...Object.fromEntries(fields.map(key=>[key,$(key).value])),secret});
      const pictures=[];
      for(const [side,{blob,removed}] of chosen){
        if(blob)pictures.push({side,image:await sealBytes(await gate.key(),personalImageSeal(id,side),await blob.arrayBuffer())});
        else if(removed)pictures.push({side,image:null});
      }
      if(await save({...value,id,revision:editing?.revision??null},'PUT',pictures)){clearForm();$('editor').open=false;}
    }catch(error){setStatus($('form-status'),vaultReason(error),'error');}
  });
  clearForm();clear();
  if(gate.unlocked())refresh();
  const reload=()=>{if(gate.unlocked()&&!$('editor').open)refresh();};
  window.addEventListener('online',reload);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)reload();});
  credentials.subscribe?.(()=>{clear();if(gate.unlocked())refresh();});
  return {refresh,clear,stop(){gate.stop();forget();for(const side of sides)choose(side,null);}};
}
