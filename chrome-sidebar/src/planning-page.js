import {mountPlanning} from './planning.js';
import {planningOffline} from './planning-offline.js';
import {financeOffline} from './finance-offline.js';
import {cloudRequest,cloudUpload,cloudDownload,deviceCredentials} from './cloud-storage.js';
import {openFinanceDetails} from './finance-page.js';
const credentials=deviceCredentials();
export function mountExtensionPlanning(root,options={}){
  return mountPlanning(root,{credentials,offline:planningOffline(),finance:financeOffline(),remote:cloudRequest,upload:cloudUpload,download:cloudDownload,
    openFinance:()=>openFinanceDetails(),...options});
}
const root=globalThis.document?.getElementById('planning-root');
if(root)mountExtensionPlanning(root,{onSettings:()=>location.assign('settings.html')});
