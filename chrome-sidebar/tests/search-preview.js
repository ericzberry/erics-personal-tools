// The production shell with search over it and Cards & benefits inside it, on
// synthetic stores. `?locked` starts with the vault closed.
import {mountApp} from '../src/components/views.js';
import {initializeNavigation,selectCapability} from '../src/navigation.js';
import {mountSearch} from '../src/search.js';
import {mountRewards} from '../src/rewards-tool.js';
import {mountPurchaseAdvisor} from '../src/purchase-advisor.js';
import {Stack} from '../src/components/ui.js';
import {SEARCH_SOURCES} from '../src/search-data.js';
import {perkDocuments,buyingResearch} from './fixtures/perks.js';
mountApp(document.getElementById('app'));initializeNavigation();
const id=n=>`00000000-0000-4000-8000-00000000000${n}`;
const card=(n,name,digits)=>({id:id(n),kind:'card',name,source:'Synthetic Bank',value:'5x flights',state:'available',secret:'sealed-card',secretHint:digits,revision:'a'});
const rule=(category,rate,condition='',merchant='')=>({category,channel:'Any',merchant,rate,remaining:null,active:true,condition,end:''});
const rewards=[card(1,'Synthetic Platinum','1007'),card(2,'Synthetic Reserve','4242'),
  {id:id(3),kind:'benefit',name:'Coffee credit',value:'$7 per month',source:'Synthetic Platinum',card:id(1),cadence:'monthly',state:'available',remaining:'$3',revision:'a'},
  {id:id(4),kind:'balance',name:'United Airlines MileagePlus',source:'United Airlines',value:'84,210 miles',state:'available',revision:'a'}];
const data={rewards,perks:perkDocuments(rewards),
  travel:[{id:id(1),name:'United MileagePlus',category:'Airline',traveler:'Alex Example',number:'SYN441029'},{id:id(2),name:'Global Entry',category:'Trusted traveler',traveler:'Alex Example',number:'',expires:'2030-01-01'}],
  personal:[{id:id(1),label:'SSN',category:'Identification',person:'Alex Example',hint:'•••• 1234',secret:'sealed'}],
  people:[{id:id(1),name:'Alex Example',role:'Partner',location:'Example City'}],
  subscriptions:[{id:id(1),name:'United Wi-Fi',account:'Example Card',currency:'USD',amount:49,cycle:'monthly',state:'Active',renewal:'2027-01-12'}],
  cards:[{id:id(1),name:'Synthetic Platinum',unit:'cash',base:1,cpp:1,rules:JSON.stringify([rule('Dining',4,'U.S. restaurants'),rule('Groceries',6),rule('Gas',3),rule('Online shopping',5),rule('Online shopping',10,'','Saks')]),source:'https://example.com/terms',checked:'2026-12-01',notes:'',revision:'a'}],
  programs:[{id:'chase-offers',programId:'chase-offers',label:'Chase Offers',listedAt:'2026-12-20',offers:[
    {key:'a',name:'Synthetic Grill',category:'Dining',summary:'Spend $50 or more, get $10 back',card:'Synthetic Reserve',badge:'',dates:'Expires 01/31/2027'},
    {key:'b',name:'Example Hotel Group',category:'Travel',summary:'10% back, up to $40',card:'Synthetic Reserve',badge:'Added',dates:'Expires 01/15/2027'}]}]};
const stores=Object.fromEntries(SEARCH_SOURCES.map(name=>[name,{saved:async()=>data[name]||[],request:async(token,path)=>path.endsWith(id(2))?{record:{number:'SYN-KTN-98'}}:{records:data[name]||[]}}]));
let open=!location.search.includes('locked');
const vault={unlocked:()=>open,available:()=>true,borrowed:()=>true,touch(){},lock(){open=false;},key:async()=>{open=true;},open:async(record,secret)=>secret==='sealed-card'?{number:'4111111111111111',expiry:'01/30'}:{value:'SYN-00-1234'}};
const credentials={get:async()=>'synthetic'};
const remote=async(token,path)=>{await new Promise(r=>setTimeout(r,300));return path.endsWith('purchase-research')?buyingResearch:path.endsWith('card-category')?{merchant:'Dell',category:'Online shopping',channel:'Online',amount:1899,confidence:'high',reason:''}:path.endsWith('/v1/ai-connections')?{connections:[{id:id(9),name:'Synthetic',provider:'openai',hasApiKey:true}]}:{record:null,remaining:0};};
const tool=mountRewards(document.getElementById('rewards-root'),{scope:'cards',credentials,offline:stores.rewards,programs:stores.programs,perks:stores.perks,cards:stores.cards,remote,vault,
  mountPay:node=>mountPurchaseAdvisor(node,{credentials,cards:stores.cards,wallet:stores.rewards,programs:stores.programs,perks:stores.perks,remote,embedded:true})});
const bar=Stack([],{id:'search-tool'});
document.querySelector('#app .area-workspace').before(bar);
mountSearch(bar,{credentials,stores,vault,content:()=>document.querySelector('#app .area-workspace'),
  onOpen:row=>{selectCapability(row.tool);if(row.tool==='rewards')tool.view(row.view,row.query);}});
selectCapability('rewards');await tool.refresh();tool.view(new URL(location.href).searchParams.get('view')||'perks');
