// Everything the owner has saved, in one list to search. A read-only
// projection over the stores the tools already keep: nothing is written, and
// nothing leaves the device.
//
// A number is never searched and never listed in the clear unless the host
// already shows it: a row that has one behind it says so with `reveal`, which
// names how its own tool opens it. The words a row is found by include what
// the thing is called out loud, so "known traveler number" finds a Global
// Entry record and "social security" finds a record labelled SSN.
import {isMembership} from './info-data.js';
import {isLoyaltyReward,programShort,UNREAD_BALANCE} from './balance-data.js';
import {perkList} from './perk-data.js';
import {offerUrl} from './program-data.js';
import {offerExpired} from './purchase-data.js';
import {usableCatalogs} from './card-data.js';
import {reminderDue,duePhrase} from './reminder-data.js';
import {annualCost} from './subscription-data.js';
import {portfoliosOf,holdingsOf,propertiesOf} from './finance-data.js';
import {trustsOf,giftsOf,returnsOf} from './planning-data.js';
import {knownSources} from './tax-history-data.js';
import {money} from './money.js';
import {CAPABILITIES,APP_AREAS,capabilityLabel} from './capabilities.js';

export const SEARCH_SOURCES=Object.freeze(['travel','personal','people','rewards','perks','programs','cards','reminders','subscriptions','trips','sizes','gifts','replacements','finance','planning','taxFigures']);
// These tools open with the passkey, so their records join the list only
// while the vault is open.
export const LOCKED_SOURCES=Object.freeze(['personal','people','subscriptions','finance','planning','taxFigures']);
export const SEARCH_GROUPS=Object.freeze([
  ['numbers','Numbers & documents'],['cards','Cards'],['perks','Perks'],['offers','Offers'],['points','Points & memberships'],
  ['people','People & places'],['reminders','Reminders'],['subscriptions','Subscriptions'],['trips','Trips'],['finance','Net worth'],['planning','Trusts & gifts'],['taxes','Taxes'],
  ['sizes','Sizes'],['gifts','Gifts'],['replacements','Buy again'],['screens','Go to']]);
const CALLED=[
  [/trusted|global entry|precheck|nexus|\bclear\b/i,'known traveler number ktn global entry tsa precheck pass id pin'],
  [/passport/i,'passport book travel document'],[/visa/i,'visa travel document'],
  [/ssn|social security/i,'ssn social security tax id'],[/licen[cs]e/i,'driver driving license licence dl id'],
  [/insurance|medical/i,'insurance policy member health plan'],[/airline/i,'airline frequent flyer miles'],[/hotel/i,'hotel points'],[/rental/i,'car rental hire']];
const called=(...parts)=>{const said=parts.join(' ');return CALLED.filter(([pattern])=>pattern.test(said)).map(([,words])=>words).join(' ');};
const plain=value=>String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const split=value=>plain(value).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const said=(...parts)=>parts.filter(Boolean).join(' · ');

export function searchRecords(data={},{today=new Date().toISOString().slice(0,10),now=new Date()}={}){
  const rows=[],live=list=>(list||[]).filter(record=>!record.deleting);
  const add=row=>rows.push({detail:'',figure:'',words:'',query:row.title,...row});
  for(const r of live(data.travel))add({group:'numbers',tool:'travel',destination:isMembership(r)?'travel':'documents',id:r.id,title:r.name,
    detail:said(r.category,r.traveler,r.expires?`Expires ${r.expires}`:''),words:`number ${called(r.category,r.name)}`,
    ...(r.number?{value:r.number}:{reveal:'travel'})});
  for(const r of live(data.personal))add({group:'numbers',tool:'personal',id:r.id,title:r.label,detail:said(r.person,r.category,r.hint,r.expires?`Expires ${r.expires}`:''),
    words:`number ${called(r.label,r.category)}`,reveal:'personal',secret:r.secret});
  const entries=live(data.rewards);
  for(const r of entries){
    if(r.kind==='card'&&r.state!=='cancelled')add({group:'cards',tool:'rewards',view:'wallet',id:r.id,title:r.name,detail:said(r.source,r.secretHint?`•••• ${r.secretHint}`:'',r.value),
      words:'card number credit',...(r.secret?{reveal:'card',secret:r.secret}:{})});
    else if(r.kind==='balance')add({group:'points',tool:'rewards',scope:isLoyaltyReward(r)?'memberships':'cards',view:'wallet',id:r.id,title:programShort(r)||r.name,query:r.name,
      detail:said(r.name,r.value===UNREAD_BALANCE?'Balance not read':''),figure:r.value===UNREAD_BALANCE?'':r.value,words:`${r.source} points miles balance loyalty`});
  }
  for(const perk of perkList({entries,documents:data.perks||[],now}))add({group:'perks',tool:'rewards',view:'perks',id:perk.id,title:perk.sentence,query:perk.name,
    detail:said(perk.source,perk.left?`${perk.left} left`:'',perk.used?'Used':'',perk.enroll?'Enroll first':''),words:`${perk.name} ${perk.merchant} ${perk.kind} benefit perk discount credit`,url:perk.url,used:perk.used});
  for(const catalog of usableCatalogs(live(data.programs),entries))for(const offer of catalog.offers||[]){
    if(offerExpired(offer,today))continue;
    add({group:'offers',tool:'rewards',view:'offers',id:`${catalog.id}:${offer.key}`,title:offer.name,detail:said(offer.summary,offer.card||catalog.label,offer.dates),
      words:`${offer.category} ${catalog.label} offer discount`,url:offerUrl(catalog.programId||catalog.id,offer)});
  }
  for(const r of live(data.people))add({group:'people',tool:'people',id:r.id,title:r.name,detail:said(r.role,r.location),words:'person family address'});
  for(const r of live(data.reminders)){const due=reminderDue(r,today);add({group:'reminders',tool:'reminders',id:r.id,title:r.title,detail:said(r.subject,r.kind,due.due?duePhrase(due):''),words:'reminder date'});}
  for(const r of live(data.subscriptions)){
    if(r.state==='Canceled'||r.state==='Not recurring')continue;
    const yearly=annualCost(r);
    add({group:'subscriptions',tool:'subscriptions',id:r.id,title:r.name,detail:said(r.account,r.renewal?`Renews ${r.renewal}`:''),figure:yearly?`${money(yearly,r.currency)} a year`:'',words:'subscription charge bill'});
  }
  for(const r of live(data.trips))add({group:'trips',tool:'trips',id:r.id,title:r.title,detail:said(r.start&&r.end?`${r.start} to ${r.end}`:r.start),words:`${r.kind} trip travel ${r.request}`});
  for(const r of live(data.sizes))add({group:'sizes',tool:'sizes',id:r.id,title:r.item,detail:said(r.brand,r.fit),figure:r.size,words:'size clothing'});
  for(const r of live(data.gifts))add({group:'gifts',tool:'gifts',id:r.id,title:r.idea,detail:said(r.person,r.status),words:'gift present'});
  for(const r of live(data.replacements))add({group:'replacements',tool:'replacements',id:r.id,title:r.item,detail:r.variant,words:'buy again part filter'});
  const ledger=data.finance||[];
  for(const [list,word] of [[portfoliosOf(ledger),'portfolio account'],[holdingsOf(ledger),'fund holding'],[propertiesOf(ledger),'property house home']])
    for(const r of list)add({group:'finance',tool:'finance',id:r.id,title:r.name,words:word});
  for(const r of trustsOf(data.planning))add({group:'planning',tool:'planning',id:r.id,title:r.name,detail:said(r.terms.trustees?.text),
    words:`trust estate plan agreement ${Object.values(r.terms).map(term=>term.text).join(' ')}`});
  for(const r of giftsOf(data.planning))add({group:'planning',tool:'planning',id:r.id,title:`${r.donor} to ${r.to}`,detail:r.date,figure:money(r.amount),words:'gift exemption'});
  for(const r of returnsOf(data.planning))add({group:'planning',tool:'planning',id:r.id,title:`${r.year} gift tax return`,detail:r.donor,words:'form 709 exemption gst'});
  const filed=live(data.taxFigures);
  for(const source of knownSources(filed)){
    const years=filed.filter(r=>r.source===source).map(r=>r.year).sort();
    add({group:'taxes',tool:'taxes',id:`tax:${source}`,title:source,detail:years[0]===years.at(-1)?years[0]:`${years[0]} to ${years.at(-1)}`,words:'tax k-1 1099 income'});
  }
  const screens=[...APP_AREAS.flatMap(area=>area.views),...CAPABILITIES.map(item=>item.id)].filter((id,at,all)=>all.indexOf(id)===at&&!['attention','more','rankings'].includes(id));
  for(const id of screens)add({group:'screens',tool:id,id:`screen:${id}`,title:capabilityLabel(id),query:''});
  return rows;
}
// Words that ask rather than name. "What is my United number" is a search for
// United; a question made only of these is searched as it was typed.
const ASKING=new Set(['a','an','at','can','do','find','for','get','have','how','i','in','is','me','my','of','on','s','show','the','to','what','where','which','with']);
// Every word has to be there, as the start of a word before the middle of one,
// and a hit in the name counts for more than one in the line under it.
export function findRecords(rows,query=''){
  const all=split(query),named=all.filter(word=>!ASKING.has(word)),terms=named.length?named:all;
  if(!terms.length)return [];
  const wantsNumber=terms.some(term=>/^numbers?$/.test(term));
  return rows.flatMap(row=>{
    const title=split(row.title),detail=split(row.detail),words=split(row.words);
    let score=0;
    for(const term of terms){
      const at=title.includes(term)?8:title.some(word=>word.startsWith(term))?6:detail.some(word=>word.startsWith(term))?3
        :words.some(word=>word.startsWith(term))?2:term.length>2&&[...title,...detail].some(word=>word.includes(term))?1:0;
      if(!at)return [];
      score+=at;
    }
    if(plain(row.title)===plain(query).trim())score+=8;
    if(wantsNumber&&(row.value||row.reveal))score+=10;
    if(row.used)score-=2;
    return [{row,score}];
  }).sort((a,b)=>b.score-a.score||a.row.title.localeCompare(b.row.title)).map(({row,score})=>({...row,score}));
}
// Results by kind, the kind holding the best match first. A long run shows its
// best few and counts the rest.
export const SEARCH_SHOWN=5;
export function searchGroups(found){
  return SEARCH_GROUPS.map(([key,title],order)=>({key,title,order,rows:found.filter(row=>row.group===key)})).filter(group=>group.rows.length)
    .sort((a,b)=>b.rows[0].score-a.rows[0].score||a.order-b.order);
}
