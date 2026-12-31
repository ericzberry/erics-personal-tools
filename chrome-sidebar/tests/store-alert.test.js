import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {storeAlert, storeAt, namesStore} from '../src/store-data.js';
import {STORES} from '../src/store-directory.js';
import {PURCHASE_CATEGORIES} from '../src/card-data.js';
import {mountStoreAlert} from '../src/store-alert.js';
import {fixture, NOW, entry} from './fixtures/stores.js';

const at = (url, change = {}) => storeAlert({url, now: NOW, ...fixture(), ...change});
const said = alert => alert && alert.cards.map(card => `${card.name.replace('\u00a0', ' ')}: ${card.lines.map(line => [line.what, line.note].filter(Boolean).join(' · ')).join(' | ')}`);

test('a credit with money left decides the card, and the best rate follows', () => {
  const alert = at('https://www.saksfifthavenue.com/product/1');
  assert.equal(alert.store, 'Saks Fifth Avenue');
  assert.deepEqual(said(alert), ['Synthetic Platinum •••• 9007: $50 credit left · ends 6/30 | plus 1× points', 'Synthetic Everyday •••• 2222: 2% back']);
});
test('a figure read before the period turned over is not said to be left', () => {
  const wallet = fixture().wallet.map(item => item.name === 'Saks credit' ? {...item, state: 'used', remaining: '$0', updatedAt: '2025-12-20T00:00:00.000Z'} : item);
  const [first, second] = said(at('https://www.saksfifthavenue.com/', {wallet}));
  assert.equal(first, 'Synthetic Everyday •••• 2222: 2% back');
  assert.equal(second, 'Synthetic Platinum •••• 9007: 1× points | $50 credit · twice a year · amount left not read');
  const used = fixture().wallet.map(item => item.name === 'Saks credit' ? {...item, state: 'used', remaining: '$0'} : item);
  assert.deepEqual(said(at('https://www.saksfifthavenue.com/', {wallet: used})), ['Synthetic Everyday •••• 2222: 2% back']);
});
test('an added offer can decide the card; one not added is said and lifts nothing', () => {
  assert.deepEqual(said(at('https://www.bestbuy.com/')), ['Synthetic Freedom •••• 3333: 10% back · up to $20 · ends 8/1 | plus 1% back', 'Synthetic Everyday •••• 2222: 2% back', 'Synthetic Platinum •••• 9007: 1× points | $20 back · spend $100 · not added · ends 7/15']);
});
test('a merchant rate and a kind of spending apply only where they belong', () => {
  assert.equal(said(at('https://www.amazon.com/dp/1'))[0], 'Synthetic Store Card •••• 4444: 5% back');
  assert.match(said(at('https://www.delta.com/'))[0], /^Synthetic Platinum •••• 9007: 5× points · Flights booked with the airline/);
  assert.equal(said(at('https://www.hilton.com/en/'))[0], 'Synthetic Everyday •••• 2222: 2% back', 'a flight bonus is no answer at a hotel, nor is a portal one');
});
test('a card the store refuses is never the answer there', () => {
  const cards = fixture().cards.map(card => card.name === 'Synthetic Platinum' ? {...card, base: 9} : card);
  assert.ok(!said(at('https://www.costco.com/', {cards})).some(line => line.includes('Platinum')));
  assert.match(said(at('https://www.target.com/', {cards}))[0], /Platinum/);
});
test('nothing of a canceled card is ever shown', () => {
  const text = JSON.stringify(['bestbuy.com', 'saksfifthavenue.com', 'target.com', 'gardyn.com', 'amazon.com'].map(host => at(`https://www.${host}/`)));
  assert.ok(!/9005|Old/.test(text), text);
});
test('a near miss is not a match', () => {
  const store = storeAt('https://www.target.com/');
  assert.ok(namesStore('Target', store) && namesStore('Target.com', store) && !namesStore('Target Optical', store) && !namesStore('On Target', store));
  assert.ok(namesStore('Hilton Hotels & Resorts', storeAt('https://hilton.com')) && !namesStore('Hilton Grand Vacations', storeAt('https://hilton.com')));
  // The wallet holds "Best rate guarantee" and a credit good in "the United States".
  assert.ok(!said(at('https://www.bestbuy.com/')).join().includes('$75'));
  assert.ok(!(said(at('https://www.united.com/')) || []).join().includes('$75'));
});
test('a site is a store only when it is known or an offer names it exactly', () => {
  assert.equal(at('https://gardyn.com/').store, 'Gardyn');
  for (const url of ['https://example.com/', 'https://aws.amazon.com/console', 'https://support.apple.com/', 'https://gardyn.org/', 'https://secure.chase.com/', 'https://notamazon.com/', 'https://amazon.com.example.net/', 'chrome://extensions', 'about:blank', ''])
    assert.equal(at(url), null, url);
});
test('an offer past its date is left out, and an empty wallet says nothing', () => {
  assert.ok(!JSON.stringify(at('https://www.bestbuy.com/', {now: new Date('2026-09-01T12:00:00')})).includes('10% back'));
  assert.equal(storeAlert({url: 'https://www.amazon.com/', now: NOW}), null);
});
test('two accounts of one product stay two', () => {
  const wallet = [...fixture().wallet, entry(21, {kind: 'card', name: 'Synthetic Platinum', source: 'American Express', secretHint: '9008'})];
  assert.deepEqual(at('https://www.saksfifthavenue.com/', {wallet}).cards.map(card => card.name.replace('\u00a0', ' ')), ['Synthetic Platinum •••• 9007', 'Synthetic Everyday •••• 2222']);
});
test('the directory is well formed', () => {
  assert.equal(new Set(STORES.map(store => store.domain)).size, STORES.length);
  for (const store of STORES) {assert.ok(PURCHASE_CATEGORIES.includes(store.category), store.name); assert.equal(storeAt(`https://www.${store.domain}/`)?.name, store.name);}
});
test('the alert follows the tab from saved copies, and leaves with the store', async () => {
  const {document} = parseHTML('<html><body><section id="store-alert" hidden></section></body></html>'); globalThis.document = document;
  const root = document.getElementById('store-alert'), data = fixture(); let reads = 0, changed;
  const stores = Object.fromEntries(Object.entries(data).map(([name, rows]) => [name, {saved: async () => {reads++; return rows;}}]));
  const tool = mountStoreAlert(root, {stores, credentials: {get: async () => 'token'}, clock: () => NOW, changes: listener => {changed = listener; return {close() {}};}});
  const wait = () => new Promise(resolve => setTimeout(resolve, 5));
  await wait(); assert.equal(root.hidden, true);
  tool.update('https://www.saksfifthavenue.com/'); await wait();
  assert.equal(root.hidden, false); assert.match(root.textContent, /Use at Saks Fifth Avenue.*\$50 credit left/);
  const node = root.firstChild, before = reads;
  tool.update('https://www.saksfifthavenue.com/'); await wait();
  assert.equal(root.firstChild, node, 'an unchanged tab redraws nothing'); assert.equal(reads, before);
  data.wallet.splice(0, data.wallet.length, ...data.wallet.map(item => item.name === 'Saks credit' ? {...item, remaining: '$30'} : item));
  changed(); await wait(); assert.match(root.textContent, /\$30 credit left/);
  tool.update('https://example.com/'); assert.equal(root.hidden, true); assert.equal(root.textContent, '');
  tool.stop();
});
