// A photo of a document, made ready to seal. It is redrawn on this device, which
// brings a phone photo down to a size worth storing and leaves behind what the
// camera wrote into it — where and when it was taken. The file that was chosen
// is never kept or sent.
import {PERSONAL_IMAGE_BYTES} from './personal-data.js';
export const DOCUMENT_IMAGE_TYPES=['.jpg','.jpeg','.png','.webp'];
export const DOCUMENT_IMAGE_SOURCE_BYTES=25000000;
// Enough to read the small print and the machine-readable lines of a passport.
const EDGES=[2000,1600,1200],QUALITIES=[.86,.76,.66];
export async function prepareDocumentImage(file,{decode=globalThis.createImageBitmap,Canvas=globalThis.OffscreenCanvas}={}){
  let bitmap;
  try{bitmap=await decode(file);}
  catch{throw Error('This image could not be opened. Save it as a JPEG or PNG and try again.');}
  try{
    for(const edge of EDGES){
      const scale=Math.min(1,edge/Math.max(bitmap.width,bitmap.height));
      const canvas=new Canvas(Math.max(1,Math.round(bitmap.width*scale)),Math.max(1,Math.round(bitmap.height*scale)));
      const context=canvas.getContext('2d');
      // A JPEG has no transparency; without this a clear PNG turns black.
      context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(bitmap,0,0,canvas.width,canvas.height);
      for(const quality of QUALITIES){
        const blob=await canvas.convertToBlob({type:'image/jpeg',quality});
        if(blob.size<=PERSONAL_IMAGE_BYTES)return {blob,width:canvas.width,height:canvas.height};
      }
    }
  }finally{bitmap.close?.();}
  throw Error('This image is too detailed to store. Crop it to the document and try again.');
}
