// Local synthetic fixture for Financial planning. Not copied into release
// builds. The controller, view and styles are the real modules; the trusts,
// the ledger, the vault and the reading are synthetic. `?state=empty` opens it
// before anything is recorded, and `?state=trusts` with trusts but no gifts.
import {mountPlanning} from '../src/planning.js';
import {markRef} from '../src/finance-data.js';
import {normalizePlanning,parsePlanningReading} from '../src/planning-data.js';
const vault={idleMs:900000,available:()=>true,unlocked:()=>true,touch(){},lock(){},
  async key(){return null;},async open(){return '';},async unlockWithRecoveryCode(){return null;},recoveryCode:()=>'EV1-SYNTHETIC'};
const portfolio=(number,name,kind)=>({id:`p${number}`,row:'portfolio',revision:'r',number,name,kind,currency:'USD'});
const mark=(portfolio,cls,asOf,amount)=>{const value={row:'mark',portfolio,class:cls,asOf,amount,firm:0};return {...value,id:markRef(value),revision:String(amount)};};
const ledger=[portfolio(1,'Synthetic Estate',1),portfolio(2,'Sample AB 21 Irrevocable Trust',5),portfolio(3,'Sample CD Irrevocable Descendants Trust',5),
  mark(1,10,'2026-12-20',5000000),mark(2,10,'2026-12-28',12480233.18),mark(2,9,'2026-12-28',318220.4),mark(2,12,'2026-06-30',8250000),
  mark(3,10,'2026-12-28',964020.11),mark(3,9,'2026-12-28',20114.9)];
const answer={document:'agreement',trust:{name:'Sample AB 2021 Irrevocable Family Trust',date:'2021-04-12',revocable:'irrevocable',taxed:'grantor',terms:[
  {id:'grantor',text:'Alex Sample creates the trust and makes the first contribution.',at:'Preamble'},
  {id:'trustees',text:'Blair Sample and Northern Example Trust Company serve together. The company alone decides discretionary distributions.',at:'Article IX(A)'},
  {id:'successors',text:'Casey Sample, then whomever the last trustee serving names in writing.',at:'Article IX(C)'},
  {id:'beneficiaries',text:'The grantor’s spouse and descendants, including anyone adopted before age 18.',at:'Article II'},
  {id:'income',text:'Taxed to the grantor because of the power to substitute property of equal value.',at:'§ 8.4'},
  {id:'gst',text:'Divided into exempt and non-exempt trusts; contributions are intended to be covered by the grantor’s GST exemption.',at:'Article VI'},
  {id:'distributions',text:'Income and principal as the independent trustee decides, for health, education, maintenance and support.',at:'Article III(A)'},
  {id:'withdrawal',text:'Each descendant may withdraw the annual exclusion amount for 30 days after written notice of a gift.',at:'Article IV'},
  {id:'substitution',text:'The grantor may reacquire trust property by substituting property of equal value, acting in a nonfiduciary capacity.',at:'§ 8.4'},
  {id:'ending',text:'Continues for as long as Delaware law allows.',at:'Article XI'},{id:'law',text:'Delaware law; administered in Wilmington.',at:'Article XIV'},
  {id:'other',label:'Family advisory committee',text:'Three adult descendants may advise the trustee on distributions; the advice does not bind it.',at:'Article X'}]},
  gifts:[{donor:'Alex Sample',to:'Sample AB 2021 Irrevocable Family Trust',date:'2021-04-12',amount:5000000}],returns:[],unread:'The schedule of contributed property was not attached.'};
const reading=parsePlanningReading(answer);
let records=new URLSearchParams(location.search).get('state')==='empty'?[]:[
  {id:'t1',revision:'r1',...normalizePlanning({...reading.trust,docs:[{id:'1SyntheticDriveFileId',name:'Sample AB 2021 Irrevocable Family Trust - executed.pdf',kind:1,date:'2021-04-12'},{id:'',name:'First amendment.docx',kind:2,date:'2023-02-01'}]})},
  {id:'t2',revision:'r1',...normalizePlanning({row:'trust',name:'Sample Revocable Living Trust',revocable:2,terms:{law:{text:'New York',at:'§ 12'}}})},
  {id:'g1',revision:'r1',...normalizePlanning({row:'gift',donor:'Alex Sample',to:'Sample AB 2021 Irrevocable Family Trust',date:'2025-03-02',amount:1250000,used:1231000,gst:1250000})},
  {id:'g2',revision:'r1',...normalizePlanning({row:'gift',donor:'Blair Sample',to:'Sample CD Irrevocable Descendants Trust',date:'2024-11-20',amount:2000000})},
  {id:'r1',revision:'r1',...normalizePlanning({row:'return',donor:'Alex Q. Sample',year:2024,used:9340000,gst:5000000,docs:[{id:'1SyntheticReturnFileId',name:'2024 Form 709.pdf',kind:6}]})}];
if(new URLSearchParams(location.search).get('state')==='trusts')records=records.filter(record=>record.row==='trust');
mountPlanning(document.getElementById('planning-root'),{vault,today:()=>'2027-01-01',credentials:{get:async()=>'synthetic'},openFinance(){},
  finance:{request:async()=>({records:ledger})},
  offline:{request:async(token,path,{method,value}={})=>{
    const id=path.split('/')[3];
    if(method)records=records.filter(record=>record.id!==id);
    if(method==='PUT')records=[...records,{...value,revision:crypto.randomUUID()}];
    return {records};}},
  remote:async(token,path)=>path.endsWith('/planning-intake')?{...reading,document:undefined}:path==='/v1/drive/find'?{files:[]}
    :{connections:[{id:'c1',name:'Synthetic',provider:'openai',hasApiKey:true}]},
  upload:async()=>({scan:'file-synthetic'}),download:async()=>new File(['synthetic '.repeat(100)],'agreement.txt',{type:'text/plain'})});
