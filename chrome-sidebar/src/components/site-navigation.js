import {Stack,Section,Label,Strong,Glyph,Link} from './ui.js';
// The full-page app's sidebar: every page, always visible, grouped by the same
// areas the side panel uses. Links open in place, so the tab is the app.
const PageLink=({label,href,icon},current)=>{
  const link=Link('',href,{target:null,rel:null,className:'site-link','aria-current':current?'page':null});
  link.append(Glyph(icon,{size:18}),Label(label));
  return link;
};
export function SiteNavigation(groups,{current=''}={}){
  const nav=Section([
    Stack([Strong('eb',{className:'site-monogram'}),Strong('ericberry',{className:'site-name'})],{className:'site-brand'}),
    ...groups.map(({label,pages})=>Stack([
      // A group of one is its own name.
      pages.length>1?Strong(label,{className:'site-group-title'}):null,
      ...pages.map(page=>PageLink(page,page.file===current))
    ],{className:'site-group'}))
  ],{className:'site-navigation',role:'navigation','aria-label':'Tools'});
  return nav;
}
