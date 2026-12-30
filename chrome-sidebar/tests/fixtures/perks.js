// Synthetic perks for the previews: fictional terms, in the shape the Worker's
// lookup saves, for whichever cards the fixture wallet holds.
import {perkSubjects} from '../../src/perk-data.js';
const day=days=>new Date(Date.now()+days*86400000).toISOString();
const PERKS=[
  {name:'Travel credit',sentence:'You get $300 a year back on any travel you buy with this card',kind:'money',amount:300,cadence:'annual',merchant:''},
  {name:'Coffee credit',sentence:'You get $7 a month at Synthetic Coffee if you add the card to its app',kind:'money',amount:7,cadence:'monthly',merchant:'Synthetic Coffee',enroll:true},
  {name:'Saks credit',sentence:'You get $50 at Saks twice a year if you enroll first',kind:'money',amount:50,cadence:'semiannual',merchant:'Saks',enroll:true},
  {name:'Hotel discount',sentence:'You get 20% off at the Synthetic Airport Hotel if you book on its own site and pay with this card',kind:'discount',merchant:'Synthetic Airport Hotel',isNew:true},
  {name:'Example Lounges',sentence:'You can get into any of 30 Example Lounges if you’re flying the same day on any airline; guests cost $50',kind:'lounge',merchant:'Example Lounges'},
  {name:'Partner airline club',sentence:'You can get into the Synthetic Airlines club if you’re flying Synthetic Airlines that day',kind:'lounge',merchant:'Synthetic Airlines'},
  {name:'Hotel gold status',sentence:'You get Gold status at Example Hotels, with free breakfast and upgrades, if you enroll',kind:'status',enroll:true},
  {name:'Cell phone protection',sentence:'You’re covered for up to $800 a claim on a broken phone if you pay the bill with this card',kind:'protection'}];
export const perkDocuments=entries=>perkSubjects(entries).slice(0,2).map((subject,at)=>({id:subject.id,subject:subject.name,kind:subject.kind,revision:'synthetic',
  since:day(-60),checkedAt:day(-1),attemptedAt:day(-1),url:'https://example.com/benefits',error:'',
  perks:PERKS.slice(0,at?3:PERKS.length).map(({isNew,...perk})=>({amount:null,cadence:'',merchant:'',enroll:false,ends:'',url:'https://example.com/benefits',firstSeen:isNew?day(-2):day(-60),...perk}))}));
export const buyingResearch={item:'Synthetic Laptop 14-inch, 16 GB, 512 GB',category:'Online shopping',checked:day(0),
  timing:'Wait if you can: the maker’s spring sale has cut this model by $150 two years running.',alternative:'',
  options:[
    {seller:'Dell',price:1899,shipping:0,condition:'new',code:'SAVE100',codeOff:100,codeTerms:'new customers only',portal:'Rakuten',portalRate:4,note:'30-day returns',url:'https://example.com/dell'},
    {seller:'Example Warehouse Club',price:1849,shipping:15,condition:'new',code:'',codeOff:null,codeTerms:'',portal:'',portalRate:null,note:'Members only; second year of warranty included',url:'https://example.com/club'},
    {seller:'Synthetic Electronics',price:1999,shipping:null,condition:'new',code:'',codeOff:null,codeTerms:'',portal:'TopCashback',portalRate:2,note:'',url:'https://example.com/electronics'},
    {seller:'Dell',price:1499,shipping:0,condition:'refurbished',code:'',codeOff:null,codeTerms:'',portal:'',portalRate:null,note:'Same warranty as new',url:'https://example.com/refurbished'}]};
