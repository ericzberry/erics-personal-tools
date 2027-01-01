import {mountAttention} from './attention.js';
import {attentionStores,attentionContext} from './attention-stores.js';
import {deviceCredentials} from './cloud-storage.js';
import {CAPABILITIES} from './capabilities.js';
export const mountExtensionAttention=(root,options={})=>mountAttention(root,{credentials:deviceCredentials(),stores:attentionStores(),context:attentionContext(),onOpen:tool=>location.assign(CAPABILITIES.find(c=>c.id===tool).href),...options});
const root=document.getElementById('attention-root');
if(root){mountExtensionAttention(root,{onSettings:()=>location.assign('settings.html')});}
