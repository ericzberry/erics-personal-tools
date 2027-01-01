import {CAPABILITIES,APP_AREAS,areaForCapability} from './capabilities.js';
import {SiteNavigation} from './components/site-navigation.js';
const SETTINGS_ICON='M4 7h9 M17 7h3 M15 5v4 M4 17h3 M11 17h9 M9 15v4';
const pageFile=href=>href.split('?')[0];
// Every capability with a page of its own, under the area it belongs to. Read
// from the registry, so a new page is in the sidebar without being added here.
export function sitePages(){
  const groups=APP_AREAS.map(area=>{
    const place=id=>{const at=area.views.indexOf(id);return at<0?area.views.length:at;};
    return {label:area.label,pages:CAPABILITIES.filter(c=>c.href&&areaForCapability(c.id).id===area.id)
      .sort((a,b)=>place(a.id)-place(b.id)).map(({label,href,icon})=>({label,href,icon,file:pageFile(href)}))};
  }).filter(group=>group.pages.length);
  return [...groups,{label:'Settings',pages:[{label:'Settings',href:'settings.html',file:'settings.html',icon:SETTINGS_ICON}]}];
}
// `sidepanel.html?area=money` was how a tab once opened an area: the panel's
// narrow column in a wide window, offering to read a page beside it that is not
// there. A tab still at that address — restored, or bookmarked — goes to the
// area's own full page. Only a tab: Chrome answers getCurrent with nothing in
// the side panel, which really does sit beside a page.
export async function fullPageForTab(search,api=globalThis.chrome){
  const area=APP_AREAS.find(a=>a.id===new URLSearchParams(search).get('area'));
  if(!area||!await api?.tabs?.getCurrent?.())return '';
  return CAPABILITIES.find(c=>c.id===area.default)?.href||sitePages().find(group=>group.label===area.label)?.pages[0]?.href||'';
}
export function mountSiteNavigation(page=document){
  const nav=SiteNavigation(sitePages(),{current:page.location.pathname.split('/').pop()});
  page.body.prepend(nav);
  // In the narrow row, or a short window, the page being read stays in sight.
  nav.querySelector('[aria-current]')?.scrollIntoView?.({block:'nearest',inline:'center'});
  return nav;
}
if(globalThis.document?.body?.classList.contains('site-page'))mountSiteNavigation();
