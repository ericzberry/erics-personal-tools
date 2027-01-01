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
export function mountSiteNavigation(page=document){
  const nav=SiteNavigation(sitePages(),{current:page.location.pathname.split('/').pop()});
  page.body.prepend(nav);
  // In the narrow row, or a short window, the page being read stays in sight.
  nav.querySelector('[aria-current]')?.scrollIntoView?.({block:'nearest',inline:'center'});
  return nav;
}
if(globalThis.document?.body?.classList.contains('site-page'))mountSiteNavigation();
