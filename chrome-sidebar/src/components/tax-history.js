import {Stack,Section,Note,Notice,Button,ActionGroup,Amount,Disclosure,FormField,FieldGrid,FindField,Strong,Label,Link,RowAction,ProgressBar,EDIT_GLYPH,DONE_GLYPH} from './ui.js';
import {LineChart} from './charts.js';
import {money,moneyShort} from '../money.js';
import {TAX_KINDS,TAX_DIMENSIONS,TAX_FIGURE_TYPES,TAX_STATUSES,lineFor} from '../tax-history-data.js';
import {TAX_TAXPAYERS,taxTypeLabel} from '../tax-data.js';

const options=list=>list.map(one=>({text:one.label,value:one.id}));
// What the years come to. The figures lead and the two questions about them —
// which figures, grouped how — are the only controls; reading and checking
// appear only while there is something to read or check.
export const TaxHistoryView=()=>Stack([
  Notice('',{id:'tax-history-status',role:'status'}),
  Stack([],{id:'tax-history-reading',hidden:true}),
  Stack([],{id:'tax-history-actions',className:'action-group action-group--compact'}),
  Stack([],{id:'tax-history-editor',hidden:true}),
  Stack([],{id:'tax-history-check',hidden:true}),
  Stack([
    FieldGrid([
      FormField({id:'tax-history-kind',label:'Show',kind:'select',hiddenLabel:true,options:options(TAX_KINDS)}),
      FindField({id:'tax-history-search',label:'Find an asset, type or year',placeholder:'Find'}),
      FormField({id:'tax-history-by',label:'Group by',kind:'select',options:options(TAX_DIMENSIONS)}),
      FormField({id:'tax-history-then',label:'Then by',kind:'select',options:options(TAX_DIMENSIONS)})
    ]),
    Stack([],{id:'tax-history-chart',hidden:true}),
    Stack([],{id:'tax-history-table',className:'tax-years'})
  ],{id:'tax-history-figures',className:'tax-history-figures',hidden:true})
],{className:'tax-history'});

export const ReadingProgress=({done,total,onStop})=>{
  const stop=Button('Stop',{variant:'secondary',size:'compact'});
  stop.addEventListener('click',onStop);
  return [Stack([Label(`Reading ${Math.min(done+1,total)} of ${total}`),stop],{className:'tax-reading-line'}),
    ProgressBar({label:'Reading tax documents',value:total?done/total*100:null})];
};
export const YearChart=(points,label)=>LineChart({label,zero:true,height:150,
  points:points.map(point=>({label:point.year,x:Number(point.year),value:point.cents/100})),
  format:value=>money(value),short:(value,digits)=>moneyShort(value,'USD',digits)});

const driveLink=record=>`https://drive.google.com/file/d/${encodeURIComponent(record.file)}/view`;
const total=cents=>cents===null?null:Amount(cents/100);
// A document's own amount at the foot of every total: its name opens it, and
// one that is not added up says which document is counted instead.
const DocumentLine=({record,line,cents,why},{onEdit,withLine,busy})=>Stack([
  Stack([Link(record.name||taxTypeLabel(record.type),driveLink(record)),
    ...[[withLine?line.label:'',why].filter(Boolean).join(' · ')].filter(Boolean).map(text=>Label(text,{className:'tax-document-note'}))],{className:'tax-document-name'}),
  Amount(cents/100,'USD',{className:`amount${cents<0?' amount--negative':''}${why?' tax-not-counted':''}`}),
  RowAction(EDIT_GLYPH,`Edit ${record.name}`,()=>onEdit(record),{disabled:busy})
],{className:'tax-document-line'});

// A year, an asset, a type or a taxpayer, closed to its name and its total,
// opening to the second grouping, and each of those to the documents behind
// it. `opened` is which ones are open, kept through a redraw.
export function FigureGroups(groups,{opened,onEdit,busy=false}){
  const block=(path,group,children,className)=>{
    const node=Disclosure([Stack([Strong(group.label),group.aside?Label('Not added',{className:'tax-document-note'}):null].filter(Boolean),{className:'tax-group-name'}),total(group.total)],children,{className:`tax-section ${className}`,open:opened.has(path)||undefined});
    node.addEventListener('toggle',()=>{node.open?opened.add(path):opened.delete(path);});
    return node;
  };
  return groups.map(group=>block(group.key,group,group.rows.map(row=>block(`${group.key}/${row.key}`,row,
    row.figures.map(figure=>DocumentLine(figure,{onEdit,busy,withLine:new Set(row.figures.map(one=>one.line.code)).size>1})),'tax-group-row')),'tax-group'));
}
// Documents a person should look at, each saying why, with the amounts that
// were read so most can be settled from here.
export const CheckList=(records,{onEdit,onAccept,busy=false})=>Disclosure([Strong('Check',{className:'tax-group-name'}),Label(String(records.length),{className:'tax-check-count'})],
  records.map(record=>Section([
    Stack([Stack([Link(record.name||taxTypeLabel(record.type),driveLink(record)),Label(record.check,{className:'tax-document-note'})],{className:'tax-document-name'}),
      ActionGroup([RowAction(EDIT_GLYPH,`Edit ${record.name}`,()=>onEdit(record),{disabled:busy}),
        RowAction(DONE_GLYPH,`${record.name} is right`,()=>onAccept(record),{disabled:busy})],{compact:true})],{className:'tax-document-line'}),
    ...record.figures.map(([code,cents])=>Stack([Label(lineFor(code).label),Amount(cents/100)],{className:'tax-figure-line'}))
  ],{className:'tax-check-row'})),{className:'tax-section tax-check'});

// One document's figures: the lines it states, and the rest of what its type
// can state behind one heading.
export function FigureEditor({draft,lines,sources=[],busy=false,onChange,onType,onSave,onCancel}){
  const field=(id,label,value,change,extra={})=>{
    const node=FormField({id:`tax-edit-${id}`,label,...extra}),input=node.querySelector(extra.kind==='select'?'select':'input');
    input.value=value;
    input.addEventListener(extra.kind==='select'?'change':'input',()=>change(input.value));
    return node;
  };
  const save=Button('Save',{variant:'primary',size:'compact',disabled:busy}),cancel=Button('Cancel',{variant:'secondary',size:'compact',disabled:busy});
  save.addEventListener('click',onSave);cancel.addEventListener('click',onCancel);
  const amount=line=>field(line.id,line.label,draft.amounts[line.code]??'',value=>onChange('amount',value,line.code),{kind:'money'});
  const stated=lines.filter(line=>draft.amounts[line.code]),rest=lines.filter(line=>!draft.amounts[line.code]);
  return Section([
    Strong(draft.name,{className:'tax-group-name'}),
    draft.check?Note(draft.check):null,
    FieldGrid([
      field('type','Document type',draft.type,onType,{kind:'select',options:options(TAX_FIGURE_TYPES)}),
      field('status','Version',draft.status,value=>onChange('status',value),{kind:'select',options:options(TAX_STATUSES)}),
      field('source','Asset',draft.source,value=>onChange('source',value),sources.length?{list:sources}:{}),
      field('year','Tax year',draft.year,value=>onChange('year',value)),
      field('taxpayer','Taxpayer',draft.taxpayer,value=>onChange('taxpayer',value),{kind:'select',options:[{text:'Choose a taxpayer',value:''},...options(TAX_TAXPAYERS)]}),
      ...(stated.length?stated:rest).map(amount)
    ]),
    stated.length&&rest.length?Disclosure('More lines',[FieldGrid(rest.map(amount))],{className:'tax-section'}):null,
    Notice('',{id:'tax-edit-message',role:'status'}),
    ActionGroup([save,cancel],{compact:true})
  ].filter(Boolean),{className:'tax-editor'});
}
