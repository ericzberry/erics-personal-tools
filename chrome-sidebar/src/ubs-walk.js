// Reads what each trust holds at UBS, by going and looking: the balances page
// for the trusts, then one holdings page for each. It opens a tab of its own
// over the session already there and closes it when it is done.
//
// Look-only, and by construction rather than by care. It never signs in, and
// it presses nothing: it moves by address, `allowed` is the whole of where it
// may go, and the function it runs in the page takes no instructions.
import {ubsPage} from './ubs-page.js';

const ORIGIN = 'https://onlineservices.ubs.com';
const BALANCES = '/wma/account-balances';
export const allowed = path => path === BALANCES || /^\/wma\/holdings\/group\/\d{1,4}$/.test(path);
// UBS prices a page while it draws it, so two totals on it can be a breath
// apart; anything wider is a page that has not finished, or one misread.
const near = (a, b) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * 0.001);
const sum = list => Math.round(list.reduce((total, value) => total + value, 0) * 100) / 100;
const ALTERNATIVES = /^non-?traditional/i;
// The kinds UBS sorts holdings into by product. Sorted any other way a page
// still adds up, with its funds lost among the rest, so a kind not named here
// stops the reading instead of passing for securities.
const KINDS = /^(cash|equity|fixed income|other|non-?traditional)$/i;

const unknown = page => page?.grids.map(grid => grid[0].name).find(name => !KINDS.test(name)) || '';

export async function readUbs({api = globalThis.chrome, onProgress = () => {}, patience = 45,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms))} = {}) {
  const at = path => {if (!allowed(path)) throw Error('UBS linked somewhere this does not go, so nothing was read.'); return ORIGIN + path;};
  const tab = await api.tabs.create({url: at(BALANCES), active: true});
  const look = async path => {
    const now = await api.tabs.get(tab.id).catch(() => null);
    if (!now) throw Error('The UBS tab was closed, so nothing was read.');
    let url = null; try {url = new URL(now.url);} catch {/* Still loading. */}
    if (url?.origin !== ORIGIN || now.status === 'loading') return null;
    const page = (await api.scripting.executeScript({target: {tabId: tab.id}, func: ubsPage}).catch(() => null))?.[0]?.result;
    if (page?.signedOut) throw Error('Sign in to UBS in the tab I opened, then press Read again.');
    return page?.path === path ? page : null;
  };
  // A page is read once what it lists comes to the total it states. Until
  // then it is still arriving; if it never does, it is not saved as if it had.
  const until = async (path, settled, failed) => {
    let page = null;
    for (let turn = 0; turn < patience; turn++) {
      page = await look(path) || page;
      const found = page && settled(page);
      if (found) return found;
      await sleep(1000);
    }
    throw Error(failed(page));
  };
  onProgress('Opening UBS…');
  const trusts = await until(BALANCES, page => {
    const total = page.rows.find(row => row.level === 1)?.value, groups = page.rows.filter(row => row.level === 2);
    return groups.length && groups.every(group => group.name && group.value !== null) && total !== undefined && total !== null
      && near(sum(groups.map(group => group.value)), total) ? groups : null;
  }, () => 'UBS’s balances did not add up to its own total, so nothing was read.');
  const read = [];
  for (const trust of trusts) {
    if (!trust.value) {read.push({name: trust.name, securities: 0, funds: []}); continue;}
    onProgress(`Reading ${trust.name}…`);
    await api.tabs.update(tab.id, {url: at(trust.href)});
    read.push(await until(trust.href, page => {
      if (page.account !== trust.name || page.total === null || !page.grids.length) return null;
      const kinds = page.grids.map(grid => grid[0]);
      if (unknown(page)) return null;
      if (kinds.some(kind => kind.level !== 0 || kind.value === null) || !near(sum(kinds.map(kind => kind.value)), page.total)) return null;
      const held = page.grids.filter(grid => ALTERNATIVES.test(grid[0].name));
      const funds = held.flatMap(grid => grid.slice(1));
      if (funds.some(fund => !fund.name || fund.value === null) || !near(sum(funds.map(fund => fund.value)), sum(held.map(grid => grid[0].value)))) return null;
      return {name: trust.name, funds: funds.map(({name, price, value}) => ({name, price, value})),
        securities: sum(kinds.filter(kind => !ALTERNATIVES.test(kind.name)).map(kind => kind.value))};
    }, page => unknown(page)
      ? `UBS lists “${unknown(page)}” for ${trust.name}, which I can’t place. Set Group Holdings by to Product there, then press Read again.`
      : `UBS’s holdings for ${trust.name} did not add up to its own total, so nothing was read.`));
  }
  // Left open wherever it stopped short, so the owner can sign in or see why.
  await api.tabs.remove(tab.id).catch(() => {});
  return read;
}
