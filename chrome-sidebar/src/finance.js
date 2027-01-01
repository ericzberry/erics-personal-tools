import {FinanceView,PortfolioGroup,ImportGroup,BreakdownList,TrendTable,FoldReview,CapitalReview,YearReview,PagePanel,Figure,money,positionFigures,FigureList,propertyDetail,quarterPoints,quarterChange,PART_WHOLE} from './components/finance.js';
import {NetWorthHero,NetWorthChart,HistoryCards,Allocation,LiquiditySummary,PositionsTable,FundHistory,PropertiesTable,Institutions,allocationGroups,changeText} from './components/finance-overview.js';
import {share} from './components/charts.js';
import {RecordRow,AttachmentCard,Button,RowAction,Amount,EDIT_GLYPH,DELETE_GLYPH,HISTORY_GLYPH,SHOW_GLYPH,REFRESH_GLYPH,Note,Stack,ActionGroup,Option,setStatus,downloadFile} from './components/ui.js';
import {attachFileDrop} from './components/file-drop.js';
import {staleText,staleNote,sourceLabel} from './components/finance-overview.js';
import {figuresOn,explainBy,ledgerRows,canonicalClass} from './finance-data.js';
import {writeXlsx} from './xlsx-write.js';
import {readStatement,trimForReading,ACCEPTED,MAX_BYTES,MAX_SEND} from './statement-text.js';
import {MAX_PAGE_TEXT} from './finance-page-read.js';
import {normalizeFinance,fundHistory,historyBy,financeSummary,financeCurrencies,netWorthSeries,groupFinanceRecords,parseFinanceUpdates,foldReadings,portfoliosOf,markRef,portfolioRef,classLabel,registrationLabel,classById,institutionName,signed,firmCode,foldCapital,holdingsOf,holdingRef,capitalRef,vehicleLabel,vehicleShort,vehicleOf,vehicleFigures,propertiesOf,propertiesOn,propertyRef,valuationRef,valueSourceById,valueSourceLabel,zillowHome,flowRef,FIRMS,PROPERTY_CLASS,PROPERTY_DEBT_CLASS,SITE_CLASSES,REGISTRATIONS,VEHICLES,VALUE_SOURCES,WHOLE_SHARE,shareText,
  importRef,importsOf,importOf,importName,importKind,importKindById,fingerprint,seenBefore,sameMoney,importTrail,trailSubject,toCents} from './finance-data.js';
import {firmLabel} from './account-sites.js';
import {mountVaultGate,vaultReason} from './vault-gate.js';
import {yearRef,yearTotals} from './finance-data.js';
import {firmPerformance} from './firm-history.js';
import {foldUbs} from './ubs-funds.js';
const today=()=>new Date().toISOString().slice(0,10);
// When an import was accepted, in the device's own time: its number is the
// millisecond it happened.
const readAt=number=>{const when=new Date(number);return `${when.toLocaleDateString('en-CA')} ${when.toTimeString().slice(0,5)}`;};

// `readPage` is the host's ability to read the tab the owner is looking at.
// The sidebar sits beside that tab and supplies it; a full tab and the phone
// have no such page, so they pass nothing and the action never appears.
//
// `readZestimate` is the other half of that: the host's ability to open a
// property's own page and read what it publishes the house is worth. The
// extension can, the phone cannot, and where it is missing a property is worth
// whatever was typed against it.
// `walks` are the sites the host can go through by itself, by site id. Where the
// open site has one, its Read button reads every trust there instead of the one
// page in front.
// `readK1s` is the host's ability to read every K-1 in the owner's tax folder and
// say which investment each belongs to; where it is missing there is no button.
// `layout` is how much of the ledger this host has room for. The side panel is
// `panel`: what it all comes to and the ways a figure gets in, with the rest a
// press away on a page of its own through `openDetails`. That page, and the
// phone — which has no second page to send anyone to — are `page`, and read
// the whole ledger.
// `today` is the day a figure's age is measured against — today, except in a
// test that has to know which figures are stale.
export function mountFinance(root,{credentials,offline,remote,readPage=null,walks=null,readK1s=null,readZestimate=null,onSettings=()=>{},onChanged=()=>{},vault,quiet:hushed=false,layout='page',openDetails=null,today:now=today,download=downloadFile}){
  const gate=mountVaultGate(root,{
    id:'finance-vault',title:'Net worth',
    // A tool built because the tab beside the panel is a finance page raises no
    // passkey sheet of its own. The mode is settled here rather than a moment
    // after mounting, so the prompt cannot get out first.
    automatic:!hushed,
    ...(vault?{vault}:{}),
    onChange:unlocked=>{unlocked?refresh():clear();}
  });
  gate.content.replaceChildren(FinanceView({layout}));
  const $=id=>gate.content.querySelector(`#finance-${id}`);
  let records=[],editing=null,busy=false,loaded=false,activeToken='',generation=0,currency='USD',connection='';
  // What was read, before any of it is saved. A reading is a proposal: the
  // amounts stay editable, and nothing is written by reading. The site panel
  // and a dropped statement produce the same thing — figures already folded
  // into one amount per portfolio and asset class — so they are reviewed the
  // same way and saved by the same path.
  let k1s=null;
  let site=null,snapshot=null,snapshotEditing=false,pageSource=null,fold=null,foldEditing=false;
  // Capital account statements read out of the same file, reviewed on their
  // own. A statement is not a figure — it carries a commitment, what has been
  // called against it and what has come back — so it gets a review that shows
  // all four rather than being squeezed into a one-amount row. `investing` is
  // the investment currently open in the second form.
  // A capital account is reviewed in the block the reading came from, so what
  // is under review is beside the thing it was read out of.
  // `housing` is the property currently open in the third form. A house is an
  // address and a dated pair of numbers, so editing one edits both rows.
  let capital=null,capitalEditing=false,capitalSource='file',investing=null,housing=null;
  // The fourth form: cash put into a firm or taken out of it. `flowing` is the
  // movement open for editing, and `flowSign` which way the money went — a
  // switch rather than a minus sign the owner has to remember to type.
  let flowing=null,flowSign=1;
  // Which of the three records the one drawer is currently offering to enter.
  let entering='figure';
  // How Sources takes the ledger apart — by what stated each figure, by the
  // entity holding it, or by class — and which of its groups are open, which
  // survives a redraw the way the entities' does.
  let sourcesBy='source';
  const openSources=new Set();
  // Which classes in Allocation are open down to their figures.
  const openClasses=new Set();
  let exportUrl='';
  // Arriving because the tab is a finance page is not the owner asking to see
  // what they are worth. Such an arrival is quiet: the intake is ready for what
  // the page in front of them can put into the ledger, and the ledger's own
  // figures are not there to be read over a shoulder until one press asks for
  // them. Asking is remembered for the sitting, and forgotten when the section
  // locks, so the answer is not given again on every bank page.
  let quiet=hushed,engaged=false;
  // A picture has no text to show, so it is held here and described instead.
  // Text out of a dropped file is carried on the attachment and described by
  // its card. An open page is not copied anywhere: it is already in front of
  // the owner.
  const openPortfolios=new Set(),openImports=new Set();
  let attachment=null;
  const status=(text,target='status',tone='')=>setStatus($(target),text,tone);
  const action=(label,handler,variant='secondary')=>{
    const button=Button(label,{variant,size:'compact',disabled:busy||!loaded});
    button.addEventListener('click',handler);
    return button;
  };
  // A figure's own verbs, named for the figure they would act on: a list of
  // portfolios is read down, and "Edit" repeated under every line is not.
  const rowAction=(glyph,label,handler,danger=false)=>
    RowAction(glyph,label,handler,{danger,disabled:busy||!loaded});
  const toolAction=(label,handler)=>{
    const button=Button(label,{variant:'secondary',size:'compact',disabled:busy});
    button.addEventListener('click',handler);
    return button;
  };
  // The form's own title, which now says only what the switch above it cannot.
  // "New figure" under a pressed Figure button is the same word twice; what it
  // is worth saying is that this form is open on a record that already exists,
  // and which one. The other tools keep their "New …" line because they have no
  // switch naming the record for them.
  const formTitle=(id,text='')=>{const node=$(id);node.textContent=text;node.hidden=!text;};
  const portfolios=()=>portfoliosOf(records);
  const portfolioOf=number=>portfolios().find(entry=>entry.number===number)||null;
  const nextPortfolio=()=>Math.max(0,...portfolios().map(entry=>entry.number))+1;
  const holdings=()=>holdingsOf(records);
  const holdingOf=number=>holdings().find(entry=>entry.number===number)||null;
  const nextHolding=()=>Math.max(0,...holdings().map(entry=>entry.number))+1;
  const properties=()=>propertiesOf(records);
  const nextProperty=()=>Math.max(0,...properties().map(entry=>entry.number))+1;
  const portfolioChoices=()=>portfolios().map(entry=>({text:`${entry.name} · ${registrationLabel(entry.kind)}`,value:portfolioRef(entry.number)}));

  // The trail every write leaves. A save begins an import, takes a line for
  // each figure before writing it — so the line can say what the row held until
  // now and which import put it there — and writes the import last, listing only
  // the figures that actually landed. The row's own pointer is the proof it was
  // accepted, so an import never claims a figure that failed to save, and a
  // save that stops half-way leaves a truthful import for the half that landed.
  let lastImport=0;
  function beginImport(source={}){
    const taken=new Set(importsOf(records).map(entry=>entry.number));
    let number=Math.max(Date.now(),lastImport+1);
    while(taken.has(number))number++;
    lastImport=number;
    return {number,kind:(importKindById(source.kind)||importKindById('typed')).code,firm:source.firm||0,
      print:source.print||'',name:source.name||'',note:source.note||'',lines:[],made:[]};
  }
  function trace(ref,amount,{read,from}={}){
    const before=records.find(record=>record.id===ref&&!record.deleting);
    const was=before?before.amount??before.value??before.distributed:null;
    return {ref,amount:Number(amount),...(read===undefined||read===null?{}:{read:Number(read)}),
      ...(was===null||was===undefined?{}:{was}),...(before?.importId?{wasImport:before.importId}:{}),
      ...(from?.length?{from}:{})};
  }
  function saveImport(trail,target){
    if(!trail.lines.length)return Promise.resolve(true);
    const id=importRef(trail.number);
    return run(token=>offline.request(token,`/v1/finance/${id}`,{method:'PUT',
      value:{...normalizeFinance({row:'import',...trail}),id,revision:null}}),target);
  }
  // Where a stored figure came from, in as few words as say it — and the same
  // said inside a sentence, where "from Typed by hand" would not read.
  const cameFrom=number=>importName(importOf(records,number));
  const typedByHand=entry=>entry?.kind===importKindById('typed').code&&!entry.name;
  const origin=entry=>!entry?'':typedByHand(entry)?'typed by hand':`from ${importName(entry)}`;
  // What a proposed figure would do that the review cannot otherwise show:
  // write over a different amount already filed for that portfolio, class,
  // firm and date, or file money already filed from somewhere else.
  function annotate(rows){
    return rows.map(row=>{
      const at=records.find(record=>record.id===markRef(row)&&!record.deleting);
      const twin=row.isNew?null:sameMoney(row,records);
      const where=twin?[firmLabel(twin.firm),cameFrom(twin.importId)].filter(Boolean).join(' · '):'';
      return {...row,read:row.amount,
        replaces:at&&toCents(at.amount)!==toCents(row.amount)
          ?`Replaces ${money(signed(at),row.currency)}${origin(importOf(records,at.importId))?` ${origin(importOf(records,at.importId))}`:''}.`
          :row.was?`Was ${money(row.was.amount,row.currency)} on ${row.was.asOf}, now ${row.class===classById('funds').code?'listed by fund':'in Liquid securities'}.`:'',
        twin:twin?`The same amount is already filed${where?` from ${where}`:''}, as of ${twin.asOf}.`:''};
    });
  }
  // A reading of exactly what was saved before says so once, as the reason to
  // look twice before saving it again.
  const already=(print,what)=>{
    const seen=seenBefore(records,print);
    return seen?`Already saved from this ${what} on ${readAt(seen.number).slice(0,10)}.`:'';
  };

  // The form does two jobs, because they are the same job at two sizes: name a
  // portfolio, or file a figure into one. Which fields are shown says which.
  // The portfolio list is the ledger's own, so the choices are rebuilt from it
  // rather than written out anywhere. The shared formatted select watches its
  // native select for exactly this and re-renders itself.
  function fillPortfolioChoices(selected=''){
    const options=[...portfolios().map(entry=>({text:`${entry.name} · ${registrationLabel(entry.kind)}`,value:portfolioRef(entry.number)})),{text:'Add a portfolio…',value:'new'}];
    $('portfolio').replaceChildren(...options.map(option=>Option(option.text,option.value)));
    $('portfolio').value=options.some(option=>option.value===selected)?selected:options[0].value;
    syncForm();
  }
  function syncForm(){
    const fresh=$('portfolio').value==='new';
    $('portfolio-fields').hidden=!fresh&&editing?.row!=='portfolio';
    $('figure-fields').hidden=editing?.row==='portfolio';
  }
  function clearForm(){
    editing=null;
    fillPortfolioChoices();
    $('name').value='';$('kind').value=String(REGISTRATIONS[0].code);$('currency').value=currency;
    $('class').value=String(classById('cash').code);$('amount').value='';$('asOf').value=today();
    formTitle('editor-title');
    syncForm();status('','form-status');
  }
  function fillFigure(mark){
    // The firm rides along unedited. Where a figure was read is a fact about
    // the reading, not a field anybody should retype — and the form offering a
    // firm would invite moving one firm's money to another by choosing from a
    // menu. Correcting an amount keeps the figure it is correcting.
    editing={row:'mark',id:mark.id,revision:mark.revision,firm:mark.firm||0};
    fillPortfolioChoices(portfolioRef(mark.portfolio));
    $('class').value=String(mark.class);$('amount').value=String(mark.amount);$('asOf').value=mark.asOf;
    // Named where there is one, because a trust holding securities at two firms
    // has two of these and the title is what says which is open.
    formTitle('editor-title',[`Editing ${portfolioOf(mark.portfolio)?.name||''}`,classLabel(mark.class),
      firmLabel(mark.firm)].filter(Boolean).join(' · '));
    syncForm();showEntry('figure');$('amount').focus();
  }
  function fillPortfolio(portfolio){
    editing={row:'portfolio',id:portfolio.id,revision:portfolio.revision,number:portfolio.number};
    fillPortfolioChoices(portfolio.id);
    $('name').value=portfolio.name;$('kind').value=String(portfolio.kind);$('currency').value=portfolio.currency;
    formTitle('editor-title',`Renaming ${portfolio.name}`);
    syncForm();showEntry('figure');$('name').focus();
  }

  // The second form: an investment, and the capital account statement that
  // says where it stands. Its portfolio choices are the ledger's own, and it
  // offers no way to invent one — an investment belongs to a portfolio that
  // already exists, and the reading path is what proposes new ones.
  function fillInvestmentPortfolios(selected=''){
    const options=portfolioChoices();
    $('inv-portfolio').replaceChildren(...options.map(option=>Option(option.text,option.value)));
    $('inv-portfolio').value=options.some(option=>option.value===selected)?selected:(options[0]?.value||'');
  }
  // The investments whose statements another position could take. Only ones
  // that hold their own — a follower of a follower is a chain nobody can read
  // back — and never the position being edited. The list is empty until the
  // ledger holds a vehicle, which is why the field is not there to begin with:
  // a choice with one option is not a choice.
  function fillInvestmentSources(selected=''){
    const sources=holdings().filter(entry=>!entry.follows&&entry.number!==investing?.number)
      .map(entry=>({text:`${entry.name} · ${portfolioOf(entry.portfolio)?.name||''}`,value:String(entry.number)}));
    // A vehicle others already follow cannot itself start following one.
    const followed=holdings().some(entry=>entry.follows===investing?.number);
    const options=[{text:'Its own statements',value:'0'},...sources];
    $('inv-follows').replaceChildren(...options.map(option=>Option(option.text,option.value)));
    $('inv-follows').value=options.some(option=>option.value===selected)?selected:'0';
    $('inv-follows-field').hidden=!sources.length||followed;
    syncInvestmentForm();
  }
  // A position that takes its figures from another states none of its own, so
  // the boxes that would ask for them are not shown. They are the vehicle's
  // figures, filed once, and a second copy of them here is the thing this
  // whole mapping exists to avoid.
  function syncInvestmentForm(){
    $('inv-figures').hidden=$('inv-follows').value!=='0';
    // The boxes are the statement a kind of investment has: shares bought in
    // a company have no commitment, and what was put in and what it is worth
    // are called what the owner calls them rather than a fund's words.
    const figures=vehicleFigures($('inv-vehicle').value);
    for(const key of ['inv-commitment','inv-unfunded'])$(key).closest('.form-field').hidden=!figures.committed;
    for(const [key,figure] of [['inv-value','value'],['inv-funded','contributed'],['inv-returned','distributed']])
      gate.content.querySelector(`label[for="finance-${key}"]`).textContent=figures[figure];
  }
  // A new investment is filed under the class its kind usually is. One the
  // owner already chose, or one being edited, is left where it is.
  function syncInvestmentClass(previous){
    if(investing)return;
    const before=classById(vehicleOf(previous)?.holds||'funds')?.code;
    const after=classById(vehicleOf($('inv-vehicle').value)?.holds||'funds')?.code;
    if(before&&after&&$('inv-class').value===String(before))$('inv-class').value=String(after);
  }
  function clearInvestmentForm(){
    investing=null;
    fillInvestmentPortfolios();
    fillInvestmentSources();
    $('inv-name').value='';$('inv-vehicle').value=String(VEHICLES[0].code);$('inv-class').value=String(classById('funds').code);
    // Left empty rather than filled in with 100: almost every investment is the
    // whole of its vehicle, and a field nobody has to touch says so best by
    // being blank under a placeholder.
    for(const key of ['inv-commitment','inv-value','inv-funded','inv-returned','inv-unfunded','inv-share'])$(key).value='';
    $('inv-asOf').value=today();
    syncInvestmentForm();
    formTitle('inv-title');
    status('','inv-status');
  }
  function fillInvestment(position){
    const holding=position.holding,current=position.current;
    // The statement on screen belongs to this position only when it is filed
    // against it. A follower shows the vehicle's, which another portfolio owns,
    // so this form holds no claim on it: saving must not move or delete it.
    const own=!holding.follows&&current;
    investing={number:holding.number,id:holding.id,revision:holding.revision,
      capitalId:own?current.id:'',capitalRevision:own?current.revision:null};
    fillInvestmentPortfolios(portfolioRef(holding.portfolio));
    fillInvestmentSources(String(holding.follows||0));
    $('inv-name').value=holding.name;$('inv-vehicle').value=String(holding.vehicle);$('inv-class').value=String(holding.class);
    $('inv-share').value=(holding.share??WHOLE_SHARE)===WHOLE_SHARE?'':shareText(holding.share).replace('%','');
    // The statement, not the position: these boxes hold what the vehicle
    // reported, and the share above says how much of it is this portfolio's.
    $('inv-commitment').value=current?String(current.commitment):'';
    // Empty is the ordinary answer and means the subtraction, so a statement
    // that stated nothing about it leaves the box empty rather than filling in
    // the figure the device worked out and turning it into a typed one.
    $('inv-unfunded').value=current?.unfunded??'';
    $('inv-value').value=current?String(current.value):'';
    $('inv-funded').value=current?String(current.contributed):'';
    $('inv-returned').value=current?String(current.distributed):'';
    $('inv-asOf').value=current?current.asOf:'';
    syncInvestmentForm();
    formTitle('inv-title',`Editing ${holding.name}`);
    showEntry('investment');$('inv-name').focus();
  }

  // The third form: a property, and the dated reading that says what it is
  // worth and what is owed on it. Its portfolio choices are the ledger's own
  // and it invents none — a house belongs to a portfolio that already exists.
  function fillPropertyPortfolios(selected=''){
    const options=portfolioChoices();
    $('prop-portfolio').replaceChildren(...options.map(option=>Option(option.text,option.value)));
    $('prop-portfolio').value=options.some(option=>option.value===selected)?selected:(options[0]?.value||'');
  }
  function clearPropertyForm(){
    housing=null;
    fillPropertyPortfolios();
    for(const key of ['prop-name','prop-link','prop-value','prop-debt'])$(key).value='';
    $('prop-source').value=String(VALUE_SOURCES[0].code);
    $('prop-asOf').value=today();
    formTitle('prop-title');
    status('','prop-status');
  }
  function fillProperty(entry){
    const property=entry.property,current=entry.current;
    housing={number:property.number,id:property.id,revision:property.revision,
      valuationId:current?.id||'',valuationRevision:current?.revision??null};
    fillPropertyPortfolios(portfolioRef(property.portfolio));
    $('prop-name').value=property.name;$('prop-link').value=property.link||'';
    $('prop-value').value=current?String(current.value):'';
    $('prop-debt').value=current?String(current.debt):'';
    $('prop-source').value=String(current?.source||VALUE_SOURCES[0].code);
    $('prop-asOf').value=current?current.asOf:'';
    formTitle('prop-title',`Editing ${property.name}`);
    showEntry('property');$('prop-name').focus();
  }

  // The institutions cash can be recorded against: the ones already read
  // first, since those are the ones money moves between, then every other the
  // ledger knows by name. Nothing is chosen until the owner chooses — a form
  // that defaulted to the first firm in a list would file a wire to the wrong
  // bank for anyone who skipped the field.
  function fillFlowFirms(selected=''){
    const read=[...new Set(records.filter(record=>record.row==='mark'&&record.firm).map(record=>record.firm))];
    const byName=(a,b)=>firmLabel(a).localeCompare(firmLabel(b));
    const codes=[...read.sort(byName),...Object.values(FIRMS).filter(code=>!read.includes(code)).sort(byName)];
    const options=[{text:'Choose an institution',value:''},...codes.map(code=>({text:firmLabel(code),value:String(code)}))];
    $('flow-firm').replaceChildren(...options.map(option=>Option(option.text,option.value)));
    $('flow-firm').value=options.some(option=>option.value===selected)?selected:'';
  }
  function renderFlowDirection(){
    $('flow-direction').replaceChildren(...[[1,'Added'],[-1,'Taken out']].map(([sign,label])=>{
      const chosen=sign===flowSign;
      const button=Button(label,{variant:chosen?'primary':'secondary',size:'compact','aria-pressed':String(chosen),disabled:busy||!loaded});
      button.addEventListener('click',()=>{flowSign=sign;renderFlowDirection();});
      return button;
    }));
  }
  function clearFlowForm(){
    flowing=null;flowSign=1;
    fillFlowFirms();
    $('flow-amount').value='';$('flow-asOf').value=today();
    formTitle('flow-title');status('','flow-status');renderFlowDirection();
  }
  // A saved movement opens for editing; a bare firm opens a new one there,
  // which is what Record cash in or out on an institution's card asks for.
  function fillFlow(flow){
    if(flow.id){
      flowing={id:flow.id,revision:flow.revision,firm:flow.firm,asOf:flow.asOf};flowSign=flow.amount<0?-1:1;
      fillFlowFirms(String(flow.firm));
      $('flow-amount').value=String(Math.abs(flow.amount));$('flow-asOf').value=flow.asOf;
      formTitle('flow-title',`Editing ${firmLabel(flow.firm)} · ${flow.asOf}`);
    }else{clearFlowForm();fillFlowFirms(String(flow.firm));}
    renderFlowDirection();showEntry('flow');$('flow-amount').focus();
  }
  function saveFlow(flow,target='flow-status'){
    const id=flowRef(flow),existing=records.find(record=>record.id===id);
    return run(token=>offline.request(token,`/v1/finance/${id}`,{method:'PUT',value:normalizeAndStamp({row:'flow',...flow},id,existing)}),target);
  }

  // Which record is being entered, chosen where it applies. The three forms
  // live in one drawer and one of them is shown; the switch is the currency
  // switch's pattern, because it is the same kind of choice — which of several
  // things this block is currently about.
  const ENTRY_KINDS=[['figure','Figure','form'],['investment','Private investment','inv-form'],['property','Property','prop-form'],
    ['flow','Cash in or out','flow-form']];
  function renderEntrySwitch(){
    $('entry-switch').replaceChildren(...ENTRY_KINDS.map(([kind,label])=>{
      const chosen=kind===entering;
      const button=Button(label,{variant:chosen?'primary':'secondary',size:'compact',
        'aria-pressed':String(chosen),disabled:busy||!loaded});
      button.addEventListener('click',()=>showEntry(kind));
      return button;
    }));
  }
  // Switching away from a form abandons nothing: each keeps what was typed into
  // it until it is saved or cancelled, so a half-filled property is still there
  // after a glance at the figure form.
  function showEntry(kind){
    entering=kind;
    for(const [,,form] of ENTRY_KINDS)$(form).hidden=form!==ENTRY_KINDS.find(entry=>entry[0]===kind)[2];
    // The forms live under Figures and the records are read under Net worth, so
    // opening a record for editing has to bring the reader to the form as well
    // as fill it. Without this, pressing Edit on a position filled a form on a
    // tab nobody was looking at and the screen did not change at all.
    $('tabs').select('add');
    $('entry').open=true;
    renderEntrySwitch();
  }

  function renderPosition(){
    const currencies=financeCurrencies(records);
    if(currencies.length&&!currencies.some(entry=>entry.currency===currency))currency=currencies[0].currency;
    $('currency-switch').hidden=currencies.length<2;
    $('currency-switch').replaceChildren(...(currencies.length<2?[]:currencies.map(entry=>{
      const button=Button(`${entry.currency} (${entry.count})`,{variant:entry.currency===currency?'primary':'secondary',size:'compact','aria-pressed':String(entry.currency===currency)});
      button.addEventListener('click',()=>{currency=entry.currency;render();});
      return button;
    })));
    const summary=financeSummary(records,{currency,today:now()});
    const series=netWorthSeries(records,{currency});
    // How current all of this is, stated once at the top where the totals it
    // qualifies are. Every line underneath then carries a date only when it
    // disagrees with this one.
    const newest=series.at(-1)?.asOf||'';
    const quarters=quarterPoints(series);
    const change=quarterChange(quarters);
    // What is held and what is owed against it, each under its own name —
    // assets and their liability are read as a pair, not two rows apart.
    // Assets on their own are news only when something is owed against them.
    // With no liabilities they are the net worth again, and the pair read as
    // one number printed twice under two names.
    //
    // What is still owed on a commitment is not a total of the ledger —
    // nobody can demand all of it today, and it is neither held nor owed — so
    // it is read beside the commitment it belongs to, and not up here.
    const owed=summary.liabilities?[
      Figure({label:'Assets',value:money(summary.assets,currency)}),
      Figure({label:'Liabilities',value:money(-summary.liabilities,currency),tone:'negative'})
    ]:[];
    // What can be sold this week and what cannot, class by class. Only what is
    // held: what is owed has no liquidity to speak of.
    const held=allocationGroups(summary.byClass);
    const heldTotal=held.reduce((total,group)=>total+group.total,0);
    // How much of the figure rests on figures older than a season, in money,
    // under the figure it qualifies. Counting portfolios instead said nothing
    // about a portfolio whose cash was read last week and whose fund last
    // spring, and nothing about how much was at stake. Which figures they are
    // is under Sources on the page.
    const stale=staleText(summary.explain,currency);
    $('stale').hidden=!stale;
    $('stale').textContent=stale;
    // Currencies are never added together, so say what a total covers.
    const only=currencies.length>1?` · ${currency} only`:'';
    if(layout==='panel'){
      // What it comes to, and the day it stands at, on the first line. On the
      // second, what is held and what is owed against it.
      // A ledger with nothing in it — or one this device has not loaded — says
      // so in one line and what to do about it, never as a total of $0.00.
      $('totals').hidden=!summary.figures;
      $('totals').replaceChildren(...(summary.figures?[
        Figure({label:'Net',value:money(summary.net,currency),tone:summary.net<0?'lead negative':'lead'}),
        ...(newest?[Figure({label:'As of',value:newest,tone:'date'})]:[]),
        ...owed]:[]));
      $('change').hidden=!change;
      $('change').textContent=change?`${changeText(change,currency)}.`:'';
      $('liquidity').replaceChildren(...(summary.figures&&heldTotal>0?[LiquiditySummary({groups:held,total:heldTotal,currency})]:[]));
      $('breakdown').replaceChildren(summary.figures?BreakdownList(`By entity${only}`,summary.byPortfolio,currency)
        :Note(!loaded?'Connect in Settings to load your ledger.':'No figures yet. Read an account page, drop a statement, or enter one by hand.'));
      $('details-actions').hidden=!openDetails||!summary.figures;
      return;
    }
    // A ledger with nothing in it says so in one line, rather than a headline
    // of $0.00 that pretends to be a figure.
    $('hero').replaceChildren(summary.figures?NetWorthHero({net:summary.net,asOf:newest,change,currency,figures:owed,
      // A line needs two readings a quarter apart. Until there are two, the
      // figure above is the whole story.
      chart:quarters.length>1?NetWorthChart({points:quarters,currency}):null}):Note('Nothing recorded yet.'));
    $('breakdown-panel').hidden=!summary.figures||heldTotal<=0;
    $('breakdown-panel-aside').replaceChildren(...(only?[Note(`${currency} only`)]:[]));
    // "By registration" is the paperwork's word for it. What the owner is
    // being told apart here is what kind of account each figure sits in, and
    // that is what the tag on every portfolio underneath says too.
    // A class opens down to the figures in it: a fund or a company by name,
    // otherwise whose account it is, each with where it is held and its date
    // where that is behind the ledger's own.
    const table=ledgerRows(records,{currency,today:now(),firmName:firmLabel});
    const inClass=row=>{
      const lines=table.filter(entry=>entry.class===canonicalClass(row.id));
      return [Stack(lines.map(entry=>{
        const named=entry.kind!=='mark';
        return RecordRow({title:named?entry.asset:entry.entity,figure:Amount(entry.value,currency),
          detail:[named?entry.entity:'',entry.heldAt,entry.asOf!==newest?entry.asOf:'',
            entry.stale?`${entry.age} days old`:''].filter(Boolean).join(' · ')});
      }),{className:'allocation-detail'})];
    };
    $('breakdown').replaceChildren(...(summary.figures&&heldTotal>0?[Allocation({groups:held,total:heldTotal,currency,
      accounts:{title:'Account types',rows:summary.byRegistration},details:inClass,open:openClasses,
      onToggle:(key,isOpen)=>{if(isOpen)openClasses.add(key);else openClasses.delete(key);}})]:[]));
    $('trend').replaceChildren(TrendTable(series,currency));
    $('trend-chart').hidden=quarters.length<2;
    $('trend-chart').replaceChildren(...(quarters.length<2?[]:[NetWorthChart({points:quarters,currency})]));
    // Each class and each entity the same way, drawn once it has two quarters.
    const drawHistory=(id,by,name)=>{
      const items=historyBy(records,by,{currency}).map(group=>({name:name(group.id),points:quarterPoints(group.series,PART_WHOLE)}))
        .filter(item=>item.points.length>1);
      $(`${id}-panel`).hidden=!items.length;
      $(id).replaceChildren(...(items.length?[HistoryCards({items,currency})]:[]));
    };
    drawHistory('class-history','class',classLabel);
    drawHistory('entity-history','portfolio',number=>portfolioOf(number)?.name||'—');
    // Each institution's performance, with the cash that moved taken out of it.
    // The section is absent rather than empty until a firm has been read or had
    // cash recorded against it, because a heading over nothing is a question
    // the tool cannot yet answer.
    const firms=firmPerformance(records,{currency});
    $('firms-panel').hidden=!firms.length;
    // Cash for a firm is a new record under the card, not a verb on it, so it
    // is said in words: a + beside the balance read as the balance's sign.
    // UI-46.
    const recordCash=firm=>{
      const button=action('Record cash in or out',()=>fillFlow({firm:firm.firm}),'subtle');
      button.setAttribute('aria-label',`Record cash in or out of ${firm.label}`);
      return button;
    };
    $('firms').replaceChildren(Institutions(firms.map(firm=>({...firm,
      actions:[recordCash(firm)],
      flows:firm.flows.map(entry=>{
        const flow=entry.flow,moved=`${money(Math.abs(flow.amount),currency)} ${flow.amount<0?'taken out of':'added to'} ${firm.label} on ${flow.asOf}`;
        // Deleting a movement changes every return measured across it, so it
        // asks in words, under the line it would remove.
        const confirm=Stack([Note(`Delete the ${moved}, from all devices?`),ActionGroup([
          action('Delete cash movement',async()=>{if(await remove(flow))onChanged();},'danger'),
          action('Keep it',()=>{confirm.hidden=true;})
        ],{compact:true})],{hidden:true});
        return {...entry,extra:[confirm],actions:[
          rowAction(EDIT_GLYPH,`Edit the ${moved}`,()=>fillFlow(flow)),
          rowAction(DELETE_GLYPH,`Delete the ${moved}`,()=>{confirm.hidden=false;},true)]};
      })})),{currency}));
  }

  function renderAttachment(){
    $('attachment').hidden=!attachment;
    $('attachment').replaceChildren(...(attachment?[AttachmentCard({
      label:attachment.label,detail:attachment.detail,note:attachment.note,
      tone:attachment.tone,onRemove:()=>{attachment=null;renderAttachment();render();status('','file-status');}
    })]:[]));
  }
  // A file and the review read out of it are one errand. Once nothing read
  // from it is left to save or discard, the file goes as well, rather than
  // staying above an empty panel as though it were still waiting to be read.
  function settleAttachment(){
    if(attachment?.state!=='read'||fold?.rows.length||(capital?.rows.length&&capitalSource==='file'))return;
    attachment=null;renderAttachment();render();status('','file-status');
  }
  // Only a file that is waiting to be read offers to be read.
  function syncRead(){
    $('read').hidden=attachment?.state!=='waiting';$('k1-read').hidden=!readK1s||!!k1s?.rows.length;
    $('read-actions').hidden=$('read').hidden&&$('k1-read').hidden;
  }
  function renderK1s(){
    $('k1-drafts').replaceChildren(...(k1s?[YearReview({...k1s,disabled:busy||!loaded,onSave:saveK1s,
      onDiscard:()=>{k1s=null;renderK1s();status('','intake-status');}})]:[]));
    syncRead();
  }
  async function readYears(){
    await run(async token=>{
      status('Reading K-1s…','intake-status','progress');
      k1s=await readK1s(token,records,{onProgress:text=>status(text,'intake-status','progress')});
      status(k1s.rows.length?'':'No new K-1 figures.','intake-status',k1s.rows.length?'':'alert');
    },'intake-status');
  }
  async function saveK1s(){
    const trail=beginImport({kind:'file',name:'Schedule K-1s'}),review=k1s;
    let saved=0;
    while(review.rows.length){
      const row=review.rows[0],value={row:'year',holding:row.holding,year:row.year,contributed:row.contributed,distributed:row.distributed,importId:trail.number};
      const id=yearRef(value),existing=records.find(record=>record.id===id),line=trace(id,row.distributed,{from:row.files});
      if(!await run(token=>offline.request(token,`/v1/finance/${id}`,{method:'PUT',value:normalizeAndStamp(value,id,existing)}),'intake-status'))break;
      trail.lines.push(line);review.rows.shift();saved++;
    }
    await saveImport(trail,'intake-status');
    if(!review.rows.length){k1s=null;status(`Saved ${saved} year${saved===1?'':'s'}.`,'intake-status','success');}
    if(saved)onChanged();
    renderK1s();
  }
  // Dropping a statement is asking for it to be read, the way dropping a tax
  // document is asking for it to be named. A file that cannot be read yet —
  // offline, not connected, another errand running — waits for Read instead.
  function readOnArrival(){if(loaded&&!busy&&globalThis.navigator?.onLine!==false)read();}
  // Nothing is said about a file that read cleanly: its card names it and the
  // reading starts at once. Only uneven text earns a line.
  async function receive(file){
    const result=await readStatement(file);
    // The file's own bytes, so the same statement is recognized however its
    // text happens to come out.
    let print='';
    try{print=await fingerprint(typeof file.arrayBuffer==='function'?await file.arrayBuffer():result.text||result.image?.dataUrl||'');}catch{}
    if(result.kind==='image'){
      attachment={kind:'image',image:result.image,label:file.name,print,
        detail:`Image · ${result.image.width}×${result.image.height} · ${Math.round(result.image.bytes/1000)} KB after downscaling on this device`,
        note:'',tone:'',state:'waiting'};
      renderAttachment();render();readOnArrival();
      return '';
    }
    if(!result.text.trim()){
      attachment=null;renderAttachment();render();
      throw Error(result.note||'Nothing readable came out of that file.');
    }
    const {text,trimmed}=trimForReading(result.text);
    attachment={kind:'text',text,label:file.name,print,
      detail:`Text pulled out on this device · ${text.length.toLocaleString('en-US')} characters${result.pages?` · ${result.pages} section${result.pages===1?'':'s'}`:''}`,
      note:[result.note,trimmed?`${trimmed.toLocaleString('en-US')} characters past the ${MAX_SEND.toLocaleString('en-US')}-character limit were left out.`:''].filter(Boolean).join(' '),
      tone:result.confidence==='good'?'':'warning',state:'waiting'};
    renderAttachment();render();readOnArrival();
    return result.confidence==='good'?'':{message:'The text came out unevenly — check the figures carefully before saving them.',tone:'alert'};
  }

  // Reading is one errand wherever it starts: send what was read, fold what
  // comes back into figures this ledger can hold, and show them. The fold is
  // the device's own arithmetic — AI labels a figure and never adds two
  // together — and it is what keeps a page's dozens of lines from becoming
  // dozens of stored rows.
  // `firm` is the site this reading was taken at, and it stays on every figure
  // the fold produces. A dropped file passes none: nothing in a statement says
  // which firm's page it came off, and a guessed firm would be worse than no
  // firm — it would file one place's money under another's name.
  async function readInto(token,input,{institution='',firm=0,siteKind=''}={}){
    const id=await connectionId(token);
    const result=await remote(token,`/v1/ai-connections/${id}/finance-intake`,{method:'POST',value:{today:today(),...input},timeoutMs:130000});
    const parsed=parseFinanceUpdates(result);
    const folded=foldReadings(parsed.readings,portfolios(),{institution,firm,source:input.text||'',
      defaultClass:classById(SITE_CLASSES[siteKind]||'')?.code??null});
    // A dropped file is one errand, whatever kind of document it turns out to
    // be. The owner should not have to say "this one is a capital account
    // statement" — the reading says which of the two it found, and each is
    // folded by the part of the device that knows how.
    // The institution reaches the capital fold too: it is what says whose
    // portfolio a statement read off a page belongs to, and a dropped file that
    // names no site simply passes nothing.
    // A fund read off a page joins the capital accounts rather than the class
    // figures, because that is what it is: one investment, kept apart from the
    // next one, instead of a number added into Fund investments where the two
    // become indistinguishable.
    return {...folded,capital:foldCapital([...(parsed.capital||[]),...folded.positions],records,{institution,today:today()}),
      unread:parsed.unread,read:parsed.readings.length};
  }
  function renderFold(){
    $('drafts').replaceChildren(...(fold?.rows.length?[FoldReview({
      rows:fold.rows,editing:foldEditing,disabled:busy||!loaded,
      onSave:()=>saveReview('fold'),
      onEdit:()=>{foldEditing=true;renderFold();},
      onDiscard:()=>{fold=null;foldEditing=false;renderFold();status('','intake-status');settleAttachment();},
      onAmount:(index,value)=>{fold.rows[index].amount=value;}
    })]:[]));
  }
  function renderCapital(){
    const proposed=capital?.rows.filter(row=>row.portfolioIsNew)
      .map(row=>({text:`${row.portfolioName} · new`,value:String(row.portfolio)}))||[];
    const choices=[...portfolios().map(entry=>({text:`${entry.name} · ${registrationLabel(entry.kind)}`,value:String(entry.number)})),...proposed];
    const into=capitalSource==='page'?'capital-page':'capital-drafts';
    $(capitalSource==='page'?'capital-drafts':'capital-page').replaceChildren();
    $(into).replaceChildren(...(capital?.rows.length?[CapitalReview({
      rows:capital.rows,notes:capital.notes,portfolios:choices,
      editing:capitalEditing,disabled:busy||!loaded,
      onSave:()=>joined()?saveJoined():saveCapitalReview(),
      onEdit:()=>{capitalEditing=true;renderCapital();if(joined()){snapshotEditing=true;renderSnapshot();}},
      onDiscard:()=>{if(joined()){discardJoined();return;}const from=capitalSource;capital=null;capitalEditing=false;renderCapital();status('',from==='page'?'snapshot-status':'intake-status');settleAttachment();},
      onField:(index,key,value)=>{
        const row=capital.rows[index];
        // Moving a statement to a portfolio that already exists drops the
        // proposal with it: what was going to be created no longer is.
        if(key==='portfolio'){
          const number=Number(value),existing=portfolios().find(entry=>entry.number===number);
          Object.assign(row,existing
            ?{portfolio:number,portfolioName:existing.name,portfolioKind:existing.kind,portfolioIsNew:false,currency:existing.currency||'USD'}
            :{portfolio:number});
          return;
        }
        // A percentage on the way in, basis points in the row. An entry that is
        // not yet a usable share — an empty box, a lone decimal point — leaves
        // the last one standing rather than snapping the figures to the whole
        // vehicle while somebody is still typing.
        if(key==='share'){
          const points=Math.round(Number(String(value).trim())*100);
          if(Number.isFinite(points)&&points>=1&&points<=WHOLE_SHARE)row.share=points;
          return;
        }
        row[key]=['vehicle','class'].includes(key)?Number(value):value;
        // The kind decides which figures the row asks for.
        if(key==='vehicle')renderCapital();
      }
    })]:[]));
  }
  // Whether a reading found anything. It used to say how much — "19 figures
  // read, folded into 3" — under a panel already showing the three, which is
  // the count of what was thrown away dressed up as news. A reading that found
  // something says so by showing it; only one that found nothing needs a line.
  const found=result=>!!(result.marks.length||result.capital.rows.length);
  // Whichever block the reading happened in keeps the review: one statement is
  // under review at a time, and it belongs beside where it came from.
  function showCapital(result,source,from=null){
    capital=result.capital.rows.length?{rows:result.capital.rows.map(row=>({...row,read:row.value})),notes:result.capital.notes,source:from}:null;
    capitalEditing=false;capitalSource=source;renderCapital();
    if(joined())renderSnapshot();
  }
  // What a reading was, for the import its figures will be saved under: what
  // kind of thing, where, a print of it, and what the reading itself said it
  // left out — the first thing worth knowing when a figure later disagrees.
  const readingSource=(result,{kind,firm=0,print='',name=''})=>({kind,firm,print,name:String(name).slice(0,160),
    note:[result.left,...result.notes,result.unread].filter(Boolean).join(' ').slice(0,400)});
  function showRead(result,target,{none,where='',extra='',source=null}={}){
    fold={rows:annotate(result.marks),notes:result.notes,source};foldEditing=false;renderFold();
    showCapital(result,'file',source);
    const any=found(result);
    // Only what went wrong is said. What the reading could not read is a gap
    // the owner would otherwise not see; what the fold refused on purpose — a
    // total over accounts, a gain, money behind this password that is not the
    // owner's — is the reading working, and is said only when nothing was
    // found, where it is the explanation. UI-44.
    const say=[any?'':none,any?'':result.left,extra,...result.notes,result.unread].filter(Boolean).join(' ');
    status(say,target,say?'alert':'');
    return any;
  }
  async function read(){
    const reading=attachment;
    const text=reading?.kind==='text'?reading.text.trim():'';
    const images=reading?.kind==='image'?[reading.image.dataUrl]:[];
    if(!text&&!images.length){status('Drop a statement or read the open page first.','intake-status','alert');return;}
    reading.state='reading';syncRead();
    const done=await run(async token=>{
      status(images.length?'Reading the image…':'Reading…','intake-status','progress');
      const result=await readInto(token,{text,...(images.length?{images}:{})});
      showRead(result,'intake-status',{none:'No figures were found.',extra:already(reading.print,'file'),
        source:readingSource(result,{kind:images.length?'image':'file',print:reading.print,name:reading.label})});
    },'intake-status');
    // Read once is read: a file whose figures are on the screen does not offer
    // to be read again. One that failed offers it, because trying again is
    // the remedy.
    reading.state=done?'read':'waiting';syncRead();
  }
  // Rebuilt only when the reading itself changes, so editing an amount is not
  // interrupted by an unrelated render. `syncReadings` keeps the controls in
  // step with a busy or disconnected tool without replacing them.
  function renderSnapshot(){
    // The tab exists wherever there is a page beside the panel, recognized or
    // not, and its label is the scope: the site when one is known, the page
    // otherwise. A host with no page beside it — a full tab, the phone — has no
    // such tab at all.
    $('tabs').show('page',!!readPage);
    if(!readPage){$('snapshot-body').replaceChildren();pageSource=null;return;}
    $('tabs').rename('page',site?.label||'This page');
    $('snapshot-body').replaceChildren(PagePanel({
      site,rows:snapshot?.rows||[],editing:snapshotEditing,disabled:busy||!loaded,source:pageSource,actions:!joined(),
      onRead:readOpenPage,onSave:()=>saveReview('snapshot'),
      onEdit:()=>{snapshotEditing=true;renderSnapshot();},
      onDiscard:()=>{snapshot=null;snapshotEditing=false;pageSource=null;renderSnapshot();status('','snapshot-status');},
      onAmount:(index,value)=>{snapshot.rows[index].amount=value;}
    }));
  }
  function syncReadings(){
    for(const node of [...$('page-block').querySelectorAll('button,input,select'),...$('drafts').querySelectorAll('button,input'),
      ...$('capital-drafts').querySelectorAll('button,input,select'),...$('capital-page').querySelectorAll('button,input,select')])node.disabled=busy||!loaded;
  }
  // One press does the whole errand. The page is not copied into a box on the
  // way through: it is open beside the panel, where the owner can see it better
  // than any transcript of it, and what comes back is the readout worth looking
  // at — one figure per portfolio and class, saved only when applied. A
  // recognized site adds what it alone settles; an unrecognized page is read
  // the same way with nothing assumed about it.
  async function readOpenPage(){
    if(!readPage)return;
    if(walks?.[site?.id])return readSite(site);
    await run(async token=>{
      status(site?`Reading your ${site.label} accounts…`:'Reading the accounts on this page…','snapshot-status','progress');
      const page=await readPage();
      // Kept whatever the reading comes to, and shown before it is attempted:
      // a reading that fails outright is the case this evidence exists for, and
      // waiting for it to succeed would withhold it exactly then.
      pageSource={text:page.text,shape:page.shape,trimmed:page.trimmed};renderSnapshot();
      // What the site itself settles is settled before folding: the institution
      // decides which portfolio a figure is titled to, and what an account
      // total is made of when the page never says.
      // The institution travels to the reading as words, because the model is
      // being told what page it is looking at; the firm travels to the fold as
      // a code, because that is what a figure stores.
      const known=site?{institution:institutionName(site.institution)}:{};
      const result=await readInto(token,{text:page.text,live:true,...known},
        {...known,firm:firmCode(site?.id||''),siteKind:site?.kind||''});
      let print='';
      try{print=await fingerprint(page.text);}catch{}
      const source=readingSource(result,{kind:'page',firm:firmCode(site?.id||''),print,name:site?.label||page.host||''});
      snapshot={rows:annotate(result.marks),notes:result.notes,source};snapshotEditing=false;renderSnapshot();
      showCapital(result,'page',source);
      const any=found(result);
      // When a reading finds nothing, what the page gave it is the whole of the
      // diagnosis and the owner is the only one who can see both. A page that
      // states its accounts in a grid and a page that is holding them behind a
      // disclosure look identical from here and are not the same problem: one
      // is a reader to fix, the other is a section to open. So the line that
      // says nothing was found says what arrived — how many account tables, how
      // many lines — and it is said only then, because a reading that worked
      // has the figures on the screen to speak for it.
      const gave=any?'':`The page gave ${page.tables} account table${page.tables===1?'':'s'} and ${page.text.split('\n').filter(Boolean).length} lines.`;
      const say=[any?'':`No account figures were found on ${page.host}.`,gave,any?already(print,'page'):'',
        page.trimmed?`The page was longer than the ${MAX_PAGE_TEXT.toLocaleString('en-US')}-character limit, so the end of it was left out.`:'',
        any?'':result.left,...result.notes,result.unread].filter(Boolean).join(' ');
      status(say,'snapshot-status',say?'alert':'');
    },'snapshot-status');
  }

  // The same errand where the host can go through the site itself. What comes
  // back is already figures, so no model reads it, and what it found is one
  // review: a fund by name and the class total it came out of are only right
  // together, so they are saved and discarded together.
  async function readSite(from){
    await run(async()=>{
      const walked=await walks[from.id]({onProgress:text=>status(text,'snapshot-status','progress')});
      const firm=firmCode(from.id);
      const result=foldUbs(walked,records,{institution:institutionName(from.institution),firm,today:today()});
      const source=readingSource(result,{kind:'page',firm,print:await fingerprint(JSON.stringify(walked)).catch(()=>''),name:from.label});
      pageSource=null;
      snapshot={rows:annotate(result.marks),notes:result.notes,source,joined:!!result.capital.rows.length};snapshotEditing=false;renderSnapshot();
      showCapital(result,'page',source);
      const say=[found(result)?'':`No holdings were found at ${from.label}.`,...result.notes].filter(Boolean).join(' ');
      status(say,'snapshot-status',say?'alert':'');
    },'snapshot-status');
  }
  const joined=()=>!!(snapshot?.joined&&capital&&capitalSource==='page');
  async function saveJoined(){
    // The class totals first: they make any portfolio the funds go into, and a
    // save cut short then leaves a fund missing rather than counted twice.
    const names=new Map((snapshot?.rows||[]).filter(row=>row.isNew).map(row=>[row.portfolio,row.name]));
    const waiting=capital;
    await saveReview('snapshot');
    if(snapshot?.rows.length)return;
    capital=waiting;
    for(const row of capital.rows){
      const made=row.portfolioIsNew&&portfolios().find(entry=>entry.name===(names.get(row.portfolio)||row.portfolioName));
      if(made)Object.assign(row,{portfolio:made.number,portfolioName:made.name,portfolioIsNew:false});
    }
    await saveCapitalReview();
  }
  const discardJoined=()=>{
    snapshot=null;snapshotEditing=false;capital=null;capitalEditing=false;
    renderSnapshot();renderCapital();status('','snapshot-status');settleAttachment();
  };

  // Saved one row at a time through the same validator and queue as a figure
  // typed by hand: nothing about an AI reading bypasses a check. A portfolio
  // the reading invented is made first, because a figure cannot be filed into
  // one that does not exist. A row that fails leaves itself and the rest in
  // place to be corrected.
  async function saveReview(which){
    const review=which==='snapshot'?snapshot:fold,target=which==='snapshot'?'snapshot-status':'intake-status';
    if(!review?.rows.length)return;
    const made=new Map();
    const trail=beginImport(review.source||{kind:'file'});
    let saved=0;
    while(review.rows.length){
      const row=review.rows[0];
      if(row.isNew&&!made.has(row.portfolio)){
        const number=made.size?nextPortfolio():row.portfolio;
        if(!await savePortfolio({number,name:row.name,kind:row.kind??1,currency:row.currency||currency},target))break;
        made.set(row.portfolio,number);trail.made.push(portfolioRef(number));
      }
      const portfolio=made.get(row.portfolio)??row.portfolio;
      const line=trace(markRef({...row,portfolio}),row.amount,{read:row.read,from:row.from});
      if(!await saveMark({...row,portfolio,importId:trail.number},target))break;
      trail.lines.push(line);review.rows.shift();saved++;
    }
    await saveImport(trail,target);
    if(which==='snapshot'){snapshot=review.rows.length?review:null;renderSnapshot();}
    else{fold=review.rows.length?review:null;renderFold();settleAttachment();}
    if(!review.rows.length){
      onChanged();
      status(`Saved ${saved} figure${saved===1?'':'s'}.`,target,'success');
    }
  }
  // A capital account statement is saved the same way everything else is:
  // through the same validator and the same offline queue as a figure typed by
  // hand. The portfolio comes first, then the investment, then the statement —
  // a row cannot be filed into something that does not exist yet — and a row
  // that fails leaves itself and the rest in place to be corrected.
  async function saveCapitalReview(){
    if(!capital?.rows.length)return;
    // Reported where the review is, not where capital reviews usually are.
    const target=capitalSource==='page'?'snapshot-status':'intake-status';
    const madePortfolios=new Map(),madeHoldings=new Map();
    const trail=beginImport(capital.source||{kind:'file'});
    let saved=0;
    while(capital.rows.length){
      const row=capital.rows[0];
      let portfolio=row.portfolio;
      if(row.portfolioIsNew){
        if(madePortfolios.has(row.portfolio))portfolio=madePortfolios.get(row.portfolio);
        else{
          portfolio=nextPortfolio();
          if(!await savePortfolio({number:portfolio,name:row.portfolioName,kind:row.portfolioKind??1,currency:row.currency||currency},target))break;
          madePortfolios.set(row.portfolio,portfolio);trail.made.push(portfolioRef(portfolio));
        }
      }
      let holding=row.holding;
      if(row.isNew){
        if(madeHoldings.has(row.holding))holding=madeHoldings.get(row.holding);
        else{
          holding=nextHolding();
          if(!await saveHolding({number:holding,portfolio,name:row.name,vehicle:row.vehicle,class:row.class,
            stated:row.stated,share:row.share,follows:row.follows,firm:trail.firm},target))break;
          madeHoldings.set(row.holding,holding);trail.made.push(holdingRef(holding));
        }
      }
      else{
        // A share changed on the row is a change to the investment rather than
        // to the statement, and it is written first: a statement saved against
        // the old share would be counted at it until the next render.
        const current=holdingOf(holding);
        // Where it is held is learned the same way, from the first page to show it.
        if(current&&((current.share??WHOLE_SHARE)!==(row.share??WHOLE_SHARE)||trail.firm&&!current.firm)
          &&!await saveHolding({...current,share:row.share,firm:current.firm||trail.firm},target))break;
      }
      // One vehicle, one capital account: a statement for a position that
      // follows another is filed against the one that holds it, where every
      // holder of that vehicle reads it.
      const filed=row.follows||row.filed||holding;
      const line=trace(capitalRef({holding:filed,asOf:row.asOf}),row.value,{read:row.read,from:[row.name].filter(Boolean)});
      if(!await saveCapital({holding:filed,asOf:row.asOf,value:row.value,
        contributed:row.contributed,distributed:row.distributed,commitment:row.commitment,
        unfunded:row.unfunded??null,importId:trail.number},target))break;
      trail.lines.push(line);capital.rows.shift();saved++;
    }
    await saveImport(trail,target);
    if(!capital.rows.length){
      capital=null;capitalEditing=false;onChanged();
      status(`Saved ${saved} capital account${saved===1?'':'s'}.`,target,'success');
    }
    renderCapital();settleAttachment();
  }
  function saveHolding(holding,target='inv-status'){
    const id=holdingRef(holding.number),existing=records.find(record=>record.id===id);
    return run(token=>offline.request(token,`/v1/finance/${id}`,{method:'PUT',
      value:normalizeAndStamp({row:'holding',number:holding.number,portfolio:holding.portfolio,name:holding.name,
        vehicle:holding.vehicle,class:holding.class,stated:holding.stated??0,
        share:holding.share??WHOLE_SHARE,follows:holding.follows??0,firm:holding.firm??existing?.firm??0},id,existing)}),target);
  }
  function saveCapital(entry,target='inv-status'){
    const value={row:'capital',holding:entry.holding,asOf:entry.asOf,value:entry.value,
      contributed:entry.contributed,distributed:entry.distributed,commitment:entry.commitment,unfunded:entry.unfunded??null,
      importId:entry.importId??null};
    const id=capitalRef(value),existing=records.find(record=>record.id===id);
    return run(token=>offline.request(token,`/v1/finance/${id}`,{method:'PUT',value:normalizeAndStamp(value,id,existing)}),target);
  }
  function saveProperty(property,target='prop-status'){
    const id=propertyRef(property.number),existing=records.find(record=>record.id===id);
    return run(token=>offline.request(token,`/v1/finance/${id}`,{method:'PUT',
      value:normalizeAndStamp({row:'property',number:property.number,portfolio:property.portfolio,
        name:property.name,link:property.link??''},id,existing)}),target);
  }
  function saveValuation(entry,target='prop-status'){
    const value={row:'valuation',property:entry.property,asOf:entry.asOf,value:entry.value,debt:entry.debt,source:entry.source,
      importId:entry.importId??null};
    const id=valuationRef(value),existing=records.find(record=>record.id===id);
    return run(token=>offline.request(token,`/v1/finance/${id}`,{method:'PUT',value:normalizeAndStamp(value,id,existing)}),target);
  }
  // What a house is worth is published rather than held, so the ledger goes and
  // reads it instead of asking for it. The address and the page are the record;
  // the figure under them is a reading the tool can take itself, and a property
  // saved with a Zillow page and no figure is a question the owner has already
  // answered by saving the page.
  //
  // What is owed is not published anywhere, so it comes forward from the last
  // reading rather than being filed as zero: filing zero would pay off a
  // mortgage silently, and nothing afterwards would show that it had.
  const ZESTIMATE=valueSourceById('zestimate').code;
  // One reading per property per sitting. A page that would not give up a
  // figure must not be asked again on every refresh, and a Zestimate does not
  // move between two glances at it.
  const looked=new Set();
  async function fileZestimate(entry,target='status'){
    const property=entry.property;
    if(!readZestimate||!zillowHome(property.link))return false;
    looked.add(property.number);
    status(`Reading the Zestimate for ${property.name}…`,target,'progress');
    let reading;
    try{reading=await readZestimate(property.link,property.name);}
    catch(error){status(error.message,target,'alert');return false;}
    const trail=beginImport({kind:'zestimate'});
    const line=trace(valuationRef({property:property.number,asOf:today()}),reading.value);
    const saved=await saveValuation({property:property.number,asOf:today(),
      value:reading.value,debt:entry.current?.debt||0,source:ZESTIMATE,importId:trail.number},target);
    if(saved){trail.lines.push(line);await saveImport(trail,target);onChanged();}
    return saved;
  }
  async function readMissingValues(){
    if(!readZestimate||!loaded)return;
    for(const entry of propertiesOn(records)){
      if(entry.value||looked.has(entry.property.number)||!zillowHome(entry.property.link))continue;
      await fileZestimate(entry);
    }
  }
  function savePortfolio(portfolio,target='form-status'){
    const id=portfolioRef(portfolio.number),existing=records.find(record=>record.id===id);
    return run(token=>offline.request(token,`/v1/finance/${id}`,{method:'PUT',
      value:normalizeAndStamp({row:'portfolio',number:portfolio.number,name:portfolio.name,kind:portfolio.kind,currency:portfolio.currency},id,existing)}),target);
  }
  function saveMark(mark,target='form-status'){
    // The firm is part of what is saved and part of what addresses it. Dropping
    // it here would send every read figure to the id a hand-typed one occupies,
    // which is the collision this whole change exists to end.
    const value={row:'mark',portfolio:mark.portfolio,class:mark.class,firm:mark.firm||0,asOf:mark.asOf,amount:mark.amount,
      importId:mark.importId??null};
    const id=markRef(value),existing=records.find(record=>record.id===id);
    return run(token=>offline.request(token,`/v1/finance/${id}`,{method:'PUT',value:normalizeAndStamp(value,id,existing)}),target);
  }
  const normalizeAndStamp=(value,id,existing)=>({...normalizeFinance(value,existing||{}),id,revision:existing?.revision??null});
  function remove(record,target='status'){
    return run(token=>offline.request(token,`/v1/finance/${record.id}`,{method:'DELETE',value:record}),target);
  }

  // The totals and the ledger, built only when they have been asked for. The
  // side panel keeps only the totals; the entities, the positions and the
  // houses, with every verb that acts on them, are the page's.
  function renderLedger(){
    if(layout==='panel'){renderPosition();return;}
    const groups=groupFinanceRecords(records,{today:now()}).filter(group=>(group.portfolio.currency||'USD')===currency);
    // The date cascades instead of repeating. The ledger's newest date is
    // stated once above the totals; a portfolio says its own only when it is
    // behind that, and a line inside it only when it is behind the portfolio.
    // A date printed on every line was one fact written six times, and it was
    // what made the list unreadable.
    const newest=netWorthSeries(records,{currency}).at(-1)?.asOf||'';
    // On a line, the date alone: the middot says it qualifies the name it
    // follows, "AS OF" above the totals has already said what a date beside a
    // figure means, and the two extra words were what pushed it into breaking
    // at its own hyphens in a narrow panel. Under a heading it has a line to
    // itself and reads as the fragment it is.
    //
    // A marked balance is exempt: a class line is a figure, not a document,
    // and cash a day behind the securities beside it was carrying a date that
    // meant nothing to read. Its date is still on the form that edits it and
    // in the history behind it. A position and a property keep theirs, because
    // there the date is the statement's or the valuation's own.
    const dated=(asOf,against)=>asOf&&asOf!==against?asOf:'';
    const since=(asOf,against)=>dated(asOf,against)?`as of ${asOf}`:'';
    const figure=(portfolio,row)=>{
      const mark=row.current;
      // The firm is named only where this portfolio holds the same class at
      // more than one of them, exactly as the date is printed only where a line
      // disagrees with the heading above it. One firm's securities need no word
      // saying they are the only securities; two need one, or the list shows
      // the same heading twice over two different numbers.
      const where=row.shared?firmLabel(row.firm):'';
      const spoken=[row.label,where].filter(Boolean).join(' · ');
      const confirm=Stack([Note(`Delete the ${spoken} figure for ${portfolio.name} as of ${mark.asOf}?`),ActionGroup([
        action('Delete from all devices',async()=>{if(await remove(mark))onChanged();},'danger'),
        action('Keep it',()=>{confirm.hidden=true;})
      ],{compact:true})],{hidden:true});
      // Each earlier figure names what it was read from, which is the first
      // question a figure that moved raises.
      const past=Stack(row.history.slice(0,8).map(entry=>Note([entry.asOf,money(signed(entry),portfolio.currency),cameFrom(entry.importId)]
        .filter(Boolean).join(' · '))),{hidden:true});
      const named=`${spoken} in ${portfolio.name}`;
      const actions=[
        rowAction(EDIT_GLYPH,`Edit ${named}`,()=>fillFigure(mark)),
        ...(row.history.length>1?[rowAction(HISTORY_GLYPH,`Earlier figures for ${named}`,()=>{past.hidden=!past.hidden;})]:[]),
        rowAction(DELETE_GLYPH,`Delete ${named}`,()=>{confirm.hidden=false;},true)
      ];
      // A conflict is a question, not a row verb: it stays in words under the
      // figure that raised it until one of the two answers is chosen.
      const decide=mark.conflict
        ?[ActionGroup(['local','cloud'].map(choice=>action(choice==='local'?'Keep my change':'Use cloud version',()=>resolve(mark.id,choice))),{compact:true})]
        :[];
      // A liability is shown as what it does to the total. Without the sign a
      // mortgage reads like another asset, and only the portfolio's own figure
      // further down would say otherwise — so the word rides beside it as well,
      // because a minus sign is a shape and some readers will not see it.
      // The firm rides in the meta rather than in the name, so it is separated
      // by the same rule every other record in the app follows — the middot
      // belongs to the name it qualifies, and a narrow panel ends the line
      // "Liquid securities ·" rather than opening the next one on a dot. It
      // leads the meta because it is what tells two otherwise identical lines
      // apart; liability and sync state qualify the class either way.
      const meta=[where,row.side==='liability'?'liability':'',
        mark.pending?(mark.conflict?'Conflict':mark.deleting?'Pending deletion':'Waiting to sync'):''].filter(Boolean).join(' · ');
      return RecordRow({title:row.label,figure:Amount(signed(mark),portfolio.currency),meta,
        actions,extra:[past,...decide,confirm]});
    };
    // A position reads as what it is: a name, what kind of vehicle it is, what
    // it is worth, and underneath, the three flows the value alone cannot
    // explain. Where the paperwork and the ledger disagree about the kind, the
    // row says so instead of choosing.
    const investment=(portfolio,position,against)=>{
      const holding=position.holding,current=position.current;
      const followers=holdings().filter(entry=>entry.follows===holding.number);
      const confirm=Stack([Note([`Permanently delete “${holding.name}” and every capital account filed for it, from all devices?`,
        followers.length?`${followers.length} other position${followers.length===1?'':'s'} in this vehicle read${followers.length===1?'s':''} those figures and will have none.`:''].filter(Boolean).join(' ')),ActionGroup([
        action('Delete investment',async()=>{if(await remove(holding))onChanged();},'danger'),
        action('Keep it',()=>{confirm.hidden=true;})
      ],{compact:true})],{hidden:true});
      const flows=vehicleFigures(holding.vehicle).committed?['funded','returned']:['invested','proceeds'];
      const past=Stack(position.history.slice(0,8).map(entry=>Note(
        `${entry.asOf} · ${money(entry.value,portfolio.currency)} · ${flows[0]} ${money(entry.contributed,portfolio.currency)} · ${flows[1]} ${money(entry.distributed,portfolio.currency)}`
      )),{hidden:true});
      const actions=[
        rowAction(EDIT_GLYPH,`Edit ${holding.name}`,()=>fillInvestment(position)),
        ...(position.history.length>1?[rowAction(HISTORY_GLYPH,`Earlier figures for ${holding.name}`,()=>{past.hidden=!past.hidden;})]:[]),
        rowAction(DELETE_GLYPH,`Delete ${holding.name}`,()=>{confirm.hidden=false;},true)
      ];
      const meta=holding.pending?'Waiting to sync':'';
      // Its figures read down, one to a line, with the date they are as of at
      // the head of them — never run onto the name, where after a legal name
      // that wraps it hung as "L.P. ·" with the date alone under it. What the
      // paperwork calls it gets a line of its own after them; run into the
      // figures it read as one of them.
      const asOf=current?dated(current.asOf,against):'';
      const figures=FigureList([...(asOf?[['As of',asOf]]:[]),...positionFigures(position,portfolio.currency)]);
      const notes=[current?'':'No statement yet',yearsSaid(position,portfolio.currency),
        position.disputed?`The statement calls this a ${vehicleLabel(holding.stated)}.`:''];
      // The name alone. What kind of vehicle it is was run onto the name, and
      // a fund's long legal name then wrapped into "… L.P. · Fund ·" with the
      // date stranded under it; the line it opens from already says what these
      // are, and Funded against Invested says which kind.
      return RecordRow({title:holding.name,
        figure:Amount(position.value,portfolio.currency),meta,actions,
        extra:[figures,...notes.filter(Boolean).map(line=>Note(line)),past,confirm]});
    };
    // Every private position in one portfolio, as one line of the ledger — the
    // same shape as Real estate, for the same reason. A portfolio is read down
    // its asset classes, and one fund set among them, with its legal name
    // wrapping over three lines and four figures hung under it, stopped the
    // column dead and was the loudest thing on the card. The line says what
    // the positions come to; the positions, their flows and their verbs are
    // behind it for whoever wants them.
    const privateInvestments=(portfolio,held,against)=>{
      const value=held.reduce((total,position)=>total+position.value,0);
      const inside=Stack(held.map(position=>investment(portfolio,position,against)),{className:'estate-detail position-detail',hidden:true});
      const asOf=held.map(position=>position.current?.asOf||'').filter(Boolean).sort().at(-1)||'';
      const meta=[asOf?dated(asOf,against):'no statement yet',
        held.some(position=>position.holding.pending)?'Waiting to sync':''].filter(Boolean).join(' · ');
      return RecordRow({title:'Private investments',figure:Amount(value,portfolio.currency),meta,
        actions:[rowAction(SHOW_GLYPH,`Show the private investments in ${portfolio.name}`,()=>{inside.hidden=!inside.hidden;})],
        extra:[inside]});
    };
    // A property reads as what it is: an address, what it is worth, and
    // underneath, the two things the value alone cannot say — where the number
    // came from and what is still owed against it.
    const estate=(portfolio,entry,against,{unvalued=false}={})=>{
      const property=entry.property,current=entry.current;
      const confirm=Stack([Note(`Permanently delete “${property.name}” and every valuation filed for it, from all devices?`),ActionGroup([
        action('Delete property',async()=>{if(await remove(property))onChanged();},'danger'),
        action('Keep it',()=>{confirm.hidden=true;})
      ],{compact:true})],{hidden:true});
      const past=Stack(entry.history.slice(0,8).map(reading=>Note(
        [`${reading.asOf} · ${money(reading.value,portfolio.currency)}`,
          reading.debt?`owed ${money(reading.debt,portfolio.currency)}`:''].filter(Boolean).join(' · ')
      )),{hidden:true});
      const actions=[
        // Only where there is a page to read it off. A Zestimate is published
        // and stands until it is looked up again, which is a verb no other row
        // in this list has.
        ...(readZestimate&&zillowHome(property.link)
          ?[rowAction(REFRESH_GLYPH,`Read the Zestimate for ${property.name}`,()=>fileZestimate(entry))]:[]),
        rowAction(EDIT_GLYPH,`Edit ${property.name}`,()=>fillProperty(entry)),
        ...(entry.history.length>1?[rowAction(HISTORY_GLYPH,`Earlier valuations for ${property.name}`,()=>{past.hidden=!past.hidden;})]:[]),
        rowAction(DELETE_GLYPH,`Delete ${property.name}`,()=>{confirm.hidden=false;},true)
      ];
      // The line above may already have said that none of these have been
      // valued, and a house repeating it under it is one fact written twice.
      const meta=[current?dated(current.asOf,against):(unvalued?'':'not valued yet'),
        property.pending?'Waiting to sync':''].filter(Boolean).join(' · ');
      return RecordRow({title:property.name,figure:Amount(entry.value,portfolio.currency),meta,
        notes:[propertyDetail(entry,portfolio.currency)],actions,extra:[past,confirm]});
    };
    // Every house in one portfolio, as one line of the ledger. A portfolio is
    // read down its asset classes — cash, securities, crypto — and an address
    // set among them is a different kind of thing in the same column: it names
    // one holding where its neighbours name a whole class of them, and a second
    // house makes the portfolio's list longer rather than its real estate
    // bigger. So the line says Real estate and what the houses come to, the way
    // the class lines do, and the addresses are behind it for whoever wants
    // them — which is where a property's own verbs live too, since they act on
    // a house and not on the class.
    const realEstate=(portfolio,owned,against)=>{
      const value=owned.reduce((total,entry)=>total+entry.value,0);
      const debt=owned.reduce((total,entry)=>total+entry.debt,0);
      // Nothing valued at all is the line's own news. One house of three
      // waiting for a figure is that house's, and it says so on its own row.
      const unvalued=owned.every(entry=>!entry.current);
      const houses=Stack(owned.map(entry=>estate(portfolio,entry,against,{unvalued})),{className:'estate-detail',hidden:true});
      const asOf=owned.map(entry=>entry.current?.asOf||'').filter(Boolean).sort().at(-1)||'';
      const meta=[unvalued?'not valued yet':dated(asOf,against),
        owned.some(entry=>entry.property.pending)?'Waiting to sync':''].filter(Boolean).join(' · ');
      // A line and nothing under it. A portfolio is read down one column of
      // names and one of amounts, and a sentence hung beneath one of them —
      // how many houses, what is owed, what is left — stops the column at that
      // row and is the loudest thing on the card. How many houses there are is
      // answered by opening them; what is owed is a figure, so it is a line.
      // What is owed against them, under the class its figure counts in and in
      // the shape every liability on this card has. Without it a portfolio
      // holding the equity would show a house at its full value and a total
      // that is smaller, with nothing on the card saying why.
      const owing=debt?[RecordRow({title:classLabel(PROPERTY_DEBT_CLASS),
        figure:Amount(-debt,portfolio.currency),meta:'liability'})]:[];
      // The addresses open under the block rather than inside it, so a debt
      // line is never separated from the value it is against.
      (owing[0]||null)?.append(houses);
      return [
        RecordRow({title:classLabel(PROPERTY_CLASS),figure:Amount(value,portfolio.currency),meta,
          actions:[rowAction(SHOW_GLYPH,`Show the properties in ${portfolio.name}`,()=>{houses.hidden=!houses.hidden;})],
          extra:debt?[]:[houses]}),
        ...owing
      ];
    };
    // Each entity's part of the whole, the way a breakdown line states one:
    // what is owed is not a part of anything, so the whole is what is held.
    const whole=groups.reduce((total,group)=>total+Math.max(0,group.total),0);
    $('list').replaceChildren(...(groups.length?groups.map(group=>{
      const portfolio=group.portfolio;
      const confirm=Stack([Note(`Permanently delete “${portfolio.name}” and every figure in it, from all devices?`),ActionGroup([
        action('Delete portfolio',async()=>{if(await remove(portfolio))onChanged();},'danger'),
        action('Keep it',()=>{confirm.hidden=true;})
      ],{compact:true})],{hidden:true});
      // A figure that comes to nothing is not a holding. The ledger never
      // deletes one — a reading corrected later is superseded by a zero under
      // the same portfolio, class and date — so a zeroed class is the mark of
      // a figure no longer held, and it belongs in the history behind the
      // class it was corrected into, not in the list of what is held. The
      // zeros stand where there is nothing else, so a portfolio is never shown
      // as empty when it holds rows.
      const held=group.rows.filter(row=>Math.round(row.current.amount*100)!==0);
      const rows=held.length||group.positions.length||group.properties.length?held:group.rows;
      const asOf=[...rows.map(row=>row.current.asOf),
        ...group.positions.map(position=>position.current?.asOf||''),
        ...group.properties.map(entry=>entry.current?.asOf||'')].filter(Boolean).sort().at(-1)||'';
      return PortfolioGroup({
        name:portfolio.name,currency:portfolio.currency,total:group.total,
        share:whole>0&&group.total>0&&groups.length>1?share(group.total/whole):'',
        open:openPortfolios.has(portfolio.id),
        onToggle:isOpen=>{if(isOpen)openPortfolios.add(portfolio.id);else openPortfolios.delete(portfolio.id);},
        // What kind of account this is, as a tag on the name. Under it, only
        // what the line above cannot say: a date behind the rest of the
        // ledger, how much of the total rests on figures older than a season,
        // and a portfolio still waiting to reach the cloud.
        kind:registrationLabel(portfolio.kind),
        meta:[since(asOf,newest),staleNote(group.explain,portfolio.currency),
          portfolio.pending?(portfolio.conflict?'Conflict':'Waiting to sync'):''].filter(Boolean).join(' · '),
        actions:[rowAction(EDIT_GLYPH,`Rename ${portfolio.name}`,()=>fillPortfolio(portfolio)),
          rowAction(DELETE_GLYPH,`Delete ${portfolio.name}`,()=>{confirm.hidden=false;},true)],
        rows:[...rows.map(row=>figure(portfolio,row)),
          ...(group.positions.length?[privateInvestments(portfolio,group.positions,asOf)]:[]),
          ...(group.properties.length?realEstate(portfolio,group.properties,asOf):[]),confirm]
      });
    }):[Note(!loaded?'Connect in Settings to load your ledger.':'No figures yet. Read an account page, drop a statement, or enter one by hand.')]));
    renderHoldings(groups,newest);
    renderSources();
    renderPosition();
  }
  function yearsSaid(position,code){
    if(!position.years.length)return '';
    const {span,contributed,distributed}=yearTotals(position.years);
    return `K-1s ${span}: ${[contributed?`${money(contributed,code)} paid in`:'',distributed?`${money(distributed,code)} paid out`:'nothing paid out'].filter(Boolean).join(', ')}`;
  }
  // The private positions and the houses, each set out as one table across
  // every entity. In the list above they sit inside the entity that holds
  // them, which answers whose they are; here they sit beside each other, which
  // answers how they compare — how much of each commitment has been called,
  // which fund is ahead, how much of each house is the owner's.
  function renderHoldings(groups,newest){
    const since=asOf=>asOf&&asOf!==newest?`as of ${asOf}`:'';
    const positions=groups.flatMap(group=>group.positions.map(position=>({portfolio:group.portfolio,position})))
      .sort((a,b)=>b.position.value-a.position.value||a.position.holding.name.localeCompare(b.position.holding.name));
    $('positions-panel').hidden=!positions.length;
    const sum=pick=>Math.round(positions.reduce((total,{position})=>total+(pick(position)||0),0)*100)/100;
    const committed=({position})=>vehicleFigures(position.holding.vehicle).committed;
    const totals={committed:sum(position=>vehicleFigures(position.holding.vehicle).committed?position.commitment:0),
      contributed:sum(position=>position.contributed),distributed:sum(position=>position.distributed),
      unfunded:sum(position=>vehicleFigures(position.holding.vehicle).committed?position.unfunded:0),
      value:sum(position=>position.value)};
    totals.multiple=totals.contributed>0?Math.round(((totals.value+totals.distributed)/totals.contributed)*100)/100:null;
    // A fund is drawn over time once it has more than one quarter to show;
    // with one, it would be this table again.
    const funds=fundHistory(positions.map(entry=>entry.position),
      {portfolioName:number=>groups.find(group=>group.portfolio.number===number)?.portfolio.name||`Portfolio ${number}`}).filter(fund=>fund.quarters.length>1||fund.years.length);
    $('fund-history-panel').hidden=!funds.length;
    $('fund-history').replaceChildren(...(funds.length?[FundHistory({funds,currency})]:[]));
    $('positions').replaceChildren(...(positions.length?[PositionsTable({currency,
      // A total of one row is that row again.
      totals:positions.length>1?totals:null,
      rows:positions.map(entry=>{
        const {portfolio,position}=entry,holding=position.holding,current=position.current,owes=committed(entry);
        return {name:holding.name,pending:!!holding.pending,
          meta:[firmLabel(holding.firm),portfolio.name,vehicleShort(holding.vehicle),
            (position.share??WHOLE_SHARE)===WHOLE_SHARE?'':`${shareText(position.share)} of the vehicle`,
            current?since(current.asOf):'no statement yet',holding.pending?'waiting to sync':''].filter(Boolean).join(' · '),
          called:owes&&position.commitment>0?position.contributed/position.commitment:null,
          committed:owes?position.commitment:null,contributed:position.contributed,distributed:position.distributed,
          unfunded:owes?position.unfunded:null,value:position.value,multiple:position.multiple,
          flows:owes?['Funded','Returned']:['Invested','Proceeds'],
          notes:[yearsSaid(position,portfolio.currency),position.disputed?`The statement calls this a ${vehicleLabel(holding.stated)}.`:''].filter(Boolean),
          actions:[rowAction(EDIT_GLYPH,`Edit ${holding.name}`,()=>fillInvestment(position))]};
      })})]:[]));
    const houses=groups.flatMap(group=>group.properties.map(entry=>({portfolio:group.portfolio,entry})))
      .sort((a,b)=>b.entry.value-a.entry.value||a.entry.property.name.localeCompare(b.entry.property.name));
    $('properties-panel').hidden=!houses.length;
    const add=pick=>Math.round(houses.reduce((total,{entry})=>total+pick(entry),0)*100)/100;
    $('properties').replaceChildren(...(houses.length?[PropertiesTable({currency,
      totals:{value:add(entry=>entry.value),debt:add(entry=>entry.debt),equity:add(entry=>entry.equity)},
      rows:houses.map(({portfolio,entry})=>{
        const property=entry.property,current=entry.current;
        return {name:property.name,pending:!!property.pending,value:entry.value,debt:entry.debt,equity:entry.equity,
          asOf:current?.asOf||'',
          meta:[portfolio.name,current?valueSourceLabel(entry.source):'not valued yet',property.pending?'waiting to sync':''].filter(Boolean).join(' · '),
          actions:[
            ...(readZestimate&&zillowHome(property.link)
              ?[rowAction(REFRESH_GLYPH,`Read the Zestimate for ${property.name}`,()=>fileZestimate(entry))]:[]),
            rowAction(EDIT_GLYPH,`Edit ${property.name}`,()=>fillProperty(entry))]};
      })})]:[]));
  }
  // Every figure the totals above add up, taken apart one of three ways —
  // by what stated it, by the entity holding it, or by class — which are the
  // ways the page draws a total, so any of them opens down to its figures.
  // Each group is a total explained: its figures largest first, how much of it
  // is more than a season old on its closed heading, and inside, each figure
  // with whatever the group does not already say — whose it is, what stated
  // it, and its date where that disagrees with the group's. Nothing here is
  // edited; a figure is corrected where it is held, under Entities.
  const SOURCE_VIEWS=[['source','Source'],['portfolio','Entity'],['class','Class']];
  function renderSources(){
    const groups=explainBy(figuresOn(records,{currency}),sourcesBy,{today:now()});
    $('sources-panel').hidden=!groups.length;
    $('sources-by').replaceChildren(...SOURCE_VIEWS.map(([by,label])=>{
      const chosen=by===sourcesBy;
      const button=Button(label,{variant:chosen?'primary':'secondary',size:'compact','aria-pressed':String(chosen)});
      button.addEventListener('click',()=>{sourcesBy=by;renderSources();});
      return button;
    }));
    const find=(list,number)=>list.find(entry=>entry.number===number)||null;
    const named=portfolios(),invested=holdings(),houses=properties();
    const holder=number=>find(named,number)?.name||'—';
    // The ledger's own newest date, which the page states once at the top; a
    // group says its own only when it is behind that.
    const latest=groups.map(group=>group.newest).sort().at(-1)||'';
    const whole=groups.reduce((total,group)=>total+Math.max(0,group.total),0);
    // A figure's name is the named thing it is — a position, a house — or its
    // class, or, where the group already is the class, whose it is.
    const title=figure=>figure.kind==='position'?find(invested,figure.holding)?.name||classLabel(figure.class)
      :figure.kind==='property'?find(houses,figure.property)?.name||classLabel(figure.class)
      :sourcesBy==='class'?holder(figure.portfolio):classLabel(figure.class);
    $('sources').replaceChildren(...groups.map(group=>{
      const key=`${sourcesBy}:${group.id}`;
      const entity=sourcesBy==='portfolio'?find(named,group.id):null;
      const dated=asOf=>asOf!==group.newest?asOf:'';
      return PortfolioGroup({currency,total:group.total,
        name:sourcesBy==='source'?sourceLabel(group.id):sourcesBy==='portfolio'?entity?.name||'—':classLabel(group.id),
        kind:entity?registrationLabel(entity.kind):'',
        share:whole>0&&group.total>0&&groups.length>1?share(group.total/whole):'',
        meta:[group.newest!==latest?`as of ${group.newest}`:'',staleNote(group,currency)].filter(Boolean).join(' · '),
        open:openSources.has(key),
        onToggle:isOpen=>{if(isOpen)openSources.add(key);else openSources.delete(key);},
        // What qualifies a figure runs to an entity's legal name, so it is the
        // line under the name, which wraps, rather than the caption beside it,
        // which never does.
        rows:group.figures.map(figure=>RecordRow({title:title(figure),figure:Amount(figure.value,currency),
          detail:[
            // A house's debt is named for the house, so the line says what it is.
            figure.kind==='property'&&figure.class===PROPERTY_DEBT_CLASS&&sourcesBy!=='class'?classLabel(figure.class):'',
            sourcesBy==='portfolio'||(sourcesBy==='class'&&figure.kind==='mark')?'':holder(figure.portfolio),
            sourcesBy==='source'?'':sourceLabel(figure.source),
            figure.kind==='position'&&(figure.share??WHOLE_SHARE)!==WHOLE_SHARE?`${shareText(figure.share)} of the vehicle`:'',
            dated(figure.asOf),
            // Age in words, because stale is a state and a colour is not words.
            figure.stale&&dated(figure.asOf)?`${figure.age} days old`:''
          ].filter(Boolean).join(' · ')}))
      });
    }));
  }
  // The ledger as a spreadsheet: one row per figure the totals add up, every
  // currency, sorted the way the page reads — by entity, then liquid before
  // illiquid, largest first. Written on the device; nothing leaves it but the
  // file the owner saves.
  const EXPORT_COLUMNS=[
    {key:'entity',label:'Entity',width:40},{key:'accountType',label:'Account type',width:13},
    {key:'liquidity',label:'Liquidity',width:11},{key:'assetClass',label:'Asset class',width:18},
    {key:'asset',label:'Asset',width:44},{key:'heldAt',label:'Held at',width:18},
    {key:'value',label:'Value',format:'money',width:17},{key:'currency',label:'Currency',width:9},
    {key:'asOf',label:'As of',format:'date',width:11},{key:'age',label:'Days old',format:'number',width:9},
    {key:'source',label:'Source',width:24},{key:'readFrom',label:'Read from',width:30},
    {key:'vehicle',label:'Vehicle',width:24},{key:'share',label:'Share of vehicle',format:'share',width:14},
    {key:'commitment',label:'Commitment',format:'money',width:15},{key:'contributed',label:'Contributed',format:'money',width:15},
    {key:'distributed',label:'Distributed',format:'money',width:15},{key:'unfunded',label:'Unfunded',format:'money',width:15}];
  const LIQUIDITY_ORDER=['Liquid','Illiquid','Unclassified','Owed'];
  function exportLedger(){
    try{
      const rows=financeCurrencies(records).flatMap(({currency:code})=>
        ledgerRows(records,{currency:code,today:now(),firmName:firmLabel}).map(row=>({...row,currency:code})))
        .sort((a,b)=>a.entity.localeCompare(b.entity,undefined,{sensitivity:'base',numeric:true})
          ||LIQUIDITY_ORDER.indexOf(a.liquidity)-LIQUIDITY_ORDER.indexOf(b.liquidity)||Math.abs(b.value)-Math.abs(a.value));
      const bytes=writeXlsx([{name:'Net worth',columns:EXPORT_COLUMNS,rows}]);
      if(exportUrl)URL.revokeObjectURL(exportUrl);
      exportUrl=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      const filename=`net-worth-${now()}.xlsx`;
      download({url:exportUrl,filename});
      status(`Saved ${filename} · ${rows.length} figure${rows.length===1?'':'s'}.`,'status','success');
    }catch(error){status(error.message||'The file could not be written.','status','error');}
  }
  // Not hidden figures: figures that were never put on the page.
  function sealLedger(){
    for(const id of ['currency-switch','totals','hero','breakdown','liquidity','trend','trend-chart','class-history','entity-history','fund-history','firms','list','positions','properties','sources','sources-by'])$(id)?.replaceChildren();
    $('currency-switch').hidden=true;$('stale').hidden=true;
    for(const id of ['class-history-panel','entity-history-panel','fund-history-panel','firms-panel','breakdown-panel','positions-panel','properties-panel','sources-panel','change','details-actions'])if($(id))$(id).hidden=true;
  }
  // The trail, as a list of accepted readings. Built only on a page that has the
  // tab and only while the ledger may be shown: an import names amounts, so a
  // quiet arrival builds none of it.
  function renderImports(){
    if(!$('imports'))return;
    const trail=quiet||!loaded?[]:importTrail(records);
    $('tabs').show('imports',trail.length>0);
    const currencyOf=ref=>{
      const at=records.find(record=>record.id===ref);
      const portfolio=at?.row==='mark'?at.portfolio:at?.row==='capital'?holdingOf(at.holding)?.portfolio
        :at?.row==='valuation'?properties().find(entry=>entry.number===at.property)?.portfolio:null;
      return portfolioOf(portfolio)?.currency||currency;
    };
    const figure=(ref,amount)=>{const at=records.find(record=>record.id===ref);return at?.row==='mark'?signed({...at,amount}):amount;};
    $('imports').replaceChildren(...trail.map(entry=>{
      const later=entry.lines.filter(line=>line.state!=='current').length;
      return ImportGroup({
        name:importName(entry),
        kind:entry.name?importKind(entry.kind)?.label||'':'',
        // The firm is said unless the name already is it, as a page read's is.
        meta:[firmLabel(entry.firm)!==importName(entry)?firmLabel(entry.firm):'',readAt(entry.number),
          `${entry.lines.length} figure${entry.lines.length===1?'':'s'}`,
          later?`${later} since changed`:''].filter(Boolean).join(' · '),
        open:openImports.has(entry.id),
        onToggle:isOpen=>{if(isOpen)openImports.add(entry.id);else openImports.delete(entry.id);},
        note:entry.note,
        lines:entry.lines.map(line=>{
          const subject=trailSubject(line.ref,records,{firmName:firmLabel}),where=currencyOf(line.ref);
          // The date is the caption beside the name, which never wraps; what
          // became of the figure since is fine print under it, which does.
          const since=line.state==='removed'?'Since removed'
            :line.state==='replaced'?`Since replaced${line.by?` ${typedByHand(line.by)?'by hand':`by ${importName(line.by)}`}, ${readAt(line.by.number).slice(0,10)}`:''}`:'';
          const replaced=line.was!==undefined&&toCents(line.was)!==toCents(line.amount)
            ?`Replaced ${money(figure(line.ref,line.was),where)}${line.replaced?` ${origin(line.replaced)}`:''}`:'';
          return {what:subject.what,meta:subject.asOf?`as of ${subject.asOf}`:'',
            amount:figure(line.ref,line.amount),currency:where,
            notes:[since,[line.read!==undefined?`Read as ${money(figure(line.ref,line.read),where)}`:'',replaced].filter(Boolean).join(' · '),
              line.from?.length?`From ${line.from.join(' · ')}`:'']};
        })
      });
    }));
  }
  function render(){
    // What the ledger holds — the totals and the saved figures — waits to be
    // asked for. Putting a figure in does not: the site reading, the statement,
    // the page reading and a figure typed by hand are all ready.
    // Until it has been asked for, the ledger is not a tab standing there empty:
    // it is not in the row at all. Nor is it one while it holds nothing — a
    // ledger with no figures in it is not a second view to switch to, the tool
    // is simply the ways of putting a figure in, and a row of one tab is a row
    // that should not be drawn. A device that has not loaded keeps the tab,
    // because what that panel has to say is how to connect.
    $('tabs').show('ledger',!quiet&&(!loaded||records.length>0));
    $('tabs').show('time',!quiet&&loaded&&figuresOn(records).length>0);
    if(quiet)sealLedger();else renderLedger();
    renderImports();
    for(const key of ['portfolio','name','kind','currency','class','amount','asOf'])$(key).disabled=busy||!loaded;
    for(const key of ['inv-portfolio','inv-name','inv-vehicle','inv-class','inv-commitment','inv-value','inv-funded','inv-returned','inv-unfunded','inv-asOf'])$(key).disabled=busy||!loaded;
    for(const key of ['prop-portfolio','prop-name','prop-link','prop-value','prop-source','prop-debt','prop-asOf'])$(key).disabled=busy||!loaded;
    for(const key of ['flow-firm','flow-amount','flow-asOf'])$(key).disabled=busy||!loaded;
    renderFlowDirection();
    renderEntrySwitch();
    $('save').disabled=busy||!loaded;$('cancel').disabled=busy;
    $('inv-save').disabled=busy||!loaded;$('inv-cancel').disabled=busy;
    $('prop-save').disabled=busy||!loaded;$('prop-cancel').disabled=busy;
    $('flow-save').disabled=busy||!loaded;$('flow-cancel').disabled=busy;
    $('read').disabled=$('k1-read').disabled=busy||!loaded||globalThis.navigator?.onLine===false;renderK1s();
    $('drop').disabled=busy||!loaded;
    // Beside the title, only what applies: a quiet arrival can be asked for the
    // ledger, a loaded one can be refreshed, and one that never loaded needs
    // the connection rather than a dead Refresh.
    //
    // The action is named for the section it opens. "Show position" named
    // neither what it would show nor how much of it, and position already means
    // something narrower here — one investment's capital account, on a row that
    // says Position — so the one button on a quiet arrival read as an offer to
    // open a single holding.
    // Export acts on the whole ledger as it stands, so it is there only once
    // there is a figure to write. The ledger reads itself again whenever the
    // tool is opened, so there is no Refresh beside it (UI-64).
    $('actions').replaceChildren(...(quiet?[toolAction('Show net worth',showPosition)]
      :loaded?(figuresOn(records).length?[toolAction('Export to xlsx',exportLedger)]:[])
      :[toolAction('Connection settings',onSettings)]));
    syncReadings();
  }

  async function run(operation,target='status'){
    if(busy)return false;
    busy=true;const current=++generation;render();
    try{
      const token=await credentials.get();
      if(!token)throw Error('Open Settings to connect this device.');
      if(activeToken&&activeToken!==token){clear();throw Error('Connection changed. Refresh before editing.');}
      activeToken=token;
      const result=await operation(token);
      if(current!==generation)return false;
      if(result?.records){records=result.records;loaded=true;status(result.syncMessage||'','status','alert');}
      return true;
    }catch(error){
      if(current!==generation)return false;
      status(vaultReason(error),target,'error');
      return false;
    }finally{busy=false;render();}
  }
  async function resolve(id,choice){if(await run(token=>offline.resolve(token,id,choice)))onChanged();}
  async function refresh(){
    if(!gate.unlocked())return;
    status('Loading your ledger…','status','progress');
    // The choices are rebuilt from the ledger that just arrived. A selection
    // the owner made while the editor is open is kept; a closed editor goes
    // back to the default, because the placeholder the form starts on — before
    // there are any portfolios to offer — must not become the standing answer
    // once there are.
    if(await run(token=>offline.request(token,'/v1/finance'))){
      // A selection made while the drawer is open is kept; a closed drawer
      // goes back to the default, because the placeholder the form starts on —
      // before there are any portfolios to offer — must not become the standing
      // answer once there are.
      const open=$('entry').open;
      fillPortfolioChoices(open?$('portfolio').value:'');
      fillInvestmentPortfolios(open?$('inv-portfolio').value:'');
      // The vehicles a position could be mapped onto are the ledger's own, so
      // the field appears with the first investment in it rather than only
      // after the form is next cleared.
      fillInvestmentSources(open?$('inv-follows').value:'');
      fillPropertyPortfolios(open?$('prop-portfolio').value:'');
      fillFlowFirms(open?$('flow-firm').value:'');
      connectionNote();
      // A house whose page is saved and whose figure is not is not waiting for
      // the owner to type anything: it is waiting to be looked up. Not awaited,
      // because the ledger is already on the screen and the reading arrives in
      // it when it arrives.
      readMissingValues();
    }
  }
  function clear(){
    generation++;records=[];loaded=false;activeToken='';connection='';attachment=null;
    fold=null;foldEditing=false;snapshot=null;snapshotEditing=false;pageSource=null;engaged=false;
    capital=null;capitalEditing=false;capitalSource='file';k1s=null;
    clearForm();clearInvestmentForm();clearPropertyForm();clearFlowForm();renderFold();renderCapital();renderAttachment();renderSnapshot();
    status('','snapshot-status');
    status('Unlock this section with your passkey.','status','alert');
    render();
  }

  // Which saved connection does the reading is not a decision worth putting in
  // front of the owner: connections are managed in Settings, and this tool
  // uses whichever one can answer. The note says only when there is none.
  const usableConnections=async token=>(await remote(token,'/v1/ai-connections')).connections.filter(entry=>entry.hasApiKey);
  async function connectionId(token){
    if(connection)return connection;
    const usable=await usableConnections(token);
    if(!usable.length)throw Error('Save an AI connection in Settings to read a statement or an account page.');
    return connection=usable[0].id;
  }
  async function connectionNote(){
    if(!activeToken||globalThis.navigator?.onLine===false){status('Offline · Add and edit figures by hand; reading a statement or a page needs the internet.','ai-status','alert');return;}
    try{
      const usable=await usableConnections(activeToken);
      connection=usable.find(entry=>entry.id===connection)?.id||usable[0]?.id||'';
      status(usable.length?'':'Save an AI connection in Settings to read a statement or an account page.','ai-status','alert');
    }catch(error){status(error.message,'ai-status','error');}
  }

  $('read').addEventListener('click',read);
  $('k1-read').addEventListener('click',readYears);
  // The rest of the ledger is a page of its own, opened by the host that has
  // one to open.
  $('details')?.addEventListener('click',()=>openDetails?.());
  attachFileDrop({zone:$('drop'),input:$('file'),status:$('file-status'),onFile:receive,accept:ACCEPTED,maxBytes:MAX_BYTES});
  $('cancel').addEventListener('click',()=>{clearForm();$('entry').open=false;});
  $('portfolio').addEventListener('change',syncForm);
  $('inv-follows').addEventListener('change',syncInvestmentForm);
  let vehicleBefore=$('inv-vehicle').value;
  $('inv-vehicle').addEventListener('change',()=>{syncInvestmentClass(vehicleBefore);vehicleBefore=$('inv-vehicle').value;syncInvestmentForm();});
  $('form').addEventListener('submit',async event=>{
    event.preventDefault();
    if(busy||!loaded)return;
    try{
      // Renaming a portfolio is the form's other job and saves nothing else.
      if(editing?.row==='portfolio'){
        if(await savePortfolio({number:editing.number,name:$('name').value,kind:Number($('kind').value),currency:$('currency').value})){clearForm();$('entry').open=false;onChanged();}
        return;
      }
      const fresh=$('portfolio').value==='new';
      const number=fresh?nextPortfolio():Number($('portfolio').value.slice(1));
      const trail=beginImport({kind:'typed'});
      if(fresh&&!await savePortfolio({number,name:$('name').value,kind:Number($('kind').value),currency:$('currency').value}))return;
      if(fresh)trail.made.push(portfolioRef(number));
      // A figure typed here belongs to no firm; one opened from the ledger
      // keeps the firm it was read at.
      const mark={portfolio:number,class:Number($('class').value),firm:editing?.row==='mark'?editing.firm||0:0,
        asOf:$('asOf').value,amount:$('amount').value};
      const line=trace(markRef(mark),mark.amount);
      if(!await saveMark({...mark,importId:trail.number}))return;
      trail.lines.push(line);await saveImport(trail,'form-status');
      // A figure moved to another portfolio, class or date is a different row.
      // The one it came from is removed, so an edit cannot leave two.
      const moved=editing&&editing.id!==markRef(normalizeFinance({row:'mark',...mark}));
      if(moved)await remove(records.find(record=>record.id===editing.id)||{id:editing.id,revision:editing.revision});
      clearForm();$('entry').open=false;onChanged();
    }catch(error){status(vaultReason(error),'form-status','error');}
  });
  $('inv-cancel').addEventListener('click',()=>{clearInvestmentForm();$('entry').open=false;});
  $('inv-form').addEventListener('submit',async event=>{
    event.preventDefault();
    if(busy||!loaded)return;
    try{
      const chosen=$('inv-portfolio').value;
      if(!chosen){status('Add a portfolio before recording an investment in it.','inv-status','alert');return;}
      const portfolio=Number(chosen.slice(1));
      const number=investing?.number??nextHolding();
      // A commitment signed this morning has no statement behind it yet, and
      // that is a whole record: the investment is registered and counts as
      // nothing until a figure says otherwise. Figures without the date they
      // are as of are not a record at all — and that is settled before
      // anything is written, so a refused statement does not leave an
      // investment saved behind it.
      // A position that follows another states no figures of its own, so the
      // date and the boxes under it are not read at all.
      const asOf=$('inv-follows').value!=='0'?'':$('inv-asOf').value.trim();
      const figures=$('inv-follows').value!=='0'?[]:['inv-value','inv-commitment','inv-funded','inv-returned'].map(key=>$(key).value.trim());
      if(!asOf&&figures.some(Boolean)){status('Give the date these figures are as of, or clear them.','inv-status','alert');return;}
      // A blank share is the whole vehicle. Anything else is a percentage,
      // kept as basis points so twelve and a half per cent is a whole number.
      const typed=$('inv-share').value.trim();
      const follows=Number($('inv-follows').value||0);
      // A box hidden by the kind still holds whatever was typed before the
      // kind changed, and a kind with no commitment saves none.
      const committed=vehicleFigures($('inv-vehicle').value).committed;
      const trail=beginImport({kind:'typed'});
      if(!investing)trail.made.push(holdingRef(number));
      if(!await saveHolding({number,portfolio,name:$('inv-name').value,vehicle:Number($('inv-vehicle').value),
        class:Number($('inv-class').value),stated:holdingOf(number)?.stated??0,
        share:typed===''?WHOLE_SHARE:Math.round(Number(typed)*100),follows}))return;
      const line=asOf?trace(capitalRef({holding:number,asOf}),$('inv-value').value||0):null;
      if(asOf&&!await saveCapital({holding:number,asOf,value:$('inv-value').value||0,
        contributed:$('inv-funded').value||0,distributed:$('inv-returned').value||0,commitment:committed?$('inv-commitment').value||0:0,
        unfunded:committed?$('inv-unfunded').value.trim()||null:null,importId:trail.number}))return;
      if(line){trail.lines.push(line);await saveImport(trail,'inv-status');}
      // A statement moved to another date is a different row. The one it came
      // from is removed, so an edit cannot leave two.
      const moved=investing?.capitalId&&asOf&&investing.capitalId!==capitalRef({holding:number,asOf});
      if(moved)await remove(records.find(record=>record.id===investing.capitalId)||{id:investing.capitalId,revision:investing.capitalRevision},'inv-status');
      clearInvestmentForm();$('entry').open=false;onChanged();
    }catch(error){status(vaultReason(error),'inv-status','error');}
  });
  $('flow-cancel').addEventListener('click',()=>{clearFlowForm();$('entry').open=false;});
  $('flow-form').addEventListener('submit',async event=>{
    event.preventDefault();
    if(busy||!loaded)return;
    try{
      const firm=Number($('flow-firm').value||0),asOf=$('flow-asOf').value.trim();
      // Typed the way a statement prints it — "$500,000" — and read as the
      // number it is. Which way it went is the switch above, so the box takes
      // only how much.
      const typed=$('flow-amount').value.replace(/[$,\s]/g,'');
      const size=Number(typed);
      if(!typed||!Number.isFinite(size)||size<=0){status('Enter how much was added or taken out.','flow-status','alert');return;}
      const amount=Math.round(flowSign*size*100)/100;
      // Checked before anything is written, so a missing firm or date is said
      // here rather than half-saved.
      normalizeFinance({row:'flow',firm,asOf,amount});
      const id=flowRef({firm,asOf});
      // A second movement at the same firm on the same day is part of that
      // day's one net movement — the balance saw them together — so it is
      // added to what is already there rather than written over it.
      const already=records.find(record=>record.id===id&&!record.deleting);
      const joins=already&&flowing?.id!==id;
      const total=joins?Math.round((already.amount+amount)*100)/100:amount;
      if(joins&&!total){if(await remove(already,'flow-status')){clearFlowForm();$('entry').open=false;onChanged();
        status(`That cancels the ${money(Math.abs(already.amount),currency)} already recorded at ${firmLabel(firm)} on ${asOf}, so neither is kept.`,'status','success');}return;}
      const trail=beginImport({kind:'typed'}),line=trace(id,total);
      if(!await saveFlow({firm,asOf,amount:total,importId:trail.number}))return;
      trail.lines.push(line);await saveImport(trail,'flow-status');
      // A movement moved to another firm or day is a different row. The one it
      // came from is removed, so an edit cannot leave two.
      if(flowing&&flowing.id!==id)await remove(records.find(record=>record.id===flowing.id)||{id:flowing.id,revision:flowing.revision},'flow-status');
      clearFlowForm();$('entry').open=false;onChanged();
      status(`Recorded ${money(Math.abs(amount),currency)} ${amount<0?'taken out of':'added to'} ${firmLabel(firm)} on ${asOf}.`
        +(joins?` That day now comes to ${money(total,currency)}.`:''),'status','success');
    }catch(error){status(vaultReason(error),'flow-status','error');}
  });
  $('prop-cancel').addEventListener('click',()=>{clearPropertyForm();$('entry').open=false;});
  $('prop-form').addEventListener('submit',async event=>{
    event.preventDefault();
    if(busy||!loaded)return;
    try{
      const chosen=$('prop-portfolio').value;
      if(!chosen){status('Add a portfolio before recording a property in it.','prop-status','alert');return;}
      const portfolio=Number(chosen.slice(1));
      const number=housing?.number??nextProperty();
      // A house bought this morning has no valuation behind it yet, and that is
      // a whole record: the address is recorded and counts as nothing until a
      // figure says otherwise. Figures without the date they are as of are not
      // a record at all — settled before anything is written, so a refused
      // valuation does not leave a property saved behind it.
      let asOf=$('prop-asOf').value.trim();
      const figures=['prop-value','prop-debt'].map(key=>$(key).value.trim());
      if(!asOf&&figures.some(Boolean)){status('Give the date these figures are as of, or clear them.','prop-status','alert');return;}
      // What the house is worth is published on the page being saved with it,
      // so a market value left at nothing beside a Zillow page is read off that
      // page rather than filed as a house worth nothing. A figure typed by hand
      // is the owner overriding the Zestimate, which is the whole reason the
      // source is a choice, so nothing is read over it.
      const link=$('prop-link').value,name=$('prop-name').value;
      let value=$('prop-value').value||0,source=Number($('prop-source').value),unread='',published=false;
      if(readZestimate&&zillowHome(link)&&!Number(value)){
        status(`Reading the Zestimate for ${name.trim()}…`,'prop-status','progress');
        try{
          const reading=await readZestimate(link,name);
          value=reading.value;source=ZESTIMATE;asOf||=today();looked.add(number);published=true;
        }catch(error){
          // Said where the ledger's own status is, because the drawer this was
          // typed in closes behind the save.
          unread=error.message;
        }
      }
      const trail=beginImport({kind:published?'zestimate':'typed'});
      if(!housing)trail.made.push(propertyRef(number));
      if(!await saveProperty({number,portfolio,name,link}))return;
      const line=asOf?trace(valuationRef({property:number,asOf}),value):null;
      if(asOf&&!await saveValuation({property:number,asOf,value,
        debt:$('prop-debt').value||0,source,importId:trail.number}))return;
      if(line){trail.lines.push(line);await saveImport(trail,'prop-status');}
      // A valuation moved to another date is a different row. The one it came
      // from is removed, so an edit cannot leave two.
      const moved=housing?.valuationId&&asOf&&housing.valuationId!==valuationRef({property:number,asOf});
      if(moved)await remove(records.find(record=>record.id===housing.valuationId)||{id:housing.valuationId,revision:housing.valuationRevision},'prop-status');
      clearPropertyForm();$('entry').open=false;onChanged();
      if(unread)status(unread,'status','alert');
    }catch(error){status(vaultReason(error),'prop-status','error');}
  });
  clearForm();clearInvestmentForm();clearPropertyForm();clearFlowForm();renderEntrySwitch();clear();
  if(gate.unlocked())refresh();
  const reload=()=>{if(gate.unlocked()&&!$('entry').open)refresh();};
  window.addEventListener('online',reload);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)reload();});
  credentials.subscribe?.(()=>{clear();if(gate.unlocked())refresh();});
  // One press, and the ledger is the tool it always was. Asking counts as
  // arriving at the section, so a locked vault may raise its prompt again.
  function showPosition(){
    engaged=true;
    if(!quiet)return;
    quiet=false;gate.automatic(true);
    if(loaded)render();else refresh();
    // The press was the asking, so the ledger is what comes up — not the tab
    // the owner happened to be on when they asked.
    $('tabs').select('ledger');
  }
  // The host says how the tool was arrived at: quietly, because the tab beside
  // the panel is a finance page, or because the owner chose Finance. Choosing it
  // is the asking, so it reveals; and once revealed, a later finance page does
  // not cover the ledger up again in the same sitting.
  function arrival(hushed){
    if(!hushed){showPosition();return;}
    if(engaged||quiet)return;
    quiet=true;gate.automatic(false);render();
  }
  // Arriving to bring the figures up to date: the tab they are added on.
  function update(){showPosition();$('tabs').select('add');}
  // The host watches the tab beside the panel and says which account site is
  // open, or passes nothing when the owner has moved on.
  function detected(next){
    if(!readPage||next?.id===site?.id)return;
    site=next||null;snapshot=null;snapshotEditing=false;
    status('','snapshot-status');renderSnapshot();render();
  }
  // Another view saved something. Caught up the way a return to the tab is:
  // not while a form is open under the owner's hands.
  return {refresh,clear,changed:reload,site:detected,quiet:arrival,update,stop(){gate.stop();}};
}
