// Where each Needs attention row is dealt with. One of three places:
//   benefit — an issuer's panel for one benefit, which a host that can work a
//             tab opens on the right card (`openSetup` in `card-update.js`);
//   url     — a page elsewhere: an issuer's, a provider's, or an account's;
//   neither — the saved record itself, in the tool that keeps it.
import {ledgerRows,financeCurrencies} from './finance-data.js';
import {firmLabel,FINANCE_SITES} from './account-sites.js';
import {subscriptionAlerts} from './subscription-data.js';
import {httpsOnly} from './rewards-data.js';

// The account page of the firm holding most of a portfolio, which is the one
// whose figure moves it. A portfolio read from no firm this knows has none.
function accountPage(item,records,today){
  const portfolio=records.find(record=>record.id===item.recordId);
  if(!portfolio)return '';
  const held=new Map();
  for(const {currency} of financeCurrencies(records))
    for(const row of ledgerRows(records,{currency,today,firmName:firmLabel}))
      if(row.portfolio===portfolio.number&&row.heldAt)held.set(row.heldAt,(held.get(row.heldAt)||0)+Math.abs(row.value));
  const [most]=[...held].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  return most?FINANCE_SITES.find(site=>site.label===most[0])?.url||'':'';
}
// `tabs` is whether this host reads the page beside it. Where it cannot, an
// account's own page is no help: a figure is entered in Net worth itself.
export function attentionPlace(item,data,{today,url='',tabs=false}={}){
  const record=(data[item.tool]||[]).find(other=>other.id===item.recordId);
  // Two versions of a record are settled on the record and nowhere else.
  if(record?.conflict)return {};
  if(item.benefit)return tabs&&item.benefit.issuer?{benefit:item.benefit}
    :{url:item.benefit.issuer?item.benefit.url:url||item.benefit.url};
  if(item.tool==='finance')return {url:tabs?accountPage(item,data.finance||[],today):''};
  // A possible charge, and one that looks wrong, is answered on the record. A
  // renewal is stopped or kept with whoever charges for it.
  if(item.tool==='subscriptions')return {url:record?.state==='Active'&&!subscriptionAlerts(record,today).length?httpsOnly(record.url):''};
  return {};
}
