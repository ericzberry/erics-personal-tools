import {mountSubscriptions} from './subscriptions.js';
import {subscriptionsOffline} from './subscriptions-offline.js';
import {cloudRequest,deviceCredentials} from './cloud-storage.js';
import {rewardsOffline} from './rewards-offline.js';
import {programsOffline} from './program-offline.js';
import {walletHoldings} from './recurring-data.js';
import {readCardActivity} from './card-activity.js';
export const mountExtensionSubscriptions=(root,options={})=>mountSubscriptions(root,{credentials:deviceCredentials(),offline:subscriptionsOffline(),remote:cloudRequest,
  wallet:walletHoldings(rewardsOffline(),programsOffline()),readCards:globalThis.chrome?.scripting?readCardActivity:null,...options});
const root=document.getElementById('subscriptions-root');
if(root){mountExtensionSubscriptions(root,{onSettings:()=>location.assign('settings.html')});}
