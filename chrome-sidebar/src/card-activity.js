// Reads the last two years of charges off every open card, in the issuer's own
// pages and the session already there, so Subscriptions can find what recurs.
//
// It opens one tab, closes it when done, signs in nowhere, types nothing and
// changes nothing. Charges stay in memory on this device: nothing is sent to an
// AI, and only what turns out to recur is saved. The first sign of trouble ends
// that issuer's turn without a retry, and a canceled card is never opened.
import {activityPage} from './activity-page.js';
import {ISSUERS, issuersFor} from './card-update.js';
import {cancelledCard} from './card-data.js';
import {parseActivity} from './recurring-data.js';
import {addMonths, localDate} from './reminder-data.js';

const START = {amex: 'https://global.americanexpress.com/activity/recent', chase: 'https://secure.chase.com/web/auth/dashboard#/dashboard/overview'};
class Stopped extends Error {constructor(kind, message) {super(message); this.kind = kind;}}

export async function readIssuerActivity(issuer, {api = globalThis.chrome, entries = [], signal, onProgress = () => {}, today = localDate(),
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), patience = 30} = {}) {
  const result = {issuer: issuer.id, label: issuer.label, status: 'done', message: '', cards: [], charges: []};
  const since = addMonths(today, -25);
  let tab = null;
  const halt = () => {if (signal?.aborted) throw new Stopped('stopped', 'Stopped.');};
  const pause = async ms => {for (let left = ms; left > 0; left -= 500) {halt(); await sleep(Math.min(500, left));} halt();};
  const call = async args => {
    halt();
    const now = await api.tabs.get(tab.id).catch(() => null);
    if (!now) throw new Stopped('stopped', `The ${issuer.label} tab was closed.`);
    let host = ''; try {host = new URL(now.url).hostname;} catch {/* Still loading. */}
    // Signing out lands on another of their sites.
    if (/(^|\.)jpmorgan\.com$/.test(host)) return {signedOut: true};
    if (!/(^|\.)(americanexpress|chase)\.com$/.test(host) || now.status === 'loading') return {loading: true};
    try {return (await api.scripting.executeScript({target: {tabId: tab.id}, func: activityPage, args: [{issuer: issuer.id, ...args}]}))?.[0]?.result || {loading: true};}
    catch {return {loading: true};}
  };
  const look = async () => {
    const page = await call({op: 'look'});
    if (page.signedOut) throw new Stopped('signin', `Sign in to ${issuer.label}, then press Read cards again.`);
    if (page.trouble) throw new Stopped('trouble', `${issuer.label} showed an error, so I stopped there.`);
    if (page.help) {await call({op: 'continue'}); return {loading: true};}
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
  const must = async (args, what) => {if (!(await call(args)).ok) throw new Stopped('trouble', `${issuer.label} did not show ${what}.`);};
  // A list still filling is a short one, so it is read once it stops growing.
  const settled = async (what, ready = () => true, empty = false) => {
    let last = '', same = 0;
    for (let turn = 0; turn < patience; turn++) {
      const page = await look(), now = `${page.count}:${page.first}`;
      if (!page.loading && ready(page)) {
        same = now === last ? same + 1 : 0; last = now;
        if (page.count && same >= 1 || empty && same >= 6) return page;
      }
      await pause(1000);
    }
    throw new Stopped('trouble', `${issuer.label} did not show ${what}.`);
  };
  const keep = async (card, year = '') => {
    const {rows} = await call({op: 'rows', digits: card.digits});
    if (!rows) throw new Stopped('trouble', `${issuer.label} moved off ${card.name}.`);
    const read = parseActivity(issuer.id, rows, year).map(row => ({...row, card: card.name, digits: card.digits.slice(-4)}));
    if (rows.length && !read.length) throw new Stopped('trouble', `${issuer.label} charges could not be read.`);
    return read;
  };
  const readAmex = async card => {
    if ((await until(page => page.card, 'your cards')).card !== card.digits) {
      await openCards();
      await must({op: 'choose', digits: card.digits}, card.name);
    }
    await until(page => page.card === card.digits && !page.cancelled, card.name);
    await pause(3000);
    const charges = [], thisYear = Number(today.slice(0, 4));
    for (const year of [thisYear, thisYear - 1, thisYear - 2]) {
      await until(page => page.range, 'its date ranges');
      await must({op: 'ranges', digits: card.digits}, 'its date ranges');
      await pause(1500);
      const wanted = (await until(page => page.ranges.length > 0, 'its date ranges')).ranges.find(name => new RegExp(`^${year}( year to date)?$`, 'i').test(name));
      // Two years back is not always offered; what is offered is what there is.
      if (!wanted) {await must({op: 'ranges', digits: card.digits}, 'its date ranges'); await pause(1000); continue;}
      await must({op: 'range', digits: card.digits, range: wanted}, wanted);
      await pause(4000);
      let page = await settled(`${card.name} charges`, found => found.card === card.digits && found.range.toLowerCase() === wanted.toLowerCase(), true);
      for (let turn = 0; turn < 20; turn++) {
        charges.push(...await keep(card, String(year)));
        if (!page.count || !page.more) break;
        const before = page.first;
        await must({op: 'more', digits: card.digits}, 'the next page');
        await pause(3000);
        page = await settled('the next page', found => found.first !== before);
      }
    }
    return charges;
  };
  const readChase = async card => {
    await until(page => page.cards.some(item => item.digits === card.digits), 'your cards');
    await must({op: 'choose', digits: card.digits}, card.name);
    await until(page => page.onCard && page.card === card.digits, card.name);
    const recent = await settled(`${card.name} charges`, () => true, true);
    await must({op: 'range', digits: card.digits}, 'all transactions');
    // The page opens on a few recent charges and keeps them while the rest are
    // fetched, so the list has to change before it is taken for the whole one.
    for (let turn = 0; turn < 12; turn++) {
      await pause(1000);
      const page = await look();
      if (!page.loading && (page.count !== recent.count || page.more !== recent.more)) break;
    }
    let page = await settled(`${card.name} charges`, found => found.card === card.digits, true);
    for (let turn = 0; turn < 60 && page.more; turn++) {
      const oldest = parseActivity('chase', [[page.last, 'x', '', '$1.00']])[0]?.on;
      if (oldest && oldest < since) break;
      const before = page.count;
      await must({op: 'more', digits: card.digits}, 'more charges');
      await pause(1500);
      // Their offer of help takes the place of the page it was asked for.
      for (let wait = 0; wait < patience; wait++) {
        page = await look();
        if (!page.loading && (page.count > before || !page.more)) break;
        if (wait === 8 && !page.loading) await call({op: 'more', digits: card.digits});
        await pause(1000);
      }
      if (page.loading || page.count <= before && page.more) throw new Stopped('trouble', `${issuer.label} stopped loading charges.`);
    }
    return keep(card);
  };
  const openCards = async () => {
    await until(page => page.card, 'your cards');
    await must({op: 'open'}, 'your cards');
    await pause(1000);
    return (await until(page => page.cards.length > 0, 'your list of cards')).cards;
  };
  try {
    onProgress(`Opening ${issuer.label}…`);
    tab = await api.tabs.create({url: START[issuer.id], active: true});
    const listed = issuer.id === 'amex' ? await openCards() : (await until(page => page.cards.length > 0, 'your cards')).cards;
    const cards = listed.filter(card => !card.cancelled && !cancelledCard(`${card.name} ending in ${card.digits}`, entries)
      && !entries.some(entry => entry.kind === 'card' && entry.state === 'cancelled' && entry.secretHint && card.digits.endsWith(entry.secretHint)));
    if (!cards.length) throw new Stopped('trouble', `${issuer.label} listed no open cards.`);
    for (const [index, card] of cards.entries()) {
      onProgress(`Reading ${card.name}…`);
      if (index) {await api.tabs.update(tab.id, {url: START[issuer.id]}); await pause(2000);}
      const charges = await (issuer.id === 'amex' ? readAmex(card) : readChase(card));
      result.charges.push(...charges.filter(charge => charge.on >= since && charge.on <= today));
      result.cards.push(card.name);
    }
    await api.tabs.remove(tab.id).catch(() => {});
  } catch (error) {
    // The tab stays where it stopped, so the owner can sign in or see why.
    result.status = error instanceof Stopped ? error.kind : 'trouble';
    result.message = error instanceof Stopped ? error.message : `${issuer.label} could not be finished: ${error.message}`;
  }
  return result;
}
// Every issuer there is a card with. A wallet with no card in it says nothing
// about which, so both are tried.
export async function readCardActivity({entries = [], ...options} = {}) {
  const results = [], held = issuersFor(entries);
  for (const issuer of held.length ? held : ISSUERS) {
    if (options.signal?.aborted) break;
    results.push(await readIssuerActivity(issuer, {entries, ...options}));
  }
  return results;
}
