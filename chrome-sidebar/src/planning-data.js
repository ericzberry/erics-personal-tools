// Financial planning records: what each trust says, where its documents are,
// and how much of the lifetime exemptions has been used. Shared with the
// Worker, which validates every write through the same rules, so nothing here
// touches the DOM or a network.
//
// What a trust holds is never stored here. That is the net worth ledger's to
// say, and `trustAssets` reads it from there each time it is asked.
import {portfoliosOf,figuresOn,explainTotal,explainBy,financeCurrencies} from './finance-data.js';

const fail=message=>{throw Object.assign(Error(message),{status:400});};

// Federal figures are the IRS's annual inflation procedures; New York's are
// the Department of Taxation and Finance's table. The generation-skipping
// exemption is the basic exclusion amount by statute (section 2631(c)), so it
// is not a figure of its own here. Add a year when the IRS and New York
// publish one; until then the newest year stands and is named on the screen.
export const EXEMPTIONS=Object.freeze([
  {year:2027,lifetime:15_480_000,annual:20_000,newYork:7_590_000},
  {year:2026,lifetime:15_000_000,annual:19_000,newYork:7_350_000},
  {year:2025,lifetime:13_990_000,annual:19_000,newYork:7_160_000},
  {year:2024,lifetime:13_610_000,annual:18_000,newYork:6_940_000},
  {year:2023,lifetime:12_920_000,annual:17_000,newYork:6_580_000},
  {year:2022,lifetime:12_060_000,annual:16_000,newYork:6_110_000},
  {year:2021,lifetime:11_700_000,annual:15_000,newYork:5_930_000},
  {year:2020,lifetime:11_580_000,annual:15_000,newYork:5_850_000}
]);
// New York gives no exclusion at all to an estate above 105% of it.
export const NEW_YORK_CLIFF=1.05;
export const exemptionsFor=(today=new Date().toISOString().slice(0,10))=>{
  const year=Number(String(today).slice(0,4));
  return EXEMPTIONS.find(entry=>entry.year<=year)||EXEMPTIONS.at(-1);
};

// What defines a trust, in the order it is read. A term the document does not
// state is left out rather than shown blank. `ask` is what the reading is told
// to look for.
export const TRUST_TERMS=Object.freeze([
  {id:'grantor',group:'People',label:'Grantor',ask:'who created the trust and contributed to it; also called settlor, trustor or donor'},
  {id:'trustees',group:'People',label:'Trustees',ask:'every trustee now serving and any division of duties between them, such as investment, distribution or independent trustee'},
  {id:'successors',group:'People',label:'Successor trustees',ask:'who serves next and in what order'},
  {id:'beneficiaries',group:'People',label:'Beneficiaries',ask:'current beneficiaries and who counts as a descendant'},
  {id:'protector',group:'People',label:'Trust protector',ask:'any protector, adviser or special power holder, and what they may do'},
  {id:'income',group:'Tax',label:'Income tax',ask:'whether it is taxed to the grantor, and the provision that makes it so'},
  {id:'estate',group:'Tax',label:'Gift and estate tax',ask:'whether gifts to it are completed gifts, and whether it is meant to be outside an estate'},
  {id:'gst',group:'Tax',label:'GST',ask:'generation-skipping transfer tax: exempt or not, any allocation, any division into exempt and non-exempt trusts'},
  {id:'distributions',group:'Distributions',label:'Distributions',ask:'the standard for income and for principal, such as health, education, maintenance and support, or sole discretion, and who decides'},
  {id:'withdrawal',group:'Distributions',label:'Withdrawal rights',ask:'Crummey or other withdrawal powers: who, how much, how long, and how notice is given'},
  {id:'ages',group:'Distributions',label:'Ages and stages',ask:'any right or distribution that turns on an age, a date or an event'},
  {id:'appointment',group:'Powers',label:'Powers of appointment',ask:'who holds one, general or limited, lifetime or at death, and in whose favor'},
  {id:'substitution',group:'Powers',label:'Swapping assets',ask:'any power to reacquire trust property by substituting property of equal value'},
  {id:'loans',group:'Powers',label:'Loans',ask:'any power to lend to the grantor or anyone else, and on what security'},
  {id:'removal',group:'Powers',label:'Changing trustees',ask:'who may remove, replace or add a trustee, and any limit on whom they may name'},
  {id:'amendment',group:'Powers',label:'Changing the trust',ask:'revocation, amendment, decanting or change of governing law'},
  {id:'trusteePowers',group:'Powers',label:'Trustee powers',ask:'only unusual ones: holding a concentrated or closely held position, insurance on a named life, a business, a residence'},
  {id:'death',group:'Term',label:'When the grantor dies',ask:'what happens to the trust at the death of the grantor or the grantor’s spouse'},
  {id:'ending',group:'Term',label:'When it ends',ask:'termination date or event, and any perpetuities limit'},
  {id:'remainder',group:'Term',label:'Who takes at the end',ask:'the remainder beneficiaries and any contingent or default takers'},
  {id:'spendthrift',group:'Term',label:'Creditor protection',ask:'any spendthrift clause'},
  {id:'law',group:'Term',label:'Governing law',ask:'the state whose law governs, and the place of administration'}
]);
export const TERM_GROUPS=Object.freeze(['People','Tax','Distributions','Powers','Term','Other']);
const TERM_BY_ID=new Map(TRUST_TERMS.map(term=>[term.id,term]));
export const DOCUMENT_KINDS=Object.freeze([
  {code:1,id:'agreement',label:'Trust agreement'},{code:2,id:'amendment',label:'Amendment'},
  {code:3,id:'restatement',label:'Restatement'},{code:4,id:'certificate',label:'Certificate of trust'},
  {code:5,id:'appointment',label:'Trustee appointment or resignation'},{code:6,id:'return',label:'Gift tax return'},
  {code:9,id:'other',label:'Document'}
]);
export const documentLabel=code=>DOCUMENT_KINDS.find(kind=>kind.code===Number(code))?.label||'Document';
const documentCode=id=>DOCUMENT_KINDS.find(kind=>kind.id===id)?.code||9;
// Two facts a trust is known by, kept as codes: 0 is "the document does not say".
export const REVOCABLE=Object.freeze({0:'',1:'Irrevocable',2:'Revocable'});
export const TAXED=Object.freeze({0:'',1:'Grantor trust',2:'Non-grantor trust'});

export const PLANNING_LIMITS=Object.freeze({term:700,other:12,docs:20,portfolios:20});
const text=(value,max,label,required=false)=>{
  if(typeof value!=='string'||value.length>max||(required&&!value.trim()))fail(`Enter ${label} (up to ${max} characters).`);
  return value.trim();
};
// A trust agreement or a return can print a taxpayer number. None is asked for
// and none is kept: one that reaches a field is taken out on the way in.
const unnumbered=value=>value.replace(/\b\d{3}-\d{2}-\d{4}\b|\b\d{2}-\d{7}\b/g,'[number not kept]');
const isDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const date=(value,label,required=false)=>{
  const said=String(value??'').trim();
  if(!said&&!required)return '';
  if(!isDate(said))fail(`Enter ${label} as YYYY-MM-DD.`);
  return said;
};
// null is "not stated", which is not the same as zero.
const amount=(value,label,{required=false}={})=>{
  if(value===null||value===undefined||value===''){if(required)fail(`Enter ${label}.`);return null;}
  const number=Number(value);
  if(!Number.isFinite(number)||number<0||number>1e12)fail(`Enter ${label} as a positive amount.`);
  return Math.round(number*100)/100;
};
const code=(value,allowed)=>Object.hasOwn(allowed,Number(value))?Number(value):0;
export const DRIVE_ID=/^[A-Za-z0-9_-]{10,200}$/;

const normalizeTerm=(term,label)=>({
  text:unnumbered(text(term?.text??'',PLANNING_LIMITS.term,label,true)),
  at:text(term?.at??'',60,'where the document says it'),
  date:date(term?.date,'the document’s date')
});
function normalizeTrust(input){
  const terms={};
  for(const {id,label} of TRUST_TERMS)if(input.terms?.[id]?.text?.trim())terms[id]=normalizeTerm(input.terms[id],label);
  const portfolios=[...new Set((input.portfolios||[]).map(Number))];
  if(portfolios.length>PLANNING_LIMITS.portfolios||portfolios.some(number=>!Number.isInteger(number)||number<1||number>9999))fail('Choose portfolios from Net worth.');
  const docs=(input.docs||[]).map(doc=>{
    const id=String(doc?.id??'').trim();
    if(id&&!DRIVE_ID.test(id))fail('That is not a Google Drive link.');
    return {id,name:text(doc?.name??'',200,'the document’s name',true),
      kind:DOCUMENT_KINDS.some(kind=>kind.code===Number(doc?.kind))?Number(doc.kind):9,date:date(doc?.date,'the document’s date')};
  });
  if(docs.length>PLANNING_LIMITS.docs)fail(`Keep up to ${PLANNING_LIMITS.docs} documents for one trust.`);
  const other=(input.other||[]).slice(0,PLANNING_LIMITS.other)
    .map(term=>({label:text(term?.label??'',60,'what the term is',true),...normalizeTerm(term,'the term')}));
  return {row:'trust',name:text(input.name??'',160,'the trust’s name',true),date:date(input.date,'the date the trust was signed'),
    revocable:code(input.revocable,REVOCABLE),taxed:code(input.taxed,TAXED),portfolios,docs,terms,other};
}
export function normalizePlanning(input={}){
  if(input.row==='trust')return normalizeTrust(input);
  if(input.row==='gift')return {row:'gift',donor:text(input.donor??'',120,'who made the gift',true),
    to:text(input.to??'',160,'who received it',true),date:date(input.date,'the date of the gift',true),
    amount:amount(input.amount,'the amount given',{required:true}),
    used:amount(input.used,'the lifetime exemption it used'),gst:amount(input.gst,'the GST exemption allocated to it')};
  if(input.row==='return'){
    const year=Number(input.year);
    if(!Number.isInteger(year)||year<1977||year>2200)fail('Enter the year the return covers.');
    return {row:'return',donor:text(input.donor??'',120,'whose return it is',true),year,
      used:amount(input.used,'the lifetime exemption used through that year',{required:true}),
      gst:amount(input.gst,'the GST exemption used through that year'),
      docs:normalizeTrust({name:'x',docs:input.docs}).docs};
  }
  return fail('That is not a planning record.');
}
const live=records=>(records||[]).filter(record=>!record.deleting);
export const trustsOf=records=>live(records).filter(record=>record.row==='trust').sort((a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:'base',numeric:true}));
export const giftsOf=records=>live(records).filter(record=>record.row==='gift').sort((a,b)=>b.date.localeCompare(a.date));
export const returnsOf=records=>live(records).filter(record=>record.row==='return').sort((a,b)=>b.year-a.year||a.donor.localeCompare(b.donor));

// --- Google Drive links
// The id is what is stored; the address is built from it. A folder is not a
// document, and saying so beats failing to read one.
export function driveFileId(value){
  let url;
  try{url=new URL(String(value).trim());}catch{return '';}
  if(url.protocol!=='https:'||!['drive.google.com','docs.google.com'].includes(url.hostname))return '';
  if(/\/folders\//.test(url.pathname))throw Error('That link is a folder. Use the link to the document itself.');
  const id=/\/d\/([^/]+)/.exec(url.pathname)?.[1]||url.searchParams.get('id')||'';
  return DRIVE_ID.test(id)?id:'';
}
export const driveFileUrl=id=>`https://drive.google.com/open?id=${encodeURIComponent(id)}`;

// --- One trust, however it is spelled
// A bank shortens a trust's name and a lawyer does not: "Sample AB 21
// Irrevocable Trust" on an account page is the "Sample AB 2021 Irrevocable
// Family Trust" in the agreement. The words every trust has are dropped, a
// two-digit year is written out, and what is left has to agree.
const COMMON=new Set(['the','trust','trusts','tst','tr','irrevocable','irrev','revocable','living','of','dated','dtd','under','agreement','ua','fbo','u','a','and']);
const words=name=>new Set(String(name||'').normalize('NFKD').toLowerCase().replace(/[’']/g,'').split(/[^a-z0-9]+/)
  .filter(word=>word&&!COMMON.has(word)).map(word=>/^[12]\d$/.test(word)?`20${word}`:word.replace(/^descendants?$/,'descendant')));
const within=(a,b)=>[...a].every(word=>b.has(word));
// The entries whose name is this one. Names that agree exactly win; failing
// that, one name holding every word of the other does, but only when a single
// entry does — two candidates are a question for the owner, not a guess.
export function namedLike(name,entries){
  const wanted=words(name);
  if(wanted.size<2)return entries.filter(entry=>entry.name.trim().toLowerCase()===String(name).trim().toLowerCase());
  const exact=entries.filter(entry=>{const have=words(entry.name);return have.size===wanted.size&&within(have,wanted);});
  if(exact.length)return exact;
  const loose=entries.filter(entry=>{const have=words(entry.name);return have.size>=2&&(within(have,wanted)||within(wanted,have));});
  return loose.length===1?loose:[];
}
export const TRUST_REGISTRATION=5;
// The ledger portfolios a trust's assets are in: the owner's own choice, or
// the trust portfolio with its name.
export function portfoliosFor(trust,ledger){
  const all=portfoliosOf(ledger||[]);
  if(trust.portfolios?.length)return all.filter(portfolio=>trust.portfolios.includes(portfolio.number));
  return namedLike(trust.name,all.filter(portfolio=>portfolio.kind===TRUST_REGISTRATION));
}
// Everything a trust holds, one entry per currency. Currencies are never
// added together here any more than they are in Net worth.
export function trustAssets(trust,ledger,{today=new Date().toISOString().slice(0,10)}={}){
  const portfolios=portfoliosFor(trust,ledger),mine=new Set(portfolios.map(portfolio=>portfolio.number));
  const totals=!mine.size?[]:financeCurrencies(ledger).map(({currency})=>{
    const figures=figuresOn(ledger,{currency,when:today}).filter(figure=>mine.has(figure.portfolio));
    return {currency,...explainTotal(figures,{today}),classes:explainBy(figures,'class',{today})};
  }).filter(total=>total.count);
  return {portfolios,totals};
}
// Every trust there is to show: the ones with a record, then each trust in the
// ledger that has none yet, so what it holds is here before its document is.
export function trustViews(records,ledger,options){
  const saved=trustsOf(records).map(trust=>({trust,...trustAssets(trust,ledger,options)}));
  const claimed=new Set(saved.flatMap(view=>view.portfolios.map(portfolio=>portfolio.number)));
  const rest=portfoliosOf(ledger||[]).filter(portfolio=>portfolio.kind===TRUST_REGISTRATION&&!claimed.has(portfolio.number))
    .map(portfolio=>{const trust={row:'trust',name:portfolio.name,portfolios:[portfolio.number],docs:[],terms:{},other:[],revocable:0,taxed:0,date:''};
      return {trust,...trustAssets(trust,ledger,options)};});
  return [...saved,...rest];
}
// What all of them hold together, each portfolio counted once however many
// trusts name it.
export const heldInTrust=(views,ledger,options)=>{
  const numbers=[...new Set(views.flatMap(view=>view.portfolios.map(portfolio=>portfolio.number)))];
  return numbers.length?trustAssets({name:'',portfolios:numbers},ledger,options).totals:[];
};

// --- The exemptions
// A person by first and last name, so a middle initial on a return does not
// make a second one.
export const donorKey=name=>{
  const parts=String(name||'').toLowerCase().replace(/[.,]/g,'').split(/\s+/).filter(part=>part&&!/^(jr|sr|ii|iii|iv)$/.test(part));
  return parts.length>1?`${parts[0]} ${parts.at(-1)}`:parts[0]||'';
};
// The people who created a trust, where its grantor term opens with their
// names: "Alex Sample and Blair Sample create…" is two, and a sentence that
// opens any other way names nobody rather than guessing.
const PERSON="[\\p{Lu}][\\p{L}.'’-]*(?:\\s+[\\p{Lu}][\\p{L}.'’-]*){1,3}";
const NAMED=new RegExp(`^(${PERSON})(?:\\s+and\\s+(${PERSON}))?`,'u');
export const grantorsOf=trust=>(NAMED.exec(trust.terms?.grantor?.text||'')||[]).slice(1).filter(Boolean);
// A gift tax return states what had been used through its year, so the newest
// one is where the count starts and only later gifts are added to it. A gift
// whose exemption nobody stated is counted as unknown, never as none.
export function exemptionPositions(records,{today=new Date().toISOString().slice(0,10)}={}){
  const figures=exemptionsFor(today),people=new Map();
  for(const record of [...returnsOf(records),...giftsOf(records)]){
    const key=donorKey(record.donor);
    if(!people.has(key))people.set(key,{key,donor:record.donor,returns:[],gifts:[]});
    people.get(key)[record.row==='return'?'returns':'gifts'].push(record);
  }
  // Whoever made an irrevocable trust has an exemption to account for, so they
  // are listed before any gift is: what they used is then not recorded, which
  // is neither nothing used nor all of it left.
  for(const trust of trustsOf(records))if(trust.revocable===1)for(const donor of grantorsOf(trust)){
    const key=donorKey(donor);
    if(!people.has(key))people.set(key,{key,donor,returns:[],gifts:[]});
  }
  return [...people.values()].map(({key,donor,returns,gifts})=>{
    const filed=returns[0]||null,later=gifts.filter(gift=>!filed||Number(gift.date.slice(0,4))>filed.year);
    const count=(field,base)=>{
      const unstated=later.filter(gift=>gift[field]===null).length+(base===null&&filed?1:0);
      const used=Math.round(((base||0)+later.reduce((total,gift)=>total+(gift[field]||0),0))*100)/100;
      return {used,unstated,remaining:Math.max(0,Math.round((figures.lifetime-used)*100)/100)};
    };
    return {key,donor,recorded:!!(filed||later.length),through:filed?.year||0,later:later.length,lifetime:count('used',filed?filed.used:0),gst:count('gst',filed?filed.gst:0)};
  }).sort((a,b)=>a.donor.localeCompare(b.donor));
}

// --- What a reading said
const said=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
const stated=value=>{const number=typeof value==='string'?Number(value.replace(/[$,\s]/g,'')):value;return typeof number==='number'&&Number.isFinite(number)&&number>=0&&value!==''?number:null;};
const dated=value=>isDate(said(value,10))?said(value,10):'';
// The model's answer, reduced to what this app keeps. Anything it was not
// asked for is dropped, and a record missing what makes it one is left out.
export function parsePlanningReading(value){
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('AI did not return a readable answer.');
  const raw=value.trust&&typeof value.trust==='object'?value.trust:null;
  let trust=null;
  if(raw&&said(raw.name,160)){
    const on=dated(raw.date),terms={},other=[];
    for(const entry of Array.isArray(raw.terms)?raw.terms:[]){
      const term={text:said(entry?.text,PLANNING_LIMITS.term),at:said(entry?.at,60),date:on};
      if(!term.text)continue;
      if(TERM_BY_ID.has(entry.id)){if(!terms[entry.id])terms[entry.id]=term;}
      else if(said(entry.label,60)&&other.length<PLANNING_LIMITS.other)other.push({label:said(entry.label,60),...term});
    }
    trust={row:'trust',name:said(raw.name,160),date:on,revocable:raw.revocable==='irrevocable'?1:raw.revocable==='revocable'?2:0,
      taxed:raw.taxed==='grantor'?1:raw.taxed==='non-grantor'?2:0,portfolios:[],docs:[],terms,other};
  }
  const gifts=(Array.isArray(value.gifts)?value.gifts:[]).slice(0,40).map(gift=>({row:'gift',donor:said(gift?.donor,120),to:said(gift?.to,160),
    date:dated(gift?.date),amount:stated(gift?.amount),used:stated(gift?.used),gst:stated(gift?.gst)}))
    .filter(gift=>gift.donor&&gift.to&&gift.date&&gift.amount!==null);
  // The form states prior and current periods on lines of their own. Adding
  // them up is arithmetic, and arithmetic stays here.
  const returns=(Array.isArray(value.returns)?value.returns:[]).slice(0,10).map(entry=>{
    const both=(prior,current)=>{const a=stated(prior),b=stated(current);return a===null&&b===null?null:Math.round(((a||0)+(b||0))*100)/100;};
    return {row:'return',donor:said(entry?.donor,120),year:Number(entry?.year),used:both(entry?.prior,entry?.current),gst:both(entry?.gstPrior,entry?.gstCurrent),docs:[]};
  }).filter(entry=>entry.donor&&Number.isInteger(entry.year)&&entry.year>1976&&entry.used!==null);
  const kind=documentCode(said(value.document,20));
  return {kind,trust,gifts,returns,unread:said(value.unread,400)};
}
// A document about a trust already here adds to it. Of two documents stating
// the same term, the later one governs, whichever was handed over first; the
// name the owner knows the trust by, and the portfolios they chose, stand.
export function mergeTrust(previous,incoming){
  if(!previous)return incoming;
  const governs=(next,standing)=>!standing||!standing.date||!next.date||next.date>=standing.date;
  const terms={...previous.terms};
  for(const [id,term] of Object.entries(incoming.terms))if(governs(term,terms[id]))terms[id]=term;
  const other=[...(previous.other||[])];
  for(const term of incoming.other||[]){
    const at=other.findIndex(entry=>entry.label.toLowerCase()===term.label.toLowerCase());
    if(at<0)other.push(term);else if(governs(term,other[at]))other[at]=term;
  }
  const docs=[...(previous.docs||[])];
  for(const doc of incoming.docs||[]){
    const at=docs.findIndex(entry=>doc.id?entry.id===doc.id:entry.name===doc.name);
    if(at<0)docs.push(doc);else docs[at]={...docs[at],...doc,id:doc.id||docs[at].id};
  }
  const latest=docs.filter(doc=>!(incoming.docs||[]).some(entry=>entry.id===doc.id&&entry.name===doc.name)).map(doc=>doc.date).sort().at(-1)||'';
  const newer=!incoming.date||incoming.date>=latest;
  const pick=field=>incoming[field]&&(newer||!previous[field])?incoming[field]:previous[field];
  // The trust's own date is its first agreement's, not an amendment's.
  const signed=[previous.date,incoming.date].filter(Boolean).sort()[0]||'';
  return {...previous,date:signed,revocable:pick('revocable'),taxed:pick('taxed'),terms,docs,other:other.slice(0,PLANNING_LIMITS.other)};
}
// The records a reading would save, each beside the one it would change.
export function planningDrafts(reading,records,{doc=null}={}){
  const attach=record=>doc?{...record,docs:[{id:doc.id||'',name:doc.name,kind:reading.kind,date:reading.trust?.date||''}]}:record;
  const drafts=[];
  if(reading.trust){
    const incoming=attach(reading.trust),previous=namedLike(incoming.name,trustsOf(records));
    const standing=previous.length===1?previous[0]:null;
    drafts.push({value:mergeTrust(standing,incoming),incoming,previous:standing});
  }
  for(const gift of reading.gifts){
    const same=giftsOf(records).find(entry=>donorKey(entry.donor)===donorKey(gift.donor)&&entry.date===gift.date&&entry.amount===gift.amount);
    drafts.push({value:same?{...same,used:gift.used??same.used,gst:gift.gst??same.gst}:gift,incoming:gift,previous:same||null});
  }
  for(const entry of reading.returns){
    const incoming=attach(entry),same=returnsOf(records).find(other=>donorKey(other.donor)===donorKey(entry.donor)&&other.year===entry.year);
    drafts.push({value:same?{...same,...incoming,donor:same.donor}:incoming,incoming,previous:same||null});
  }
  return drafts;
}
