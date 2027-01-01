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
import {usableRewards,walletCards,cardProductName,key,rewardRules,usableCardRates,usableCatalogs} from './card-data.js';
import {bestByCategory,offerTerms,offerExpired,offerExpiry} from './purchase-data.js';
import {offerUrl} from './program-data.js';
import {CADENCES,rewardWorth,resetDate,calendarDate,httpsOnly} from './rewards-data.js';
import {formatAmount} from './credit-data.js';

export const PERK_KINDS=Object.freeze(['money','discount','lounge','status','access','protection']);
// The list is read by what the owner is about to spend on, not by what sort of
// benefit a thing is: someone ordering dinner wants the credit, the cash back
// and the discount for dinner in one place.
export const PERK_GROUPS=Object.freeze([
  {key:'dining',title:'Dining & delivery'},{key:'groceries',title:'Groceries'},{key:'shopping',title:'Shopping'},
  {key:'flights',title:'Travel, flights & lounges'},{key:'hotels',title:'Hotels'},{key:'rides',title:'Gas, rides & rental cars'},
  {key:'streaming',title:'Streaming & phone'},{key:'health',title:'Health & fitness'},{key:'fun',title:'Tickets & events'},
  {key:'home',title:'Home & bills'},{key:'any',title:'Anything you buy'},{key:'protection',title:'Insurance & protection'}]);
export const PERK_AREAS=PERK_GROUPS.map(group=>group.key);
// Where a thing nobody filed belongs, from its own words. The order settles
// the words two areas share: a hotel's restaurant credit is dining, an airline
// card's lounge is flights.
const AREAS=[
  ['protection',/\b(insurance|protections?|warranty|coverage|purchase security|evacuation|cancellation|no foreign transaction)\b/i],
  ['dining',/\b(dining|restaurants?|resy|opentable|dunkin|starbucks|coffee|caf[eé]|doordash|dashpass|grubhub|seamless|uber ?eats|caviar|pizza|burger|grill|kitchen|bakery|wine|food delivery|steakhouse|five guys|cheesecake)\b/i],
  ['groceries',/\b(grocer(y|ies)|supermarkets?|instacart|whole foods|walmart|costco|sam.?s club|target|bj.?s|wholesale clubs?|gopuff|fresh ?direct)\b/i],
  ['hotels',/\b(hotels?|resorts?|hilton|marriott|bonvoy|hyatt|ihg|the edit|fine hotels|lodging|airbnb|vrbo|villas?|inns?|suites)\b/i],
  ['rides',/\b(gas|fuel|ev charging|uber|lyft|rideshare|taxi|transit|parking|tolls?|rental cars?|car rental|hertz|avis|national|emerald club|sixt|alamo|budget|turo|blacklane|ride)\b/i],
  ['flights',/\b(airlines?|airfare|flights?|lounges?|priority pass|centurion|sky ?club|global entry|tsa|clear|baggage|bags?|airport|jet|delta|united|jetblue|southwest|miles)\b/i],
  ['streaming',/\b(streaming|disney|hulu|netflix|spotify|apple (tv|music)|peacock|paramount|youtube|audible|siriusxm|digital entertainment|wireless|phone|internet|verizon|at&t|t-mobile|new york times|wall street journal|subscriptions?)\b/i],
  ['health',/\b(health|fitness|gym|equinox|soulcycle|peloton|oura|wellness|pharmac(y|ies)|drugstores?|cvs|walgreens|spa|vision|dental)\b/i],
  ['fun',/\b(tickets?|stubhub|concerts?|events?|entertainment|theat(er|re)s?|museums?|sports?|presale|experiences|golf)\b/i],
  ['home',/\b(home depot|lowe.?s|utilities|furniture|insurance bill|office|software|adobe|indeed|dell|shipping|ups|fedex|staples|home improvement|wayfair)\b/i],
  ['shopping',/\b(shopping|retail|department stores?|saks|nordstrom|bloomingdale|lululemon|amazon|apparel|clothing|fashion|jewelry|beauty|electronics|best buy|apple|shop|store)\b/i]];
export function perkArea(...words){
  const said=words.filter(Boolean).join(' ');
  return AREAS.find(([,pattern])=>pattern.test(said))?.[0]||'any';
}
// A card's own spending categories, in this list's words.
const SPEND_AREA={Dining:'dining',Groceries:'groceries',Gas:'rides',Travel:'flights',Transit:'rides','Online shopping':'shopping',
  'Department stores':'shopping',Drugstores:'health',Entertainment:'fun',Other:'any'};
const SPEND_WORDS={Dining:'on dining',Groceries:'on groceries',Gas:'on gas',Travel:'on travel',Transit:'on transit and rides','Online shopping':'shopping online',
  'Department stores':'at department stores',Drugstores:'at drugstores',Entertainment:'on entertainment',Other:'on everything else'};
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
  const merchant=text(input.merchant,120);
  return {name,sentence,kind:PERK_KINDS.includes(input.kind)?input.kind:'access',
    area:PERK_AREAS.includes(input.area)?input.area:perkArea(merchant,name)==='any'?perkArea(sentence):perkArea(merchant,name),merchant,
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

// A card's annual fee as its issuer's page states it. Nothing read is null,
// which is not a card that costs nothing.
export const publishedFee=value=>{
  const fee=value===null||value===undefined||value===''?NaN:Number(value);
  return Number.isFinite(fee)&&fee>=0&&fee<1e5?fee:null;
};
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
  // A card looked up before fees were asked for is looked up once more.
  return !doc.checkedAt||(subject.kind==='card'&&doc.fee===undefined)||now-Date.parse(doc.checkedAt)>=PERK_FRESH_DAYS*DAY;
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
      const base={id:`${subject.id}:${key(perk.name)}`,...validatePerk(perk),source:holders.length?labelled(holders):subject.name,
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
    finish({id:entry.id,name:entry.name,sentence:perkSentence(entry),kind:perkKind(entry),area:entryArea(entry),merchant:'',// The allowance, not what is left of it: `left` says that.
      amount:rewardWorth({value:entry.value}),
      cadence:entry.cadence,enroll:false,ends:'',url:entry.url,source:card?.name||entry.source,notes:entry.notes},entry);
  }
  return rows.sort((a,b)=>Number(a.used)-Number(b.used)||Number(b.isNew)-Number(a.isNew)||(b.amount||0)-(a.amount||0)||a.sentence.localeCompare(b.sentence));
}
const entryArea=entry=>{
  if(perkKind(entry)==='protection')return 'protection';
  const own=perkArea(entry.name);
  return own==='any'?perkArea(entry.value):own;
};
// What the cards pay back, as sentences: the best card for each kind of
// spending, and every reward a card runs with one merchant.
export function cashBackRows({cards=[],entries=[],today}={}){
  const rate=(card,value)=>card.unit==='cash'?`${value}% back`:`${value}× points`;
  const saved=usableCardRates(cards,entries).filter(card=>!card.deleting&&!card.conflict),byId=new Map(saved.map(card=>[card.id,card]));
  const row=(card,perk)=>({merchant:'',amount:null,cadence:'',url:card.source||'',source:card.name,used:false,left:'',ends:'',days:null,enroll:false,isNew:false,entryId:'',kind:'cashback',...perk});
  const best=bestByCategory({cards:saved,wallet:entries,...(today?{today}:{})}).map(item=>row(byId.get(item.id),{
    id:`rate:${item.category}`,name:`${item.category} cash back`,area:SPEND_AREA[item.category]||'any',
    sentence:`You get ${item.earns} ${SPEND_WORDS[item.category]||`on ${item.category.toLowerCase()}`}`,
    source:item.also.length?`${item.card} or ${item.also.join(' or ')}`:item.card,condition:item.condition,rate:item.rate}));
  const merchants=saved.flatMap(card=>{
    let rules;try{rules=rewardRules(card.rules||'[]');}catch{rules=[];}
    return rules.filter(rule=>rule.merchant&&rule.active&&!(rule.end&&today&&rule.end<today)).map(rule=>row(card,{
      id:`rate:${card.id}:${key(rule.merchant)}`,name:`${rule.merchant} cash back`,merchant:rule.merchant,
      area:perkArea(rule.merchant)==='any'?SPEND_AREA[rule.category]||'any':perkArea(rule.merchant),
      sentence:`You get ${rate(card,rule.rate)} at ${rule.merchant}`,condition:rule.condition,ends:rule.end||'',
      rate:card.unit==='cash'?rule.rate:rule.rate*(card.cpp||0)}));
  });
  return [...merchants,...best].filter(item=>item.rate>0);
}
// The offers on the owner's own cards and programs that state what they pay.
// One with no figure is still there to browse; it is not free money.
export function offerRows({catalogs=[],entries=[],now=new Date()}={}){
  const today=dayOf(now);
  return usableCatalogs(catalogs,entries).flatMap(catalog=>(catalog?.offers||[]).map(offer=>{
    const terms=offerTerms(offer.summary);
    if((terms.back===null&&terms.percent===null)||offerExpired(offer,today))return null;
    const ends=offerExpiry(offer.dates,offer.summary),area=perkArea(offer.name);
    const back=`${terms.upTo?'up to ':''}${terms.percent!==null?`${terms.percent}% back`:`${formatAmount(terms.back)} back`}`;
    return {id:`offer:${catalog.id||catalog.programId}:${offer.key}`,name:offer.name,kind:'offer',area:area==='any'?perkArea(offer.category,offer.summary):area,merchant:offer.name,
      sentence:`You get ${back} at ${offer.name}${terms.minimum!==null?` if you spend ${formatAmount(terms.minimum)}`:''}${terms.cap!==null?`, up to ${formatAmount(terms.cap)}`:''}`,
      amount:terms.percent===null&&!terms.upTo?terms.back:null,cadence:'',url:offerUrl(catalog.programId||catalog.id,offer),source:offer.card||catalog.label||'',
      used:false,left:'',ends,days:ends?Math.round((Date.parse(ends)-Date.parse(today))/DAY):null,
      enroll:!!offer.card&&offer.badge!=='Added',isNew:false,entryId:'',notes:offer.summary};
  }).filter(Boolean));
}
// One list for the Perks screen: free money first, then what comes back, then
// discounts, then what opens a door.
const ORDER=['money','cashback','offer','discount','lounge','status','access','protection'];
export function perkCatalog({entries=[],documents=[],cards=[],catalogs=[],now=new Date()}={}){
  const rows=[...perkList({entries,documents,now}),...cashBackRows({cards,entries,today:dayOf(now)}),...offerRows({catalogs,entries,now})];
  return rows.map((row,at)=>({row,at})).sort((a,b)=>Number(a.row.used)-Number(b.row.used)||ORDER.indexOf(a.row.kind)-ORDER.indexOf(b.row.kind)
    ||(b.row.rate||0)-(a.row.rate||0)||a.at-b.at).map(({row})=>row);
}
// What the credits come to in a year, each at its own reset. Only a credit
// with a figure and a period counts, so the total is one that can be checked
// against the rows under it; rates, offers and lounges have no such figure.
const PER_YEAR={monthly:12,quarterly:4,semiannual:2,annual:1};
export const freeMoney=(rows=[])=>rows.reduce((total,row)=>total+(row.kind==='money'&&row.amount&&PER_YEAR[row.cadence]?row.amount*PER_YEAR[row.cadence]:0),0);
// A category at a glance: what its credits come to, and the best rate in it.
export function groupSummary(rows){
  const credits=freeMoney(rows),rate=rows.find(row=>row.kind==='cashback'),offers=rows.filter(row=>row.kind==='offer').length;
  const rest=rows.filter(row=>!['cashback','offer'].includes(row.kind)&&!(row.kind==='money'&&row.amount&&PER_YEAR[row.cadence])).length;
  return [credits?`${formatAmount(credits)} a year in credits`:'',rate?/get (.*?(?:back|points))/.exec(rate.sentence)?.[1]||'':'',
    offers?`${offers} offer${offers===1?'':'s'}`:'',rest?`${rest} perk${rest===1?'':'s'}`:''].filter(Boolean).join(' · ');
}
const dayOf=now=>`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
const plain=value=>String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const KIND_WORDS={money:'free money credit',cashback:'cash back rate',offer:'offer discount',discount:'discount',lounge:'airport lounge',status:'status upgrade',access:'membership',protection:'insurance'};
export function perkGroups(rows=[],query=''){
  const terms=plain(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const hit=row=>{const said=plain([row.sentence,row.name,row.merchant,row.source,row.notes,KIND_WORDS[row.kind],PERK_GROUPS.find(group=>group.key===row.area)?.title].join(' '));return terms.every(term=>said.includes(term));};
  return PERK_GROUPS.map(group=>({...group,rows:rows.filter(row=>row.area===group.key&&hit(row))})).filter(group=>group.rows.length);
}
