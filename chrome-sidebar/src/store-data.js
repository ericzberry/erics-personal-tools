// Which card to use at the store in front of the owner, and what they already
// have there: a credit with money left, an offer, a better rate.
//
// It is handed the tab's address and this device's saved records, and nothing
// else. No page is read and nothing is requested, so knowing a store costs what
// recognizing any other page costs (`page-offers.js`).
//
// The matching is stricter than the purchase advisor's, which is asked about a
// store by name. This speaks unasked, so a near miss is an interruption that is
// also wrong: "Best Buy" must not find a credit that mentions a "best rate",
// nor Target an offer from Target Optical.
import {STORES} from './store-directory.js';
import {compareCards, usableCardRates, usableCatalogs, usableRewards, walletCards, rewardRules, cardDigits, cardProductName, matchCard, key} from './card-data.js';
import {offerTerms, offerExpired, offerExpiry, openCaps, tied} from './purchase-data.js';
import {perkList, perkArea} from './perk-data.js';
import {rewardWorth, resetDate, CADENCE_LABELS} from './rewards-data.js';
import {formatAmount} from './credit-data.js';

// A few lines above whatever tool is open; more would be a second tool.
export const STORE_CARDS = 3;
const squash = value => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, 'and').replace(/\+/g, 'plus').replace(/[^a-z0-9]/g, '');
// Words an offer adds to a store's name without meaning another store.
const EXTRA = /\s*(?:\.com|\bonline|\bstores?|\binc\.?|\bllc|\bco\.?|\busa?|\bhotels?(?:\s*(?:&|and)\s*resorts?)?|\bresorts?|\brestaurants?|\bsubscriptions?|\bmemberships?|[®™*,.-])\s*$/i;
const spellings = name => {
  const found = new Set();
  for (let left = String(name || '').trim(), turn = 0; left && turn < 6; turn++) {
    found.add(squash(left)); found.add(squash(left.replace(/^the\s+/i, '')));
    const next = left.replace(EXTRA, '').trim();
    if (next === left) break;
    left = next;
  }
  found.delete('');
  return found;
};
export const namesStore = (name, store) => {const mine = spellings(name); return store.keys.some(item => mine.has(item));};
// Parts of a store's site where nothing is bought.
const NOT_THE_STORE = /^(aws|careers?|jobs|docs|developers?|support|help|investors?|ir|newsroom|press|blog|status|mail|advertising|ads|sell|seller|sellercentral|business|partners?|music|tv|discussions)$/;
const COMMERCE = /^(com|co|shop|store|net|us|io|app)$/;
// The issuers' own sites are where cards are managed, not somewhere to spend.
const ISSUERS = /^(americanexpress|chase|citi|capitalone|discover|bankofamerica|wellsfargo|morganstanley)$/;
const FROM_AREA = {dining: ['Dining', 'dining'], groceries: ['Groceries', 'grocery'], hotels: ['Travel', 'hotel'], flights: ['Travel', 'flight'], health: ['Online shopping', 'goods'],
  streaming: ['Entertainment', 'streaming'], fun: ['Entertainment', 'tickets'], home: ['Online shopping', 'goods'], shopping: ['Online shopping', 'goods']};

// The store an address belongs to. A site the directory does not have is a
// store only when its own name is exactly one the owner's records name.
export function storeAt(url, named = []) {
  let page; try {page = new URL(url);} catch {return null;}
  if (!/^https?:$/.test(page.protocol)) return null;
  const host = page.hostname.toLowerCase().replace(/^www\./, '');
  const known = STORES.find(store => host === store.domain || host.endsWith(`.${store.domain}`));
  const parts = host.split('.'), own = known ? known.domain.split('.').length : 2;
  if (parts.slice(0, -own).some(part => NOT_THE_STORE.test(part))) return null;
  if (known) return {...known, keys: known.names.flatMap(name => [...spellings(name)])};
  const label = squash(parts.at(-2));
  if (parts.length < 2 || !COMMERCE.test(parts.at(-1)) || label.length < 4 || ISSUERS.test(label)) return null;
  const name = named.find(item => item && spellings(item).has(label));
  if (!name) return null;
  const [category, kind] = FROM_AREA[perkArea(name)] || ['Online shopping', 'goods'];
  return {domain: parts.slice(-2).join('.'), name, category, kind, names: [name], no: '', keys: [label]};
}
// A credit is often named for what it is, and says where in its terms. The
// store has to be there as a name, not a word: "Target", never "target date",
// "United", never "United States", and never the one a term rules out.
function mentions(text, store) {
  return store.names.filter(name => name.length >= 4 || name === name.toUpperCase()).some(name => {
    const at = new RegExp(`(?<![A-Za-z0-9])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9])(?!\\s+(?:Pay|Card|Wallet|States|Kingdom|Optical)\\b)`).exec(text);
    return !!at && !/\b(?:exclud\w*|except|not|other than)\b[^.;]*$/i.test(text.slice(0, at.index));
  });
}
// A bonus that names the kind of spending it is for has to be this kind.
const KINDS = [['flight', /\b(airlines?|airfare|flights?)\b/i], ['hotel', /\b(hotels?|lodging|resorts?)\b/i], ['car', /\b(car rentals?|rental cars?)\b/i], ['streaming', /\bstreaming\b/i],
  ['tickets', /\b(tickets?|concerts?|live entertainment|theaters?)\b/i], ['rides', /\b(rideshares?|taxis?|transit)\b/i], ['train', /\b(trains?|rail)\b/i],
  ['grocery', /\b(supermarkets?|grocer(?:y|ies))\b/i], ['drugstore', /\b(drugstores?|pharmac(?:y|ies))\b/i], ['dining', /\b(restaurants?|dining)\b/i]];
const PORTAL = /\b(portal|through|via|travel center|amex ?travel|chase travel)\b/i;
const applies = (condition, store) => {
  if (!condition) return true;
  if (PORTAL.test(condition)) return false;
  const asked = KINDS.filter(([, pattern]) => pattern.test(condition)).map(([kind]) => kind);
  return !asked.length || asked.includes(store.kind);
};
const parsed = card => {try {return rewardRules(card.rules || '[]');} catch {return [];}};
const periodStart = (cadence, now) => {
  const months = {monthly: 1, quarterly: 3, semiannual: 6, annual: 12}[cadence];
  return months ? new Date(now.getFullYear(), Math.floor(now.getMonth() / months) * months, 1).getTime() : 0;
};
const shortDate = value => {const [, month, day] = value.split('-').map(Number); return `${month}/${day}`;};

export function storeAlert({url = '', cards = [], wallet = [], catalogs = [], documents = [], now = new Date()} = {}) {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const entries = usableRewards(wallet).filter(entry => !entry.deleting && !entry.conflict);
  const offers = usableCatalogs(catalogs, wallet).flatMap(catalog => (catalog.offers || []).map(offer => ({...offer, from: catalog.label || ''})));
  const rates = usableCardRates(cards, wallet).filter(card => !card.deleting && !card.conflict);
  const perks = documents.flatMap(document => document.perks || []);
  const store = storeAt(url, [...offers.map(offer => offer.name), ...rates.flatMap(card => parsed(card).map(rule => rule.merchant)), ...perks.map(perk => perk.merchant)]);
  if (!store) return null;
  const refused = name => !!store.no && new RegExp(`\\b${store.no}\\b|american express`, 'i').test(name);

  // One row per real card, whichever record brought it here.
  const held = walletCards(wallet, cards).map(card => ({...card, source: entries.find(entry => entry.id === card.id)?.source || ''}));
  const rows = new Map();
  const row = card => {
    const id = card.digits || key(card.product);
    if (!rows.has(id)) rows.set(id, {id, name: card.product, digits: card.digits || '', lines: [], free: 0, percent: 0, rate: 0});
    return rows.get(id);
  };
  const holder = name => {
    const digits = cardDigits(name), product = cardProductName(name);
    const exact = digits && held.find(card => card.digits === digits);
    if (exact) return exact;
    const match = digits ? null : matchCard(name, held.map(card => ({...card, name: card.product}))).card;
    return match || {product, digits, source: ''};
  };
  const usableAt = card => !refused(`${card.product} ${card.source || ''}`);

  for (const perk of perkList({entries: wallet, documents, now})) {
    if (!['money', 'discount'].includes(perk.kind)) continue;
    const entry = perk.entryId ? entries.find(item => item.id === perk.entryId) : null;
    if (!(perk.merchant ? namesStore(perk.merchant, store) : [perk.name, perk.sentence, entry?.value || ''].some(text => mentions(text, store)))) continue;
    const card = held.find(item => item.id && item.id === entry?.card) || holder(perk.source);
    if (!usableAt(card)) continue;
    const every = perk.cadence ? CADENCE_LABELS[perk.cadence].toLowerCase() : '';
    if (perk.kind === 'discount') {
      const percent = /\d{1,2}(?:\.\d)?\s?%/.exec(perk.sentence)?.[0];
      if (!perk.used) row(card).lines.push({what: percent ? `${percent} off` : perk.name, note: perk.enroll ? 'not enrolled' : '', ready: !perk.enroll});
      continue;
    }
    // A tracker read before this period began says what was left of another one.
    const current = !!entry && Date.parse(entry.updatedAt) >= periodStart(perk.cadence, now);
    if (perk.used && current) continue;
    const left = entry?.remaining && current ? rewardWorth(entry) : null;
    if (left === 0) continue;
    const ends = perk.ends || (perk.cadence ? resetDate(perk.cadence, now) : '');
    if (left !== null) {
      const line = row(card);
      line.lines.push({what: `${formatAmount(left)} credit left`, note: perk.enroll ? 'not enrolled' : ends ? `ends ${shortDate(ends)}` : '', ready: !perk.enroll});
      if (!perk.enroll) line.free += left;
    } else if (perk.amount) row(card).lines.push({what: `${formatAmount(perk.amount)} credit`, note: [every, perk.enroll ? 'not enrolled' : 'amount left not read'].filter(Boolean).join(' · '), ready: false});
  }
  for (const offer of offers) {
    if (!namesStore(offer.name, store) || offerExpired(offer, today)) continue;
    const terms = offerTerms(offer.summary), ends = offerExpiry(offer.dates, offer.summary);
    const card = offer.card ? holder(offer.card) : {product: offer.from, digits: '', source: ''};
    if (!card.product || !usableAt(card)) continue;
    const back = terms.percent !== null ? `${terms.percent}% back` : terms.back !== null ? `${formatAmount(terms.back)} back` : '';
    const added = !offer.card || offer.badge === 'Added', line = row(card);
    line.lines.push({what: back ? `${terms.upTo ? 'up to ' : ''}${back}` : 'Offer',
      note: [back ? terms.minimum !== null ? `spend ${formatAmount(terms.minimum)}` : '' : offer.summary, terms.cap !== null ? `up to ${formatAmount(terms.cap)}` : '',
        added ? '' : 'not added', ends ? `ends ${shortDate(ends)}` : ''].filter(Boolean).join(' · '), ready: added});
    // Only an offer on the card, that states what it pays, can decide a card.
    // A fixed amount with a minimum is worth its share of that minimum.
    if (added && offer.card && !terms.upTo) line.percent = Math.max(line.percent, terms.percent ?? (terms.back !== null && terms.minimum ? terms.back / terms.minimum * 100 : 0));
  }
  // The rate, asked of each card about this store: a bonus for another store,
  // another kind of spending or a booking portal is not one here.
  const channel = store.category === 'Travel' ? 'Direct' : 'Online';
  const asked = openCaps(rates.filter(card => !refused(`${card.name} ${/americanexpress\.com/.test(card.source || '') ? 'amex' : ''}`)
    && !held.some(account => account.card?.id === card.id && !usableAt(account))).map(card => ({...card, rules: JSON.stringify(parsed(card)
    .filter(rule => (rule.merchant ? namesStore(rule.merchant, store) : true) && applies(rule.condition, store)).map(rule => rule.merchant ? {...rule, merchant: store.name} : rule))})));
  const confirmed = asked.flatMap(card => parsed(card).map((rule, index) => `${card.id}:${index}`));
  const compared = asked.length ? compareCards(asked, {category: store.category, channel, amount: null, merchant: store.name, confirmed}, today) : [];
  const best = compared[0];
  const place = (rate, target) => {
    const matched = rate.matched, index = matched ? rewardRules(rate.rules).findIndex(rule => JSON.stringify(rule) === JSON.stringify(matched)) : -1;
    target.rate = rate.rate;
    target.earns = {what: rate.unit === 'cash' ? `${matched?.rate ?? rate.base}% back` : `${matched?.rate ?? rate.base}× points`,
      note: [matched?.condition || '', index >= 0 && rate.capped[index] ? 'up to a spending cap' : ''].filter(Boolean).join(' · '), ready: true};
  };
  for (const rate of compared) {
    const accounts = held.filter(card => card.card?.id === rate.id);
    const present = accounts.map(card => rows.get(card.digits || key(card.product))).filter(Boolean);
    for (const target of present) place(rate, target);
    if (rate === best && !present.length) place(rate, row(accounts.length === 1 ? accounts[0] : {product: cardProductName(rate.name), digits: ''}));
  }
  // What holds now decides; anything needing a step is said and lifts nothing.
  const worth = item => item.rate + item.percent;
  const list = [...rows.values()].sort((a, b) => Number(b.free > 0) - Number(a.free > 0) || b.free - a.free
    || (tied(worth(a), worth(b), false) ? b.lines.length - a.lines.length : worth(b) - worth(a)) || a.name.localeCompare(b.name));
  if (!list.length) return null;
  return {store: store.name, cards: list.slice(0, STORE_CARDS).map(({id, name, digits, lines, earns}) => ({id, name: digits ? `${name} ••••\u00a0${digits}` : name, 
    lines: [...lines.filter(line => line.ready), ...(earns ? [lines.some(line => line.ready) ? {...earns, what: `plus ${earns.what}`} : earns] : []), ...lines.filter(line => !line.ready)].map(({what, note}) => ({what, note}))}))};
}
