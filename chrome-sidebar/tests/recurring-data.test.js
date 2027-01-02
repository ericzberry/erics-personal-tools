import test from 'node:test';
import assert from 'node:assert/strict';
import {parseActivity, findRecurring, recordFor, mergeFound, subscriptionCredits, cadence} from '../src/recurring-data.js';
import {normalizeSubscription} from '../src/subscription-data.js';

// Every merchant, card and figure here is made up.
const TODAY = '2026-12-15';
const row = (on, description, amount, extra = {}) => ({on, description, amount, category: '', card: 'Example Platinum Card', digits: '1111', ...extra});
const monthly = (description, amount, from, to, day = '05', extra = {}) => {
  const list = []; for (let m = from; m <= to; m++) list.push(row(`2026-${String(m).padStart(2, '0')}-${day}`, description, amount, extra)); return list;
};
const names = rows => findRecurring(rows, TODAY).map(found => found.name);

test('an issuer’s rows become dated charges, and money back is negative', () => {
  assert.deepEqual(parseActivity('amex', [['Select ACME, INC NEW YORK NY, Dec 8, 1,019.00 USD'], ['Select Platinum Example Credit, Dec 8, -19.00 USD'], ['Select NO AMOUNT, Dec 8'], ['Select X, Feb 31, 1.00 USD']], '2026'),
    [{on: '2026-12-08', description: 'ACME, INC NEW YORK NY', category: '', amount: 1019}, {on: '2026-12-08', description: 'Platinum Example Credit', category: '', amount: -19}]);
  assert.deepEqual(parseActivity('chase', [['12/03/2026', 'Shop, Extra | Shop | Extra', 'Shopping', '$1,234.50'], ['Dec 2, 2026', 'Shop', 'Shopping', '−$10.00'], ['Pending', 'Shop', '', '$1.00']]),
    [{on: '2026-12-03', description: 'Shop, Extra', category: 'Shopping', amount: 1234.5}, {on: '2026-12-02', description: 'Shop', category: 'Shopping', amount: -10}]);
});

test('known services, regular bills and card fees are found; habits, rides, food and payments are not', () => {
  const found = findRecurring([
    ...monthly('NETFLIX.COM', 20, 3, 12), ...monthly('EXAMPLE TENNIS STUDIO', 300, 7, 12, '02'),
    row('2025-11-12', 'EXAMPLE MUTUAL INS', 900), row('2026-05-12', 'EXAMPLE MUTUAL INS', 900), row('2026-11-11', 'EXAMPLE MUTUAL INS', 950),
    row('2026-03-01', 'ANNUAL MEMBERSHIP FEE', 700), row('2026-03-01', 'ANNUAL MEMBERSHIP FEE ADDL', 100),
    ...monthly('GRUBHUB*CORNER PLACE', 30, 1, 12), ...monthly('CORNER BISTRO', 40, 6, 12, '09', {category: 'Food & drink'}), ...monthly('LYFT', 18, 1, 12),
    ...monthly('AUTOMATIC PAYMENT - THANK', 500, 1, 12), ...monthly('ODD SHOP', 12, 1, 2), row('2026-10-01', 'ODD SHOP', 90)
  ], TODAY);
  assert.deepEqual(found.map(item => [item.name, item.amount, item.cycle, item.state]), [
    ['Example Mutual Ins', 950, 'semiannual', 'Active'], ['Example Platinum Card annual fee', 800, 'annual', 'Active'],
    ['Example Tennis Studio', 300, 'monthly', 'Active'], ['Netflix', 20, 'monthly', 'Active']]);
  assert.ok(found.every(item => item.charges.length <= 14), 'a few charges show the rhythm; the card keeps the rest');
});

test('one that stopped is left out, and a single yearly charge is a possibility to confirm', () => {
  assert.deepEqual(names(monthly('AUDIBLE', 15, 1, 9)), []);
  assert.deepEqual(names([row('2026-05-20', 'SLING TV', 5)]), []);
  const [prime] = findRecurring([row('2026-05-11', 'Amazon Prime', 150)], TODAY);
  assert.deepEqual([prime.cycle, prime.state], ['annual', 'Review']);
});

test('a service that moved cards is one record, on the card it bills to now', () => {
  const [disney, ...rest] = findRecurring([...monthly('DISNEY PLUS', 30, 1, 5, '28', {card: 'Example Blue Card', digits: '2222'}), ...monthly('DISNEY PLUS', 19, 6, 11, '28')], TODAY);
  assert.equal(rest.length, 0);
  assert.deepEqual([disney.account, disney.amount, disney.cycle], ['Example Platinum Card', 19, 'monthly']);
});

test('membership charges hidden among rides are told by their price and rhythm', () => {
  const rides = Array.from({length: 20}, (_, at) => row(`2026-${String(at % 12 + 1).padStart(2, '0')}-${String(at + 3).padStart(2, '0')}`, 'UBER', 20 + at * 1.37));
  assert.deepEqual(names([...rides, ...monthly('UBER', 9.99, 6, 12, '14')]), ['Uber One']);
});

test('Apple’s one name for many services asks, with no price made up', () => {
  const [apple] = findRecurring([...monthly('Apple Digital Services', 42, 8, 12), ...monthly('Apple Digital Services', 4, 8, 12, '11')], TODAY);
  assert.deepEqual([apple.name, apple.amount, apple.cycle, apple.state], ['Apple', null, 'unknown', 'Review']);
});

test('money back is set against the charge it answers, on the same card only', () => {
  const [disney] = findRecurring([...monthly('DISNEY PLUS', 19, 10, 12), row('2026-11-06', 'Platinum Digital Entertainment Credit', -19), row('2026-12-06', 'Platinum Digital Entertainment Credit', -12),
    row('2026-10-06', 'Digital Entertainment Credit', -19, {digits: '2222'})], TODAY);
  assert.deepEqual(disney.charges.map(charge => charge.back), [undefined, 19, 12]);
});

test('a month posted late does not make a bill irregular', () => {
  assert.equal(cadence(['2026-01-05', '2026-02-05', '2026-03-05', '2026-04-20', '2026-05-05', '2026-06-05', '2026-07-05', '2026-08-05', '2026-09-05'].map(on => ({on}))), 'monthly');
});

const saved = (value, extra = {}) => ({...normalizeSubscription({currency: 'USD', ...value}), id: 'a', revision: 'r', ...extra});
test('a finding joins the record that holds its charge, whatever that was named, and is not saved twice', () => {
  const [fee] = findRecurring([row('2026-10-21', 'ANNUAL MEMBERSHIP FEE', 895)], TODAY);
  const old = saved({name: 'Platinum Card membership fee', account: 'Platinum', amount: 895, state: 'Review', charges: [{on: '2026-10-21', amount: 895, description: 'MEMBERSHIP FEE'}]});
  assert.equal(recordFor([old], fee), old);
  const merged = mergeFound(old, fee);
  assert.deepEqual([merged.name, merged.charges.length, merged.cycle, merged.state], ['Platinum Card membership fee', 1, 'annual', 'Active']);
  assert.equal(mergeFound({...old, ...merged}, fee), null, 'read again, nothing changes');
});

test('the owner’s terms stay, and a dismissed or canceled service is not brought back', () => {
  const [found] = findRecurring(monthly('NETFLIX.COM', 20, 3, 12), TODAY);
  const active = mergeFound(saved({name: 'netflix', account: 'Other Gold', amount: 18, cycle: 'annual', state: 'Active', notes: 'Family plan', charges: []}), found);
  assert.deepEqual([active.cycle, active.notes, active.account, active.amount], ['annual', 'Family plan', 'Example Platinum Card', 20]);
  assert.equal(mergeFound(saved({name: 'Netflix', state: 'Not recurring'}), found), null);
  assert.equal(mergeFound(saved({name: 'Netflix', state: 'Active'}, {conflict: true}), found), null);
  assert.equal(mergeFound(saved({name: 'Netflix', state: 'Canceled', canceledOn: '2026-08-01'}), found).state, 'Canceled');
});

const card = (id, name, extra = {}) => ({id, kind: 'card', name, source: 'Issuer', state: 'available', ...extra});
const benefit = (name, cardId, extra = {}) => ({id: name, kind: 'benefit', name, source: 'Issuer', value: '$10 a month', state: 'available', card: cardId, ...extra});
test('each credit says whether it is at work, needs setting up, or needs another card', () => {
  const entries = [card('p', 'Example Platinum Card'), card('b', 'Example Blue Cash'), card('x', 'Old Gold Card', {state: 'cancelled'})];
  const kinds = (record, list, catalogs) => subscriptionCredits(saved(record), {entries: [...entries, ...list], catalogs}, TODAY).map(credit => [credit.kind, credit.setup]);
  const peloton = {name: 'Peloton', account: 'Example Platinum Card', amount: 50, cycle: 'monthly', state: 'Active', charges: [{on: '2026-12-05', amount: 50, description: 'PELOTON'}]};
  const back = {...peloton, charges: [{on: '2026-12-05', amount: 50, description: 'PELOTON', back: 10}]};
  assert.deepEqual(kinds(peloton, [benefit('Peloton credit', 'p', {state: 'activation'})]), [['activate', true]]);
  assert.deepEqual(kinds(peloton, [benefit('Peloton credit', 'b')]), [['move', true]]);
  assert.deepEqual(kinds(peloton, [benefit('Peloton credit', 'p')]), [['waiting', true]]);
  assert.deepEqual(kinds(back, [benefit('Peloton credit', 'p')]), [['back', false]]);
  assert.deepEqual(kinds(peloton, [benefit('Peloton credit', 'x')]), [], 'a canceled card gives nothing');
  assert.deepEqual(kinds(peloton, [benefit('Dining credit', 'p')]), []);
  assert.deepEqual(kinds({...peloton, name: 'Disney+', charges: []}, [benefit('Digital Entertainment Credit', 'p', {state: 'activation'})]), [['activate', true]]);
  const offer = badge => [{id: 'amex-offers', offers: [{key: 'k', name: 'Peloton', summary: 'Spend $50, get $15 back', card: 'Example Platinum Card', badge, dates: 'Expires 01/31/2027'}]}];
  assert.deepEqual(kinds(peloton, [], offer('')), [['offer', true]]);
  assert.deepEqual(kinds(peloton, [], offer('Added')), [['added', false]]);
  assert.deepEqual(kinds({...peloton, state: 'Canceled'}, [benefit('Peloton credit', 'b')]), []);
  assert.deepEqual(kinds({...peloton, name: 'Example Tennis Club', charges: []}, [benefit('Club lounge membership', 'p')]), [], 'a word every club shares matches nothing');
});
