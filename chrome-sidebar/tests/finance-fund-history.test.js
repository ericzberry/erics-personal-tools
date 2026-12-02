import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {positionsOn,fundHistory,holdingRef,capitalRef} from '../src/finance-data.js';
import {FundHistory} from '../src/components/finance-overview.js';

// One fund held twice: the estate files its own statements, and a trust files
// its own under the same fund name with different punctuation. Synthetic
// names and figures only.
const holding=(number,portfolio,name,extra={})=>({id:holdingRef(number),row:'holding',revision:'r1',number,portfolio,name,vehicle:1,class:4,stated:1,...extra});
const capital=(holding,asOf,value,contributed=0,distributed=0)=>({row:'capital',id:capitalRef({holding,asOf}),revision:String(value),
  holding,asOf,value,contributed,distributed,commitment:500000,unfunded:null});
const names={1:'Estate',2:'Family Trust'};
const portfolioName=number=>names[number];
const RECORDS=[
  holding(1,1,'Acme Ventures IV, L.P.'),holding(2,2,'Acme Ventures IV LP'),holding(3,1,'Other Fund I'),
  capital(1,'2025-12-31',100000,90000),capital(1,'2026-03-31',110000,95000),capital(1,'2026-06-30',125000,100000),
  // The trust's Q1 statement never arrived.
  capital(2,'2025-12-31',50000),capital(2,'2026-06-30',60000),
  capital(3,'2026-06-30',10000)
];

test('a fund held by two entities is one history, one column per entity, quarter by quarter', ()=>{
  const [acme,other]=fundHistory(positionsOn(RECORDS),{portfolioName});
  assert.match(acme.name,/^Acme Ventures IV/);
  assert.deepEqual(acme.holders.map(holder=>holder.name),['Estate','Family Trust']);
  assert.deepEqual(acme.quarters.map(quarter=>quarter.label),['2025 Q4','2026 Q1','2026 Q2']);
  assert.deepEqual(acme.quarters.map(quarter=>quarter.total),[150000,160000,185000]);
  assert.equal(acme.value,185000);
  assert.equal(other.quarters.length,1);
});

test('a quarter with no statement for an entity carries its last one, and says so', ()=>{
  const [acme]=fundHistory(positionsOn(RECORDS),{portfolioName});
  const q1=acme.quarters[1];
  assert.equal(q1.cells[0].carried,false);
  assert.equal(q1.cells[1].carried,true);
  assert.equal(q1.cells[1].asOf,'2025-12-31');
  assert.equal(q1.carried,true);
  assert.equal(acme.quarters[2].carried,false);
});

test('a quarter nobody filed is still a row, and the last statement in a quarter is the one shown', ()=>{
  const records=[holding(1,1,'Acme Ventures IV'),capital(1,'2025-06-30',100),capital(1,'2025-12-15',180),capital(1,'2025-12-31',200)];
  const [acme]=fundHistory(positionsOn(records),{portfolioName});
  assert.deepEqual(acme.quarters.map(quarter=>[quarter.label,quarter.total,quarter.read]),
    [['2025 Q2',100,true],['2025 Q3',100,false],['2025 Q4',200,true]]);
});

test('a position following another statement is scaled to its own share', ()=>{
  const records=[holding(1,1,'Acme GP'),holding(2,2,'Acme GP',{share:2500,follows:1}),
    capital(1,'2026-03-31',100000),capital(1,'2026-06-30',200000)];
  const [gp]=fundHistory(positionsOn(records),{portfolioName});
  assert.deepEqual(gp.quarters.map(quarter=>quarter.cells.map(cell=>cell.value)),[[100000,25000],[200000,50000]]);
});

test('the card shows each entity as a column, a total, and grey for a carried figure', ()=>{
  const {document}=parseHTML('<html><body></body></html>');
  globalThis.document=document;
  const node=FundHistory({funds:fundHistory(positionsOn(RECORDS),{portfolioName})});
  const card=node.querySelector('.fund-card');
  const head=card.querySelector('.fund-quarter--head').textContent;
  assert.match(head,/Estate.*Family Trust.*Total/);
  const rows=[...card.querySelectorAll('.fund-quarter:not(.fund-quarter--head)')];
  assert.match(rows[0].getAttribute('aria-label'),/^2026 Q2/);
  assert.equal(rows[1].querySelectorAll('.fund-cell--carried').length,2);
  assert.ok(card.querySelector('.line-chart'));
  assert.match(rows[1].getAttribute('aria-label'),/carried from 2025-12-31/);
});
