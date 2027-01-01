import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {parseHTML} from 'linkedom';
import {CAPABILITIES,APP_AREAS} from '../src/capabilities.js';
import {sitePages,fullPageForTab} from '../src/site-navigation.js';
import {SiteNavigation} from '../src/components/site-navigation.js';
const root=new URL('../',import.meta.url);
const html=name=>readFileSync(new URL(name,root),'utf8');

test('the full-page sidebar lists every page once, and Settings last',()=>{
  const hrefs=sitePages().flatMap(group=>group.pages.map(page=>page.href));
  assert.deepEqual([...hrefs].sort(),[...CAPABILITIES.map(c=>c.href),'settings.html'].sort());
  assert.equal(new Set(hrefs).size,hrefs.length);
  assert.equal(hrefs.at(-1),'settings.html');
});

test('every full page carries the sidebar, and none carries a drop-down in its place',()=>{
  // The panel itself, the passkey window, and two redirects are not full pages.
  const apart=new Set(['sidepanel.html','unlock.html','cards.html','advisor.html']);
  const pages=readdirSync(root).filter(name=>name.endsWith('.html')&&!apart.has(name));
  assert.deepEqual(pages.sort(),[...new Set(sitePages().flatMap(g=>g.pages.map(p=>p.file)))].sort());
  for(const name of pages){
    assert.match(html(name),/<body class="[^"]*\bsite-page\b/,name);
    assert.match(html(name),/src\/site-navigation\.js/,name);
    assert.match(html(name),/components\/site-navigation\.css/,name);
  }
  for(const name of readdirSync(new URL('src/',root)).filter(n=>n.endsWith('-page.js')))
    assert.doesNotMatch(html(`src/${name}`),/CapabilityPicker/,name);
});

test('links open in the same tab and mark the page being read',()=>{
  const {document}=parseHTML('<html><body></body></html>');globalThis.document=document;
  const nav=SiteNavigation(sitePages(),{current:'finance.html'});
  const links=[...nav.querySelectorAll('a')],current=links.filter(a=>a.getAttribute('aria-current')==='page');
  assert.deepEqual(current.map(a=>a.textContent),['Net worth']);
  assert.ok(links.every(a=>!a.hasAttribute('target')&&a.textContent&&a.querySelector('svg')));
  assert.equal(nav.querySelector('select'),null);
});

test('a tab at an old area address goes to the full page, and the side panel never does',async()=>{
  const tab={tabs:{getCurrent:async()=>({id:7})}},panel={tabs:{getCurrent:async()=>undefined}};
  assert.equal(await fullPageForTab('?area=money',tab),'finance.html');
  const files=new Set(readdirSync(root).filter(name=>name.endsWith('.html')));
  for(const {id} of APP_AREAS)assert.ok(files.has((await fullPageForTab(`?area=${id}`,tab)).split('?')[0]),id);
  assert.equal(await fullPageForTab('?area=money',panel),'','beside a page, the panel stays the panel');
  assert.equal(await fullPageForTab('',tab),'');
  assert.equal(await fullPageForTab('?area=https://example.invalid',tab),'');
  assert.equal(await fullPageForTab('?area=money',undefined),'');
});
