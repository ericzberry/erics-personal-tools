// What the owner can use, said the way a person would say it: "You get $25 a
// month at Dunkin'", "You can get into a Centurion Lounge if you fly the same
// day".
//
// Two sources answer that and neither is typed in. A card product's public
// perks are looked up on a schedule by the Worker (`tools-api/src/perks.js`),
// one document per product, the way a reward program's catalogue is: reference
// data the issuer publishes, replaced by the next lookup. The wallet's own
// benefit entries are the owner's: what is left of a credit, whether it is
// enrolled, whether it is used. This file validates the first, reads the
// second, and puts them together so one perk is one line.
//
// Nothing here writes, and nothing here is asked of AI: a sentence for a
// wallet entry nobody has researched is built from the entry's own fields.
import {usableRewards,walletCards,cardProductName,key} from './card-data.js';
import {CADENCES,rewardWorth,resetDate,calendarDate,httpsOnly} from './rewards-data.js';
import {formatAmount} from './credit-data.js';

export const PERK_KINDS=Object.freeze(['money','discount','lounge','status','access','protection']);
export const PERK_GROUPS=Object.freeze([
  {key:'money',title:'Free money'},{key:'discount',title:'Discounts'},{key:'lounge',title:'Airport lounges'},
  {key:'status',title:'Status & upgrades'},{key:'access',title:'Included memberships'},{key:'protection',title:'Protection'}]);
export const PERK_LIMIT=40;
export const PERK_SUBJECT_LIMIT=40;
// How often a product is looked up again, and how soon after an attempt that
// failed. One product costs one web lookup, so the interval is the cost.
export const PERK_FRESH_DAYS=7,PERK_RETRY_HOURS=24;
const DAY=86400000;
const text=(value,max)=>String(value??'').replace(/\s+/g,' ').trim().slice(0,max);
const stamp=value=>/^\d{4}-\d{2}-\d{2}T/.test(String(value||''))&&Number.isFinite(Date.parse(value))?String(value):'';

// One perk as it is stored. A perk with no sentence says nothing and is
// dropped; a field that is not what it claims to be is left empty.
export function validatePerk(input={},now=new Date().toISOString()){
  const name=text(input.name,120),sentence=text(input.sentence,300);
  if(!name||!sentence)return null;
  const amount=input.amount===null||input.amount===undefined||input.amount===''?null:Number(input.amount);
  return {name,sentence,kind:PERK_KINDS.includes(input.kind)?input.kind:'access',merchant:text(input.merchant,120),
    amount:Number.isFinite(amount)&&amount>0&&amount<1e6?amount:null,
    cadence:CADENCES.includes(input.cadence)?input.cadence:'',enroll:input.enroll===true,
    ends:calendarDate(input.ends),url:httpsOnly(input.url),firstSeen:stamp(input.firstSeen)||now};
}
export function validatePerks(list,now=new Date().toISOString()){
  const seen=new Set();
  return (Array.isArray(list)?list:[]).map(perk=>validatePerk(perk,now)).filter(perk=>{
    const id=perk&&key(perk.name);
    if(!id||seen.has(id))return false;
    seen.add(id);return true;
  }).slice(0,PERK_LIMIT);
}
// The same perk under two wordings: one name inside the other, by whole words.
const sameName=(one,two)=>{
  const [a,b]=[key(one),key(two)];
  return !!a&&!!b&&(a===b||` ${a} `.includes(` ${b} `)||` ${b} `.includes(` ${a} `));
};
// A fresh lookup over the last one. A perk already known keeps the day it was
// first seen, so "new" means new to the owner; what the lookup no longer finds
// is gone. `added` is what was not there before.
export function mergePerks(previous=[],next=[]){
  const left=[...previous],added=[];
  const perks=next.map(perk=>{
    let at=left.findIndex(old=>key(old.name)===key(perk.name));
    if(at<0)at=left.findIndex(old=>old.kind===perk.kind&&sameName(old.name,perk.name));
    if(at<0){added.push(perk);return perk;}
    const [old]=left.splice(at,1);
    return {...perk,firstSeen:old.firstSeen||perk.firstSeen};
  });
  return {perks,added};
}

// What there is to look up: each card product the wallet holds, once however
// many accounts of it there are, and each membership that is not a card's own.
// Only the product's name goes anywhere — never the digits that say whose.
export function perkSubjects(entries=[]){
  const live=usableRewards(entries).filter(entry=>!entry.deleting);
  const found=[...walletCards(live.filter(entry=>entry.kind==='card')).map(card=>({id:card.id,name:card.product,kind:'card'})),
    ...live.filter(entry=>entry.kind==='membership'&&!entry.card).map(entry=>({id:entry.id,kind:'membership',
      name:text(sameName(entry.source,entry.name)?entry.name:`${entry.source} ${entry.name}`,160)}))];
  const seen=new Set();
  return found.map(subject=>({...subject,name:cardProductName(subject.name)})).filter(subject=>{
    const id=key(subject.name);
    if(!id||!/^[a-f0-9-]{36}$/.test(subject.id)||seen.has(id))return false;
    seen.add(id);return true;
  }).slice(0,PERK_SUBJECT_LIMIT);
}
// Whether a subject's document is due. A lookup under another name is a lookup
// of something else, so a renamed card starts again.
export function perkDue(subject,doc,now=Date.now()){
  if(!doc||key(doc.subject)!==key(subject.name))return true;
  if(now-Date.parse(doc.attemptedAt||0)<PERK_RETRY_HOURS*3600000)return false;
  return !doc.checkedAt||now-Date.parse(doc.checkedAt)>=PERK_FRESH_DAYS*DAY;
}

const EVERY={monthly:'a month',quarterly:'every quarter',semiannual:'twice a year',annual:'a year'};
// Kinds of spending rather than somewhere to spend it: "in dining credit", not
// "at Dining".
const SPENDING=/^(airline|airline fee|baggage|dining|digital entertainment|entertainment|fitness|grocery|groceries|hotel|hotels|incidental|prepaid hotel|property|restaurant|rideshare|shopping|streaming|travel|wellness|wireless)$/i;
const FEES=/^(global entry|tsa pre|clear\b|nexus)/i;
const MONEY_WORDS=/\b(annual|benefits?|biannual|cash|credits?|monthly|quarterly|rebates?|semi-?annual|statement|yearly)\b/gi;
const LOUNGE=/\b(lounges?|priority pass|centurion|sky ?clubs?|admirals club|united club|escape lounges?|plaza premium)\b/i;
const STATUS=/\b(status|elite|upgrades?|gold|silver|platinum|diamond|president.?s circle|titanium)\b/i;
const PROTECTION=/\b(insurance|protections?|warranty|coverage|assistance|reimbursement|no foreign transaction|cancellation|evacuation)\b/i;
const DISCOUNT=/\d\s?%|\b(discounts?|off|cash ?back|back at)\b/i;
export function perkKind(entry){
  const name=String(entry?.name||''),said=`${name} ${entry?.value||''}`;
  if(LOUNGE.test(said))return 'lounge';
  if(PROTECTION.test(name))return 'protection';
  if(entry?.kind!=='membership'&&/\$\s?\d/.test(said))return 'money';
  if(DISCOUNT.test(said))return 'discount';
  if(STATUS.test(said))return 'status';
  return 'access';
}
// A wallet entry as a sentence, from its own fields and nothing else.
export function perkSentence(entry){
  const name=text(entry?.name,120),value=text(entry?.value,200),kind=perkKind(entry);
  if(kind==='money'){
    const amount=rewardWorth({value:entry.value});
    if(amount===null)return `You have ${name}: ${value}`;
    const place=name.replace(/\$\s?\d[\d,.]*/g,' ').replace(MONEY_WORDS,' ').replace(/\s{2,}/g,' ').replace(/^[\s,:·–-]+|[\s,:·–-]+$/g,'');
    // A value like "$120 every four years" states a period of its own.
    const own=/\b(?:every|per|each|a)\s+(?:\w+\s+){0,2}(?:month|quarter|year|years|stay|night|trip|visit)\b/i.exec(value)?.[0]||'';
    const when=EVERY[entry.cadence]||own.toLowerCase();
    return `You get ${formatAmount(amount)}${when?` ${when}`:''}${!place?'':FEES.test(place)?` for ${place}`:SPENDING.test(place)?` in ${place.toLowerCase()} credit`:` at ${place}`}`;
  }
  const same=sameName(name,value);
  if(kind==='lounge')return `You can get into ${/lounge|club|pass/i.test(name)?name:`${name} lounges`}${same||!value?'':`: ${value}`}`;
  if(kind==='protection')return `You’re covered by ${name.replace(/^[A-Z](?=[a-z])/,first=>first.toLowerCase())}${same||!value?'':`: ${value}`}`;
  return `You have ${same&&value.length>name.length?value:name}${same||!value?'':`: ${value}`}`;
}

// Everything at the owner's disposal, one row per perk. A product that was
// looked up is said in the lookup's words; the wallet's own entry for the same
// perk lends it what only the owner's record knows. An entry the lookup did
// not find is still the owner's and keeps its own row.
export function perkList({entries=[],documents=[],now=new Date()}={}){
  const live=usableRewards(entries).filter(entry=>!entry.deleting&&!entry.conflict);
  const subjects=perkSubjects(live),cards=live.filter(entry=>entry.kind==='card');
  const today=dayOf(now),rows=[],claimed=new Set();
  const productOf=entry=>key(cardProductName(entry.name));
  const labelled=(cards)=>cards.map(card=>card.name).filter((name,at,all)=>all.indexOf(name)===at).join(', ');
  const finish=(row,entry)=>{
    const used=entry?.state==='used';
    // Without an entry nothing is known of what is left, so nothing is said.
    const left=entry?.remaining||'';
    const ends=entry?.due||row.ends||(row.cadence&&row.kind==='money'?resetDate(row.cadence,now):'');
    if(ends&&ends<today)return;
    rows.push({...row,used,left,ends,enroll:entry?entry.state==='activation':row.enroll,entryId:entry?.id||'',
      days:ends?Math.round((Date.parse(ends)-Date.parse(today))/DAY):null,
      isNew:!!row.firstSeen&&now-Date.parse(row.firstSeen)<14*DAY&&row.settled});
  };
  for(const subject of subjects){
    const doc=documents.find(item=>item.id===subject.id&&key(item.subject)===key(subject.name));
    if(!doc?.checkedAt)continue;
    const holders=subject.kind==='card'?cards.filter(card=>productOf(card)===key(subject.name)):[];
    const ids=new Set(holders.map(card=>card.id));
    for(const perk of doc.perks||[]){
      const mine=live.filter(entry=>ids.has(entry.card)&&!claimed.has(entry.id)&&sameName(entry.name,perk.name));
      // Two accounts of one card each have their own credit, so each is a row.
      for(const entry of mine)claimed.add(entry.id);
      const base={id:`${subject.id}:${key(perk.name)}`,...perk,source:holders.length?labelled(holders):subject.name,
        // Everything is "new" the first time a product is looked up, so only
        // what a later lookup added is marked.
        settled:!!doc.since&&perk.firstSeen>doc.since};
      if(!mine.length)finish(base,null);
      else for(const entry of mine)finish({...base,id:`${base.id}:${entry.id}`,source:holders.find(card=>card.id===entry.card)?.name||base.source},entry);
    }
  }
  for(const entry of live){
    if(!['benefit','membership'].includes(entry.kind)||claimed.has(entry.id))continue;
    const card=cards.find(other=>other.id===entry.card);
    // A membership that was looked up is said by what it gives.
    if(entry.kind==='membership'&&!entry.card&&documents.some(doc=>doc.id===entry.id&&doc.perks?.length))continue;
    finish({id:entry.id,name:entry.name,sentence:perkSentence(entry),kind:perkKind(entry),merchant:'',amount:rewardWorth(entry),
      cadence:entry.cadence,enroll:false,ends:'',url:entry.url,source:card?.name||entry.source,notes:entry.notes},entry);
  }
  return rows.sort((a,b)=>Number(a.used)-Number(b.used)||Number(b.isNew)-Number(a.isNew)||(b.amount||0)-(a.amount||0)||a.sentence.localeCompare(b.sentence));
}
const dayOf=now=>`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
const plain=value=>String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function perkGroups(rows=[],query=''){
  const terms=plain(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const hit=row=>{const said=plain([row.sentence,row.name,row.merchant,row.source,row.notes,PERK_GROUPS.find(group=>group.key===row.kind)?.title].join(' '));return terms.every(term=>said.includes(term));};
  return PERK_GROUPS.map(group=>({...group,rows:rows.filter(row=>row.kind===group.key&&hit(row))})).filter(group=>group.rows.length);
}
