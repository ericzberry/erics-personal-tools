#!/usr/bin/env node
// Agent-operated planning intake: a trust, gift or return read outside the app
// enters through the same validator and revision check the apps use. Records
// name people and amounts, so the file stays out of the repository.
import {readFile} from 'node:fs/promises';
import {token} from '../../finance-intake/api.mjs';
import {CLOUD_URL} from '../../chrome-sidebar/src/cloud-storage.js';
import {normalizePlanning} from '../../chrome-sidebar/src/planning-data.js';
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const [command,arg,...flags]=process.argv.slice(2);
async function call(path='',method='GET',value){
  const response=await fetch(`${CLOUD_URL}/v1/planning${path}`,{method,redirect:'error',signal:AbortSignal.timeout(20000),headers:{Authorization:`Bearer ${token()}`,'Content-Type':'application/json'},...(value?{body:JSON.stringify(value)}:{})});
  if(!response.ok)throw Error(`Planning request failed (${response.status}). ${await response.text()}`);
  return response.json();
}
const label=record=>record.row==='trust'?record.name:record.row==='gift'?`${record.donor} to ${record.to}, ${record.date}`:`${record.donor}, ${record.year} return`;
try{
  if(command==='list'&&!arg){
    const {records}=await call();console.log(JSON.stringify(records.map(record=>({id:record.id,row:record.row,name:label(record),revision:record.revision})),null,2));
  }else if(command==='show'&&ID.test(arg||'')&&!flags.length)console.log(JSON.stringify(await call(`/${arg}`),null,2));
  else if(command==='save'&&arg){
    if(flags.some(flag=>flag!=='--confirm'))throw Error('Unknown option.');
    const input=JSON.parse(await readFile(arg,'utf8'));
    if(!ID.test(input.id||''))throw Error('Give the record a UUID as its id, so saving the file twice cannot make two records.');
    // Validated before anything is sent. Without the revision `show` printed,
    // a save can only create; it never overwrites a record already there.
    const value=normalizePlanning(input),confirm=flags.includes('--confirm');
    console.log(JSON.stringify({id:input.id,row:value.row,name:label(value),...(value.row==='trust'?{terms:Object.keys(value.terms).length+value.other.length,documents:value.docs.length,portfolios:value.portfolios}:{}),writing:confirm}));
    if(confirm){
      const {record}=await call(`/${input.id}`,'PUT',{...value,revision:input.revision??null,operation:crypto.randomUUID()});
      console.log(JSON.stringify({saved:record.id,revision:record.revision}));
    }
  }else throw Error('Usage: node tools-api/scripts/planning.mjs list | show UUID | save FILE [--confirm]');
}catch(error){console.error(error.message||'Could not update planning.');process.exitCode=1;}
