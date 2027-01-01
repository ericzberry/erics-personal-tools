// One press that brings the owner's cards up to date: for each issuer they are
// signed in to, read what is left of each card's credits, list its offers, and
// add the ones not yet on the card.
//
// It works in a tab it opens in front of the owner and closes when it is done,
// over the session already there. It never signs in, never types anything, and
// follows only the few links named here. Adding an offer costs nothing; nothing
// here buys, enrolls, redeems or moves anything.
//
// The pace is deliberate. Adding offers quickly made American Express show an
// error and sign the owner out, so there is a pause after each one, a limit on
// how many go on in a run there, and the first sign of trouble ends that
// issuer's turn without a retry.
import {issuerPage} from './issuer-page.js';
import {cancelledCard} from './card-data.js';
import {offerExpiry} from './purchase-data.js';
import {perkArea} from './perk-data.js';
import {AMEX_BENEFITS} from './benefit-setup.js';

// The owner's own choice, 2026-12-31: up to 15 American Express offers a run,
// over all of its cards together, counting an attempt that did not save.
export const AMEX_ADD_LIMIT = 15;
export const ISSUERS = Object.freeze([
  {id: 'amex', label: 'Amex', program: 'amex-offers', site: 'membership-rewards', holds: /american express|\bamex\b/i,
    origin: 'https://global.americanexpress.com', start: AMEX_BENEFITS, home: 'https://global.americanexpress.com/dashboard', limit: AMEX_ADD_LIMIT, pause: 8000},
  {id: 'chase', label: 'Chase', program: 'chase-offers', site: 'ultimate-rewards', holds: /\bchase\b|j\.?\s?p\.?\s?morgan/i,
    origin: 'https://secure.chase.com', start: 'https://secure.chase.com/web/auth/dashboard', limit: Infinity, pause: 5000}
]);
// The issuers a wallet has an open card with; there is nothing to update at
// one it has none with.
export const issuersFor = entries => ISSUERS.filter(issuer => entries.some(entry => entry.kind === 'card' && !entry.deleting
  && entry.state !== 'cancelled' && issuer.holds.test(`${entry.source || ''} ${entry.name || ''}`)));

// Which offers go on first where only some can: somewhere the owner is likely
// to spend, then whatever ends soonest.
const LIKELY = ['dining', 'hotels', 'flights', 'streaming', 'shopping', 'fun'];
// Not an offer at a store: these start an application or need someone else.
const NOT_AN_OFFER = /\b(refer|referral|apply now|add(?:itional)? card member|authorized user)\b/i;
export function addOrder(offers) {
  const place = offer => {const at = perkArea(offer.name) === 'any' ? perkArea(offer.summary) : perkArea(offer.name); return LIKELY.includes(at) ? 0 : 1;};
  const ends = offer => offerExpiry(offer.dates) || (/last day/i.test(offer.dates) ? '0' : /soon|days? left/i.test(offer.dates) ? '1' : '9');
  return offers.filter(offer => !offer.added && !NOT_AN_OFFER.test(`${offer.name} ${offer.summary}`))
    .map((offer, at) => ({offer, at})).sort((a, b) => place(a.offer) - place(b.offer) || ends(a.offer).localeCompare(ends(b.offer)) || a.at - b.at).map(({offer}) => offer);
}

class Stopped extends Error {constructor(kind, message) {super(message); this.kind = kind;}}
const BANKING = /\b(checking|savings?|money market|brokerage|investments?|loan|mortgage|cd)\b/i;

// An issuer's tab and the steps taken in it, one at a time and only over the
// session already there. `strict` ends at the first error the page shows, which
// is what adding offers needs; only opening a page can wait for it to settle.
function issuerTab(issuer, {api, signal, sleep, patience, strict = true, again = 'press Update cards again'}) {
  const site = {tab: null};
  const halt = () => {if (signal?.aborted) throw new Stopped('stopped', 'Stopped.');};
  const pause = async ms => {for (let left = ms; left > 0; left -= 500) {halt(); await sleep(Math.min(500, left));} halt();};
  const call = async args => {
    halt();
    const now = await api.tabs.get(site.tab.id).catch(() => null);
    if (!now) throw new Stopped('stopped', `The ${issuer.label} tab was closed.`);
    let host = ''; try {host = new URL(now.url).hostname;} catch {/* Still loading. */}
    // The page is only ever the issuer's own.
    if (!/(^|\.)(americanexpress|chase)\.com$/.test(host) || now.status === 'loading') return {loading: true};
    try {return (await api.scripting.executeScript({target: {tabId: site.tab.id}, func: issuerPage, args: [{issuer: issuer.id, ...args}]}))?.[0]?.result || {loading: true};}
    catch {return {loading: true};}
  };
  const look = async () => {
    const page = await call({op: 'look'});
    if (page.signedOut) throw new Stopped('signin', `Sign in to ${issuer.label}, then ${again}.`);
    if (strict && page.trouble) throw new Stopped('trouble', `${issuer.label} showed an error, so I stopped there.`);
    return page;
  };
  const until = async (ready, what) => {
    for (let turn = 0; turn < patience; turn++) {
      const page = await look();
      if (!page.loading && ready(page)) return page;
      await pause(1000);
    }
    throw new Stopped('trouble', `${issuer.label} did not show ${what}.`);
  };
  const go = async (name, required = true) => {
    for (let turn = 0; turn < (required ? patience : 5); turn++) {
      await look();
      if ((await call({op: 'go', name})).ok) {await pause(1500); return true;}
      await pause(1000);
    }
    if (required) throw new Stopped('trouble', `${issuer.label} did not show “${name}”.`);
    return false;
  };
  // Chase's pages differ only after the #, so going to its first page is not a
  // fresh one until it is reloaded.
  const start = async () => {
    await api.tabs.update(site.tab.id, {url: issuer.start});
    if (issuer.id === 'chase') {await pause(500); await api.tabs.reload(site.tab.id);}
    await pause(2000);
  };
  const chooserOpen = async () => {
    await until(found => found.chooser, 'your cards');
    await call({op: 'open'});
    await pause(1000);
    return (await until(found => found.options.length > 0, 'your list of cards')).options;
  };
  const choose = async card => {
    if ((await until(found => found.chooser, 'your cards')).card !== card.digits) {
      await chooserOpen();
      if (!(await call({op: 'choose', digits: card.digits})).ok) throw new Stopped('trouble', `${issuer.label} did not list ${card.name}.`);
      await until(found => found.card === card.digits && !found.cancelled, card.name);
    }
    await pause(3000);
  };
  return Object.assign(site, {halt, pause, call, look, until, go, start, chooserOpen, choose});
}

export async function updateIssuer(issuer, {api = globalThis.chrome, entries = [], signal, onProgress = () => {}, onText = async () => {}, onOffers = async () => {},
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), patience = 30} = {}) {
  const result = {issuer: issuer.id, label: issuer.label, status: 'done', message: '', added: 0, left: 0, cards: 0, unread: 0};
  let budget = issuer.limit;
  const site = issuerTab(issuer, {api, signal, sleep, patience});
  const {pause, call, look, until, go, start, chooserOpen, choose} = site;
  const openOffers = async () => {
    if (issuer.id === 'amex') {await go('Rewards & Benefits'); await go('View Offers');}
    else {await go('Benefits & travel'); await go('Chase Offers');}
    await until(page => page.listing, 'its offers');
  };
  // Offers arrive after the page does, and a list still filling is a short one.
  const readOffers = async card => {
    let last = -1;
    for (let turn = 0; turn < patience; turn++) {
      await look();
      const read = await call({op: 'offers', digits: card.digits});
      if (read.offers?.length && read.offers.length === last) return read;
      last = read.offers?.length || -1;
      await pause(1500);
    }
    return {offers: [], url: ''};
  };
  const backToList = async card => {
    for (let turn = 0; turn < 10; turn++) {
      const page = await look();
      if (page.listing && page.card === card.digits) return;
      if (!page.loading && !page.listing) await api.tabs.goBack(site.tab.id).catch(() => {});
      await pause(1500);
    }
    throw new Stopped('trouble', `${issuer.label} did not go back to its offers.`);
  };
  const readCredits = async card => {
    onProgress(`Reading credits on ${card.name}…`);
    const read = await call({op: 'text', digits: card.digits});
    if (read.text) await onText({issuer, card, text: read.text, url: read.url}).catch(() => {result.unread++;}); else result.unread++;
  };
  const addOffers = async card => {
    onProgress(`Reading offers on ${card.name}…`);
    let {offers, url} = await readOffers(card);
    const order = addOrder(offers), chosen = order.slice(0, budget), saved = new Set();
    let stopped = null, failed = null;
    try {
      for (const [index, offer] of chosen.entries()) {
        onProgress(`Adding offers to ${card.name} · ${index + 1} of ${chosen.length}`);
        const before = await look();
        budget--;
        if (!(await call({op: 'add', digits: card.digits, key: offer.key})).ok) continue;
        await pause(issuer.pause);
        if (issuer.id === 'amex') {
          if (!((await look()).count > before.count)) throw new Stopped('trouble', 'Amex stopped saving offers, so I stopped there.');
          saved.add(offer.key);
        } else await backToList(card);
      }
      // A check mark on Chase is not proof: some never save. The list is opened
      // again from the start and only what it says then is counted.
      if (issuer.id === 'chase' && chosen.length) {
        onProgress(`Checking offers on ${card.name}…`);
        await start(); await openOffers(); await choose(card);
        const again = await readOffers(card);
        if (again.offers.length) ({offers, url} = again);
        for (const offer of again.offers) if (offer.added && chosen.some(item => item.key === offer.key)) saved.add(offer.key);
      }
    } catch (error) {if (error instanceof Stopped) stopped = error; else failed = error;}
    // What did go on is kept whatever ended the run.
    result.added += saved.size; result.left += order.length - saved.size;
    if (offers.length) await onOffers({issuer, card, url, offers: offers.map(offer => ({...offer, added: offer.added || saved.has(offer.key)}))});
    if (stopped || failed) throw stopped || failed;
  };
  try {
    onProgress(`Opening ${issuer.label}…`);
    site.tab = await api.tabs.create({url: issuer.start, active: true});
    if (issuer.id === 'chase') await openOffers();
    const cards = (await chooserOpen()).filter(option => !option.cancelled && !BANKING.test(option.name)
      && !cancelledCard(`${option.name} ending in ${option.digits}`, entries)
      && !entries.some(entry => entry.kind === 'card' && entry.state === 'cancelled' && entry.secretHint && option.digits.endsWith(entry.secretHint)));
    if (!cards.length) throw new Stopped('trouble', `${issuer.label} listed no open cards.`);
    for (const [index, card] of cards.entries()) {
      if (issuer.id === 'amex') {
        // Every page of theirs that is loaded afresh is back on the first
        // card, so each card starts from the top and is chosen again.
        if (index) await start();
        await choose(card);
        if (await go('View Benefits Activity', false)) {await pause(4000); await readCredits(card);} else result.unread++;
        await openOffers();
        await until(page => page.card === card.digits, card.name);
      } else await choose(card);
      await addOffers(card);
      result.cards++;
    }
    if (issuer.id === 'chase') {
      await api.tabs.update(site.tab.id, {url: `${issuer.start}#/dashboard/benefits/hub`});
      await pause(3000);
      for (const card of cards) {
        // Their benefits page is a bonus: the offers are already on.
        try {await choose(card); await readCredits(card);}
        catch (error) {if (!(error instanceof Stopped) || error.kind !== 'trouble') throw error; result.unread++; break;}
      }
    }
    await api.tabs.remove(site.tab.id).catch(() => {});
  } catch (error) {
    // The tab stays where it stopped, so the owner can sign in or see why.
    result.status = error instanceof Stopped ? error.kind : 'trouble';
    result.message = error instanceof Stopped ? error.message : `${issuer.label} could not be finished: ${error.message}`;
  }
  return result;
}

export async function updateCards({entries = [], ...options}) {
  const results = [];
  for (const issuer of issuersFor(entries)) {
    if (options.signal?.aborted) break;
    results.push(await updateIssuer(issuer, {entries, ...options}));
  }
  return results;
}

// Opens the issuer's page for setting one benefit up: the card it is on, then
// the benefit's own details, where the owner presses Enroll. It stops there.
// The tab is the owner's from the start, so it is never closed, and where they
// are signed out it waits for them to sign in rather than asking for another
// press.
export const SIGN_IN_WAIT = 300;
export async function openSetup({name, digits = '', card = '', issuer: id = 'amex'}, {api = globalThis.chrome, signal, onProgress = () => {},
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), patience = 30} = {}) {
  const issuer = ISSUERS.find(item => item.id === id);
  const site = issuerTab(issuer, {api, signal, sleep, patience, strict: false, again: 'press it again'});
  const {pause, call, until, chooserOpen, choose} = site;
  try {
    onProgress(`Opening ${name}…`);
    // From the front page, never the benefits page itself: opened on a canceled
    // card that one shows an error, and can go on showing it for the next card.
    site.tab = await api.tabs.create({url: issuer.home, active: true});
    let asked = false;
    for (let turn = 0; ; turn++) {
      const now = await call({op: 'look'});
      if (now.chooser) break;
      if (now.signedOut && !asked) {asked = true; turn = 0; onProgress(`Sign in to ${issuer.label} to go on to ${name}.`);}
      if (turn >= (asked ? SIGN_IN_WAIT : patience)) throw new Stopped('trouble', asked ? `Sign in to ${issuer.label}, then press it again.` : `${issuer.label} did not show your cards.`);
      await pause(1000);
    }
    onProgress(`Opening ${name}…`);
    const open = (await chooserOpen()).filter(option => !option.cancelled);
    const plain = value => String(value).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const found = digits ? open.filter(option => option.digits.endsWith(digits)) : open.length === 1 ? open : open.filter(option => plain(option.name) === plain(card));
    if (found.length !== 1) throw new Stopped('trouble', `Choose ${card || 'the card'} at ${issuer.label}, then open ${name}.`);
    await choose(found[0]);
    const at = found[0].digits;
    let path = '';
    for (let turn = 0; turn < patience && !path; turn++) {path = (await call({op: 'benefits', digits: at})).path || ''; if (!path) await pause(1000);}
    if (!path) throw new Stopped('trouble', `${issuer.label} did not show the benefits of ${found[0].name}.`);
    await api.tabs.update(site.tab.id, {url: `${issuer.origin}${path}`});
    await pause(2000);
    await until(now => now.card === at, found[0].name);
    for (let turn = 0; turn < patience; turn++) {
      if ((await call({op: 'benefit', digits: at, name})).open) return {status: 'done', message: ''};
      await pause(1500);
    }
    throw new Stopped('trouble', `${issuer.label} did not list ${name} on this card.`);
  } catch (error) {
    const closed = error instanceof Stopped && error.kind === 'stopped';
    return {status: error instanceof Stopped ? error.kind : 'trouble', message: closed ? '' : error.message};
  }
}
