import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {readIssuerActivity} from '../src/card-activity.js';
import {ISSUERS} from '../src/card-update.js';

const issuer = id => ISSUERS.find(item => item.id === id), TODAY = '2026-12-15';
// A synthetic issuer that answers presses the way the real ones do; the names,
// digits and charges are made up. Lists are paged two rows at a time.
function site(kind, cards, {signedOutAt = '', helpAfter = 0} = {}) {
  const state = {url: '', card: 0, open: false, menu: false, range: 'Last 30 Days', page: 1, all: false, help: false, loads: 0, opened: [], closed: false};
  const html = () => {
    const card = cards[state.card];
    if (kind === 'amex') {
      const named = item => `${item.name} ending in ${item.digits}.${item.cancelled ? ' This account is Canceled.' : ''}`;
      const list = card.rows[state.range] || [], shown = list.slice((state.page - 1) * 2, state.page * 2);
      return ['Activity', `<div role="combobox" data-do="chooser">${named(card)}</div>${state.open ? cards.map((item, at) => `<div role="option" data-do="card:${at}">${named(item)}</div>`).join('') : ''}
        <main><button data-do="menu">${state.range}</button>${state.menu ? ['Last 30 Days', '2026 Year To Date', '2025'].map(name => `<button data-do="range:${name}">${name}</button>`).join('') : ''}
        ${shown.map(text => `<input type="checkbox" aria-label="Select ${text} USD">`).join('')}<button data-do="next" ${state.page * 2 >= list.length ? 'disabled' : ''}>Next</button></main>`];
    }
    if (!/summary/.test(state.url)) return ['Accounts', `<table><tr><th>Account</th><th>Payment due date</th></tr>${cards.map((item, at) => `<tr><th><a data-do="card:${at}">${item.name} (...${item.digits})${item.cancelled ? ' Closed' : ''}</a></th></tr>`).join('')}</table>
      <table><tr><th><a data-do="bank">Everyday Checking (...9999)</a></th></tr></table>`];
    const list = state.all ? card.rows.slice(0, state.page * 2) : card.rows.slice(0, 1);
    return [`${card.name} (...${card.digits})`, `<mds-select-option data-testid="ACTIVITY-header-all transactions" data-do="all">All</mds-select-option>
      <table id="PENDING-1"><tr><th>12/14/2026</th><td>PENDING SHOP</td><td></td><td>$1.00</td></tr></table>
      <table id="ACTIVITY-1">${list.map(cells => `<tr><th>${cells[0]}</th><td><span>${cells[1]}</span><span>${cells[1]}</span></td><td>${cells[2]}</td><td>${cells[3]}</td></tr>`).join('')}</table>
      ${state.help ? '<button data-do="help">No, continue</button>' : ''}${state.all && state.page * 2 < card.rows.length ? '<button id="see-more-button_id" data-do="more">See more</button>' : ''}`];
  };
  const act = what => {
    const [verb, value] = what.split(':');
    if (verb === 'chooser') state.open = true;
    if (verb === 'card') {state.card = Number(value); state.open = false; state.page = 1; state.all = false; state.opened.push(cards[state.card].digits); if (kind === 'chase') state.url = 'https://secure.chase.com/web/auth/dashboard#/dashboard/summary/5/CARD/BAC';}
    if (verb === 'menu') state.menu = !state.menu;
    if (verb === 'range') {state.range = value; state.menu = false; state.page = 1;}
    if (verb === 'next') state.page++;
    if (verb === 'all') state.all = true;
    if (verb === 'more') {state.loads++; if (helpAfter && state.loads === helpAfter) state.help = true; else state.page++;}
    if (verb === 'help') {state.help = false; state.page++;}
    if (signedOutAt === verb) state.url = 'https://privatebank.jpmorgan.com/logout';
  };
  const api = {tabs: {
    async create({url}) {state.url = url; return {id: 3};}, async get() {return {id: 3, url: state.url, status: 'complete'};},
    async update(id, {url}) {state.url = url; state.range = 'Last 30 Days'; state.card = 0;}, async remove() {state.closed = true;}
  }, scripting: {async executeScript({func, args}) {
    const [title, body] = html(), {document, window} = parseHTML(`<html><head><title>${title}</title></head><body>${body}</body></html>`);
    const keep = ['document', 'window', 'location'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]), pressed = [];
    window.MouseEvent = window.Event;
    for (const [key, value] of Object.entries({document, window, location: new URL(state.url)})) Object.defineProperty(globalThis, key, {value, configurable: true, writable: true});
    document.addEventListener('click', event => pressed.push(event.target));
    try {const result = structuredClone(func(...args)); pressed.forEach(node => {const to = node.closest('[data-do]')?.getAttribute('data-do'); if (to) act(to);}); return [{result}];}
    finally {for (const [key, was] of keep) if (was) Object.defineProperty(globalThis, key, was); else delete globalThis[key];}
  }}};
  return {state, api};
}
const read = (id, made, options = {}) => readIssuerActivity(issuer(id), {api: made.api, today: TODAY, sleep: async () => {}, ...options});

test('American Express is read a year at a time, page by page, and a canceled card is never opened', async () => {
  const made = site('amex', [{name: 'Old Gold', digits: '99001', cancelled: true, rows: {'2026 Year To Date': ['SECRET, Dec 1, 1.00']}},
    {name: 'Example Platinum', digits: '99007', rows: {'Last 30 Days': ['STALE, Dec 1, 9.00'], '2026 Year To Date': ['A, Dec 3, 1.00', 'B, Nov 3, 2.00', 'Example Credit, Nov 3, -2.00'], 2025: ['C, Dec 20, 3.00', 'D, Feb 3, 4.00']}}]);
  const result = await read('amex', made);
  assert.deepEqual([result.status, result.message, result.cards], ['done', '', ['Example Platinum']]);
  assert.deepEqual(made.state.opened, ['99007']);
  assert.deepEqual(result.charges.map(charge => [charge.on, charge.description, charge.amount, charge.digits]), [
    ['2026-12-03', 'A', 1, '9007'], ['2026-11-03', 'B', 2, '9007'], ['2026-11-03', 'Example Credit', -2, '9007'], ['2025-12-20', 'C', 3, '9007'], ['2025-02-03', 'D', 4, '9007']]);
  assert.equal(made.state.closed, true);
});

const charges = [['12/03/2026', 'Shop A', 'Shopping', '$1.00'], ['Nov 3, 2026', 'Shop B', 'Shopping', '−$2.00'], ['10/03/2026', 'Shop C', '', '$3.00'], ['09/03/2026', 'Shop D', '', '$4.00'], ['01/03/2024', 'Too old', '', '$5.00'], ['01/02/2024', 'Older', '', '$6.00'], ['01/01/2024', 'Oldest', '', '$7.00']];
test('Chase loads until two years are on the page, says no to its offer of help, and leaves accounts and closed cards alone', async () => {
  const made = site('chase', [{name: 'Example Reserve', digits: '2222', rows: charges}, {name: 'Example Shut', digits: '3333', cancelled: true, rows: charges}], {helpAfter: 2});
  const result = await read('chase', made);
  assert.deepEqual([result.status, result.message, result.cards], ['done', '', ['Example Reserve']]);
  assert.deepEqual(result.charges.map(charge => [charge.on, charge.description, charge.amount]), [['2026-12-03', 'Shop A', 1], ['2026-11-03', 'Shop B', -2], ['2026-10-03', 'Shop C', 3], ['2026-09-03', 'Shop D', 4]]);
  assert.deepEqual(made.state.opened, ['2222']);
  assert.equal(made.state.loads, 2, 'it stops loading once the charges are old enough');
});

test('a card the wallet calls canceled is skipped even where the issuer still lists it', async () => {
  const made = site('chase', [{name: 'Example Reserve', digits: '2222', rows: charges}]);
  const result = await read('chase', made, {entries: [{id: 'c', kind: 'card', name: 'Example Reserve', source: 'Chase', state: 'cancelled', secretHint: '2222'}]});
  assert.deepEqual([result.status, result.charges.length, made.state.opened.length], ['trouble', 0, 0]);
});

test('signed out part way, it asks for the sign-in, keeps nothing half read and leaves the tab open', async () => {
  const made = site('chase', [{name: 'Example Reserve', digits: '2222', rows: charges}], {signedOutAt: 'more'});
  const result = await read('chase', made);
  assert.deepEqual([result.status, result.message, result.charges.length, made.state.closed], ['signin', 'Sign in to Chase, then press Read cards again.', 0, false]);
});

test('Stop ends it', async () => {
  const control = new AbortController(), made = site('chase', [{name: 'Example Reserve', digits: '2222', rows: charges}]);
  const result = await read('chase', made, {signal: control.signal, onProgress: () => control.abort()});
  assert.equal(result.status, 'stopped');
});
