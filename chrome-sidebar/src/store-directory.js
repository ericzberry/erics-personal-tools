// Stores the panel knows by their address: the site, the name, what a card
// calls the spending there, and other names an offer or a credit may use.
//
// It is only needed for a store no offer, rate or credit already names, and to
// know what kind of spending an address is. `kind` is what a bonus with a
// requirement is checked against, so "5x on flights booked with the airline"
// is never the answer at a hotel. `no` names a card network the store refuses.
const rows = `
amazon.com|Amazon|Online shopping|goods
walmart.com|Walmart|Online shopping|goods|Walmart+
target.com|Target|Online shopping|goods
costco.com|Costco|Online shopping|goods|Costco Wholesale|amex
samsclub.com|Sam's Club|Online shopping|goods
bestbuy.com|Best Buy|Online shopping|goods
apple.com|Apple|Online shopping|goods|Apple Store
ebay.com|eBay|Online shopping|goods
etsy.com|Etsy|Online shopping|goods
wayfair.com|Wayfair|Online shopping|goods
homedepot.com|The Home Depot|Online shopping|goods|Home Depot
lowes.com|Lowe's|Online shopping|goods
ikea.com|IKEA|Online shopping|goods
westelm.com|West Elm|Online shopping|goods
potterybarn.com|Pottery Barn|Online shopping|goods
williams-sonoma.com|Williams Sonoma|Online shopping|goods|Williams-Sonoma
crateandbarrel.com|Crate & Barrel|Online shopping|goods|Crate and Barrel
dell.com|Dell|Online shopping|goods|Dell Technologies
nike.com|Nike|Online shopping|goods
adidas.com|adidas|Online shopping|goods
lululemon.com|lululemon|Online shopping|goods
gap.com|Gap|Online shopping|goods
jcrew.com|J.Crew|Online shopping|goods
sephora.com|Sephora|Online shopping|goods
ulta.com|Ulta Beauty|Online shopping|goods|Ulta
staples.com|Staples|Online shopping|goods
chewy.com|Chewy|Online shopping|goods
saksfifthavenue.com|Saks Fifth Avenue|Department stores|goods|Saks
nordstrom.com|Nordstrom|Department stores|goods
nordstromrack.com|Nordstrom Rack|Department stores|goods
bloomingdales.com|Bloomingdale's|Department stores|goods
macys.com|Macy's|Department stores|goods
neimanmarcus.com|Neiman Marcus|Department stores|goods
bergdorfgoodman.com|Bergdorf Goodman|Department stores|goods
kohls.com|Kohl's|Department stores|goods
cvs.com|CVS|Drugstores|drugstore|CVS Pharmacy
walgreens.com|Walgreens|Drugstores|drugstore
instacart.com|Instacart|Groceries|grocery
wholefoodsmarket.com|Whole Foods Market|Groceries|grocery|Whole Foods
freshdirect.com|FreshDirect|Groceries|grocery|Fresh Direct
kroger.com|Kroger|Groceries|grocery
safeway.com|Safeway|Groceries|grocery
stopandshop.com|Stop & Shop|Groceries|grocery
wegmans.com|Wegmans|Groceries|grocery
doordash.com|DoorDash|Dining|dining
ubereats.com|Uber Eats|Dining|dining|Uber
grubhub.com|Grubhub|Dining|dining
seamless.com|Seamless|Dining|dining
trycaviar.com|Caviar|Dining|dining
starbucks.com|Starbucks|Dining|dining
dunkindonuts.com|Dunkin'|Dining|dining|Dunkin
resy.com|Resy|Dining|dining
opentable.com|OpenTable|Dining|dining
fiveguys.com|Five Guys|Dining|dining
thecheesecakefactory.com|The Cheesecake Factory|Dining|dining|Cheesecake Factory
goldbelly.com|Goldbelly|Dining|dining
uber.com|Uber|Transit|rides
lyft.com|Lyft|Transit|rides
delta.com|Delta Air Lines|Travel|flight|Delta
united.com|United Airlines|Travel|flight|United
aa.com|American Airlines|Travel|flight
southwest.com|Southwest Airlines|Travel|flight|Southwest
jetblue.com|JetBlue|Travel|flight|JetBlue Airways
alaskaair.com|Alaska Airlines|Travel|flight
hilton.com|Hilton|Travel|hotel
marriott.com|Marriott|Travel|hotel|Marriott Bonvoy
hyatt.com|Hyatt|Travel|hotel|World of Hyatt
ihg.com|IHG|Travel|hotel
fourseasons.com|Four Seasons|Travel|hotel
airbnb.com|Airbnb|Travel|hotel
vrbo.com|Vrbo|Travel|hotel
hotels.com|Hotels.com|Travel|hotel
booking.com|Booking.com|Travel|hotel
expedia.com|Expedia|Travel|agency
hertz.com|Hertz|Travel|car
avis.com|Avis|Travel|car
nationalcar.com|National Car Rental|Travel|car
enterprise.com|Enterprise Rent-A-Car|Travel|car|Enterprise
sixt.com|SIXT|Travel|car
turo.com|Turo|Travel|car
amtrak.com|Amtrak|Travel|train
ticketmaster.com|Ticketmaster|Entertainment|tickets
stubhub.com|StubHub|Entertainment|tickets
seatgeek.com|SeatGeek|Entertainment|tickets
fandango.com|Fandango|Entertainment|tickets
netflix.com|Netflix|Entertainment|streaming
hulu.com|Hulu|Entertainment|streaming
disneyplus.com|Disney+|Entertainment|streaming|Disney Plus
peacocktv.com|Peacock|Entertainment|streaming
hbomax.com|HBO Max|Entertainment|streaming
spotify.com|Spotify|Entertainment|streaming
equinox.com|Equinox|Other|fitness|Equinox+
soul-cycle.com|SoulCycle|Other|fitness
onepeloton.com|Peloton|Online shopping|goods
ouraring.com|Oura|Online shopping|goods|Oura Ring
adobe.com|Adobe|Other|software`;
export const STORES = Object.freeze(rows.trim().split('\n').map(line => {
  const [domain, name, category, kind, alias = '', no = ''] = line.split('|');
  return Object.freeze({domain, name, category, kind, names: alias ? [name, alias] : [name], no});
}));
