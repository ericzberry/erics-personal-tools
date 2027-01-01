import {travelChanges} from './travel-changes.js';
import {mountRewards} from './rewards-tool.js';
import {rewardsOffline} from './rewards-offline.js';
import {programsOffline} from './program-offline.js';
import {perksOffline} from './perks-offline.js';
import {cardsOffline} from './cards-offline.js';
import {loadRewards} from './rewards-sync.js';
import {cloudRequest,CONNECTION_KEY} from './cloud-storage.js';
import {showRewards,onNavigate,takeRequestedView} from './navigation.js';
import {readOpenAccountPage} from './finance-page-read.js';
import {walletOffline} from './wallet-offline.js';
import {mountPurchaseAdvisor} from './purchase-advisor.js';
import {mountCards} from './cards.js';
import {updateCards,openSetup} from './card-update.js';
const storage=globalThis.chrome?.storage?.local;
const credentials={get:async()=>storage?(await storage.get(CONNECTION_KEY))[CONNECTION_KEY]?.token||'':''};
const offline=rewardsOffline({remote:async(token,path,options)=>{
  if(!options?.method&&storage)return loadRewards(storage,(action,data)=>cloudRequest(token,path,action==='rewards-save'?{method:'PUT',value:data}:{}));
  return cloudRequest(token,path,options);
}});
const programs=programsOffline(),perks=perksOffline();
// The Best card store, so a rate read off a card's own page lands on the card
// the terms belong to. The wallet touches it only when a reading returns a
// rate; the same adapter and the same lock serve Best card itself.
const cards=cardsOffline();
// The wallet's records about itself: bindings, dismissals, point values.
const wallet=walletOffline();
const root=document.getElementById('rewards-root');
const changes=travelChanges(()=>rewardsTool.refresh({quiet:true}),{resource:'rewards'});
window.addEventListener('pagehide',()=>changes.close(),{once:true});
// The page beside the panel is the sidebar's to read; a full tab has no such
// page, and neither has the phone, so neither is given one.
const readPage=globalThis.chrome?.scripting&&document.getElementById('rewards-tool')?options=>readOpenAccountPage(globalThis.chrome,options):null;
const onSettings=()=>document.getElementById('open-settings')?document.getElementById('open-settings').click():location.assign('settings.html');
// The Pay view's two tools, built on the view's first opening: the purchase
// advisor over the card terms, the wallet and the catalogues, and the card
// terms themselves without a second purchase box.
let rates=null;
export const rewardsTool=mountRewards(root,{scope:'cards',credentials,offline,programs,perks,readPage,updateCards:readPage?updateCards:null,setUp:globalThis.chrome?.scripting?openSetup:null,cards,wallet,remote:cloudRequest,onChanged:()=>changes.publish(),onSettings,
  // Rates the advisor found for itself show up in Card rates straight away.
  mountPay:node=>mountPurchaseAdvisor(node,{credentials,cards,wallet:offline,programs,perks,remote:cloudRequest,onSettings,embedded:true,onChanged:()=>{rates?.refresh?.();rewardsTool.refresh({quiet:true});}}),
  mountRates:node=>(rates=mountCards(node,{credentials,offline:cards,wallet:offline,remote:cloudRequest,purchase:false,heading:false,onChanged:()=>rewardsTool.refresh({quiet:true})}))});
// A page opened as `rewards.html?view=pay` — where cards.html and advisor.html
// now send their readers — opens on that view once the wallet has loaded.
const asked=globalThis.location?.href?new URL(globalThis.location.href).searchParams.get('view'):'';
if(asked)rewardsTool.view(asked);
// The sidebar owns the page heading and return navigation.
root.querySelector('h1').hidden=!!document.getElementById('close-rewards');
document.getElementById('close-rewards')?.addEventListener('click',()=>showRewards(false));
// The wallet loads when the panel arrives on it, by whichever route brought it
// there. Its own menu row used to be the only one that loaded it, and it is not
// the only way in: the strip under the header offers "Read your Bonvoy balance"
// beside a program's own site, and lands here — where a wallet that never
// loaded has every control in it disabled, so the reading the strip had just
// offered did nothing when it was pressed, and said nothing either. Only the
// arrival loads it: the panel renders again on every poll of the tab beside it,
// and loading on each of those would be a request a second.
let onScreen=false;
onNavigate(capability=>{
  const arrived=capability==='rewards'&&!onScreen;
  if(arrived)rewardsTool.scope('cards');
  onScreen=capability==='rewards';
  if(arrived){rewardsTool.refresh({quiet:true});const view=takeRequestedView();if(view)rewardsTool.view(view);}
});
if(storage)chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes[CONNECTION_KEY]){rewardsTool.clear();rewardsTool.refresh();}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!document.getElementById('rewards-tool')?.hidden)rewardsTool.refresh({quiet:true});});

if(!document.getElementById('close-rewards'))rewardsTool.refresh();
