// Where a benefit that still has to be set up is set up.
//
// American Express gives none of its benefits an address. Enrolling is a panel
// its benefits page opens for the card selected there, and that page opens on
// whichever card it likes, including a canceled one. So its benefits name the
// issuer as well as the page: a host that can work a tab (`openSetup` in
// `card-update.js`) goes all the way, and one that cannot opens the page.
import {httpsOnly} from './rewards-data.js';
export const AMEX_BENEFITS='https://global.americanexpress.com/card-benefits/view-all';
const AMEX=/american ?express|\bamex\b|morgan stanley (?:platinum|blue cash)/i;
export function setupTarget(entry,card=null){
  const amex=AMEX.test([card?.source,card?.name,card?.url,entry.source,entry.url].filter(Boolean).join(' '));
  return {name:entry.name,digits:card?.secretHint||'',card:card?.name||'',issuer:amex?'amex':'',
    url:amex?AMEX_BENEFITS:httpsOnly(entry.url)||httpsOnly(card?.url)};
}
