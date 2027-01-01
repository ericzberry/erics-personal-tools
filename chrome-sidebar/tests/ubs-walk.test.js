import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseHTML} from 'linkedom';
import {ubsPage} from '../src/ubs-page.js';
import {readUbs, allowed} from '../src/ubs-walk.js';
import {foldUbs, fundLine, fundCore} from '../src/ubs-funds.js';

const TODAY = '2027-01-01';
const dollars = value => `$${value.toLocaleString('en-US', {minimumFractionDigits: 2})}`;
// Pages drawn the way UBS draws them. Every name and amount is made up.
const balances = (trusts, total = trusts.reduce((sum, trust) => sum + trust.total, 0)) => `<div class="datagrid-row level-1"><div><a href="/wma/holdings/all">Investment Accounts</a></div><div>${dollars(total)}</div></div>`
  + trusts.map(trust => `<div class="datagrid-row depth-1 level-2"><div><a href="${trust.href}">${trust.name} </a></div><div>${dollars(trust.total)}</div></div>
    <div class="datagrid-row level-3"><div><a href="/wma/holdings/investment/1000000001">(Y1 10001) Brokerage</a></div><div>${dollars(trust.total)}</div></div>`).join('');
const row = (at, level, name, value, price = '') => `<div class="ag-row ag-row-level-${level}" row-index="${at}"><div col-id="description"><span title="${level === 2 ? name : ''}">${level === 2 ? `${name.slice(0, 20)}...` : name}</span></div><div col-id="price">${price}</div><div col-id="marketValue">${value}</div></div>`;
const holdings = (trust, {total = trust.total} = {}) => `<div class="account-selector"><label class="placeholder__label">${trust.name}</label></div>
  <div class="investment-value-number"><div class="primary-number">${dollars(total)}</div></div>
  ${trust.grids.map(grid => `<div class="ag-pinned-left-cols-container"><div class="ag-row ag-row-level-0" row-index="0"></div></div><div class="ag-body-container">${grid}</div>`).join('')}
  <button id="transfer">Transfer</button><a href="/wma/funds-transfer">Transfer Funds</a>`;
const TRUSTS = [
  {name: 'Descendants Tst', href: '/wma/holdings/group/3', total: 1500, grids: [
    row(0, 0, 'Cash', '$100.00') + row(1, 2, 'SWEEP', '$100.00'), row(0, 0, 'Equity', '$400.00'),
    // Drawn out of order, as the grid does.
    row(3, 2, 'ACME NORTH AMERICA FUND XIII PRIVATE INVESTORS (ONSHORE A) L.P. CMT AMT', '$0', '$0.00012/31')
      + row(0, 0, 'Non-Traditional', '$1,000.00') + row(1, 1, 'Private Investments', '$1,000.00')
      + row(2, 2, 'ACME NORTH AMER FD XIII PVT INVSTS (ONSHORE A) L.P. FUNDS A/O 09/30/26', '$1,000.00', '$1.00012/31')]},
  {name: 'JT Liquidity', href: '/wma/holdings/group/7', total: 0, grids: []}
];
function ubs(trusts = TRUSTS, {signedOut = false, page = null} = {}) {
  const state = {visited: [], clicks: 0, closed: false, url: ''};
  const draw = path => signedOut ? '<input type="password">' : page?.(path) || (path === '/wma/account-balances' ? balances(trusts) : holdings(trusts.find(trust => trust.href === path)));
  return {state, api: {
    tabs: {
      create: async ({url}) => {state.visited.push(url); state.url = url; return {id: 9};},
      get: async () => state.closed ? null : {id: 9, url: state.url, status: 'complete'},
      update: async (id, {url}) => {state.visited.push(url); state.url = url;},
      remove: async () => {state.closed = true;}
    },
    scripting: {executeScript: async ({func, args}) => {
      assert.equal(func, ubsPage); assert.equal(args, undefined, 'the page is told nothing');
      const url = new URL(state.url), {document} = parseHTML(`<html><body>${draw(url.pathname)}</body></html>`);
      document.addEventListener('click', () => {state.clicks++;});
      const before = document.body.innerHTML, saved = [globalThis.document, globalThis.location];
      globalThis.document = document; globalThis.location = url;
      try {
        const result = func();
        assert.equal(document.body.innerHTML, before, 'the page is left exactly as it was');
        return [{result}];
      } finally {[globalThis.document, globalThis.location] = saved;}
    }}
  }};
}
const walk = (site, extra = {}) => readUbs({api: site.api, sleep: async () => {}, patience: 2, ...extra});

test('the walk reads each trust’s funds by name and everything else as one figure', async () => {
  const site = ubs(), said = [];
  const read = await walk(site, {onProgress: text => said.push(text)});
  assert.deepEqual(read, [
    {name: 'Descendants Tst', securities: 500, funds: [
      {name: 'ACME NORTH AMER FD XIII PVT INVSTS (ONSHORE A) L.P. FUNDS A/O 09/30/26', price: '$1.00012/31', value: 1000},
      {name: 'ACME NORTH AMERICA FUND XIII PRIVATE INVESTORS (ONSHORE A) L.P. CMT AMT', price: '$0.00012/31', value: 0}]},
    {name: 'JT Liquidity', securities: 0, funds: []}]);
  assert.deepEqual(site.state.visited, ['https://onlineservices.ubs.com/wma/account-balances', 'https://onlineservices.ubs.com/wma/holdings/group/3']);
  assert.equal(site.state.clicks, 0);
  assert.equal(site.state.closed, true);
  assert.deepEqual(said, ['Opening UBS…', 'Reading Descendants Tst…']);
});

test('nothing in the walk can reach past the balances and a trust’s holdings', async () => {
  for (const path of ['/wma/account-balances', '/wma/holdings/group/2']) assert.equal(allowed(path), true);
  for (const path of ['/wma/funds-transfer', '/wma/payments', '/wma/mailbox', '/wma/at-a-glance?savings=true', '/wma/service-message', '/wma/holdings/group/2/../../funds-transfer',
    '/wma/holdings/group/2?next=/wma/payments', '//evil.example/wma/holdings/group/2', 'https://evil.example', '/wma/holdings/all', '/wma/profile-settings', '']) assert.equal(allowed(path), false, path);
  const site = ubs([{...TRUSTS[0], href: '/wma/funds-transfer'}]);
  await assert.rejects(walk(site), /somewhere this does not go/);
  assert.deepEqual(site.state.visited, ['https://onlineservices.ubs.com/wma/account-balances'], 'a link leading elsewhere is never opened');
  // The page function and its runner hold no verb that acts on a page.
  for (const file of ['ubs-page.js', 'ubs-walk.js']) {
    const source = (await readFile(new URL(`../src/${file}`, import.meta.url), 'utf8')).replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(source, /\.click\(|dispatchEvent|\.submit|requestSubmit|\.focus\(|\bfetch\(|XMLHttpRequest|sendBeacon|KeyboardEvent|MouseEvent|\.value\s*=[^=]|innerHTML|chrome\.debugger|sendMessage/, file);
  }
  assert.equal(ubsPage.length, 0, 'it takes no instructions');
});

test('a page that does not add up is not read, and a signed-out one says so', async () => {
  const cases = [
    [ubs(TRUSTS, {signedOut: true}), /Sign in to UBS/],
    [ubs(TRUSTS, {page: path => path === '/wma/account-balances' && balances(TRUSTS, 9000)}), /balances did not add up/],
    [ubs(TRUSTS, {page: path => path !== '/wma/account-balances' && holdings(TRUSTS[0], {total: 9000})}), /Descendants Tst did not add up/],
    [ubs(TRUSTS, {page: path => path !== '/wma/account-balances' && holdings({...TRUSTS[0], name: 'Irrevocable Tst'})}), /Descendants Tst did not add up/],
    // A fund the grid has not drawn is a page half read.
    [ubs(TRUSTS, {page: path => path !== '/wma/account-balances' && holdings({...TRUSTS[0], grids: [row(0, 0, 'Cash', '$500.00'), row(0, 0, 'Non-Traditional', '$1,000.00')]})}), /did not add up/],
    [ubs(TRUSTS, {page: path => path !== '/wma/account-balances' && holdings({...TRUSTS[0], grids: [row(0, 0, 'Cash', '$500.00'), row(0, 0, 'Energy', '$1,000.00')]})}), /“Energy”.*Group Holdings by to Product/]
  ];
  for (const [site, message] of cases) {
    await assert.rejects(walk(site), message);
    assert.equal(site.state.closed, false, 'the tab stays where it stopped');
  }
});

test('a fund’s line gives its name, its own date, and never a commitment', () => {
  const line = (name, value = 10, price = '$1.00012/31') => fundLine({name, value, price}, TODAY);
  assert.deepEqual(line('ACME NORTH AMER FD XIII PVT INVSTS (ONSHORE A) L.P. FUNDS A/O 09/30/26'),
    {name: 'Acme North America Fund XIII Private Investors (Onshore A) L.P.', asOf: '2026-09-30', value: 10});
  assert.deepEqual(line('STRAT WIDGETS IX (ICAP) NAV A/O 06/30/2026 ADJ RECENT CALLS/DISTS'), {name: 'Strategic Widgets IX (iCapital)', asOf: '2026-06-30', value: 10});
  assert.deepEqual(line('ACME VALUE AND OPPORTUNITY FUND L.P. PROMNOTE'), {name: 'Acme Value and Opportunity Fund L.P. Promissory Note', asOf: '2026-12-31', value: 10});
  assert.equal(line('ACME XV (ICAPITAL), L.P. COMMITMENT AMT', 0), null);
  assert.equal(line('ACME IX (ICAP) COMMITMENT', 0), null);
  assert.equal(fundCore('iCapital-Acme Bravo Fund XV Access Fund, L.P.'), fundCore('Acme Bravo XV (iCapital) L.P.'));
  assert.notEqual(fundCore('Acme Fund II'), fundCore('Acme Fund III'));
  assert.equal(fundCore('Acme Private Credit Fund Class S'), '', 'an unnumbered fund is matched by its whole name or not at all');
});

const trust = {id: 'p2', row: 'portfolio', number: 2, name: 'Berry 2020 Descendants’ Irrevocable Trust', kind: 5, currency: 'USD'};
const mark = (cls, amount, asOf = '2026-09-21', firm = 5) => ({id: `2-${cls}-${asOf}-${firm}`, row: 'mark', portfolio: 2, class: cls, firm, asOf, amount});
const read = [{name: 'Descendants Tst', securities: 500, funds: TRUSTS[0].grids.length ? [
  {name: 'ACME NORTH AMER FD XIII PVT INVSTS (ONSHORE A) L.P. FUNDS A/O 09/30/26', price: '', value: 1000},
  {name: 'ACME NORTH AMERICA FUND XIII PRIVATE INVESTORS (ONSHORE A) L.P. CMT AMT', price: '', value: 0}] : []}];

test('a named fund takes over from the lump it was counted in', () => {
  const folded = foldUbs(read, [trust, mark(4, 965), mark(10, 400), mark(4, 77, '2026-09-21', 2)], {today: TODAY});
  assert.deepEqual(folded.marks.map(({portfolio, class: cls, firm, amount, asOf}) => [portfolio, cls, firm, amount, asOf]).sort((a, b) => a[1] - b[1]),
    [[2, 4, 5, 0, TODAY], [2, 10, 5, 500, TODAY]], 'the old lump at UBS comes to nothing; another firm’s is left alone');
  assert.deepEqual(folded.capital.rows.map(row => [row.name, row.portfolio, row.value, row.asOf, row.isNew, row.commitment]),
    [['Acme North America Fund XIII Private Investors (Onshore A) L.P.', 2, 1000, '2026-09-30', true, 0]]);
  assert.deepEqual(folded.notes, []);
});

test('a fund the ledger already holds gets UBS’s newer figure, and keeps its own statement where that is as new', () => {
  const held = {id: 'h7', row: 'holding', number: 7, portfolio: 2, name: 'iCapital-Acme North America Fund XIII Access Fund, L.P.', vehicle: 1, class: 4, stated: 1, share: 10000, follows: 0};
  const stated = asOf => ({id: `h7-${asOf}`, row: 'capital', holding: 7, asOf, value: 900, contributed: 700, distributed: 50, commitment: 750, unfunded: 50});
  const older = foldUbs(read, [trust, held, stated('2026-06-30')], {today: TODAY}).capital.rows;
  assert.deepEqual(older.map(row => [row.holding, row.isNew, row.value, row.contributed, row.commitment]), [[7, false, 1000, 700, 750]]);
  assert.deepEqual(foldUbs(read, [trust, held, stated('2026-09-30')], {today: TODAY}).capital.rows, []);
});

test('a heading nobody has placed is reported and not saved', () => {
  const folded = foldUbs([{name: 'New Group', securities: 5, funds: []}], [trust], {today: TODAY});
  assert.deepEqual(folded.marks, []);
  assert.match(folded.notes.join(' '), /New Group/);
});
