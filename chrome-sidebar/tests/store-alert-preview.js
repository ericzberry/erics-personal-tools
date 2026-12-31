// Local synthetic fixture for the store alert. The header, the strip, the alert
// and their styles are the real modules; the wallet is made up.
import {AppHeader,PageOfferBar,StoreAlertBar,StoreAlertView,Stack} from '../src/components/ui.js';
import {storeAlert} from '../src/store-data.js';
import {fixture,NOW} from './fixtures/stores.js';
const states=[['A credit left','https://www.saksfifthavenue.com/'],['Offers, one not added','https://www.bestbuy.com/'],['A rate with a condition','https://www.delta.com/'],['Only a rate','https://www.wayfair.com/'],['Not a store','https://example.com/']];
const long=fixture();
long.wallet=long.wallet.map(item=>item.name==='Synthetic Platinum'?{...item,name:'Synthetic Reserve Platinum Preferred Business Card'}:item);
long.cards=long.cards.map(item=>item.name==='Synthetic Platinum'?{...item,name:'Synthetic Reserve Platinum Preferred Business Card'}:item);
const root=document.getElementById('states');
for(const [label,url,data=fixture()] of [...states,['A long card name','https://www.saksfifthavenue.com/',long]]){
  const heading=document.createElement('h2');heading.textContent=`Synthetic state · ${label}`;
  heading.style.cssText='font:600 12px/1.4 system-ui;margin:16px 0 8px;color:#666';
  const bar=StoreAlertBar(),alert=storeAlert({url,now:NOW,...data});
  bar.replaceChildren(...(alert?StoreAlertView(alert):[]));bar.hidden=!alert;
  root.append(heading,Stack([AppHeader({}),PageOfferBar(),bar],{style:'border:1px solid #dedfd5;border-radius:10px;overflow:hidden'}));
}
