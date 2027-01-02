import {readFile, mkdir, cp, rm, stat} from 'node:fs/promises';
const manifest = JSON.parse(await readFile(new URL('./public/app/manifest.webmanifest', import.meta.url)));
const {version} = JSON.parse(await readFile(new URL('./package.json', import.meta.url)));
for (const file of ['app.js','releases.js','styles.css','sw.js','index.html','push.js','push-bridge.js','icon-192.png','icon-512.png']) await readFile(new URL(`./public/app/${file}`, import.meta.url));
if (manifest.version !== version) throw Error('Manifest version mismatch');
for (const file of ['releases.js', 'sw.js', 'index.html']) {
  if (!(await readFile(new URL(`./public/app/${file}`, import.meta.url), 'utf8')).includes(version)) throw Error(`Version missing from ${file}`);
}
await rm(new URL('./dist/', import.meta.url), {recursive: true, force: true});
await mkdir(new URL('./dist/', import.meta.url), {recursive: true});
await cp(new URL('./public/', import.meta.url), new URL('./dist/', import.meta.url), {recursive: true});
console.log(`Built Eric’s Tools ${version}`);

const shared=['search-data.js','search.js','components/search.js','perk-data.js','card-value.js','perks-offline.js','buying-data.js','info-data.js','info.js','components/info.js','components/areas.js','people-data.js','people-offline.js','people.js','components/people.js','trip-data.js','trips-offline.js','trips.js','components/trips.js','components/trips.css','subscription-data.js','recurring-data.js','subscriptions-offline.js','subscriptions.js','ai-connection.js','components/subscriptions.js','attention-data.js','attention-detail.js','attention-place.js','benefit-setup.js','attention.js','components/attention.js','components/tokens.css','components/status.css','components/tabs.css','components/charts.css','components/charts.js','rewards-tool.js','rewards-data.js','balance-data.js','credit-data.js','rate-data.js','loyalty-sites.js','rewards-offline.js','wallet-data.js','wallet-offline.js','reward-opportunities.js','points-data.js','program-data.js','program-offline.js','secret-vault.js','idle-session.js','auto-unlock.js','components/rewards.js','components/select.js','components/select.css','components/upload.css','cards.js','card-data.js','cards-offline.js','components/cards.js','components/cards.css','purchase-data.js','purchase-advisor.js','components/purchase-advisor.js','components/advisor.css','restaurant-search.js','restaurant-data.js','restaurant-ranking.js','reservation-availability.js','restaurant-history.js','restaurants.js','components/restaurant-views.js','components/workspace.css','travel.js','travel-data.js','travel-offline.js','offline-resource.js','offline-storage.js','private-resources.js','capabilities.js','data-library.js','cloud-storage.js','money.js','components/ui.js','components/travel.js','components/travel.css','finance.js','finance-data.js','ubs-funds.js','finance-offline.js','firm-history.js','components/finance.js','components/finance-overview.js','components/finance.css','planning.js','planning-data.js','planning-document.js','planning-offline.js','components/planning.js','components/planning.css','account-sites.js','pdf-text.js','pdf-crypt.js','pdf-unlock.js','statement-text.js','finance-page-read.js','components/file-drop.js','personal.js','personal-data.js','document-image.js','personal-offline.js','components/personal.js','health.js','health-data.js','health-offline.js','pdf-write.js','xlsx-write.js','components/health.js','components/health.css','reminders.js','reminder-data.js','reminders-offline.js','components/reminders.js','components/reminders.css','home.js','components/home.js','components/home.css','weather.js','weather-data.js','gifts.js','gift-data.js','gifts-offline.js','public-url.js','components/gifts.js','components/gifts.css','sizes.js','size-data.js','sizes-offline.js','components/sizes.js','replacements.js','replacement-data.js','replacements-offline.js','components/replacements.js','components/replacements.css','components/sizes.css','capture.js','capture-data.js','capture-stores.js','components/capture.js','components/capture.css','taxes.js','tax-data.js','tax-history-data.js','tax-history-offline.js','tax-history.js','components/tax-history.js','components/taxes.js','components/taxes.css','vault-gate.js','components/vault.js','components/vault.css','components/capabilities.js','components/capabilities.css'];
for (const file of shared) {
  const target = new URL(`./dist/app/shared/${file}`, import.meta.url);
  await mkdir(new URL('./', target), {recursive:true});
  await cp(new URL(`../chrome-sidebar/src/${file}`, import.meta.url), target);
}
// statement-text.js reaches the spreadsheet reader at ../vendor/, which from
// dist/app/shared/ means dist/app/vendor/. `vendor/` is not in Git, so a
// checkout without it copies nothing here rather than failing the build — the
// same thing the extension build does with that directory. Reading a
// spreadsheet is one input among several, and the reader's absence must not
// hold back a release of everything else.
const vendor=new URL('../chrome-sidebar/vendor/',import.meta.url);
if(await stat(vendor).catch(()=>null))await cp(vendor,new URL('./dist/app/vendor/',import.meta.url),{recursive:true,force:true});
else console.warn('No chrome-sidebar/vendor/ in this checkout — the build carries on without it.');
await mkdir(new URL('./dist/app/data/',import.meta.url),{recursive:true});
await cp(new URL('../chrome-sidebar/config/rankings-2026.json',import.meta.url),new URL('./dist/app/data/rankings-2026.json',import.meta.url));
