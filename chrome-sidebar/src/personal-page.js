import {mountPersonal} from './personal.js';
import {personalOffline} from './personal-offline.js';
import {deviceCredentials} from './cloud-storage.js';
const credentials=deviceCredentials();
export function mountExtensionPersonal(root,options={}){
  return mountPersonal(root,{credentials,offline:personalOffline(),...options});
}
const root=document.getElementById('personal-root');
if(root){
  mountExtensionPersonal(root,{onSettings:()=>location.assign('settings.html')});
}
