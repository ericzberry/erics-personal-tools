import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {searchRecords,findRecords,searchGroups,LOCKED_SOURCES,SEARCH_SOURCES} from '../src/search-data.js';
import {mountSearch} from '../src/search.js';
const id=n=>`00000000-0000-4000-8000-00000000000${n}`;
const data={
  travel:[{id:id(1),name:'United MileagePlus',category:'Airline',traveler:'Synthetic',number:'SYN-441'},{id:id(2),name:'Global Entry',category:'Trusted traveler',traveler:'Synthetic',expires:'2030-01-01'}],
  personal:[{id:id(3),label:'SSN',category:'Identification',person:'Synthetic',hint:'•••• 1234',secret:'sealed-text'}],
  people:[{id:id(4),name:'Synthetic Relative',role:'Daughter',location:'Example City'}],
  rewards:[{id:id(5),kind:'card',name:'Synthetic Platinum',source:'Synthetic Bank',value:'5x flights',state:'available',secret:'sealed-card',secretHint:'1007'},
    {id:id(6),kind:'benefit',name:'Dunkin credit',value:'$7 per month',card:id(5),source:'Synthetic Platinum',state:'available',cadence:'monthly'}],
  sizes:[{id:id(7),item:'Shirt',brand:'Synthetic Brand',size:'M'}]};
const titles=query=>findRecords(searchRecords(data),query).map(row=>row.title);
test('a number is found by what it is called out loud, asked any way',()=>{
  assert.equal(titles('what is my united number')[0],'United MileagePlus');
  for(const query of ['known traveler','ktn','tsa precheck','global entry'])assert.equal(titles(query)[0],'Global Entry',query);
  for(const query of ['social security','ssn'])assert.equal(titles(query)[0],'SSN',query);
  assert.equal(titles('platinum')[0],'Synthetic Platinum');
  assert.equal(titles('dunkin')[0],'You get $7 a month at Dunkin');
  assert.equal(titles('shirt')[0],'Shirt');assert.equal(titles('net worth')[0],'Net worth');
  assert.deepEqual(titles('nothing like it'),[]);assert.deepEqual(titles('  '),[]);
});
test('a value itself is never searchable text, and the best kind leads',()=>{
  assert.deepEqual(titles('SYN-441'),[]);assert.deepEqual(titles('sealed'),[]);
  const rows=searchRecords(data);
  assert.doesNotMatch(rows.map(row=>[row.title,row.detail,row.words].join()).join(),/SYN-441|sealed/);
  assert.equal(searchGroups(findRecords(rows,'synthetic platinum'))[0].key,'cards');
});
function harness({open=true}={}){
  const {document,window}=parseHTML('<html><body><main></main><div id="screen"></div></body></html>');
  globalThis.document=document;globalThis.window=window;
  let unlocked=open;const copied=[],opened=[];
  const vault={unlocked:()=>unlocked,key:async()=>{unlocked=true;},open:async(record,secret)=>secret==='sealed-card'?{number:'4111111111111111'}:{value:'SYNTHETIC-SSN'}};
  const stores=Object.fromEntries(SEARCH_SOURCES.map(name=>[name,{saved:async()=>data[name]||[],
    request:async(token,path)=>{if(path===`/v1/travel/${id(2)}`)return {record:{number:'SYN-KTN'}};throw Error('offline');}}]));
  const screen=document.querySelector('#screen');
  const tool=mountSearch(document.querySelector('main'),{credentials:{get:async()=>'synthetic'},stores,content:screen,vault,
    onOpen:row=>opened.push(row),clipboard:{writeText:async text=>copied.push(text)}});
  const type=async value=>{const field=document.querySelector('#search-all');field.value=value;field.dispatchEvent(new window.Event('input'));await new Promise(r=>setTimeout(r,10));};
  return {document,screen,tool,type,copied,opened,results:()=>document.querySelector('#search-results')};
}
test('typing covers the screen with what matches, offline, and clearing brings it back',async()=>{
  const h=harness();await h.type('united');
  assert.equal(h.screen.classList.contains('search-covered'),true);
  assert.equal(h.results().querySelector('.saved-value').textContent,'SYN-441');
  h.results().querySelector('.saved-value-line button').click();await new Promise(r=>setTimeout(r,5));assert.deepEqual(h.copied,['SYN-441']);
  await h.type('');assert.equal(h.screen.classList.contains('search-covered'),false);assert.equal(h.results().hidden,true);
  await h.type('shirt');h.results().querySelector('[aria-label="Open Shirt"]').click();
  assert.equal(h.opened[0].tool,'sizes');assert.equal(h.screen.classList.contains('search-covered'),false,'opening a result clears the search');
});
test('a number the device does not hold, and a sealed one, are shown on a press and gone with the search',async()=>{
  const h=harness();await h.type('known traveler');
  assert.doesNotMatch(h.results().textContent,/SYN-KTN/);
  h.results().querySelector('[aria-label="Show the number for Global Entry"]').click();await new Promise(r=>setTimeout(r,10));
  assert.match(h.results().textContent,/SYN-KTN/);
  await h.type('synthetic platinum');h.results().querySelector('[aria-label="Show the number for Synthetic Platinum"]').click();await new Promise(r=>setTimeout(r,10));
  assert.match(h.results().textContent,/4111 1111 1111 1111/);
  h.tool.clear();await h.type('synthetic platinum');assert.doesNotMatch(h.results().textContent,/4111/);
});
test('what the passkey protects stays out of the list until it is unlocked',async()=>{
  assert.ok(LOCKED_SOURCES.includes('personal'));
  const h=harness({open:false});await h.type('ssn');
  assert.doesNotMatch(h.results().textContent,/SSN|1234/);
  [...h.results().querySelectorAll('button')].find(node=>node.textContent==='Unlock').click();await new Promise(r=>setTimeout(r,10));
  assert.match(h.results().textContent,/SSN/);
});
