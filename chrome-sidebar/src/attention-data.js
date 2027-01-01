import {isLoyaltyReward} from './balance-data.js';
import {isMembership} from './info-data.js';
import {attentionSplit,localDate,daysBetween,dueDay} from './reminder-data.js';
import {rewardOpportunities} from './reward-opportunities.js';
import {setupTarget} from './benefit-setup.js';
import {subscriptionAttention} from './subscription-data.js';
import {financeAttention} from './finance-data.js';
// A day as a person says it, with its year only when it is another year.
export const attentionDay=(date,today=localDate())=>`${dueDay(date)}${String(date).slice(0,4)===today.slice(0,4)?'':`, ${String(date).slice(0,4)}`}`;
export const ATTENTION_SOURCES={reminders:'Reminders',rewards:'Rewards & benefits',travel:'Documents & memberships',personal:'Personal information',finance:'Net worth',subscriptions:'Subscriptions'};
// A projection of source records, never a second store of dates or completion state.
export function attentionItems(data,{today=localDate()}={}){
  const items=[];
  const add=(tool,r,title,reason,due='',days=null,more={})=>items.push({id:`${tool}:${r.id}`,tool,recordId:r.id,destination:tool==='travel'&&!isMembership(r)?'documents':tool,title,reason,due,days,when:due?attentionDay(due,today):'',view:{},pending:!!r.pending,...more});
  const usable=tool=>(data[tool]||[]).filter(r=>!r.deleting&&!r.conflict);
  for(const r of attentionSplit(usable('reminders'),{today}).now)add('reminders',r,r.title,r.days<0?'Overdue reminder':'Upcoming reminder',r.due,r.days);
  // The wallet's own projection, so an item here is the item under For you,
  // with the same key and the same answer.
  for(const item of rewardOpportunities({entries:usable('rewards'),resolutions:data.wallet||[]},{now:new Date(`${today}T12:00:00`)}).urgent)
    // Which card it is on is the first thing asked about a benefit, so the row
    // says it before it is opened.
    add('rewards',{id:item.recordId||item.key,pending:!!item.entry?.pending},item.title,
      [[item.source,item.hint?`•••• ${item.hint}`:''].filter(Boolean).join(' '),item.kind==='use'?`${item.entry?.cadence&&!item.entry.due?'resets after':'ends'} ${attentionDay(item.deadline,today)}`:item.why].filter(Boolean).join(' · '),
      item.deadline||'',item.deadline?daysBetween(today,item.deadline):null,{when:'',benefit:item.entry?setupTarget(item.entry,(data.rewards||[]).find(card=>card.id===item.entry.card&&card.kind==='card')||null):null,view:{query:item.entry?.name||'',scope:item.entry&&isLoyaltyReward(item.entry)?'memberships':'cards'}});
  for(const tool of ['travel','personal'])for(const r of usable(tool))if(r.expires){const days=daysBetween(today,r.expires);if(days<=90)add(tool,r,r.name||r.label,days<0?'Document expired':'Document expires soon',r.expires,days);}
  // A portfolio nobody has marked in a season, named once rather than once per
  // asset class — three stale figures in one account is one thing to go and do.
  for(const r of financeAttention(data.finance||[],{today}))add('finance',r,`Update net worth for ${r.name}`,r.asOf?`Newest figure is from ${attentionDay(r.asOf,today)}, ${daysBetween(r.asOf,today)} days ago`:'No figures recorded');
  for(const r of subscriptionAttention(usable('subscriptions'),today))add('subscriptions',r,r.name,r.reason,r.due,r.days);
  // The wallet's answers and the looked-up perks inform other rows; they are
  // never items themselves.
  for(const [tool,rows] of Object.entries(data))if(ATTENTION_SOURCES[tool])for(const r of rows||[])if(r.conflict)add(tool,r,r.name||r.title||r.label||ATTENTION_SOURCES[tool],'Resolve conflicting edits');
  return items.sort((a,b)=>(a.days??1e6)-(b.days??1e6)||a.title.localeCompare(b.title));
}
