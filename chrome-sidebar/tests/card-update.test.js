import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {updateIssuer, updateCards, openSetup, addOrder, issuersFor, ISSUERS, AMEX_ADD_LIMIT} from '../src/card-update.js';
import {issuerPage} from '../src/issuer-page.js';
import {validateProgramCatalog, mergeCatalog} from '../src/program-data.js';

const amex = ISSUERS.find(issuer => issuer.id === 'amex'), chase = ISSUERS.find(issuer => issuer.id === 'chase');
const card = (name, source, extra = {}) => ({id: name, kind: 'card', name, source, state: 'available', ...extra});

// A synthetic issuer that answers clicks the way the real ones do. Nothing in
// it is the owner's: the names and digits are made up.
function site(kind, {offers = {}, cards, trouble = null, signedOut = false, neverSaves = [], stall = Infinity, benefits = [], out = false} = {}) {
  const state = {url: '', card: cards[0].digits, open: false, added: {}, ticked: {}, clicks: [], read: [], chosen: [], closed: false, created: 0, history: [], opened: '', enrolled: 0, asked: 0, home: false, out};
  for (const {digits} of cards) {state.added[digits] = new Set(); state.ticked[digits] = new Set();}
  const now = () => cards.find(item => item.digits === state.card);
  const path = () => {const url = new URL(state.url); return `${url.pathname}${url.hash}`;};
  const list = () => (offers[state.card] || []);
  const html = () => {
    if (signedOut) return ['Log In', '<main><input type="password"></main>'];
    if (state.out) {if (++state.asked > 3) state.out = false; return ['Log In', '<main><input type="password"></main>'];}
    if (trouble?.(state)) return ['Error', '<main><h2>We’re unable to load your experience at this time.</h2><p>Please try again later.</p></main>'];
    const label = item => kind === 'amex' ? `${item.name} ending in ${item.digits}.${item.cancelled ? ' This account is Canceled.' : ''}` : `${item.name} (...${item.digits})`;
    const picker = `<${kind === 'amex' ? 'div role="combobox"' : 'button'} id="chooser"${kind === 'amex' ? ' aria-label="Open to manage your other accounts"' : ''}>${kind === 'amex' ? state.home ? '<span>Overview</span>' : `<span>${now().name}</span><span>•••</span><span>•</span><span>${now().digits}</span>${now().cancelled ? '<span>Canceled</span>' : ''}` : `${now().name} ...${now().digits}`}</${kind === 'amex' ? 'div' : 'button'}>` +
      (state.open ? `<ul role="listbox">${cards.map(item => `<li role="option" data-card="${item.digits}">${label(item)}</li>`).join('')}</ul>` : '');
    const link = (text, to) => `<a data-to="${to}">${text}</a>`;
    if (kind === 'amex') {
      const nav = picker + link('Rewards &amp; Benefits', '/rewards');
      if (path() === '/dashboard') return ['Dashboard', nav + (state.home ? '' : `<a href="/rewards?account_key=KEY${state.card}">Explore Rewards</a>`)];
      if (path() === '/rewards') return ['Rewards', nav + link('View Offers', '/offers/eligible')];
      if (path() === '/card-benefits/view-all') return ['Benefits', now().cancelled ? `${nav}<main><h2>We’re Sorry</h2>We’re unable to load this page at this time. Please try again later.</main>`
        : nav + link('View Benefits Activity', '/card-benefits/activity') + benefits.map(([title, text = '']) => `<div><div><p>${text}</p><h3>${title}</h3></div><div><button aria-label="Learn More about ${title}" data-benefit="${title}">Learn More</button></div></div>`).join('')
          + (state.opened ? `<div role="dialog"><h2>${state.opened}</h2><button data-enroll="1">Enroll Now</button></div>` : '')];
      if (path() === '/card-benefits/activity') return ['Benefits', `${nav}<main>Trackers for ${state.card}</main>`];
      return ['Offers', `${nav}<main><h2>Added to Card (${state.added[state.card].size})</h2>${list().filter(offer => !state.added[state.card].has(offer[0])).map(offer =>
        `<div><div><h3>${offer[0]}</h3><p>${offer[1]}</p><span>${offer[2] || ''}</span><span>Terms apply</span></div><a>View Details</a><button data-testid="merchantOfferListAddButton" data-add="${offer[0]}"></button></div>`).join('')}</main>`];
    }
    const nav = `<button data-to="menu">Benefits &amp; travel</button>${link('Chase Offers', '/web/auth/dashboard#/dashboard/merchantOffers/offer-hub')}`;
    if (/offer-activated/.test(path())) return ['Details', nav + picker];
    if (/benefits\/hub/.test(path())) return ['Benefits', `${nav}${picker}<main>Usage for ${state.card}</main>`];
    if (!/offer-hub/.test(path())) return ['Chase', nav];
    const total = list().length;
    return ['Offers', `${nav}${picker}<main>${list().map((offer, at) => {
      const on = state.added[state.card].has(offer[0]) || state.ticked[state.card].has(offer[0]);
      return `<a data-testid="commerce-tile" aria-label="${at + 1} of ${total} New ${offer[0]} ${offer[1]} ${offer[2] || ''} ${on ? 'Success Added' : 'Add offer'}"><span data-testid="tile-banner">New</span>${on ? '' : `<svg data-testid="commerce-tile-button" data-add="${offer[0]}"></svg>`}</a>`;
    }).join('')}</main>`];
  };
  const load = url => {
    const same = state.url && new URL(url).pathname === new URL(state.url).pathname && kind === 'chase';
    state.url = url; state.open = false;
    if (!same) reload();
    // Amex's front page has no card chosen; its own addresses name one by key.
    state.home = /\/dashboard$/.test(url) && kind === 'amex';
    const keyed = /account_key=KEY(\d+)/.exec(url)?.[1]; if (keyed) state.card = keyed;
  };
  // A page loaded afresh is back on the first card, and forgets false ticks.
  const reload = () => {state.open = false; state.card = cards[0].digits; for (const ticks of Object.values(state.ticked)) ticks.clear();};
  const click = node => {
    const to = node.closest('[data-to]')?.getAttribute('data-to'), pick = node.closest('[data-card]')?.getAttribute('data-card'), add = node.closest('[data-add]')?.getAttribute('data-add');
    if (node.closest('[data-benefit]')) state.opened = node.closest('[data-benefit]').getAttribute('data-benefit');
    else if (node.closest('[data-enroll]')) state.enrolled++;
    else if (node.closest('#chooser')) state.open = true;
    else if (pick) {state.card = pick; state.home = false; state.open = false; state.chosen.push(pick);}
    else if (add) {
      state.clicks.push([state.card, add]); state.ticked[state.card].add(add);
      if (!neverSaves.includes(add) && state.clicks.length <= stall) state.added[state.card].add(add);
      if (kind === 'chase') {state.history.push(state.url); state.url = 'https://secure.chase.com/web/auth/dashboard#/dashboard/merchantOffers/offer-activated/X';}
    } else if (to && to !== 'menu') state.url = new URL(to, state.url).href;
  };
  const api = {
    tabs: {
      async create({url, active}) {state.created++; state.active = active; load(url); return {id: 7};},
      async get() {if (state.closed) throw Error('gone'); return {id: 7, url: state.url, status: 'complete'};},
      async update(id, {url}) {load(url);}, async reload() {reload();},
      async goBack() {state.url = state.history.pop() || state.url;}, async remove() {state.closed = true;}
    },
    scripting: {async executeScript({func, args}) {
      const [title, body] = html(), {document, window} = parseHTML(`<html><head><title>${title}</title></head><body>${body}</body></html>`);
      const url = new URL(state.url), keep = {document: globalThis.document, window: globalThis.window, location: globalThis.location};
      const pressed = [];
      window.MouseEvent = window.Event;
      Object.assign(globalThis, {document, window}); Object.defineProperty(globalThis, 'location', {value: url, configurable: true, writable: true});
      document.addEventListener('click', event => pressed.push(event.target));
      try {
        const result = structuredClone(func(...args));
        if (['offers', 'text', 'add'].includes(args[0].op) && !result.wrongCard) state.read.push(state.card);
        pressed.forEach(click);
        return [{result}];
      } finally {Object.assign(globalThis, keep);}
    }}
  };
  return {state, api};
}
const quick = {sleep: async () => {}, patience: 12};
const AMEX_CARDS = [{name: 'Old Platinum Card', digits: '99005', cancelled: true}, {name: 'Synthetic Platinum Card', digits: '99007'}, {name: 'Synthetic Cash Card', digits: '98005'}];
const many = (count, name = 'Store', ends = 'Expires 3/1/27') => Array.from({length: count}, (_, at) => [`${name} ${at}`, `Spend $${100 + at} or more, earn $20 back`, ends]);

test('Amex: a canceled card is never chosen or read, and one limit covers every card', async () => {
  const {state, api} = site('amex', {cards: AMEX_CARDS, offers: {99005: many(3, 'Forbidden'), 99007: many(12), 98005: many(9, 'Shop')}});
  const lists = [], texts = [];
  const result = await updateIssuer(amex, {api, ...quick, entries: [], onOffers: async item => lists.push(item), onText: async item => texts.push(item)});
  assert.equal(result.status, 'done', result.message);
  assert.equal(state.clicks.length, AMEX_ADD_LIMIT);
  assert.equal(result.added, 15); assert.equal(result.left, 6); assert.equal(result.cards, 2);
  assert.ok(!state.read.includes('99005') && !state.chosen.includes('99005'));
  assert.ok(!state.clicks.some(([digits]) => digits === '99005'));
  assert.deepEqual(texts.map(item => [item.card.digits, item.text]), [['99007', 'Trackers for 99007'], ['98005', 'Trackers for 98005']]);
  assert.deepEqual(lists.map(item => [item.card.name, item.offers.length, item.offers.filter(offer => offer.added).length]), [['Synthetic Platinum Card', 12, 12], ['Synthetic Cash Card', 9, 3]]);
  assert.deepEqual(lists[0].offers[0], {name: 'Store 0', summary: 'Spend $100 or more, earn $20 back', dates: 'Expires 3/1/27', added: true, key: 'store 0 spend $100 or more, earn $20 back'});
  assert.equal(state.active, true); assert.equal(state.closed, true, 'its own tab is closed when it is done');
});

test('a card canceled in the wallet is left alone even when the issuer does not say so', async () => {
  const cards = AMEX_CARDS.map(({cancelled, ...item}) => item);
  const {state, api} = site('amex', {cards, offers: {99005: many(2), 99007: many(2), 98005: many(1)}});
  await updateIssuer(amex, {api, ...quick, entries: [card('Old Platinum Card', 'American Express', {state: 'cancelled', secretHint: '9005'})]});
  assert.ok(!state.read.includes('99005') && !state.clicks.some(([digits]) => digits === '99005'));
  assert.equal(state.clicks.length, 3);
});

test('Amex: an offer that does not save ends the run at once and what did save is kept', async () => {
  const {state, api} = site('amex', {cards: AMEX_CARDS, offers: {99007: many(10), 98005: many(5)}, stall: 4});
  const lists = [];
  const result = await updateIssuer(amex, {api, ...quick, onOffers: async item => lists.push(item)});
  assert.equal(result.status, 'trouble'); assert.match(result.message, /stopped saving/);
  assert.equal(state.clicks.length, 5, 'no click after the first that did not save');
  assert.equal(result.added, 4); assert.equal(lists.length, 1); assert.equal(lists[0].offers.filter(offer => offer.added).length, 4);
  assert.equal(state.closed, false, 'the tab stays where it stopped');
});

test('an error page or a sign-in page ends that issuer and nothing is pressed', async () => {
  const error = site('amex', {cards: AMEX_CARDS, offers: {99007: many(3)}, trouble: state => state.url.includes('/offers')});
  const broken = await updateIssuer(amex, {api: error.api, ...quick});
  assert.equal(broken.status, 'trouble'); assert.match(broken.message, /showed an error/); assert.equal(error.state.clicks.length, 0);
  const login = site('chase', {cards: [{name: 'Prime', digits: '8888'}], signedOut: true});
  const out = await updateIssuer(chase, {api: login.api, ...quick});
  assert.equal(out.status, 'signin'); assert.match(out.message, /^Sign in to Chase/); assert.equal(login.state.closed, false);
});

test('Chase: only what a fresh page still shows as added is counted, and bank accounts are left alone', async () => {
  const cards = [{name: 'Joint Checking', digits: '1111'}, {name: 'Synthetic Reserve', digits: '2222'}, {name: 'Synthetic Freedom', digits: '3333'}];
  const {state, api} = site('chase', {cards, neverSaves: ['Skin Shop'], offers: {1111: many(2), 2222: [['New Balance', '5% cash back', 'Expiring soon'], ['Skin Shop', '$20 cash back'], ['Peak', 'Up to 10% cash back', 'Last day']], 3333: [['Gardyn', '10% cash back']]}});
  const lists = [], texts = [];
  const result = await updateIssuer(chase, {api, ...quick, onOffers: async item => lists.push(item), onText: async item => texts.push(item.text)});
  assert.equal(result.status, 'done', result.message);
  assert.equal(result.added, 3); assert.equal(result.left, 1);
  assert.ok(!state.read.includes('1111'));
  assert.deepEqual(lists[0].offers.map(({name, summary, dates, added}) => [name, summary, dates, added]),
    [['New Balance', '5% cash back', 'Expiring soon', true], ['Skin Shop', '$20 cash back', '', false], ['Peak', 'Up to 10% cash back', 'Last day', true]]);
  assert.deepEqual(texts, ['Usage for 2222', 'Usage for 3333']);
});

test('Stop ends the run before another offer is pressed', async () => {
  const {state, api} = site('amex', {cards: AMEX_CARDS, offers: {99007: many(10)}});
  const control = new AbortController();
  const result = await updateIssuer(amex, {api, ...quick, signal: control.signal, sleep: async () => {if (state.clicks.length === 2) control.abort();}});
  assert.equal(result.status, 'stopped'); assert.equal(state.clicks.length, 2);
});

test('reading or adding is refused for any card but the one on screen', async () => {
  const {api} = site('amex', {cards: AMEX_CARDS, offers: {99005: many(1)}});
  await api.tabs.create({url: 'https://global.americanexpress.com/offers/eligible'});
  const ask = async args => (await api.scripting.executeScript({func: issuerPage, args: [{issuer: 'amex', ...args}]}))[0].result;
  for (const digits of ['99005', '99007', '']) for (const op of ['text', 'offers', 'add']) assert.deepEqual(await ask({op, digits, key: 'x'}), {wrongCard: true});
  await ask({op: 'open'});
  assert.deepEqual(await ask({op: 'choose', digits: '99005'}), {ok: false}, 'a canceled card cannot be chosen');
});

test('the limited places go to likely stores first, then to what ends soonest', () => {
  const offer = (name, dates, summary = 'Spend $50, earn $10 back') => ({name, summary, dates, added: false});
  const order = addOrder([offer('Widget Supply', 'Expires 1/2/27'), offer('Hilton Hotels', 'Expires 5/1/27'), offer('Resy Restaurants', 'Expires 2/1/27'),
    {...offer('Starbucks', ''), added: true}, offer('Refer a friend', '', 'Refer a friend and earn points')]);
  assert.deepEqual(order.map(item => item.name), ['Resy Restaurants', 'Hilton Hotels', 'Widget Supply']);
});

test('only issuers with an open card are visited', async () => {
  assert.deepEqual(issuersFor([card('Synthetic Reserve', 'J.P. Morgan')]).map(item => item.id), ['chase']);
  assert.deepEqual(issuersFor([card('Platinum', 'American Express', {state: 'cancelled'})]), []);
  assert.deepEqual(await updateCards({entries: []}), []);
});

test('a card’s whole list retires that card’s offers and leaves every other card’s', () => {
  const offer = (key, digits) => ({key, name: key, summary: '5% back', card: `Card •••• ${digits}`});
  const before = mergeCatalog(null, validateProgramCatalog({programId: 'chase-offers', offers: [offer('old', '2222'), offer('same', '2222'), offer('other', '3333')]}, '2026-01-01T00:00:00.000Z'));
  const after = mergeCatalog(before, validateProgramCatalog({programId: 'chase-offers', cards: ['2222'], offers: [offer('same', '2222'), offer('new', '2222')]}));
  assert.deepEqual(after.offers.map(item => item.key).sort(), ['new', 'other', 'same']);
  assert.equal(after.offers.find(item => item.key === 'same').firstSeenAt, '2026-01-01T00:00:00.000Z');
  assert.equal('cards' in after, false);
});

const {mountRewards} = await import('../src/rewards-tool.js');
const settle = async check => {for (let i = 0; i < 500; i++) {await new Promise(resolve => setTimeout(resolve, 1)); if (check()) return;} throw Error('Timed out.');};
test('one press fills in credits it is sure of, saves each card’s list, and says what happened', async () => {
  const {document, window} = parseHTML('<html><body><main></main></body></html>'); globalThis.document = document; globalThis.window = window;
  const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value');
  Object.defineProperty(window.HTMLSelectElement.prototype, 'value', {configurable: true, get: setter.get, set(value) {for (const option of this.options) option.selected = option.value === value;}});
  const P = '11111111-1111-4111-8111-111111111111', Q = '22222222-2222-4222-8222-222222222222', C = '33333333-3333-4333-8333-333333333333', D = '44444444-4444-4444-8444-444444444444';
  let records = [{...card('Synthetic Platinum Card', 'American Express'), id: P, secretHint: '9007', value: '', revision: 'a'}, {...card('Synthetic Cash Card', 'American Express'), id: Q, secretHint: '8005', value: '', revision: 'b'},
    ...[[C, P], [D, Q]].map(([id, holder]) => ({id, kind: 'benefit', name: 'Dining credit', source: 'American Express', card: holder, value: '$100 per quarter', cadence: 'quarterly', state: 'available', remaining: '', due: '', url: '', notes: '', secret: '', secretHint: '', revision: id}))];
  const puts = [], sent = [];
  let finish;
  const tool = mountRewards(document.querySelector('main'), {credentials: {get: async () => 'token'},
    offline: {request: async (token, path, options) => {if (options?.method) records = records.map(entry => entry.id === options.value.id ? {...options.value, revision: 'next'} : entry); return {records};}},
    programs: {request: async () => ({records: []})},
    remote: async (token, path, options) => {
      if (path === '/v1/ai-connections') return {connections: [{id: 'c1', name: 'Synthetic', provider: 'openai', hasApiKey: true, active: true}]};
      if (options?.method === 'PUT') {puts.push([path, options.value]); return {};}
      if (/balance-intake/.test(path)) {sent.push(options.value.text); return {balances: [], credits: [{credit: 'Dining credit', remaining: '$40', amount: '$100', cadence: 'quarterly', confidence: 'high'}, {credit: 'Unknown credit', remaining: '$5', confidence: 'high'}]};}
      return {};
    },
    updateCards: async ({onText, onOffers, onProgress}) => {
      const item = {name: 'Synthetic Platinum Card', digits: '99007'};
      onProgress('Reading credits…');
      await onText({issuer: amex, card: item, text: 'Trackers', url: ''});
      await onOffers({issuer: amex, card: item, url: 'https://global.americanexpress.com/offers/eligible?account_key=x', offers: [{name: 'Store', summary: '5% back', dates: '', added: true}]});
      await new Promise(resolve => {finish = resolve;});
      return [{label: 'Amex', status: 'done', message: '', added: 1, left: 6, cards: 1, unread: 0}];
    }});
  await tool.refresh();
  const button = name => [...document.querySelectorAll('#rewards-connection button')].find(node => node.textContent === name);
  assert.ok(button('Update cards')); button('Update cards').click();
  await settle(() => finish);
  assert.ok(button('Stop') && !button('Update cards'), 'the one button becomes Stop while it runs');
  finish(); await settle(() => button('Update cards'));
  assert.equal(records.find(entry => entry.id === C).remaining, '$40'); assert.equal(records.find(entry => entry.id === D).remaining, '', 'the same credit on the other card is untouched');
  assert.deepEqual(sent, ['Trackers']);
  assert.equal(puts[0][0], '/v1/rewards/programs/amex-offers'); assert.deepEqual(puts[0][1].cards, ['9007']);
  assert.equal(puts[0][1].offers[0].badge, 'Added'); assert.match(puts[0][1].offers[0].card, /9007$/);
  assert.equal(document.getElementById('rewards-update-status').textContent, 'Added 1 Amex offer. Updated 1 credit. 6 Amex offers still to add. 1 credit not matched to your wallet.');
  tool.stop();
});

const BENEFITS = [['$200 Ride Cash'], ['Example Honors™ Gold Status', 'Enrollment Required'], ['Other® Gold Elite Status'], ['The Global Lounge Collection®', 'Priority Pass Enrollment Required'], ['Example Sky Club® Access'], ['$219 EXAMPLE+ Credit']];
test('setting up a benefit opens its details on its own card, and presses nothing there', async () => {
  for (const [name, title] of [['Example Honors Gold Status', BENEFITS[1][0]], ['Priority Pass Enrollment', BENEFITS[3][0]], ['Example Sky Club Visits', BENEFITS[4][0]], ['Example Plus Credit', BENEFITS[5][0]]]) {
    const {state, api} = site('amex', {cards: AMEX_CARDS, benefits: BENEFITS});
    assert.deepEqual(await openSetup({name, digits: '9007', card: 'Synthetic Platinum Card'}, {api, ...quick}), {status: 'done', message: ''});
    assert.equal(state.opened, title); assert.deepEqual(state.chosen, ['99007'], 'never the canceled card it opened on');
    assert.equal(state.enrolled, 0); assert.equal(state.closed, false, 'the tab is the owner’s');
  }
});
test('setting up a benefit waits out a sign-in, and says so when the card or benefit is not there', async () => {
  const {state, api} = site('amex', {cards: AMEX_CARDS, benefits: BENEFITS, out: true}), said = [];
  assert.equal((await openSetup({name: 'Example Honors Gold Status', digits: '99007'}, {api, ...quick, onProgress: text => said.push(text)})).status, 'done');
  assert.ok(said.some(text => /^Sign in to Amex/.test(text))); assert.equal(state.opened, BENEFITS[1][0]);
  const missing = site('amex', {cards: AMEX_CARDS, benefits: BENEFITS});
  assert.match((await openSetup({name: 'Nowhere Credit', digits: '99007'}, {api: missing.api, ...quick})).message, /did not list Nowhere Credit/);
  const wrong = site('amex', {cards: AMEX_CARDS, benefits: BENEFITS});
  assert.match((await openSetup({name: 'Example Honors Gold Status', digits: '99005', card: 'Old Platinum Card'}, {api: wrong.api, ...quick})).message, /Choose Old Platinum Card at Amex/);
  assert.equal(wrong.state.opened, '');
});
