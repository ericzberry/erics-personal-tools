// What the filed tax documents say, as figures: the lines a document can state,
// the record one document becomes, which figures count, and how they are added
// up by year, by asset, by type or by taxpayer. No DOM and no network, because
// the device and the Worker both answer to it.
import {TAX_DOCUMENT_TYPES,TAX_TAXPAYERS,taxTypeFor,taxTypeLabel,taxpayerFor,taxpayerLabel,jurisdictionFor,jurisdictionLabel,
  quarterFor,quarterLabel,taxTypeFromName,cleanName,extensionOf,MAX_ISSUER} from './tax-data.js';

// A figure is stored as a code and whole cents, so a line can be renamed here
// without touching a stored record. Codes are never reused.
//
// `kind` is which question the line answers, and only lines of one kind are
// ever added together. `aside` marks a line that is shown but never added: a
// qualified dividend is already inside the ordinary dividends, tax-exempt
// interest is not taxable income, and a voucher is what was due, not what was
// paid. Nothing on a return is added to anything.
export const TAX_KINDS=[
  {id:'income',label:'Income',adds:true},
  {id:'deductions',label:'Deductions',adds:true},
  {id:'paid',label:'Tax paid',adds:true},
  {id:'returns',label:'Returns',adds:false}
];
export const kindFor=id=>TAX_KINDS.find(kind=>kind.id===id)||null;
export const TAX_LINES=[
  {code:1,id:'wages',label:'Wages',kind:'income'},
  {code:2,id:'interest',label:'Interest',kind:'income'},
  {code:3,id:'tax_exempt_interest',label:'Tax-exempt interest',kind:'income',aside:true},
  {code:4,id:'ordinary_dividends',label:'Dividends',kind:'income'},
  {code:5,id:'qualified_dividends',label:'Qualified dividends',kind:'income',aside:true},
  {code:6,id:'short_term_gain',label:'Short-term gains',kind:'income'},
  {code:7,id:'long_term_gain',label:'Long-term gains',kind:'income'},
  {code:8,id:'business_income',label:'Business income',kind:'income'},
  {code:9,id:'rental_income',label:'Rental real estate',kind:'income'},
  {code:10,id:'guaranteed_payments',label:'Guaranteed payments',kind:'income'},
  {code:11,id:'royalties',label:'Royalties',kind:'income'},
  {code:12,id:'section_1231_gain',label:'Section 1231 gains',kind:'income'},
  {code:13,id:'retirement_income',label:'Retirement distributions',kind:'income'},
  {code:14,id:'other_income',label:'Other income',kind:'income'},
  {code:30,id:'other_deductions',label:'Fund deductions',kind:'deductions'},
  {code:31,id:'investment_interest',label:'Investment interest',kind:'deductions'},
  {code:32,id:'mortgage_interest',label:'Mortgage interest',kind:'deductions'},
  {code:33,id:'property_tax',label:'Property tax',kind:'deductions'},
  {code:34,id:'charitable',label:'Charitable gifts',kind:'deductions'},
  {code:35,id:'foreign_tax',label:'Foreign tax',kind:'deductions'},
  {code:40,id:'federal_withheld',label:'Federal withheld',kind:'paid'},
  {code:41,id:'state_withheld',label:'State withheld',kind:'paid'},
  {code:42,id:'federal_estimate_paid',label:'Federal estimates',kind:'paid'},
  {code:43,id:'ny_estimate_paid',label:'New York estimates',kind:'paid'},
  {code:44,id:'federal_estimate_due',label:'Federal vouchers',kind:'paid',aside:true},
  {code:45,id:'ny_estimate_due',label:'New York vouchers',kind:'paid',aside:true},
  {code:60,id:'federal_agi',label:'Federal adjusted gross income',kind:'returns'},
  {code:61,id:'federal_taxable_income',label:'Federal taxable income',kind:'returns'},
  {code:62,id:'federal_total_tax',label:'Federal total tax',kind:'returns'},
  {code:63,id:'federal_payments',label:'Federal payments',kind:'returns'},
  {code:64,id:'federal_overpaid',label:'Federal overpaid',kind:'returns'},
  {code:65,id:'federal_owed',label:'Federal owed',kind:'returns'},
  {code:70,id:'ny_agi',label:'New York adjusted gross income',kind:'returns'},
  {code:71,id:'ny_taxable_income',label:'New York taxable income',kind:'returns'},
  {code:72,id:'ny_total_tax',label:'New York total tax',kind:'returns'},
  {code:73,id:'ny_payments',label:'New York payments',kind:'returns'},
  {code:74,id:'ny_overpaid',label:'New York overpaid',kind:'returns'},
  {code:75,id:'ny_owed',label:'New York owed',kind:'returns'}
];
const BY_CODE=new Map(TAX_LINES.map(line=>[line.code,line])),BY_ID=new Map(TAX_LINES.map(line=>[line.id,line]));
export const lineFor=key=>BY_CODE.get(key)||BY_ID.get(key)||null;

// What each type of document can state. A figure outside its type's list is a
// misreading, and the editor offers only these boxes.
const LINES_BY_TYPE={
  k1:['business_income','rental_income','guaranteed_payments','interest','tax_exempt_interest','ordinary_dividends','qualified_dividends',
    'royalties','short_term_gain','long_term_gain','section_1231_gain','other_income','other_deductions','investment_interest','charitable',
    'foreign_tax','federal_withheld','state_withheld'],
  '1099':['interest','tax_exempt_interest','ordinary_dividends','qualified_dividends','short_term_gain','long_term_gain','royalties','rental_income',
    'retirement_income','other_income','investment_interest','foreign_tax','federal_withheld','state_withheld'],
  w2:['wages','federal_withheld','state_withheld'],
  '1098':['mortgage_interest','property_tax'],
  'property-tax':['property_tax'],
  charitable:['charitable'],
  'estimated-payment':['federal_estimate_due','ny_estimate_due'],
  'payment-proof':['federal_estimate_paid','ny_estimate_paid'],
  return:TAX_LINES.filter(line=>line.kind==='returns').map(line=>line.id)
};
export const linesFor=type=>(LINES_BY_TYPE[type]||[]).map(lineFor);
export const TAX_FIGURE_TYPES=TAX_DOCUMENT_TYPES.filter(type=>LINES_BY_TYPE[type.id]||type.id==='other');
const readable=type=>TAX_FIGURE_TYPES.some(one=>one.id===type);

export const TAX_STATUSES=[{id:'final',label:'Final'},{id:'estimate',label:'Estimate'},{id:'corrected',label:'Corrected'}];
const statusFor=id=>TAX_STATUSES.find(status=>status.id===id)||null;

const fail=message=>{throw Object.assign(Error(message),{status:400});};
const text=(value,limit)=>cleanName(value).slice(0,limit);
const sentence=value=>String(value??'').replace(/\s+/g,' ').trim().slice(0,240);
const MAX_CENTS=1e13;
const validYear=value=>/^(19|20)\d{2}$/.test(String(value??'').trim());

// One filed document's figures. `file` is Drive's id for it and `print` is what
// Drive says its contents are, so a document replaced in Drive is one that has
// not been read. `check` is why a person should look at it, empty when nothing
// needs looking at.
export function normalizeTaxFigures(input={}){
  const file=String(input.file??'');
  if(!/^[A-Za-z0-9_-]{10,200}$/.test(file))fail('Choose a filed document.');
  const type=String(input.type??'');
  if(!readable(type))fail('Choose a document type.');
  const year=String(input.year??'').trim();
  if(!validYear(year))fail('Enter a four-digit tax year.');
  const taxpayer=String(input.taxpayer??'');
  if(taxpayer&&!taxpayerFor(taxpayer))fail('Choose whose document this is.');
  const allowed=new Set(linesFor(type).map(line=>line.code));
  const figures=new Map();
  for(const pair of Array.isArray(input.figures)?input.figures:[]){
    const [code,cents]=Array.isArray(pair)?pair:[];
    if(!allowed.has(code))continue;
    if(!Number.isSafeInteger(cents)||Math.abs(cents)>MAX_CENTS)fail(`${lineFor(code).label} is not an amount.`);
    if(cents)figures.set(code,cents);
  }
  return {file,print:text(input.print,64),name:text(input.name,200),year,taxpayer,type,
    source:text(input.source,MAX_ISSUER),account:String(input.account??'').replace(/[^A-Za-z0-9]/g,'').slice(-4),
    quarter:quarterFor(input.quarter)?.id||'',status:statusFor(input.status)?.id||'final',
    figures:[...figures].sort((a,b)=>a[0]-b[0]),check:sentence(input.check)};
}

// One record per document whichever device reads it: the id is worked out from
// Drive's own, in the shape the record store keeps.
export async function taxRecordId(file){
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`tax:${file}`)));
  const hex=[...digest.slice(0,16)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}

// --- What there is to read
// Every filed document with the year and the taxpayer its folders give it.
export function filedDocuments(years=[]){
  const who=name=>TAX_TAXPAYERS.find(one=>one.label===name)?.id||'';
  return years.flatMap(year=>{
    const of=(files,taxpayer)=>(files||[]).map(file=>({...file,year:year.year,taxpayer}));
    return [...of(year.files,''),...(year.groups||[]).flatMap(group=>[...of(group.files,who(group.name)),
      ...(group.groups||[]).flatMap(inner=>of(inner.files,who(group.name)))])];
  });
}
const OPENS=new Set(['.pdf','.csv','.tsv','.txt','.xlsx','.png','.jpg','.jpeg','.webp','.gif','.bmp','']);
// A name ending in something that is not an extension — "K-1 - Averin Capital
// Fund I, LP" kept as a Google Doc — has none.
const extension=name=>{const found=extensionOf(name);return /^\.(pdf|csv|tsv|txt|xlsx?|docx?|pptx?|png|jpe?g|webp|gif|bmp|heic|zip|eml|msg|html?)$/.test(found)?found:'';};
export const unreadDocuments=(documents,records)=>{
  const held=new Map(records.filter(record=>!record.deleting).map(record=>[record.file,record]));
  return documents.filter(file=>file.id&&readable(taxTypeFromName(file.name))&&OPENS.has(extension(file.name))
    &&(!held.has(file.id)||!!file.print&&held.get(file.id).print!==file.print));
};

// --- What is sent to be read
// Identity numbers are no part of any figure, so they never leave the device.
export const withoutIdentity=value=>String(value)
  .replace(/(?<![\d-])\d{3}([- ])\d{2}\1\d{4}(?![\d-])/g,'[SSN]').replace(/(?<![\d-])\d{2}-\d{7}(?![\d-])/g,'[EIN]');

// A fund's K-1 package runs to forty pages and a return to hundreds, and the
// figures sit on a few of them. The opening is always sent, because it says
// whose document this is; the rest of the room goes to the passages that name
// the lines this type of document states, in the order they were printed.
const PASSAGES={
  k1:[/schedule k-?1/i,/ordinary business income/i,/net rental/i,/guaranteed payment/i,/interest income/i,/ordinary dividends/i,/qualified dividends/i,
    /short-term capital/i,/long-term capital/i,/section 1231/i,/other income/i,/other deductions/i,/investment interest/i,/foreign tax/i,/tax-exempt/i,/part iii/i],
  return:[/adjusted gross income/i,/taxable income/i,/total tax\b/i,/total payments/i,/amount you owe|amount owed|tax due|balance due/i,/overpa(id|yment)/i,
    /form 1040\b|form 1041\b|IT-201|IT-203|IT-205/i],
  other:[/total/i,/dividends/i,/interest/i,/gain/i,/withheld/i,/proceeds/i,/tax/i,/summary/i]
};
export const MAX_FIGURE_TEXT=26000;
const PASSAGE=1600;
export function taxPassages(value,type='other',limit=MAX_FIGURE_TEXT){
  const whole=withoutIdentity(value).trim();
  if(whole.length<=limit)return {text:whole,trimmed:false};
  const chunks=[];
  let current='';
  for(const line of whole.split('\n').flatMap(one=>one.match(/.{1,1600}/g)||[''])){
    if(current&&current.length+line.length+1>PASSAGE){chunks.push(current);current='';}
    current+=`${current?'\n':''}${line}`;
  }
  if(current)chunks.push(current);
  const patterns=PASSAGES[type]||PASSAGES.other;
  const score=chunk=>{
    const named=patterns.filter(pattern=>pattern.test(chunk)).length;
    // Instructions name every line and state none of them.
    const amounts=Math.min(12,(chunk.match(/\d[\d,]*\.\d{2}\b|\d{1,3}(,\d{3})+|\(\d+\)/g)||[]).length);
    return named*(amounts?3:0.5)+amounts*0.5;
  };
  const kept=new Set([0]);
  let used=chunks[0].length;
  for(const {at,size} of chunks.map((chunk,at)=>({at,size:chunk.length+7,score:score(chunk)})).slice(1).sort((a,b)=>b.score-a.score||a.at-b.at)){
    if(used+size>limit)continue;
    kept.add(at);used+=size;
  }
  return {text:[...kept].sort((a,b)=>a-b).map((at,index,all)=>`${index&&all[index-1]!==at-1?'[…]\n':''}${chunks[at]}`).join('\n'),trimmed:true};
}

// --- What came back
// Amounts are checked against the text they were read from. One that is not
// printed there may be a sum of two that are, or may be invented, and the
// difference is a person's to see.
const digitsOf=value=>String(value).replace(/[,$\s]/g,'');
export function printed(cents,source){
  const whole=Math.floor(Math.abs(cents)/100),part=Math.abs(cents)%100,pad=String(part).padStart(2,'0');
  const pattern=part?`${whole||'0?'}\\.${pad}`:`${whole}(?:\\.(?:00)?)?`;
  return source.split(/\s+/).some(word=>new RegExp(`^\\D*${pattern}\\D*$`).test(digitsOf(word)));
}
export function parseFigureReading(value={}){
  const type=readable(value?.type)?value.type:'other';
  const stated=value?.figures&&typeof value.figures==='object'&&!Array.isArray(value.figures)?value.figures:{};
  const figures=linesFor(type).flatMap(line=>{
    const amount=stated[line.id];
    if(typeof amount!=='number'||!Number.isFinite(amount))return [];
    const cents=Math.round(amount*100);
    return cents&&Math.abs(cents)<=MAX_CENTS?[[line.code,cents]]:[];
  });
  return {type,figures,
    issuer:text(value?.issuer,MAX_ISSUER),year:validYear(value?.year)?String(value.year).trim():'',
    taxpayer:taxpayerFor(String(value?.taxpayer??''))?.id||'',jurisdiction:jurisdictionFor(String(value?.jurisdiction??''))?.id||'',
    quarter:quarterFor(String(value?.quarter??'').toLowerCase())?.id||'',status:statusFor(value?.status)?.id||'final',
    account:String(value?.account??'').replace(/[^A-Za-z0-9]/g,'').slice(-4),note:text(value?.note,160)};
}
const OWN=new Set(['return','estimated-payment','payment-proof']);
// The record a reading proposes. The folder settles the year and, where there
// is one, the taxpayer: both were decided when the document was filed. What
// the reading and the folder disagree about is a reason to look.
export function recordFrom(reading,document,source=''){
  const taxpayer=document.taxpayer||reading.taxpayer;
  const unseen=source?reading.figures.filter(([,cents])=>!printed(cents,source)).map(([code])=>lineFor(code).label):[];
  const check=[
    reading.note,
    reading.year&&reading.year!==document.year?`The document says ${reading.year}.`:'',
    reading.figures.length&&!taxpayer?'Whose it is wasn’t clear.':'',
    unseen.length?`Not printed as one amount: ${unseen.join(', ')}.`:'',
    !reading.figures.length&&LINES_BY_TYPE[reading.type]?'No figures were found.':''
  ].filter(Boolean).join(' ');
  return normalizeTaxFigures({file:document.id,print:document.print,name:document.name,year:document.year,taxpayer,type:reading.type,
    source:OWN.has(reading.type)?jurisdictionLabel(reading.jurisdiction)||'Federal and New York':reading.issuer,
    account:reading.account,quarter:reading.quarter,status:reading.status,figures:reading.figures,check});
}
// A document nothing could be read from: kept, so it is asked about once and
// not read again on every press.
export const unreadableRecord=(document,reason)=>normalizeTaxFigures({file:document.id,print:document.print,name:document.name,year:document.year,
  taxpayer:document.taxpayer,type:taxTypeFromName(document.name),check:reason});

// --- Which figures count
const key=value=>String(value).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'');
const RANK={corrected:0,final:1,estimate:2};
const newestFirst=(a,b)=>RANK[a.status]-RANK[b.status]||b.name.localeCompare(a.name,'en',{numeric:true});
// The same income is often filed twice: an estimated K-1 and then the final
// one, a 1099 and then its correction, a second copy of either. Each is kept,
// and only one of them is added up.
//
// - An estimate gives way to a final or corrected form from the same source.
// - A final gives way to a correction of the same account.
// - A document stating exactly what another states is a copy of it. Two
//   payments of the same amount are not: only the same quarter makes one.
// - A return states each of its lines once, however many copies are filed.
export function countedFigures(records=[]){
  const live=records.filter(record=>!record.deleting),out=new Map(live.map(record=>[record,'']));
  const groups=new Map();
  for(const record of live){
    const id=[record.year,record.taxpayer,record.type,record.type==='return'?'':key(record.source)].join('|');
    groups.set(id,[...(groups.get(id)||[]),record]);
  }
  const taken=new Map();
  for(const group of groups.values()){
    const ordered=[...group].sort(newestFirst),settled=ordered.some(record=>record.status!=='estimate'&&record.figures.length);
    const kept=[];
    for(const record of ordered){
      if(!record.figures.length)continue;
      if(record.type==='return'){
        const lines=new Set(kept.flatMap(one=>one.figures.map(([code])=>code)));
        const mine=record.figures.filter(([code])=>!lines.has(code));
        if(mine.length){taken.set(record,new Set(mine.map(([code])=>code)));kept.push(record);}
        else out.set(record,'Another copy of the return is counted');
        continue;
      }
      const same=one=>JSON.stringify(one.figures)===JSON.stringify(record.figures);
      const payment=OWN.has(record.type);
      if(settled&&record.status==='estimate'){out.set(record,'The final form is counted');continue;}
      if(!payment&&record.status!=='estimate'&&kept.some(one=>one.status==='corrected'&&one.account===record.account)){out.set(record,'The corrected form is counted');continue;}
      if(kept.some(one=>same(one)&&one.account===record.account&&(!payment||record.quarter&&one.quarter===record.quarter))){out.set(record,'Another copy is counted');continue;}
      kept.push(record);
    }
  }
  return live.flatMap(record=>record.figures.map(([code,cents])=>{
    const lines=taken.get(record),why=out.get(record)||(lines&&!lines.has(code)?'Another copy of the return is counted':'');
    return {record,line:lineFor(code),cents,why};
  })).filter(figure=>figure.line);
}

// --- Reading it back
export const TAX_DIMENSIONS=[
  {id:'year',label:'Year'},{id:'asset',label:'Asset'},{id:'line',label:'Type'},{id:'taxpayer',label:'Taxpayer'}
];
const placeOf=(figure,dimension)=>{
  const {record,line}=figure;
  if(dimension==='year')return {key:record.year,label:record.year};
  if(dimension==='line')return {key:String(line.code),label:line.label};
  if(dimension==='taxpayer')return {key:record.taxpayer||'none',label:taxpayerLabel(record.taxpayer)||'Taxpayer not set'};
  return {key:key(record.source)||'none',label:record.source||taxTypeLabel(record.type)};
};
// Lines that cannot be added have no total. `aside` lines are left out of a
// total, unless a single line is all there is.
export function totalOf(figures){
  const counted=figures.filter(figure=>!figure.why);
  if(!counted.length)return null;
  const lines=new Set(counted.map(figure=>figure.line.code));
  if(lines.size===1)return counted.reduce((sum,figure)=>sum+figure.cents,0);
  if(!kindFor(counted[0].line.kind).adds)return null;
  const added=counted.filter(figure=>!figure.line.aside);
  return added.length?added.reduce((sum,figure)=>sum+figure.cents,0):null;
}
const ORDER={
  year:(a,b)=>b.key.localeCompare(a.key),
  line:(a,b)=>Number(a.key)-Number(b.key),
  taxpayer:(a,b)=>TAX_TAXPAYERS.findIndex(one=>one.id===a.key)-TAX_TAXPAYERS.findIndex(one=>one.id===b.key),
  asset:(a,b)=>Math.abs(b.total??0)-Math.abs(a.total??0)||a.label.localeCompare(b.label)
};
export function groupFigures(figures,dimension){
  const groups=new Map();
  for(const figure of figures){
    const place=placeOf(figure,dimension);
    const group=groups.get(place.key)||{...place,figures:[]};
    group.figures.push(figure);groups.set(place.key,group);
  }
  return [...groups.values()].map(group=>({...group,total:totalOf(group.figures),
    aside:dimension==='line'&&!!group.figures[0].line.aside})).sort(ORDER[dimension]);
}
// Grouped twice. What is on a return only reads line by line, so one of the
// two is always the line there.
export const secondDimension=(kind,by,then)=>{
  const wanted=then===by?(by==='year'?'line':'year'):then;
  return !kindFor(kind).adds&&by!=='line'&&wanted!=='line'?'line':wanted;
};
export const taxTable=(figures,{kind='income',by='year',then='line'}={})=>
  groupFigures(figures.filter(figure=>figure.line.kind===kind),by)
    .map(group=>({...group,rows:groupFigures(group.figures,secondDimension(kind,by,then))}));
// The line over time: one point a year, and none where a year cannot be added.
export const taxYearSeries=(figures,kind)=>groupFigures(figures.filter(figure=>figure.line.kind===kind),'year')
  .filter(year=>year.total!==null).reverse().map(year=>({year:year.key,cents:year.total}));

export function findFigures(figures,query=''){
  const words=String(query).split(/\s+/).map(key).filter(Boolean);
  if(!words.length)return figures;
  return figures.filter(({record,line})=>{
    const held=key([record.year,record.source,record.name,taxpayerLabel(record.taxpayer),line.label,taxTypeLabel(record.type),quarterLabel(record.quarter)].join(' '));
    return words.every(word=>held.includes(word));
  });
}
// The names already in use, so the next year's K-1 from a fund is filed under
// the name last year's has.
export const knownSources=records=>[...new Map(records.filter(record=>record.source&&!OWN.has(record.type)).map(record=>[key(record.source),record.source])).values()].sort().slice(0,80);
