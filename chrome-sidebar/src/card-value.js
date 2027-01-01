// What the cards are giving back: what to use now, what has been used this
// year, and each card's annual fee beside it.
//
// A tracker says what is left of a credit in the period it is in, and the next
// reading writes over it, so nothing in the wallet remembers what a year came
// to. Each reading therefore leaves one small record per credit per year
// behind it (`use`, in `wallet-data.js`): what was used in each period, by the
// month the period began. The fee is the one the weekly lookup read off the
// issuer's page, or the owner's own figure where they set one.
//
// Nothing here guesses. A credit no tracker was read for this year adds
// nothing and is said to be unread, and an unknown fee is never a fee of zero.
import {rewardWorth,periodStart} from './rewards-data.js';
import {creditAmount,formatAmount} from './credit-data.js';
import {cardAccounts,bindingKey} from './wallet-data.js';
import {key,usableRewards,cardProductName} from './card-data.js';
import {perkList,offerRows,freeMoney} from './perk-data.js';
import {resolved} from './reward-opportunities.js';

const cents=value=>Math.round(value*100)/100;
// A credit counted from the day the card was opened, not from January.
const ANNIVERSARY=/\b(anniversary|card ?member(ship)? year|account year)\b/i;
const single=value=>(String(value||'').match(/\$\s?\d/g)||[]).length===1;
export const useKey=(entryId,now=new Date())=>`${entryId}:${now.getFullYear()}`;
// The record a tracker's reading leaves, or null where it cannot say what was
// used. `entry` is the saved credit as it stood before this reading, and
// `record` what this year already holds for it.
export function creditUse({entryId,card='',entry=null,row,record=null,now=new Date()}){
  const cadence=row.cadence||entry?.cadence||'',start=periodStart(cadence,now);
  // The saved terms stand in for an amount the page did not print only where
  // they state one figure for the same period.
  const amount=row.period??(entry&&cadence===entry.cadence&&single(entry.value)?rewardWorth({value:entry.value}):null);
  if(!start||amount===null||!(row.remaining<=amount))return null;
  const used=cents(amount-row.remaining),month=String(new Date(start).getMonth()+1).padStart(2,'0');
  let total=used;
  if(cadence==='annual'){
    // A yearly credit may run from the card's own anniversary, and then money
    // used last autumn is still on the tracker in January. So what counts is
    // what has changed since the last reading; a figure that fell is a credit
    // that started over.
    const own=ANNIVERSARY.test([entry?.value,entry?.notes,row.notes].join(' '));
    const last=entry?.remaining?creditAmount(entry.remaining):null;
    const before=record?record.seen:last===null?null:Math.max(0,cents(amount-last));
    total=(record?.uses[month]||0)+(before===null?(own?0:used):used<before?used:used-before);
    total=cents(own?total:Math.min(total,amount));
  }
  return {kind:'use',key:useKey(entryId,now),card:card||record?.card||'',seen:used,uses:{...record?.uses,[month]:total}};
}
export const sameUse=(one,two)=>!!one&&!!two&&one.card===two.card&&one.seen===two.seen&&JSON.stringify(one.uses)===JSON.stringify(two.uses);

// The credits with money in them today, the soonest to go first. A reading
// taken before this period began describes another one: the credit has started
// over, so what it gives is the whole allowance and is said as that.
const SOON=14;
export function useNow({entries=[],documents=[],catalogs=[],records=[],now=new Date()}={}){
  const live=usableRewards(entries).filter(entry=>!entry.deleting&&!entry.conflict),byId=new Map(live.map(entry=>[entry.id,entry]));
  const today=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const credits=creditRows({entries,documents,now}).map(row=>{
    const entry=byId.get(row.entryId),start=periodStart(row.cadence,now);
    const current=!!entry&&Date.parse(entry.updatedAt)>=start;
    // One with no period of its own is spent once and for all.
    if(row.used&&current)return null;
    const left=current&&entry.remaining?creditAmount(entry.remaining):null;
    if(left===0)return null;
    return {...row,hint:byId.get(entry?.card)?.secretHint||'',worth:left??row.amount,
      figure:left!==null?`${formatAmount(left)} left`:`${formatAmount(row.amount)} allowance`,read:left!==null};
  });
  // An offer is worth a line once it is on the card and about to end.
  const offers=offerRows({catalogs,entries,now}).filter(row=>!row.enroll&&row.days!==null&&row.days<=SOON)
    .map(row=>({...row,hint:'',worth:row.amount||0,figure:'',read:true}));
  return [...credits,...offers].filter(Boolean)
    .map(row=>({...row,key:`now:${row.entryId||row.id}`.slice(0,200),fingerprint:String(row.amount??'')}))
    .filter(row=>!resolved(row,records,today))
    .sort((a,b)=>(a.days??9999)-(b.days??9999)||b.worth-a.worth||a.name.localeCompare(b.name));
}
// Every credit with a figure, each once. Where the wallet holds a card's own
// credits those are the list; the lookup's words for a card stand in only
// where it holds none, or one credit under two names would be there twice.
function creditRows({entries,documents,now}){
  const rows=perkList({entries,documents,now}).filter(row=>row.kind==='money'&&row.amount);
  const cardOf=new Map(entries.map(entry=>[entry.id,entry.card]));
  const held=new Set(rows.filter(row=>row.entryId).map(row=>cardOf.get(row.entryId)).filter(Boolean));
  return rows.map(row=>({...row,cardId:row.entryId?cardOf.get(row.entryId)||'':row.id.split(':')[0]}))
    .filter(row=>row.entryId||!held.has(row.cardId));
}

// The year so far, and each open card's fee against it. `saved` is null until
// a tracker has been read this year: unknown, which is not nothing.
export function cardValue({entries=[],cards=[],documents=[],records=[],now=new Date()}={}){
  const year=now.getFullYear(),byId=new Map(entries.map(entry=>[entry.id,entry]));
  const uses=records.filter(record=>record.kind==='use'&&!record.deleting&&record.key.endsWith(`:${year}`)).map(record=>{
    const card=byId.get(record.key.slice(0,36))?.card||record.card;
    return {card,total:Object.values(record.uses||{}).reduce((sum,value)=>sum+value,0)};
  }).filter(use=>byId.get(use.card)?.state!=='cancelled');
  const sum=list=>list.length?cents(list.reduce((total,use)=>total+use.total,0)):null;
  const credits=creditRows({entries,documents,now});
  const rows=cardAccounts(entries.filter(entry=>!entry.deleting&&!entry.conflict),cards).map(account=>{
    const id=account.id||bindingKey(account.product),product=key(cardProductName(account.product));
    const own=records.find(record=>record.kind==='fee'&&!record.deleting&&record.key===id);
    const doc=documents.find(item=>item.kind==='card'&&key(item.subject)===product);
    const fee=own?own.amount:Number.isFinite(doc?.fee)?doc.fee:null;
    const used=sum(uses.filter(use=>account.id&&use.card===account.id));
    const mine=credits.filter(row=>account.id&&row.cardId===account.id);
    return {id,product:account.product,hint:account.hint,fee,own:!!own,used,allowance:freeMoney(mine),
      tracked:mine.length>0,left:fee===null||used===null?null:cents(Math.max(0,fee-used))};
  }).sort((a,b)=>(b.fee??-1)-(a.fee??-1)||a.product.localeCompare(b.product)||a.hint.localeCompare(b.hint));
  const tracked=rows.filter(row=>row.tracked||row.used!==null);
  return {year,saved:sum(uses),cards:rows,read:tracked.filter(row=>row.used!==null).length,tracked:tracked.length};
}
