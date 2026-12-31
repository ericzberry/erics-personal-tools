// The store alert under the header: at a store, the card to use and what the
// owner already has there.
//
// `context-panel.js` hands it the address of the tab it already watches, every
// second and a half. The records come from this device's own copies and are
// read again when one changes or when the owner arrives at another site, so an
// address costs no request and an unchanged one costs nothing at all.
import {storeAlert} from './store-data.js';
import {StoreAlertView} from './components/ui.js';
import {rewardsOffline} from './rewards-offline.js';
import {cardsOffline} from './cards-offline.js';
import {programsOffline} from './program-offline.js';
import {perksOffline} from './perks-offline.js';
import {travelChanges} from './travel-changes.js';
import {deviceCredentials} from './cloud-storage.js';

const hostOf = url => {try {return new URL(url).hostname;} catch {return '';}};
export function mountStoreAlert(root, {
  stores = {wallet: rewardsOffline(), cards: cardsOffline(), catalogs: programsOffline(), documents: perksOffline()},
  credentials = deviceCredentials(), changes = travelChanges, clock = () => new Date()
} = {}) {
  let url = '', shown = '', records = null, turn = 0, stopped = false;
  function render() {
    let alert = null;
    // A record this cannot read is the wallet's to report, not a reason to
    // stop following the tab.
    try {alert = records && url ? storeAlert({url, ...records, now: clock()}) : null;} catch {alert = null;}
    const next = alert ? JSON.stringify(alert) : '';
    if (next === shown) return;
    shown = next;
    root.replaceChildren(...(alert ? StoreAlertView(alert) : []));
    root.hidden = !alert;
  }
  async function load() {
    const mine = ++turn;
    let next = null;
    try {
      const token = await credentials.get();
      if (token) next = Object.fromEntries(await Promise.all(Object.entries(stores).map(async ([name, store]) => [name, await store.saved(token).catch(() => []) || []])));
    } catch {/* Not connected: there is nothing saved to answer with. */}
    if (stopped || mine !== turn) return;
    records = next; render();
  }
  const watch = changes(load, {resource: 'rewards'});
  credentials.subscribe?.(load);
  load();
  return {
    update(next) {
      if (next === url) return;
      const moved = hostOf(next) !== hostOf(url);
      url = next; render();
      if (moved && url) load();
    },
    refresh: load,
    stop() {stopped = true; watch.close();}
  };
}
