// What recurs in a run of card charges, and what the cards the owner holds give
// back on it. Worked out on the device, with no AI: a charge recurs when it is
// from a service known to bill that way, or when one merchant takes about the
// same amount at a regular interval.
import {normalizeSubscription, mergeCharges, matchingSubscriptions, suggestedCycle} from './subscription-data.js';
import {daysBetween, localDate} from './reminder-data.js';
import {usableRewards, matchCard, coversCard} from './card-data.js';
import {offersFor} from './purchase-data.js';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const real = date => Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date ? date : '';
const figure = value => {
  const text = String(value || '').replace(/[−–]/g, '-').replace(/[$,\s]/g, '');
  return /^-?\d+(\.\d{1,2})?$/.test(text) ? Number(text) : null;
};
// The issuer's rows as charges. Money back is negative. A row that does not say
// its own date and amount is left out rather than guessed at.
export function parseActivity(issuer, rows, year = '') {
  return rows.map(cells => {
    if (issuer === 'amex') {
      const [, description, month, day, amount] = /^Select (.+), ([A-Z][a-z]{2})[a-z]* (\d{1,2}), (-?[\d,]+\.\d{2}) USD$/.exec(cells[0] || '') || [];
      const at = MONTHS.indexOf(String(month).toLowerCase());
      return {on: at < 0 ? '' : real(iso(year, at + 1, day)), description, category: '', amount: figure(amount)};
    }
    const [date, description, category, amount] = cells.map(cell => String(cell).split(' | ')[0]);
    const slash = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(date), named = /^([A-Za-z]{3})[a-z]* (\d{1,2}), (\d{4})/.exec(date);
    return {on: slash ? real(iso(slash[3], slash[1], slash[2])) : named ? real(iso(named[3], MONTHS.indexOf(named[1].toLowerCase()) + 1, named[2])) : '',
      description, category: category || '', amount: figure(amount)};
  }).filter(row => row.on && row.description && row.amount);
}

// Services known to bill again. `credit` is what a card calls its credit for
// one when it does not use the service's own name; `yearly` is the price from
// which a single charge is a year of it rather than a month.
const service = (name, charge, {credit = null, yearly = Infinity, notes = ''} = {}) => ({name, charge, credit, yearly, notes});
const STREAMING = /digital entertainment|streaming|disney/i;
export const SERVICES = [
  service('Uber One', /\buber\s*\*?\s*one\b/i, {credit: /uber one/i, yearly: 90}),
  service('Disney+', /disney\s?(plus|\+)|disneyplus/i, {credit: STREAMING, yearly: 90}),
  service('Hulu', /\bhulu\b/i, {credit: STREAMING, yearly: 90}),
  service('ESPN+', /\bespn\b/i, {credit: STREAMING, yearly: 90}),
  service('Peacock', /peacock/i, {credit: STREAMING, yearly: 70}),
  service('Paramount+', /paramount\s?(plus|\+)|paramntplus/i, {credit: STREAMING, yearly: 50}),
  service('YouTube', /youtube/i, {credit: STREAMING, yearly: 120}),
  service('New York Times', /\bny ?times\b|new york times/i, {credit: STREAMING, yearly: 50}),
  service('Wall Street Journal', /\bwsj\b|wall st(reet)? journal|d ?j ?\*? ?wsj/i, {credit: STREAMING, yearly: 90}),
  service('HBO Max', /\bhbo\b|\bmax\.com\b|hbomax/i, {yearly: 90}),
  service('Netflix', /netflix/i), service('Spotify', /spotify/i, {yearly: 90}), service('Sling TV', /\bsling\b/i),
  service('Audible', /audible/i, {yearly: 90}), service('Amazon Prime', /amazon prime|prime member|amzn prime/i, {yearly: 90}),
  service('Apple', /apple\.com\/bill|\bapple (digital services|services|one|tv|music)\b/i, {credit: /apple (one|tv|music)/i, notes: 'Apple bills several subscriptions under one name.'}),
  service('Google One', /google\s*\*?\s*(one|storage)/i, {yearly: 15}), service('Microsoft 365', /microsoft\s*\*?\s*(365|office|store|ultimate)?|msft/i, {yearly: 60}),
  service('CLEAR', /\bclear\s?(me|plus|\+)|clearme|\*clear\b/i, {credit: /\bclear\b/i, yearly: 90}),
  service('Peloton', /peloton/i, {yearly: 300}), service('Walmart+', /walmart\s?(plus|\+)|wmt plus/i, {credit: /walmart\s?\+|walmart plus/i, yearly: 90}),
  service('Equinox', /equinox/i), service('Oura', /\boura\b/i, {yearly: 50}), service('DashPass', /dashpass/i, {yearly: 90}),
  service('ChatGPT', /openai|chatgpt/i), service('Claude', /anthropic|claude\.ai/i), service('Dropbox', /dropbox/i, {yearly: 90}),
  service('Adobe', /\badobe\b/i), service('1Password', /1password/i, {yearly: 30}), service('Verizon', /verizon|\bvzw/i, {credit: /wireless|verizon/i}),
  service('AT&T', /\bat&t\b|\batt\*/i, {credit: /wireless/i}), service('T-Mobile', /t-?mobile/i, {credit: /wireless/i})
];
const FEE = /\b(annual )?membership fee\b|\bannual fee\b/i;
// Words that say a merchant bills again, for one this list does not name.
const LIKELY = /insur|\bins\b|amica|geico|allstate|progressive|state farm|storage|extra space|cubesmart|parking|garage|\bclub\b|membership|\bgym\b|fitness|wireless|internet|spectrum|optimum|fios|subscription|\bcable\b|\bweb\b/i;
// Spending that repeats without anything having been signed up for.
const INCIDENTAL = /\buber\b|\blyft\b|taxi|\bcurb\b|grubhub|seamless|doordash|instacart|amazon|amzn|e-?z ?pass|\bmta\b|\btoll|restaurant|cafe|coffee|deli\b|pizza|market|grocer|pharmacy|whole foods|trader joe|starbucks|hotel|airline|delta air|united air|jetblue/i;
const INCIDENTAL_CATEGORY = /food|drink|grocer|\bgas\b|automotive/i;
const PAYMENT = /payment.*thank|autopay|auto ?pay|mobile payment|online payment|^payment|interest charge|late fee|balance transfer/i;
const WINDOWS = [['weekly', 5, 9, 7], ['monthly', 25, 36, 31], ['quarterly', 80, 100, 92], ['semiannual', 165, 200, 184], ['annual', 350, 380, 366]];

const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
// The interval most of the charges keep. A month that posted late, or one that
// was skipped, does not make a monthly bill irregular.
export function cadence(charges) {
  const exact = suggestedCycle(charges);
  if (exact !== 'unknown') return exact;
  const dates = [...new Set(charges.map(charge => charge.on))].sort();
  if (dates.length < 4) return 'unknown';
  const gaps = dates.slice(1).map((date, at) => daysBetween(dates[at], date));
  return WINDOWS.find(([, low, high]) => gaps.filter(gap => gap >= low && gap <= high).length >= gaps.length * .7)?.[0] || 'unknown';
}
const ended = (cycle, charges, today) => {
  const since = daysBetween(charges.at(-1).on, today), window = WINDOWS.find(([name]) => name === cycle);
  return window ? since > window[3] * 1.5 + 7 : false;
};
const plain = text => String(text || '').toLowerCase().replace(/^(paypal|sp|sq|tst|py|apl\*?)\s*\*\s*/i, '').replace(/[^a-z\s&+]+/g, ' ').replace(/\s+/g, ' ').trim();
const merchant = text => plain(text).split(' ').slice(0, 2).join(' ');
const title = text => plain(text.split(/\s(?=[#\d(])|\d{3}-/)[0]).split(' ').slice(0, 4).map(word => word[0]?.toUpperCase() + word.slice(1)).join(' ') || text.slice(0, 60);
const serviceOf = text => SERVICES.find(item => item.charge.test(text)) || null;
const near = (one, two, share) => Math.abs(one - two) <= Math.max(.5, two * share);
// One price taken regularly: the charges that hold to the middle one.
const steady = charges => {
  const middle = median(charges.map(charge => charge.amount));
  return charges.filter(charge => near(charge.amount, middle, .15));
};

// Every service in the charges of every card, newest card named, with the money
// each charge got back beside it.
export function findRecurring(rows, today = localDate()) {
  const spent = rows.filter(row => row.amount > 0 && !PAYMENT.test(row.description)), returned = rows.filter(row => row.amount < 0 && !PAYMENT.test(row.description));
  const groups = new Map(), rest = new Map();
  const add = (map, key, value, row) => {if (!map.has(key)) map.set(key, {...value, rows: []}); map.get(key).rows.push(row);};
  for (const row of spent) {
    const known = serviceOf(row.description);
    if (FEE.test(row.description)) add(groups, `fee:${row.digits}`, {name: `${row.card} annual fee`, fee: true}, row);
    else if (known) add(groups, known.name, {name: known.name, known}, row);
    else if (/\buber\b/i.test(row.description)) add(rest, `uber:${row.amount}`, {name: 'Uber One', known: SERVICES[0], exact: true}, row);
    else if (!INCIDENTAL.test(row.description) && !INCIDENTAL_CATEGORY.test(row.category) && merchant(row.description)) add(rest, merchant(row.description), {name: title(row.description), likely: LIKELY.test(row.description)}, row);
  }
  for (const [key, group] of rest) {
    const sorted = group.rows.sort((a, b) => a.on.localeCompare(b.on)), held = steady(sorted), cycle = cadence(held);
    const need = ['monthly', 'weekly'].includes(cycle) ? group.likely ? 2 : 3 : 2;
    // A few visits a week apart are a habit, not a bill.
    if (cycle === 'unknown' || cycle === 'weekly' && !group.likely || held.length < need || held.length < sorted.length * .6) continue;
    const found = {...group, rows: held, cycle};
    // Plain Uber charges of one price, a month apart, are its membership.
    if (group.exact) {
      if (cycle !== 'monthly' || held.at(-1).amount > 25) continue;
      if (groups.has('Uber One')) groups.get('Uber One').rows.push(...held); else groups.set('Uber One', found);
    } else groups.set(key, found);
  }
  const free = new Set(returned);
  return [...groups.values()].flatMap(group => {
    const list = group.rows.sort((a, b) => a.on.localeCompare(b.on)), latest = list.at(-1), age = daysBetween(latest.on, today);
    let cycle = group.fee ? 'annual' : group.known?.notes ? 'unknown' : group.cycle && !group.exact ? group.cycle : cadence(list);
    if (cycle === 'unknown' && !group.known?.notes && latest.amount >= (group.known?.yearly ?? Infinity)) cycle = 'annual';
    // One that has stopped is not a subscription any more.
    if (cycle === 'unknown' ? age > 45 : ended(cycle, list, today)) return [];
    // Money back answers the nearest charge before it, give or take the days an
    // issuer posts the two in the other order, and answers one charge only.
    const answered = new Map();
    for (const credit of free) {
      const about = group.known ? group.known.charge.test(credit.description) || group.known.credit?.test(credit.description) || sameWords(group.name, credit.description)
        : list.some(row => merchant(row.description) === merchant(credit.description));
      if (!about) continue;
      const [answers] = list.filter(row => !answered.has(row) && row.digits === credit.digits && -credit.amount <= row.amount + .005 && daysBetween(row.on, credit.on) >= -3 && daysBetween(row.on, credit.on) <= 45)
        .sort((a, b) => Math.abs(daysBetween(a.on, credit.on)) - Math.abs(daysBetween(b.on, credit.on)));
      if (answers) {answered.set(answers, credit); free.delete(credit);}
    }
    const charges = list.map(row => ({on: row.on, amount: row.amount, description: row.description.slice(0, 180), source: row.card.slice(0, 120),
      ...(answered.has(row) ? {back: Math.round(-answered.get(row).amount * 100) / 100} : {})}));
    // Several services under one name have no one price.
    // A card's fee and its additional card's are billed on one day, as one cost.
    const amount = group.fee ? list.filter(row => row.on === latest.on).reduce((sum, row) => sum + row.amount, 0) : group.known?.notes ? null : latest.amount;
    const certain = group.fee || group.known && !group.known.notes && cycle !== 'unknown' && charges.length > 1 || group.likely && cycle !== 'unknown' || charges.length > 5 && cycle !== 'unknown';
    return [normalizeSubscription({name: group.name.slice(0, 120), account: latest.card.slice(0, 80), currency: 'USD', amount, cycle, state: certain ? 'Active' : 'Review',
      // Enough to show the price and its rhythm; the card keeps the rest.
      notes: group.known?.notes || '', charges: mergeCharges(charges.slice(-14))})];
  }).sort((a, b) => a.name.localeCompare(b.name));
}
const sameWords = (name, text) => ` ${plain(text)} `.includes(` ${plain(name)} `);

const same = (one, two) => one.on === two.on && one.amount === two.amount;
// The saved record a finding belongs to: one that already holds one of its
// charges, then the same service by whatever name it was saved under.
export function recordFor(records, found) {
  const live = records.filter(record => record.currency === found.currency);
  const shared = live.filter(record => record.charges.some(charge => found.charges.some(other => same(charge, other))));
  if (shared.length === 1) return shared[0];
  const known = serviceOf(found.name) || SERVICES.find(item => item.name === found.name), named = known && live.filter(record => serviceOf(record.name) === known || record.name.toLowerCase() === known.name.toLowerCase());
  if (named?.length === 1) return named[0];
  const matches = matchingSubscriptions(live, found);
  return matches.length === 1 ? matches[0] : null;
}
// What a reading of the cards changes about a saved record, or null for
// nothing. The card is where the service was last charged, since that is what
// decides which credits apply; the owner's own terms, name and status stay.
export function mergeFound(previous, found) {
  if (!previous) return found;
  if (previous.conflict || previous.deleting || previous.state === 'Not recurring') return null;
  const kept = previous.charges.map(charge => {const back = found.charges.find(other => same(charge, other))?.back; return back ? {...charge, back} : charge;});
  const charges = [...kept, ...found.charges.filter(charge => !previous.charges.some(other => same(charge, other)))].sort((a, b) => a.on.localeCompare(b.on)).slice(-120);
  const newest = charges.at(-1)?.on === found.charges.at(-1)?.on, moved = newest && found.account && !(coversCard(previous.account, found.account) || coversCard(found.account, previous.account));
  const open = previous.state === 'Review';
  const value = normalizeSubscription({...previous, charges, account: moved || !previous.account ? found.account : previous.account,
    cycle: open || previous.cycle === 'unknown' ? found.cycle : previous.cycle, amount: open || newest && previous.state === 'Active' ? found.amount : previous.amount,
    state: open ? found.state : previous.state});
  return JSON.stringify(value) === JSON.stringify(normalizeSubscription(previous)) ? null : value;
}

// The credits and offers the owner's cards carry for one service, and whether
// each is at work. `setup` marks the ones that need something done.
const GENERIC = new Set(['annual', 'membership', 'card', 'plus', 'club', 'fee', 'credit', 'service', 'services', 'york', 'times', 'street', 'group', 'extra', 'space', 'home', 'insurance', 'parking', 'storage', 'wireless', 'mobile', 'company', 'online', 'america', 'american', 'express', 'chase', 'amex']);
export function subscriptionCredits(record, {entries = [], catalogs = []} = {}, today = localDate()) {
  if (!['Active', 'Review'].includes(record.state) || record.deleting || / annual fee$|membership fee/i.test(record.name)) return [];
  const found = [], known = SERVICES.find(item => item.name.toLowerCase() === record.name.toLowerCase()) || serviceOf(record.name) || serviceOf(record.charges.at(-1)?.description || '');
  // A credit follows its charge by days, so the newest charge may still be
  // waiting for one the charge before it got.
  const recent = record.charges.slice(-2).reverse().find(charge => charge.back);
  if (recent) found.push({kind: 'back', setup: false, on: recent.on, amount: recent.back, full: recent.back >= recent.amount});
  const held = usableRewards(entries), cards = held.filter(entry => entry.kind === 'card' && !entry.deleting), paying = matchCard(record.account, cards).card;
  const own = plain(record.name).split(' ').filter(word => word.length >= 4 && !GENERIC.has(word));
  const about = entry => {
    const text = [entry.name, entry.value, entry.notes].join(' ');
    return known ? known.charge.test(text) || !!known.credit?.test(text) || sameWords(known.name, text) : own.length > 0 && own.every(word => sameWords(word, text));
  };
  for (const entry of held) {
    if (!['benefit', 'membership'].includes(entry.kind) || entry.deleting || entry.due && entry.due < today || !about(entry)) continue;
    const card = cards.find(item => item.id === entry.card) || matchCard(entry.source, cards).card, here = !!card && !!paying && card.id === paying.id;
    const at = {name: entry.name, card: card?.name || entry.source, value: entry.value, url: entry.url || ''};
    if (entry.state === 'activation') found.push({...at, kind: 'activate', setup: true});
    else if (card && paying && !here) found.push({...at, kind: 'move', setup: true});
    else if (!recent && entry.state !== 'used') found.push({...at, kind: 'waiting', setup: here});
  }
  for (const offer of offersFor(catalogs, known?.name || (own.length ? record.name : ''), today)) {
    if (offer.expired) continue;
    found.push({kind: offer.badge === 'Added' ? 'added' : 'offer', setup: offer.badge !== 'Added', name: offer.name, card: offer.card || offer.program, value: offer.summary, url: offer.url || ''});
  }
  return found;
}
// The wallet and the offers beside it, as the credit lines need them. Offers are
// a second list and never the reason the first is missing.
export const walletHoldings = (rewards, programs) => async token => {
  const [entries, catalogs] = await Promise.all([rewards.request(token, '/v1/rewards'), programs.request(token, '/v1/rewards/programs').catch(() => ({records: []}))]);
  return {entries: entries.records || [], catalogs: catalogs.records || []};
};
