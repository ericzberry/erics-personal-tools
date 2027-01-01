import {offlineResource} from './offline-resource.js';
import {encryptedDeviceStore} from './offline-storage.js';
import {cloudRequest} from './cloud-storage.js';
import {normalizePersonal,normalizePersonalImage,PERSONAL_IMAGES_PATH,PERSONAL_IMAGE_SEALED_MAX} from './personal-data.js';
// The sealed envelope is carried to the device so a record can be opened with
// the passkey while offline, without a request that would reveal which record
// was read.
export const personalOffline=(options={})=>offlineResource({resource:'personal',path:'/v1/personal',store:encryptedDeviceStore(),remote:cloudRequest,normalize:normalizePersonal,metadata:record=>record,...options});

// The sealed photos, kept on the device the same way. They are the one kind of
// record too heavy to download whole on every visit, so the snapshot is put
// together here: the cloud is asked what it holds, and only a photo this device
// does not already have at that revision is fetched.
export function personalImagesOffline({store=encryptedDeviceStore(),remote=cloudRequest,...options}={}){
  const resource='personal-images',path=PERSONAL_IMAGES_PATH;
  const fetchImages=async(token,url,request={})=>{
    if(url!==`${path}/snapshot`)return remote(token,url,{...request,maxBytes:PERSONAL_IMAGE_SEALED_MAX+2048,timeoutMs:120000});
    const {records}=await remote(token,path);
    const held=new Map(((await store.read(resource,token))?.cloud||[]).map(record=>[record.id,record]));
    const current=[];
    for(const entry of records){
      const saved=held.get(entry.id);
      current.push(saved?.revision===entry.revision?saved:(await remote(token,`${path}/${entry.id}`,{timeoutMs:120000})).record);
    }
    return {records:current};
  };
  return offlineResource({resource,path,store,remote:fetchImages,normalize:normalizePersonalImage,metadata:record=>record,...options});
}
