import * as UI from './ui.js';
import {Figure,sourceLabel,staleNote} from './finance-overview.js';
import {classLabel} from '../finance-data.js';
import {DOCUMENT_TYPES,MAX_DOCUMENT} from '../planning-document.js';
import {TRUST_TERMS,TERM_GROUPS,REVOCABLE,TAXED,EXEMPTIONS,NEW_YORK_CLIFF,documentLabel,driveFileUrl} from '../planning-data.js';
const {Stack,Section,Note,Notice,Button,ActionGroup,Disclosure,FormField,Strong,Label,Link,ToolTitle,GroupTitle,RecordRow,Amount,Tabs,Toggle,AttachmentCard,money}=UI;

export function PlanningView(){
  return Stack([
    ToolTitle('Financial planning',{actionsId:'planning-actions',statusId:'planning-status'}),
    Tabs({id:'planning-tabs',label:'Financial planning',items:[
      {key:'trusts',label:'Trusts',content:[Stack([],{id:'planning-held',className:'finance-totals'}),
        Stack([],{id:'planning-trusts',className:'travel-list'})]},
      {key:'exemptions',label:'Exemptions',content:[Stack([],{id:'planning-exemptions',className:'planning-exemptions'})]}
    ]}),
    // One way in for everything: an agreement, an amendment, a return, or a
    // sentence about a gift. What it turns out to be is the reading's answer.
    Disclosure('Add',[
      UI.UploadField({id:'planning-drop',inputId:'planning-file',statusId:'planning-file-status',label:'Drop a document',
        formats:`PDF, Word or image · up to ${MAX_DOCUMENT/1_000_000} MB`,accept:DOCUMENT_TYPES.join(','),status:'',resetId:'planning-file-clear',resetLabel:'Remove file'}),
      UI.Form([FormField({id:'planning-note',label:'Google Drive link or note',kind:'textarea',rows:2,placeholder:'https://drive.google.com/…'}),
        ActionGroup([Button('Read',{id:'planning-read',type:'submit',variant:'primary',size:'compact'})],{compact:true})],{id:'planning-form'}),
      Notice('',{id:'planning-read-status'}),
      Stack([],{id:'planning-review',hidden:true})
    ],{id:'planning-add',titleHeading:true})
  ],{className:'travel-wallet finance-ledger planning'});
}

const termsIn=trust=>[...TRUST_TERMS.filter(term=>trust.terms?.[term.id]).map(term=>({...term,...trust.terms[term.id]})),
  ...(trust.other||[]).map(term=>({...term,group:'Other'}))];
const TermRow=({label,text,at,was=''})=>RecordRow({title:label,meta:at,notes:[text,was?`Replaces: ${was}`:'']});
// What the document provides, a run for each part of a trust.
export function TermList(trust,{previous=null}={}){
  const terms=termsIn(trust);
  return TERM_GROUPS.map(group=>({group,rows:terms.filter(term=>term.group===group)})).filter(({rows})=>rows.length)
    .map(({group,rows})=>Section([GroupTitle(group,{className:'record-group-title'}),...rows.map(term=>{
      const before=term.id&&previous?.terms?.[term.id]?.text||'';
      return TermRow({...term,was:before&&before!==term.text?before:''});
    })],{className:'record-group planning-terms'}));
}
// A document's name is the way to it in Drive.
function DocumentRow(doc){
  const row=RecordRow({title:doc.name,meta:[documentLabel(doc.kind),doc.date,doc.id?'':'no Drive link'].filter(Boolean).join(' · ')});
  if(doc.id)row.querySelector('.record-name').replaceChildren(Link(doc.name,driveFileUrl(doc.id)));
  return row;
}
const facts=trust=>[REVOCABLE[trust.revocable],TAXED[trust.taxed],trust.date?`Signed ${trust.date}`:''].filter(Boolean);

// What a trust holds: one line per asset class, each saying where its figure
// was read and the day it stands at.
function Holdings(totals){
  return totals.flatMap(total=>[
    ...total.classes.map(entry=>RecordRow({title:classLabel(entry.id),figure:Amount(entry.total,total.currency),
      meta:[[...new Set(entry.figures.map(figure=>sourceLabel(figure.source)))].join(', '),
        entry.oldest===entry.newest?entry.newest:`${entry.oldest} to ${entry.newest}`].join(' · ')}))
  ]);
}
// One trust: its name and what it holds on the line, and behind it the assets,
// the documents and every term. A trust with nothing linked in Net worth has
// no total, rather than a total of nothing.
export function TrustGroup({view,actions=[],extra=[],open=false,onToggle,onOpenLedger=null}){
  const {trust,totals,portfolios}=view;
  const verbs=ActionGroup(actions,{compact:true,className:'action-group action-group--compact record-actions'});
  verbs.addEventListener('click',event=>event.preventDefault());
  const stale=totals.map(total=>staleNote(total,total.currency)).filter(Boolean).join(' · ');
  const heading=Stack([
    Stack([GroupTitle(trust.name,{className:'record-group-title group-title--name'}),
      Note([stale,trust.pending?(trust.conflict?'Conflict':'Waiting to sync'):''].filter(Boolean).join(' · ')||(trust.id?'':'No document yet'))],{className:'group-name'}),
    Stack([...totals.map(total=>Amount(total.total,total.currency)),verbs],{className:'group-figure'})
  ],{className:'breakdown-row group-line'});
  const ledger=onOpenLedger&&portfolios.length?Button('Open in Net worth',{variant:'subtle',size:'compact'}):null;
  ledger?.addEventListener('click',onOpenLedger);
  const part=(title,rows,after=null)=>rows.length?Section([GroupTitle(title,{className:'record-group-title'}),...rows,after],{className:'record-group'}):null;
  const known=facts(trust);
  const body=[...extra,known.length?Note(known.join(' · ')):null,
    part('Assets',totals.length?Holdings(totals):[Note(portfolios.length?'No figures yet.':'Not linked to a portfolio in Net worth.')],ledger),
    part('Documents',(trust.docs||[]).map(DocumentRow)),...TermList(trust)].filter(Boolean);
  const group=Disclosure(heading,body,{className:'record-group portfolio-group'});
  group.open=open;
  group.addEventListener('toggle',()=>onToggle?.(group.open));
  return group;
}
export const HeldFigure=total=>Figure({label:'Held in trust',value:money(total.total,total.currency)});

const line=(title,value,meta='')=>RecordRow({title,figure:Amount(value),meta});
// The law's figure, the same for everyone: a limit, and named as one, because
// on its own it reads as what someone has used or has left.
export function ExemptionFigures(figures){
  return Section([GroupTitle(`${figures.year} limit per person`,{className:'record-group-title'}),
    line('Lifetime gift and estate',figures.lifetime),
    line('Generation-skipping (GST)',figures.lifetime),
    line('Annual gift, per recipient',figures.annual),
    line('New York estate',figures.newYork),
    line('New York cliff',Math.round(figures.newYork*NEW_YORK_CLIFF))
  ],{className:'record-group'});
}
// What one person has used and has left. Where a gift's exemption was never
// stated, what is left is an upper bound, and the line says so.
export function ExemptionPosition(position,figures){
  const title=GroupTitle(position.donor,{className:'record-group-title group-title--name'});
  if(!position.recorded)return Section([title,...['Lifetime','GST'].map(name=>RecordRow({title:`${name} used`,figure:'Not recorded'}))],{className:'record-group'});
  const from=[position.through?`${position.through} return`:'',position.later?`${position.later} ${position.through?'later ':''}gift${position.later===1?'':'s'}`:''].filter(Boolean).join(' and ');
  const pair=(name,entry)=>{
    const open=entry.unstated?`${entry.unstated} not stated`:'';
    // Nothing stated at all is not zero used.
    if(entry.unstated&&!entry.used)return [RecordRow({title:`${name} used`,figure:'Not stated',meta:from})];
    return [line(`${name} used`,entry.used,[from,open].filter(Boolean).join(' · ')),
      line(`${name} left`,entry.remaining,[`of ${figures.year}’s`,open?'at most':''].filter(Boolean).join(' · '))];
  };
  return Section([title,...pair('Lifetime',position.lifetime),...pair('GST',position.gst)],{className:'record-group'});
}
export const RecordRun=(title,rows)=>rows.length?Section([GroupTitle(title,{className:'record-group-title'}),...rows],{className:'record-group'}):null;
export const giftDetail=gift=>[gift.date,gift.used===null?'exemption not stated':`${money(gift.used)} exemption`,gift.gst===null?'':`${money(gift.gst)} GST`].join(' · ').replace(/ · $/,'');
export const EarlierYears=(current)=>Disclosure('Limits in earlier years',[Stack([
  ...['Year','Lifetime','Annual','New York'].map(name=>Label(name,{className:'planning-year-head'})),
  ...EXEMPTIONS.filter(entry=>entry.year<current).flatMap(entry=>[Label(String(entry.year)),Amount(entry.lifetime),Amount(entry.annual),Amount(entry.newYork)])
],{className:'planning-years'})]);

// What a reading would save, set out to be read before it is.
export function DraftReview(drafts){
  return drafts.map(({value,incoming,previous})=>value.row==='trust'
    ?Section([RecordRow({title:value.name,meta:previous?'Adds to this trust':'',detail:facts(incoming).join(' · '),extra:(incoming.docs||[]).map(DocumentRow)}),
      ...TermList(incoming,{previous})],{className:'planning-draft'})
    :value.row==='gift'?RecordRow({title:`${value.donor} to ${value.to}`,figure:Amount(value.amount),meta:previous?'Already recorded':'',detail:giftDetail(value)})
    :RecordRow({title:`${value.donor} · ${value.year} gift tax return`,figure:Amount(value.used),meta:previous?'Replaces the one recorded':'',
      detail:`Exemption used through ${value.year}${value.gst===null?'':` · ${money(value.gst)} GST`}`}));
}
export {AttachmentCard};

// A term's box opens about as tall as what is in it.
const lines=text=>Math.min(12,Math.max(2,Math.ceil(text.length/38)));
// The fields of one record. `read()` gives back the record as it now stands;
// the shared validator decides whether it can be saved.
export function RecordFields(record,{prefix,portfolios=[]}){
  const nodes=[],reads=[];
  const field=(key,label,kind,value,put,props={})=>{
    const node=FormField({id:`${prefix}-${key}`,label,kind,...props});
    const control=node.querySelector(`#${prefix}-${key}`);
    control.value=value??'';
    nodes.push(node);reads.push(out=>put(out,control.value.trim()));
  };
  const simple=(key,label,kind='text')=>field(key,label,kind,record[key],(out,value)=>{out[key]=value;});
  const cash=(key,label)=>field(key,label,'money',record[key]===null||record[key]===undefined?'':String(record[key]),(out,value)=>{out[key]=value===''?null:Number(value);});
  if(record.row==='gift'){simple('donor','From');simple('to','To');simple('date','Date','date');cash('amount','Amount');cash('used','Lifetime exemption used');cash('gst','GST exemption allocated');}
  if(record.row==='return'){simple('donor','Whose return');simple('year','Year','number');cash('used','Lifetime exemption used through that year');cash('gst','GST exemption used through that year');}
  const links=()=>(record.docs||[]).forEach((doc,index)=>{
    if(!doc.id)field(`doc-${index}`,`Google Drive link for ${doc.name}`,'url','',(out,value)=>{out.links[index]=value;});
  });
  if(record.row==='trust'){
    simple('name','Name');simple('date','Signed','date');
    if(portfolios.length){
      const chosen=new Set(record.portfolios);
      nodes.push(Section([GroupTitle('In Net worth',{className:'record-group-title'}),...portfolios.map(portfolio=>{
        const row=Toggle({id:`${prefix}-portfolio-${portfolio.number}`,label:portfolio.name,checked:chosen.has(portfolio.number)});
        row.querySelector('input').addEventListener('change',event=>{if(event.currentTarget.checked)chosen.add(portfolio.number);else chosen.delete(portfolio.number);});
        return row;
      })],{className:'planning-choices'}));
      reads.push(out=>{out.portfolios=[...chosen];});
    }
    links();
    for(const term of TRUST_TERMS)if(record.terms?.[term.id])field(`term-${term.id}`,term.label,'textarea',record.terms[term.id].text,
      (out,value)=>{out.terms={...out.terms,[term.id]:{...record.terms[term.id],text:value}};},{rows:lines(record.terms[term.id].text)});
    (record.other||[]).forEach((term,index)=>field(`other-${index}`,term.label,'textarea',term.text,(out,value)=>{out.others[index]={...term,text:value};},{rows:lines(term.text)}));
  }else links();
  return {nodes,read(){
    const out={...record,links:{},others:[...(record.other||[])]};
    for(const put of reads)put(out);
    const {links:found,others,...rest}=out;
    if(record.row==='trust')rest.other=others.filter(term=>term.text);
    return {record:rest,links:found};
  }};
}
