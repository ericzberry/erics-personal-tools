// What a Needs attention row says once it is opened: where the thing comes
// from, what it does and how to use it, in the words of the records the owner
// already has. Read-only, and never a sealed value or an account number beyond
// the last four digits the wallet shows everywhere else.
import {perkList,perkSentence,perkKind} from './perk-data.js';
import {key,cardProductName} from './card-data.js';
import {httpsOnly} from './rewards-data.js';
import {ledgerRows,financeCurrencies} from './finance-data.js';
import {firmLabel} from './account-sites.js';
import {money} from './money.js';
import {attentionDay} from './attention-data.js';

// Words that name a kind of benefit rather than whose it is, so sharing them
// does not make two benefits the same one.
const COMMON=new Set('a an and at in of on or the to with for your access annual benefit benefits card complimentary credit credits dining enrollment fee hotel membership monthly pass program quarterly statement status travel visit visits'.split(' '));
const words=value=>new Set(key(value).split(' ').filter(word=>word&&!COMMON.has(word)));
// The card's published benefit under another title: "Delta Sky Club Visits" in
// the wallet, "Delta Sky Club access" on the issuer's page. Two distinctive
// words, the same kind and the same card, or nothing is claimed.
function publishedFor(entry,card,rows){
  const own=words(entry.name),kind=perkKind(entry);
  return rows.filter(row=>!row.entryId&&row.kind===kind&&card&&key(row.source).includes(key(cardProductName(card.name))))
    .map(row=>({row,shared:[...words(row.name)].filter(word=>own.has(word)).length}))
    .filter(match=>match.shared>=2).sort((a,b)=>b.shared-a.shared)[0]?.row||null;
}
function benefitDetail(item,data,now){
  const entries=(data.rewards||[]).filter(entry=>!entry.deleting);
  const entry=entries.find(other=>other.id===item.recordId);
  if(!entry)return {};
  const card=entries.find(other=>other.id===entry.card&&other.kind==='card')||null;
  const rows=perkList({entries,documents:data.perks||[],now});
  const mine=rows.find(row=>row.entryId===entry.id);
  // A row the lookup did not match carries the entry's own id.
  const published=mine&&mine.id!==entry.id?mine:publishedFor(entry,card,rows);
  const lead=published?.sentence||mine?.sentence||perkSentence(entry);
  return {lead,url:httpsOnly(entry.url)||published?.url||httpsOnly(card?.url),facts:[
    ['Includes',lead.includes(entry.value)?'':entry.value],
    ['Left',entry.remaining],
    ['Notes',entry.notes]]};
}
function portfolioDetail(item,data,today){
  const portfolio=(data.finance||[]).find(record=>record.id===item.recordId)||{};
  const latest=new Map();
  for(const {currency} of financeCurrencies(data.finance||[]))
    for(const row of ledgerRows(data.finance||[],{currency,today,firmName:firmLabel}))if(row.portfolio===portfolio.number){
      const name=[row.asset,row.heldAt].filter(Boolean).join(' at ');
      if(!latest.has(name)||latest.get(name)<row.asOf)latest.set(name,row.asOf);
    }
  // Oldest first, because that is the one to go and read. The page has the rest.
  const rows=[...latest].sort((a,b)=>a[1].localeCompare(b[1])||a[0].localeCompare(b[0]));
  return {facts:[...rows.slice(0,6).map(([name,asOf])=>[name,attentionDay(asOf,today)]),
    ...(rows.length>6?[['More',`${rows.length-6} in Net worth`]]:[])]};
}
function subscriptionDetail(item,data,today){
  const record=(data.subscriptions||[]).find(other=>other.id===item.recordId);
  const last=[...(record?.charges||[])].sort((a,b)=>a.on.localeCompare(b.on)).at(-1);
  return {url:httpsOnly(record?.url),facts:[['Billed to',record?.account],
    ['Last charge',last?`${money(last.amount,record.currency)} on ${attentionDay(last.on,today)}`:''],
    ['On the statement',last?.description],['Notes',record?.notes]]};
}
export function attentionDetail(item,data,{today,now=new Date()}={}){
  const record=(data[item.tool]||[]).find(other=>other.id===item.recordId);
  const detail=item.tool==='rewards'?benefitDetail(item,data,now)
    :item.tool==='finance'?portfolioDetail(item,data,today)
    :item.tool==='subscriptions'?subscriptionDetail(item,data,today)
    :item.tool==='reminders'?{facts:[['For',record?.subject],['Notes',record?.notes]]}
    :{facts:[['Type',record?.category],['For',record?.traveler]]};
  return {lead:detail.lead||'',url:detail.url||'',facts:(detail.facts||[]).filter(([,value])=>value)};
}
