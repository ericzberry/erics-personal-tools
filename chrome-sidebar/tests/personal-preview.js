// Local synthetic fixture for Personal information and its document photos. Not
// copied into release builds. The tool, the sealing, the image preparation and
// the device store are the real modules; the passkey and the cloud are not.
import {mountPersonal} from '../src/personal.js';
import {personalOffline,personalImagesOffline} from '../src/personal-offline.js';
import {openSecret} from '../src/secret-vault.js';
const key=await crypto.subtle.importKey('raw',new Uint8Array(32).fill(7),'AES-GCM',false,['encrypt','decrypt']);
const vault={available:()=>true,unlocked:()=>true,touch(){},lock(){},key:async()=>key,open:(id,envelope)=>openSecret(key,id,envelope)};
const PICTURES='/v1/personal-images',cloud={records:new Map(),images:new Map()};
const remote=async(token,url,{method='GET',value}={})=>{
  const pictures=url.startsWith(PICTURES),kept=pictures?cloud.images:cloud.records,id=url.slice((pictures?PICTURES:'/v1/personal').length+1);
  if(method==='GET')return !id||id==='snapshot'?{records:[...kept.values()].map(row=>pictures?{id:row.id,revision:row.revision}:row)}:{record:kept.get(id)};
  if(method==='DELETE'){kept.delete(id);return {ok:true};}
  const row={...value,id,revision:value.operation};kept.set(id,row);
  return {record:pictures?{id,revision:row.revision}:row};
};
const token=`synthetic-${crypto.randomUUID()}`;
mountPersonal(document.getElementById('personal-root'),{vault,credentials:{get:async()=>token},offline:personalOffline({remote}),images:personalImagesOffline({remote})});
globalThis.previewCloud=cloud;
// A synthetic document the size a phone photographs one, for dropping.
globalThis.previewPhoto=async(title,name)=>{
  const canvas=new OffscreenCanvas(4032,2540),context=canvas.getContext('2d');
  context.fillStyle='#dfe7ee';context.fillRect(0,0,4032,2540);
  for(let at=0;at<60000;at++){context.fillStyle=`hsl(${at%360} 40% ${60+at%30}%)`;context.fillRect(Math.random()*4032,Math.random()*2540,9,9);}
  context.fillStyle='#173e37';context.font='bold 190px sans-serif';context.fillText(title,200,400);
  context.font='70px monospace';context.fillText('P<SYNTHETIC<<SPECIMEN<<<<<<<<<<<<<<<<<<<<<<<',200,2300);
  return new File([await canvas.convertToBlob({type:'image/jpeg',quality:.95})],name,{type:'image/jpeg'});
};
