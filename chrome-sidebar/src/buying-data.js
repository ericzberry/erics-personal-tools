// The best way to buy one thing: where, at what price, with which card, and
// what else would bring it down.
//
// The web lookup supplies sellers, prices, codes and portals, each with the
// page it was read on; everything that decides between them is arithmetic here
// over that and the owner's own cards, credits and offers (`advise`). A price
// counts, the card's return counts, and nothing that might not work does: a
// code nobody has tried and a portal's rate are said beside the total, never
// taken off it.
import {PURCHASE_CATEGORIES,sameMerchant} from './card-data.js';
import {httpsOnly} from './rewards-data.js';
import {advise} from './purchase-data.js';
import {money} from './money.js';
export const BUYING_LIMIT=8;
export const CONDITIONS=['new','open box','refurbished','used'];
const text=(value,max)=>String(value??'').replace(/\s+/g,' ').trim().slice(0,max);
const figure=(value,max=1e7)=>{const amount=value===null||value===undefined||value===''?NaN:Number(value);return Number.isFinite(amount)&&amount>=0&&amount<=max?Math.round(amount*100)/100:null;};
export function parseBuyingResearch(input){
  if(!input||typeof input!=='object')throw Error('The search returned nothing to compare.');
  const seen=new Set();
  const options=(Array.isArray(input.options)?input.options:[]).map(option=>{
    const seller=text(option?.seller,120),price=figure(option?.price),url=httpsOnly(option?.url);
    if(!seller||!price||!url)return null;
    return {seller,price,url,shipping:figure(option.shipping,1e5),condition:CONDITIONS.includes(option.condition)?option.condition:'new',
      code:text(option.code,40),codeOff:figure(option.codeOff),codeTerms:text(option.codeTerms,160),
      portal:text(option.portal,80),portalRate:figure(option.portalRate,100),note:text(option.note,200)};
  }).filter(option=>{
    const id=option&&`${option.seller.toLowerCase()} ${option.condition} ${option.price}`;
    if(!id||seen.has(id))return false;
    seen.add(id);return true;
  }).slice(0,BUYING_LIMIT);
  if(!options.length)throw Error('No current price could be confirmed. Name the exact model, or add a store.');
  return {item:text(input.item,200),category:PURCHASE_CATEGORIES.includes(input.category)?input.category:'Other',
    timing:text(input.timing,300),alternative:text(input.alternative,300),checked:text(input.checked,30),options};
}
// What the owner's cards and memberships give at one seller, in the words the
// perks list says it in. A credit the wallet tracks is already in `advise`.
export const perksAt=(perks=[],merchant='')=>merchant?perks.filter(perk=>!perk.used&&!perk.entryId&&perk.merchant&&sameMerchant(perk.merchant,merchant)):[];
// Every seller with the best of the owner's cards on it, cheapest after what
// comes back first. A used one never outranks a new one on price alone: it is
// a different thing, so new comes first and the rest follow in their own order.
export function buyingPlan(research,{cards=[],wallet=[],catalogs=[],perks=[],today}={}){
  const options=research.options.map(option=>{
    const total=option.price+(option.shipping||0);
    let best=null;
    if(cards.length){
      try{best=advise({cards,wallet,catalogs,purchase:{category:research.category,channel:'Online',amount:total,merchant:option.seller},...(today?{today}:{})}).rows[0]||null;}
      catch{best=null;}
    }
    const back=best?.total||0;
    const extras=[
      ...(option.code?[`Try code ${option.code}${option.codeOff?` for ${money(option.codeOff)} off`:''}${option.codeTerms?`: ${option.codeTerms}`:''}`]:[]),
      ...(option.portal?[`Start at ${option.portal}${option.portalRate?` for about ${option.portalRate}% (${money(option.price*option.portalRate/100)}) back`:''}`]:[]),
      ...perksAt(perks,option.seller).map(perk=>`${perk.sentence} (${perk.source})`),
      ...(best?.after||[])];
    return {...option,total,back,net:Math.max(0,total-back),card:best?(best.hint?`${best.name} •••• ${best.hint}`:best.name):'',extras,
      shippingKnown:option.shipping!==null};
  }).sort((a,b)=>Number(a.condition!=='new')-Number(b.condition!=='new')||a.net-b.net||a.seller.localeCompare(b.seller));
  return {...research,options};
}
