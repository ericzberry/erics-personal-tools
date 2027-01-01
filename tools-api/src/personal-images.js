import {normalizePersonalImage,personalImageId,PERSONAL_IMAGE_SEALED_MAX} from '../../chrome-sidebar/src/personal-data.js';
// Photos of documents in Personal information. Each arrives sealed by the device
// vault and is stored as it arrives: the Worker has no key for it, and sealing
// it a second time would only make a large row larger. The list names what is
// held without sending it, so a device downloads only what it does not have.
const fail=(status,message)=>{throw {status,message};};
const PATH=/^\/v1\/personal-images\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\/(front|back)$/;
const OPERATION=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const describe=row=>({id:personalImageId(row.record_id,row.side),revision:row.revision,updatedAt:row.updated_at});
export async function personalImages(request,env,readValue,json){
  const path=new URL(request.url).pathname;
  if(path==='/v1/personal-images'){
    if(request.method!=='GET')return json({error:'Method not allowed.'},405);
    const {results}=await env.DB.prepare('SELECT record_id, side, revision, updated_at FROM personal_images').all();
    return json({records:results.map(describe)});
  }
  const match=PATH.exec(path);
  if(!match)return json({error:'Not found.'},404);
  if(!['GET','PUT','DELETE'].includes(request.method))return json({error:'Method not allowed.'},405);
  const [,record,side]=match;
  if(request.method==='GET'){
    const row=await env.DB.prepare('SELECT * FROM personal_images WHERE record_id = ? AND side = ?').bind(record,side).first();
    if(!row)fail(404,'Image not found. Refresh your records.');
    return json({record:{...describe(row),image:row.image}});
  }
  const previous=await env.DB.prepare('SELECT record_id, side, revision, updated_at FROM personal_images WHERE record_id = ? AND side = ?').bind(record,side).first();
  const input=JSON.parse(await readValue(request,PERSONAL_IMAGE_SEALED_MAX+2048));
  // Already gone is what a delete asked for: deleting the record takes its
  // photos with it, and the device then asks for each by name.
  if(request.method==='DELETE'&&!previous)return json({ok:true});
  const operation=request.method==='PUT'&&OPERATION.test(input.operation??'')&&input.operation!==input.revision?input.operation:null;
  if(operation&&previous?.revision===operation)return json({record:describe(previous)});
  if((previous?.revision??null)!==(input.revision??null))fail(409,'This image changed on another device. Refresh before trying again.');
  if(request.method==='DELETE'){
    const result=await env.DB.prepare('DELETE FROM personal_images WHERE record_id = ? AND side = ? AND revision = ?').bind(record,side,previous.revision).run();
    if(!result.meta.changes)fail(409,'This image changed. Refresh before deleting.');
    return json({ok:true});
  }
  const {image}=normalizePersonalImage(input);
  const row={record_id:record,side,revision:operation??crypto.randomUUID(),updated_at:new Date().toISOString()};
  const result=previous
    ?await env.DB.prepare('UPDATE personal_images SET image = ?, revision = ?, updated_at = ? WHERE record_id = ? AND side = ? AND revision = ?').bind(image,row.revision,row.updated_at,record,side,previous.revision).run()
    :await env.DB.prepare('INSERT INTO personal_images (record_id, side, image, revision, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(record_id, side) DO NOTHING').bind(record,side,image,row.revision,row.updated_at).run();
  if(!result.meta.changes)fail(409,'This image changed. Refresh before saving.');
  return json({record:describe(row)});
}
// Deleting a record deletes the photos of it, whichever app asked — one that
// predates photos included. Only once the record itself is gone.
export const forgetPersonalImages=(env,record)=>env.DB.prepare('DELETE FROM personal_images WHERE record_id = ? AND NOT EXISTS (SELECT 1 FROM personal_records WHERE id = ?)').bind(record,record).run();
