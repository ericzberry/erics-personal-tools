import {people} from './people.js';
import {travel} from './travel.js';
import {cards,classifyPurchase,researchCard} from './cards.js';
import {finance,readFinanceUpdates} from './finance.js';
import {rewardPrograms} from './programs.js';
import {drive,driveCallback} from './drive.js';
import {calendarRoutes,sweepBirthdays} from './calendar.js';
import {voice} from './voice.js';
import {readTaxDocument} from './taxes.js';
import {taxFigures,readTaxFigures} from './tax-figures.js';
import {personal} from './personal.js';
import {personalImages} from './personal-images.js';
import {health} from './health.js';
import {planning,readPlanning,keepScan,MAX_PLANNING_BYTES} from './planning.js';
import {subscriptions,readSubscriptions,researchSubscriptions} from './subscriptions.js';
import {reminders} from './reminders.js';
import {gifts} from './gifts.js';
import {sizes} from './sizes.js';
import {trips,sweepTrips} from './trips.js';
import {replacements} from './replacements.js';
import {clearing} from './clearing.js';
import {readCapture} from './capture.js';
import {pushSubscriptions, sendTestPush, deliverDueReminders} from './push.js';
import {latestRelease} from './releases.js';
import {storageUsage,sweepStorage} from './quota.js';
import {backupRoutes,sweepBackup,sweepHealthBackup,BACKUP_CRON} from './backup.js';
import {rewardsSettings,researchCardBenefits,readLoyaltyBalances} from './rewards.js';
import {wallet} from './wallet.js';
import {perks,sweepPerks} from './perks.js';
import {researchPurchase} from './purchases.js';
import {aiSettings,savedConnection} from './ai-settings.js';
import {generate,listModels} from './providers.js';
import {discoverRestaurants,readRestaurantRequest} from './restaurants.js';
import {weather} from './weather.js';
const MAX_BYTES = 64 * 1024;
// A record write stays at 64 KB. Only the AI-connection family may be larger,
// because a downscaled statement image travels inline in its request body.
const MAX_AI_BYTES = 1536 * 1024;
const json = (value, status = 200) => Response.json(value, {
  status, headers: {'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'}
});

async function authorized(request, token) {
  if (typeof token !== 'string' || token.length < 32) return false;
  const supplied = request.headers.get('Authorization') || '';
  if (supplied.length > 512) return false;
  const digest = text => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const [a, b] = await Promise.all([digest(supplied), digest(`Bearer ${token}`)]);
  let difference = 0;
  const left = new Uint8Array(a), right = new Uint8Array(b);
  for (let i = 0; i < left.length; i++) difference |= left[i] ^ right[i];
  return difference === 0;
}

async function readValue(request, limit = MAX_BYTES) {
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) {
    throw {status: 415, message: 'Use application/json.'};
  }
  const reader = request.body?.getReader();
  if (!reader) throw {status: 400, message: 'A JSON object is required.'};
  const decoder = new TextDecoder();
  let size = 0, text = '';
  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw {status: 413, message: `Request exceeds ${Math.round(limit / 1024)} KB.`};
    }
    text += decoder.decode(value, {stream: true});
  }
  text += decoder.decode();
  let value;
  try { value = JSON.parse(text); } catch { throw {status: 400, message: 'Invalid JSON.'}; }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw {status: 400, message: 'A JSON object is required.'};
  }
  return JSON.stringify(value);
}

export default {
  // Every hour, because a device is told at its own morning hour and those are
  // spread across time zones. The handler decides who is due; nothing is sent
  // to a device outside the hour it asked for.
  //
  // The calendar sweep rides the same trigger and decides for itself that a
  // month has passed. The two are started separately and neither is awaited by
  // the other: reading a calendar must never be able to hold up, or fail, the
  // morning a phone is waiting for.
  //
  // The quarterly backup has a daily trigger of its own and runs alone in it:
  // it reads every table, and D1 counts each of those reads toward the same
  // per-invocation limit the morning notification needs.
  async scheduled(event, env, ctx) {
    if (event?.cron === BACKUP_CRON) {
      // The health notebook's daily copy follows the quarterly sweep in the
      // same invocation, one after the other, so the two share one query
      // budget in a known order rather than racing for it.
      const log = message => console.log(message);
      ctx.waitUntil(sweepBackup(env, {log}).then(() => sweepHealthBackup(env, {log})));
      return;
    }
    ctx.waitUntil(sweepTrips(env));
    ctx.waitUntil(deliverDueReminders(env, {log: message => console.log(message)}));
    ctx.waitUntil(sweepBirthdays(env, {log: message => console.log(message)}));
    // Cheap, and the only chance to say something before a limit is reached
    // rather than after. It notifies at a threshold crossing and not otherwise.
    ctx.waitUntil(sweepStorage(env, {log: message => console.log(message)}));
    // What the owner's cards give, one product an hour at most and each once a
    // week. It never throws, so a lookup that fails costs nothing beside it.
    ctx.waitUntil(sweepPerks(env, {log: message => console.log(message)}));
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    // The bare hostname is the address a person types; send it to the app
    // rather than answering the 401 that every other unknown path gets.
    if (url.pathname === '/' || url.pathname === '/app') return Response.redirect(`${url.origin}/app/`, 308);
    if (url.pathname.startsWith('/app/')) {
      if (!['GET', 'HEAD'].includes(request.method)) return json({error: 'Method not allowed.'}, 405);
      // Serve the frame without the host's .html canonical redirect so its
      // offline cache entry retains the intended frame policy and URL.
      const assetRequest=url.pathname==='/app/unlocked.html'?new Request(new URL('/app/unlocked',url),request):request;
      const asset = await env.ASSETS.fetch(assetRequest);
      const response = new Response(asset.body, asset);
      response.headers.set('Cache-Control', 'no-cache');
      response.headers.set('X-Content-Type-Options', 'nosniff');
      response.headers.set('Referrer-Policy', 'no-referrer');
      response.headers.set('Content-Security-Policy', `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; frame-ancestors ${['/app/unlocked.html','/app/unlocked'].includes(url.pathname) ? "'self'" : "'none'"}; base-uri 'none'; form-action 'none'`);
      return response;
    }
    if(new URL(request.url).pathname==='/v1/releases/latest'){
      if(request.method!=='GET')return json({error:'Method not allowed.'},405);
      const app = url.searchParams.get('app') || 'chrome-sidebar';
      if (!['chrome-sidebar', 'mobile-app'].includes(app)) return json({error:'Unknown app.'},400);
      try{return await latestRelease(env, app);}catch{return json({error:'Release unavailable.'},503);}
    }
    // The application server's own public key. It is public by design — every
    // subscription is made with it and every push carries it — and the phone
    // needs it before it has anything to authenticate with.
    if (url.pathname === '/v1/push/key') {
      if (request.method !== 'GET') return json({error:'Method not allowed.'}, 405);
      return env.VAPID_PUBLIC_KEY
        ? json({key: env.VAPID_PUBLIC_KEY})
        : json({error:'Push is not configured on this Worker.'}, 503);
    }
    // Google's OAuth redirect arrives with no bearer of this Worker's own, so
    // it is the one route outside the check below. Its single-use `state`,
    // issued here and expiring, is what stands in for one.
    if (url.pathname === '/v1/drive/callback') {
      if (request.method !== 'GET') return json({error: 'Method not allowed.'}, 405);
      return await driveCallback(request, env);
    }
    // Clearing, the focus extension, syncs its settings here. It runs in both
    // Chrome profiles and has content scripts in Gmail, so it carries its own
    // token, CLEARING_TOKEN, which opens these records and nothing else. The
    // owner's full token opens them too.
    if (url.pathname === '/v1/clearing' || url.pathname.startsWith('/v1/clearing/')) {
      if (!await authorized(request, env.CLEARING_TOKEN) && !await authorized(request, env.API_TOKEN)) return json({error: 'Unauthorized.'}, 401);
      try { return await clearing(request, env, readValue, json); }
      catch (error) { return json({error: error.status ? error.message : 'Storage unavailable. Check the D1 binding and schema.'}, error.status || 503); }
    }
    // Extension pages use their host permission. No cross-origin website access is granted.
    if (!await authorized(request, env.API_TOKEN)) return json({error: 'Unauthorized.'}, 401);
    const path = new URL(request.url).pathname;
    try {
      if (path === '/health' && request.method === 'GET') {
        await env.DB.prepare('SELECT id FROM ai_connections LIMIT 1').all();
        return json({ok: true, service: 'erics-tools-api', version: 2});
      }
      const operation=/^\/v1\/ai-connections\/([a-f0-9-]{36})\/(models|test|generate|restaurants|restaurant-intent|card-category|card-research|card-benefits|balance-intake|finance-intake|tax-intake|tax-figures|capture|subscription-intake|subscription-research|purchase-research|planning-intake|planning-scan)$/.exec(path);
      if(operation){
        const [,id,action]=operation;
        if(request.method!==(action==='models'?'GET':'POST'))return json({error:'Method not allowed.'},405);
        const connection=await savedConnection(id,env);
        if(action==='models')return json(await listModels(connection));
        if(action==='planning-scan')return json(await keepScan(connection,request));
        if(action==='planning-intake')return json(await readPlanning(connection,JSON.parse(await readValue(request,MAX_PLANNING_BYTES))));
        const input=JSON.parse(await readValue(request, ['finance-intake','tax-intake','tax-figures','subscription-intake'].includes(action)?MAX_AI_BYTES:MAX_BYTES));
        if(action==='card-category')return json(await classifyPurchase(connection,input));
        if(action==='card-research')return json(await researchCard(connection,input));
        if(action==='purchase-research')return json(await researchPurchase(connection,input));
        if(action==='card-benefits')return json(await researchCardBenefits(connection,input));
        if(action==='balance-intake')return json(await readLoyaltyBalances(connection,input));
        if(action==='subscription-intake')return json(await readSubscriptions(connection,input));
        if(action==='subscription-research')return json(await researchSubscriptions(connection,input));
        if(action==='finance-intake')return json(await readFinanceUpdates(connection,input));
        if(action==='capture')return json(await readCapture(connection,input));
        if(action==='tax-intake')return json(await readTaxDocument(connection,input));
        if(action==='tax-figures')return json(await readTaxFigures(connection,input));
        if(action==='restaurants')return json(await discoverRestaurants(connection,input));
        if(action==='restaurant-intent')return json(await readRestaurantRequest(connection,input));
        return json(await generate(connection,action==='test'?{model:input.model,messages:[{role:'user',content:'Reply with just OK.'}],maxTokens:256}:input));
      }
      if(path==='/v1/storage')return await storageUsage(request,env,json);
      if(path==='/v1/weather')return await weather(request,env,json);
      if(path.startsWith('/v1/drive/'))return await drive(request,env,readValue,json);
      if(path==='/v1/backup'||path.startsWith('/v1/backup/'))return await backupRoutes(request,env,readValue,json);
      if(path.startsWith('/v1/calendar/'))return await calendarRoutes(request,env,readValue,json);
      if(path==='/v1/voice'||path.startsWith('/v1/voice/'))return await voice(request,env,readValue,json);
      if(path==='/v1/rewards/programs'||path.startsWith('/v1/rewards/programs/'))return await rewardPrograms(request,env,readValue,json);
      if(path==='/v1/perks'||path.startsWith('/v1/perks/'))return await perks(request,env,json);
      if(path==='/v1/rewards')return await rewardsSettings(request,env,readValue,json);
      if(path==='/v1/wallet'||path.startsWith('/v1/wallet/'))return await wallet(request,env,readValue,json);
      if(path==='/v1/finance'||path.startsWith('/v1/finance/'))return await finance(request,env,readValue,json);
      if(path==='/v1/personal-images'||path.startsWith('/v1/personal-images/'))return await personalImages(request,env,readValue,json);
      if(path==='/v1/personal'||path.startsWith('/v1/personal/'))return await personal(request,env,readValue,json);
      if(path==='/v1/health'||path.startsWith('/v1/health/'))return await health(request,env,readValue,json);
      if(path==='/v1/planning'||path.startsWith('/v1/planning/'))return await planning(request,env,readValue,json);
      if(path==='/v1/subscriptions'||path.startsWith('/v1/subscriptions/'))return await subscriptions(request,env,readValue,json);
      if(path==='/v1/reminders'||path.startsWith('/v1/reminders/'))return await reminders(request,env,readValue,json);
      if(path==='/v1/gifts'||path.startsWith('/v1/gifts/'))return await gifts(request,env,readValue,json);
      if(path==='/v1/sizes'||path.startsWith('/v1/sizes/'))return await sizes(request,env,readValue,json);
      if(path==='/v1/people'||path.startsWith('/v1/people/'))return await people(request,env,readValue,json);
      if(path==='/v1/tax-figures'||path.startsWith('/v1/tax-figures/'))return await taxFigures(request,env,readValue,json);
      if(path==='/v1/trips'||path.startsWith('/v1/trips/'))return await trips(request,env,readValue,json);
      if(path==='/v1/replacements'||path.startsWith('/v1/replacements/'))return await replacements(request,env,readValue,json);
      if(path==='/v1/push/test'){
        if(request.method!=='POST')return json({error:'Method not allowed.'},405);
        return json(await sendTestPush(env));
      }
      if(path==='/v1/push/subscriptions'||path.startsWith('/v1/push/subscriptions/'))return await pushSubscriptions(request,env,readValue,json);
      if(path==='/v1/cards'||path.startsWith('/v1/cards/'))return await cards(request,env,readValue,json);
      if (path === '/v1/travel' || path.startsWith('/v1/travel/')) return await travel(request, env, readValue, json);
      return await aiSettings(request, env, readValue, json);
    } catch (error) {
      return json({error: error.status ? error.message : 'Storage unavailable. Check the D1 binding and schema.'}, error.status || 503);
    }
  }
};
