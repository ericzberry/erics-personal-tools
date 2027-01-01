// Local synthetic fixture for the Taxes states. Not copied into release builds.
// The tool, its components and its styles are the real modules; only Drive, the
// reading and the dropped file are synthetic, so the states a person actually
// meets can be inspected at sidebar and page widths without a Google account.
import {mountTaxes} from '../src/taxes.js';
import {rc4Locked} from './fixtures/locked-pdf.js';

const token='synthetic-preview-token-at-least-32-characters';
const credentials={get:async()=>token};
const FILED=[
  {id:'synthetic-1099',name:'Form 1099 - Schwab.pdf',modifiedTime:'2026-02-14T00:00:00.000Z',size:184000,webViewLink:'#'},
  {id:'synthetic-k1',name:'K-1 - Averin Capital Fund I, LP.pdf',modifiedTime:'2026-03-02T00:00:00.000Z',size:2240000,webViewLink:'#'}
];
// From 2026 a year is divided by taxpayer, so the list is a run of rows under
// the name they belong to.
const GROUPS=[
  {name:'Eric & Ariana Berry',folderId:'a',files:[],groups:[
    {name:'Filings',folderId:'a1',files:[
      {name:'Return - Federal - Eric & Ariana Berry.pdf',webViewLink:'#'},
      {name:'Return - New York - Eric & Ariana Berry.pdf',webViewLink:'#'}]},
    {name:'Payments',folderId:'a2',files:[
      {name:'Estimated payment - Q3 Federal - Eric & Ariana Berry.pdf',webViewLink:'#'},
      {name:'Proof of payment - Q3 New York - Eric & Ariana Berry.pdf',webViewLink:'#'}]},
    {name:'Supporting Documents',folderId:'a3',files:[
      {name:'Form 1099 - Schwab.pdf',webViewLink:'#'},
      {name:'K-1 - Averin Capital Fund I, LP.pdf',webViewLink:'#'}]}]},
  {name:'Berry EA 2024 Family Trust',folderId:'b',files:[],groups:[
    {name:'Filings',folderId:'b1',files:[
      {name:'Return - Federal - Berry EA 2024 Family Trust.pdf',webViewLink:'#'}]},
    {name:'Supporting Documents',folderId:'b2',files:[
      {name:'K-1 - Averin Capital Fund I, LP.pdf',webViewLink:'#'}]}]}
];
// One synthetic Worker per state, so the states can sit side by side.
const api=({connected=true,filed=FILED,groups=[],existing=null}={})=>async(_token,path,options={})=>{
  if(path==='/v1/drive/status')return {connected,account:connected?'owner@example.com':'',configured:true,folderId:'synthetic'};
  if(path==='/v1/drive/filed?year=all')return {years:[
    {year:'2026',files:[],groups:GROUPS},
    {year:'2025',files:[...filed,{id:'synthetic-vista',name:'Estimated K1 - Vista Equity Partners Fund VII, L.P.pdf',webViewLink:'#'}],groups:[]},
    {year:'2024',files:[{id:'synthetic-vista-24',name:'K-1 - Vista.pdf',webViewLink:'#'},{id:'synthetic-schwab-24',name:'1099-DIV - Schwab.pdf',webViewLink:'#'}],groups:[]}]};
  if(path.startsWith('/v1/drive/filed'))return {year:'2025',files:filed,groups};
  if(path==='/v1/ai-connections')return {connections:[{id:'synthetic','name':'Synthetic model',provider:'openai',hasApiKey:true}]};
  if(path.endsWith('/tax-intake'))return {type:'1099',issuer:'Schwab',year:'2025',confidence:'high',reason:'Read off the form header.'};
  if(path==='/v1/drive/plan')return {ticket:'synthetic',year:options.value.year,name:'Form 1099 - Schwab.pdf',folder:{id:'f',created:false},
    existing,keepBothName:'Form 1099 - Schwab (2).pdf'};
  return {};
};
const upload=async()=>({filed:{name:'Form 1099 - Schwab.pdf',year:'2025',id:'x',webViewLink:'#',size:184000,modifiedTime:'2026-09-11T00:00:00.000Z'},replaced:false});
// A divided year, so the folder the status line links is the longest it gets.
const uploadDivided=async()=>({filed:{name:'Return - Federal - Berry 2020 Irrevocable Family Trust.pdf',year:'2026',
  path:['2026','Berry 2020 Irrevocable Family Trust','Filings'],id:'x',webViewLink:'#',size:184000,modifiedTime:'2026-09-11T00:00:00.000Z'},replaced:false});
// A dropped document, built here so the drop zone can be exercised without a
// file picker. Text rather than PDF, so the on-device extraction succeeds and
// the states after it can be seen.
const syntheticDocument=()=>new File(
  [new Blob(['2025 Form 1099-DIV\nPayer: Synthetic Brokerage\nRecipient: Test owner\nTotal ordinary dividends 1,284.00\n'.repeat(6)],{type:'text/plain'})],
  'statement-download.txt',{type:'text/plain'});

const root=document.getElementById('tax-states');
// A locked document, built the way a preparer's software locks one, so the
// state a person actually meets can be seen rather than imagined.
const lockedDocument=()=>new File([rc4Locked()],'2025 Return.pdf',{type:'application/pdf'});
const states=[
  ['Drive not connected',{connected:false,filed:[]}],
  ['Connected, nothing dropped',{}],
  ['Document read, ready to file',{},'drop'],
  ['That name is already filed',{existing:{name:'Form 1099 - Schwab.pdf',modifiedTime:'2026-02-14T00:00:00.000Z',size:184000}},'conflict'],
  ['A return, named from who filed it and where',{},'return'],
  ['Filed, and its folder opens from the line that says so',{upload:uploadDivided},'filed'],
  ['The document needs a password',{},'locked'],
  ['A year divided by taxpayer and by what a document is for',{filed:[],groups:GROUPS}],
  ['A filed row dragged to the page beside the panel, and not handed over',{handOff:true},'handoff'],
  ['Searching every year for what was filed',{},'search'],
  ['A search that finds nothing',{},'search-none']
];
for(const [label,options,step] of states){
  const heading=document.createElement('h2');
  heading.textContent=`Synthetic state · ${label}`;
  heading.style.cssText='font:600 12px/1.4 system-ui;margin:20px 0 8px;color:#666';
  const host=document.createElement('div');
  root.append(heading,host);
  // The side panel's hand-off, answered at once with the failure it can report.
  const handOff=options.handOff?(_event,offer)=>offer.onResult({accepted:false,error:'That document is no longer in the tax folder.'}):null;
  const tool=mountTaxes(host,{credentials,remote:api(options),upload:options.upload||upload,openExternal:()=>true,
    download:async()=>new File(['%PDF'],'synthetic.pdf',{type:'application/pdf'}),handOff});
  if(step==='search'||step==='search-none'){
    await tool.refresh();
    host.querySelector('#taxes-filed-panel').open=true;
    const search=host.querySelector('#taxes-search');
    search.value=step==='search'?'k1 vista':'brokerage 2019';
    search.dispatchEvent(new Event('input',{bubbles:true}));
    await new Promise(resolve=>setTimeout(resolve,200));
  }else if(step==='handoff'){
    await tool.refresh();
    host.querySelector('#taxes-filed-panel').open=true;
    host.querySelector('.tax-filed-row').dispatchEvent(new Event('dragstart',{bubbles:true}));
  }else if(step){
    await tool.refresh();
    // Drive the drop the way a person would, through the shared file-drop path.
    const zone=host.querySelector('#taxes-drop');
    const dropped=step==='locked'?lockedDocument():syntheticDocument();
    zone.dispatchEvent(Object.assign(new Event('drop',{bubbles:true,cancelable:true}),{dataTransfer:{files:[dropped]}}));
    await new Promise(resolve=>setTimeout(resolve,300));
    if(step==='conflict'||step==='filed')host.querySelector('#taxes-file-actions button')?.click();
    if(step==='return'){
      const type=host.querySelector('#taxes-type');
      type.value='return';type.dispatchEvent(new Event('change',{bubbles:true}));
      const who=host.querySelector('#taxes-taxpayer');
      who.value='ea-2024';
      const where=host.querySelector('#taxes-jurisdiction');
      where.value='federal';where.dispatchEvent(new Event('change',{bubbles:true}));
      host.querySelector('#taxes-year').value='2026';
      where.dispatchEvent(new Event('change',{bubbles:true}));
    }
    await new Promise(resolve=>setTimeout(resolve,200));
  }
}

// --- History: the store is memory, and the vault answers open.
const {normalizeTaxFigures,taxRecordId,lineFor}=await import('../src/tax-history-data.js');
const DOLLARS=[['2022',.7],['2023',.9],['2024',1.15],['2025',1]].flatMap(([year,scale])=>[
  ['1099','Schwab',{ordinary_dividends:18400,qualified_dividends:15250,interest:6210.44,long_term_gain:year==='2023'?-22140:41877.12}],
  ['k1','Averin Capital Fund I, LP',{interest:1820,long_term_gain:96500.5,business_income:-12840}],
  ['k1','Vista Equity Partners Fund VII, LP',{ordinary_dividends:5120,long_term_gain:38200},'estimate'],
  ['1098','Synthetic Home Lending',{mortgage_interest:31400}],
  ['return','Federal',{federal_agi:512000,federal_total_tax:128400}]
].map(([type,source,amounts,status])=>({year,type,source,status,amounts,scale})));
const record=async({year,type,source,status,amounts,scale,copy=''},check='')=>{
  const file=`synthetic-${year}-${type}-${source.replace(/[^A-Za-z]/g,'')}${copy}`;
  return {...normalizeTaxFigures({file,name:`${status==='estimate'?'Estimated ':''}${type==='k1'?'K-1':type==='return'?'Return':type} - ${source}.pdf`,year,type,source,status,taxpayer:'berry',check,
    figures:Object.entries(amounts).flatMap(([id,dollars])=>lineFor(id)?[[lineFor(id).code,Math.round(dollars*scale*100)]]:[])}),id:await taxRecordId(file),revision:'1'};
};
const all=await Promise.all(DOLLARS.map(one=>record(one)));
all.push(await record({year:'2024',type:'k1',source:'Vista Equity Partners Fund VII, LP',copy:'final',amounts:{ordinary_dividends:5300},scale:1},'Not printed as one amount: Dividends.'));
const states2=[['History, nothing read yet',[]],['History by year',all],['History, one year open',all,'open'],['History, editing a document',all,'edit'],['History, reading',[],'read'],['History, locked',all,'locked']];
for(const [label,records,step] of states2){
  const heading=document.createElement('h2');heading.textContent=`Synthetic state · ${label}`;
  heading.style.cssText='font:600 12px/1.4 system-ui;margin:20px 0 8px;color:#666';
  const host=document.createElement('div');host.dataset.state=step||label;root.append(heading,host);
  const base=api({});
  mountTaxes(host,{credentials,upload,
    remote:async(key,path,options)=>path.endsWith('/tax-figures')?new Promise(()=>{}):base(key,path,options),
    download:async()=>syntheticDocument(),
    figures:{request:async()=>({records,syncMessage:''})},
    vault:{unlocked:()=>step!=='locked',available:()=>true,touch(){},lock(){},key:async()=>{}}});
  host.querySelector('#taxes-tabs-history-tab')?.click();
  await new Promise(resolve=>setTimeout(resolve,150));
  if(step==='open'){host.querySelector('.tax-group>summary').click();await new Promise(resolve=>setTimeout(resolve,50));host.querySelector('.tax-group-row>summary').click();}
  if(step==='edit')host.querySelector('#tax-history-check .row-action').click();
  if(step==='read')host.querySelector('#tax-history-actions button').click();
}
