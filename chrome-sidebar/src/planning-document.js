// Turns a trust document into text on this device. A document with none to
// give — a scan, which is how most signed agreements are kept — comes back as
// `scan`, and the caller sends the file itself to be read.
import {pdfText} from './pdf-text.js';

export const DOCUMENT_TYPES=['.pdf','.docx','.txt','.png','.jpg','.jpeg','.webp'];
export const MAX_DOCUMENT=25_000_000;
// A long agreement with its schedules runs to about 250,000 characters. The
// Worker holds the same ceiling.
export const MAX_DOCUMENT_TEXT=300_000;
// Fewer characters a page than this is a signing stamp over a picture, not a page.
const PAGE_TEXT=400;
const extension=name=>(/\.[a-z0-9]+$/i.exec(name)||[''])[0].toLowerCase();
const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:'’'};

// A Word file is a zip, and the words are in one entry of it. The central
// directory at the end is what says where, because an entry's own header may
// leave its size to be written after it.
export async function docxText(bytes){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),broken=()=>Error('That Word document could not be opened. Save it as a PDF and use that.');
  let end=bytes.length-22;
  while(end>=0&&view.getUint32(end,true)!==0x06054b50)end--;
  if(end<0)throw broken();
  let at=view.getUint32(end+16,true);
  for(let left=view.getUint16(end+10,true);left>0;left--){
    if(at+46>bytes.length||view.getUint32(at,true)!==0x02014b50)throw broken();
    const method=view.getUint16(at+10,true),size=view.getUint32(at+20,true),named=view.getUint16(at+28,true);
    const name=new TextDecoder().decode(bytes.subarray(at+46,at+46+named)),local=view.getUint32(at+42,true);
    if(name==='word/document.xml'){
      const start=local+30+view.getUint16(local+26,true)+view.getUint16(local+28,true);
      const body=bytes.subarray(start,start+size);
      const xml=method===0?new TextDecoder().decode(body)
        :await new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      // Struck text in a marked-up draft is w:delText, which is not w:t.
      return xml.replace(/<w:(?:tab|br)\b[^>]*>/g,'<w:t> </w:t>').replace(/<\/w:p>/g,'<w:t>\n</w:t>')
        .split(/<w:t(?:\s[^>]*)?>/).slice(1).map(part=>part.slice(0,part.indexOf('</w:t>'))).join('')
        .replace(/&#(x?)([0-9a-f]+);/gi,(_,hex,digits)=>String.fromCodePoint(parseInt(digits,hex?16:10)))
        .replace(/&(amp|lt|gt|quot|apos);/g,(_,entity)=>entities[entity]).replace(/\n{3,}/g,'\n\n').trim();
    }
    at+=46+named+view.getUint16(at+30,true)+view.getUint16(at+32,true);
  }
  throw broken();
}
const cut=text=>({kind:'text',text:text.slice(0,MAX_DOCUMENT_TEXT),
  note:text.length>MAX_DOCUMENT_TEXT?`Only the first ${Math.round(MAX_DOCUMENT_TEXT/text.length*100)}% of this document was read.`:''});

// `readStatement` is the shared reader for pictures and plain text. The caller
// hands it over, because the caller is what shows the file it opened (UI-47).
// {kind:'text',text,note} | {kind:'image',image} | {kind:'scan',file}
export async function readPlanningDocument(file,{readStatement}){
  const type=extension(file.name);
  if(!DOCUMENT_TYPES.includes(type))throw Error(`Use ${DOCUMENT_TYPES.join(', ')}.`);
  if(!file.size)throw Error('That file is empty.');
  if(file.size>MAX_DOCUMENT)throw Error(`That file is ${(file.size/1_000_000).toFixed(1)} MB. The limit is ${MAX_DOCUMENT/1_000_000} MB.`);
  if(type==='.docx')return cut(await docxText(new Uint8Array(await file.arrayBuffer())));
  if(type==='.pdf'){
    const result=await pdfText(new Uint8Array(await file.arrayBuffer()),{limit:MAX_DOCUMENT_TEXT+1});
    if(result.needsPassword)throw Error('That PDF needs a password. Use a copy without one.');
    // A page or two of pictures in a typed agreement is its signatures. More
    // pictures than pages of text is a scan with something stamped on it.
    const typed=result.pages>0&&result.text.length/result.pages>=PAGE_TEXT&&result.unread<=result.pages;
    return typed?cut(result.text):{kind:'scan',file};
  }
  const read=await readStatement(file);
  if(read.kind==='image')return {kind:'image',image:read.image.dataUrl};
  if(!read.text.trim())throw Error(read.note||'That file has no text in it.');
  return cut(read.text);
}
