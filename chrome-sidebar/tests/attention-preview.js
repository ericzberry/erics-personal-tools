import {mountAttention} from '../src/attention.js';
import {mountSubscriptions} from '../src/subscriptions.js';
import {normalizeSubscription} from '../src/subscription-data.js';
const credentials={get:async()=>'synthetic-preview-token-at-least-32-characters'};
const vault={unlocked:()=>true,available:()=>true,borrowed:()=>true,touch(){}};
let failed=false;
let records=[{...normalizeSubscription({name:'Synthetic family streaming subscription with a very long name',currency:'USD',amount:19.99,cycle:'monthly',state:'Active',renewal:'2026-09-20',account:'Everyday card',charges:[{on:'2026-07-20',amount:14.99,description:'SYNTHETIC STREAM',source:'July statement'},{on:'2026-08-20',amount:19.99,description:'SYNTHETIC STREAM',source:'August statement'}]}),id:'one',revision:'first'},{...normalizeSubscription({name:'Canceled gym membership',currency:'USD',state:'Canceled',canceledOn:'2026-08-01',charges:[{on:'2026-09-01',amount:40,description:'SYNTHETIC GYM'}]}),id:'two',revision:'first'}];
const store={async request(token,path,options={}){if(failed)throw Error('Synthetic network failure');if(options.method==='DELETE')records=records.filter(r=>r.id!==path.split('/').at(-1));if(options.method==='PUT'){const id=path.split('/').at(-1);records=records.filter(r=>r.id!==id).concat({...normalizeSubscription(options.value),id,revision:crypto.randomUUID()});}return {records};},resolve:async()=>({records})};
const subscriptionsRoot=document.getElementById('subscriptions-preview'),attentionRoot=document.getElementById('attention-preview');
const openSubscriptions=()=>{attentionRoot.hidden=true;subscriptionsRoot.hidden=false;};
const subscriptions=mountSubscriptions(subscriptionsRoot,{credentials,vault,offline:store,remote:async(token,path)=>{
  if(failed)throw Error('Synthetic research failure');
  if(path==='/v1/ai-connections')return {connections:[{id:'test',provider:'openai',name:'Synthetic AI',hasApiKey:true}]};
  if(path.endsWith('/subscription-intake'))return {subscriptions:[{name:'Synthetic cloud storage',currency:'USD',charges:[{on:'2026-08-01',amount:3,description:'SYNTHETIC CLOUD'},{on:'2026-09-01',amount:3,description:'SYNTHETIC CLOUD'}]}]};
  return {research:{checked:'2026-09-14',country:'United States',requirements:'',summary:'Synthetic prices for layout testing.',options:[{name:'Synthetic annual plan',amount:120,currency:'USD',cycle:'annual',url:'https://example.com/pricing',terms:'Pay upfront; no ads. Taxes excluded. Check eligibility.'}]}};
}});
const CARD='11111111-1111-4111-8111-111111111111',inDays=days=>new Date(Date.now()+days*86400000).toISOString().slice(0,10);
const rewards=[{id:CARD,kind:'card',name:'Synthetic Reserve Card',source:'Synthetic Bank',value:'',state:'available',secretHint:'1111',url:'https://example.com/card'},
  {id:'club',kind:'benefit',name:'Synthetic Sky Club Visits',source:'Synthetic Bank',value:'15 visits a year',state:'available',card:CARD,due:inDays(30),notes:'Show the card and a same-day boarding pass at the door.'},
  {id:'gold',kind:'membership',name:'Example Hotels Gold Status with a long benefit name',source:'Synthetic Bank',value:'Gold status',state:'activation',card:CARD}];
const perks=[{id:CARD,subject:'Synthetic Reserve Card',kind:'card',checkedAt:new Date().toISOString(),attemptedAt:new Date().toISOString(),perks:[{name:'Synthetic Sky Club access',sentence:'You can get into Synthetic Sky Clubs if you’re flying Synthetic Airlines the same day',kind:'lounge',url:'https://example.com/club'}]}];
const finance=[{id:'p1',row:'portfolio',number:1,name:'Synthetic Person',kind:1,currency:'USD'},{id:'1-3-1',row:'mark',portfolio:1,class:3,asOf:inDays(-102),amount:5},{id:'1-1-1',row:'mark',portfolio:1,class:1,asOf:inDays(-140),amount:9}];
const attention=mountAttention(attentionRoot,{credentials,vault,context:{perks:{request:async()=>({records:perks})}},stores:{rewards:{request:async()=>({records:rewards})},finance:{request:async()=>({records:finance})},subscriptions:store,reminders:{request:async()=>({records:[{id:'birthday',kind:'Birthday',title:'A birthday with gift ideas waiting',date:'2020-09-20',every:12,notice:14}]})}},onOpen:openSubscriptions});
document.getElementById('show-attention').onclick=()=>{subscriptionsRoot.hidden=true;attentionRoot.hidden=false;attention.refresh();};document.getElementById('show-subscriptions').onclick=openSubscriptions;
document.getElementById('empty').onclick=()=>{records=[];subscriptions.refresh();attention.refresh();};document.getElementById('failure').onclick=()=>{failed=!failed;subscriptions.refresh();attention.refresh();};
