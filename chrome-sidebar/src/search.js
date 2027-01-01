import {SearchView,SearchResults} from './components/search.js';
import {setStatus} from './components/ui.js';
import {SEARCH_SOURCES,LOCKED_SOURCES,searchRecords,findRecords,searchGroups} from './search-data.js';
import {sharedVault} from './secret-vault.js';
import {vaultReason} from './vault-gate.js';
// One search over everything saved, above every screen in both hosts. Typing
// puts results where the screen was; clearing the field brings the screen back
// exactly as it was left, because it was only ever hidden.
//
// The device's own copies answer first, so the list is there before the
// network is and with no signal at all; then each store is brought up to date
// once, in the background, for this visit to the field.
const PATHS={perks:'/v1/perks',programs:'/v1/rewards/programs'};
const REVEAL_MS=60000,FRESH_MS=60000;
export function mountSearch(root,{credentials,stores,content,onOpen=()=>{},vault=sharedVault(),clipboard=globalThis.navigator?.clipboard}={}){
  root.replaceChildren(SearchView());
  const field=root.querySelector('#search-all'),results=root.querySelector('#search-results');
  let data={},rows=[],generation=0,readAt=0,timer=null,open=vault.unlocked();
  const shown=new Map(),expanded=new Set();
  const status=(text,tone='')=>setStatus(root.querySelector('#search-status'),text,tone);
  const forget=()=>{shown.clear();clearTimeout(timer);timer=null;};
  const query=()=>field.value.trim();
  function index(){
    open=vault.unlocked();
    const readable=open?data:Object.fromEntries(Object.entries(data).filter(([name])=>!LOCKED_SOURCES.includes(name)));
    rows=searchRecords(readable);
  }
  function render(){
    if(open!==vault.unlocked()){if(open)forget();index();}
    const asking=!!query(),node=typeof content==='function'?content():content;
    // The screen is hidden by a mark on it rather than by `hidden`, which is
    // the host's to set and is how a tool knows it was navigated to.
    node?.classList.toggle('search-covered',asking);
    results.hidden=!asking;
    if(!asking){results.replaceChildren();return;}
    results.replaceChildren(...SearchResults(searchGroups(findRecords(rows,query())),{shown,expanded,locked:!open,
      onOpen:item=>{clear();onOpen(item);},onCopy:copy,onShow:show,onHide:item=>{shown.delete(item.id);render();},
      onMore:key=>{expanded.add(key);render();},onUnlock:unlock}));
  }
  async function unlock(){
    try{await vault.key();status('');}catch(error){status(vaultReason(error),'error');}
    index();render();
  }
  // How each kind of number is opened is its own tool's way: a travel number
  // from the travel store, a sealed value with the passkey.
  async function valueOf(item){
    if(item.value)return item.value;
    if(item.reveal==='travel')return (await stores.travel.request(await credentials.get(),`/v1/travel/${item.id}`)).record.number;
    const sealed=await vault.open(item.id,item.secret);
    if(item.reveal==='card')return sealed.number;
    // A record can hold photos of a document and no number at all.
    if(!sealed.value)throw Error(`${item.title} has no number saved. Open it to see its images.`);
    return sealed.value;
  }
  async function show(item){
    try{
      const value=await valueOf(item);
      if(!query())return;
      shown.set(item.id,item.reveal==='card'?value.replace(/(.{4})/g,'$1 ').trim():value);
      clearTimeout(timer);timer=setTimeout(()=>{forget();render();},REVEAL_MS);
      status('');render();
    }catch(error){status(vaultReason(error),'error');}
  }
  async function copy(item){
    try{
      if(item.value)await clipboard.writeText(item.value);
      // The write starts inside the press, with the value promised to it, so
      // the passkey sheet does not cost Safari the gesture.
      else await clipboard.write([new ClipboardItem({'text/plain':valueOf(item).then(value=>new Blob([value],{type:'text/plain'}))})]);
      status(`Copied ${item.title}`,'success');
    }catch(error){status(error?.name==='NotAllowedError'?vaultReason(error):'Copy failed. Show the number instead.','error');}
    if(open!==vault.unlocked())render();
  }
  async function load(){
    if(Date.now()-readAt<FRESH_MS)return;
    const current=++generation,token=await credentials.get();
    if(!token){if(query())status('Connect this device in Settings.','alert');return;}
    readAt=Date.now();
    const names=SEARCH_SOURCES.filter(name=>stores[name]);
    await Promise.all(names.map(async name=>{try{const saved=await stores[name].saved(token);if(current===generation)data[name]=saved;}catch{/* Its own tool says what is wrong with it. */}}));
    if(current!==generation)return;
    index();render();
    await Promise.all(names.map(async name=>{try{const {records}=await stores[name].request(token,PATHS[name]||`/v1/${name}`);if(current===generation)data[name]=records;}catch{/* The saved copy stands. */}}));
    if(current!==generation)return;
    index();render();
  }
  function clear(){field.value='';expanded.clear();forget();status('');render();}
  field.addEventListener('focus',load);
  field.addEventListener('input',()=>{expanded.clear();status('');load();render();});
  field.addEventListener('keydown',event=>{if(event.key==='Escape')clear();});
  const wipe=()=>{generation++;readAt=0;data={};rows=[];clear();};
  credentials.subscribe?.(wipe);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){forget();render();}else readAt=0;});
  const watch=setInterval(()=>{if(query()&&open!==vault.unlocked())render();},1000);watch?.unref?.();
  return {clear,wipe,focus:()=>field.focus(),refresh:()=>{readAt=0;return load();}};
}
