import {Stack,FindField,Button,RecordRow,RecordGroup,RowAction,RowLink,Note,ActionGroup,OPEN_GLYPH,COPY_GLYPH,SHOW_GLYPH,HIDE_GLYPH,Notice} from './ui.js';
import {SavedValue} from './info.js';
import {SEARCH_SHOWN} from '../search-data.js';
// One field over every screen, and what it finds in place of the screen while
// there is something typed in it.
export const SearchView=()=>Stack([
  FindField({id:'search-all',label:'Search everything',placeholder:'Search everything'}),
  Notice('',{id:'search-status'}),
  Stack([],{id:'search-results',className:'search-results',hidden:true})
],{id:'search',className:'travel-wallet search-everything'});
// A number is the largest thing on its row with Copy at its end (UI-58). One
// that is sealed or not on this device is behind Show, and Copy works on it
// without showing it.
export function SearchResults(groups,{onOpen,onCopy,onShow,onHide,onMore,onUnlock=null,shown=new Map(),expanded=new Set(),locked=false}){
  const row=item=>{
    const value=item.value||shown.get(item.id)||'';
    return RecordRow({title:item.title,detail:item.detail,figure:item.figure,
      actions:[...(item.reveal?[value?RowAction(HIDE_GLYPH,`Hide the number for ${item.title}`,()=>onHide(item))
          :RowAction(SHOW_GLYPH,`Show the number for ${item.title}`,()=>onShow(item)),
        ...(value?[]:[RowAction(COPY_GLYPH,`Copy the number for ${item.title}`,()=>onCopy(item))])]:[]),
        // A perk or an offer is used on its own page; everything else is opened
        // in the tool that keeps it.
        item.url?RowLink(OPEN_GLYPH,`Open the page for ${item.title}`,item.url):RowAction(OPEN_GLYPH,`Open ${item.title}`,()=>onOpen(item))],
      extra:[value?SavedValue(value,`number for ${item.title}`,()=>onCopy(item)):null]});
  };
  const more=group=>{const button=Button(`${group.rows.length-SEARCH_SHOWN} more`,{variant:'subtle',size:'compact'});button.addEventListener('click',()=>onMore(group.key));return ActionGroup([button],{compact:true});};
  const unlock=()=>{const button=Button('Unlock',{variant:'secondary',size:'compact'});button.addEventListener('click',onUnlock);return RecordRow({title:'Personal records are locked',actions:[button]});};
  return [
    ...groups.map(group=>{const open=expanded.has(group.key)||group.rows.length<=SEARCH_SHOWN+1;
      return RecordGroup(group.title,[...(open?group.rows:group.rows.slice(0,SEARCH_SHOWN)).map(row),...(open?[]:[more(group)])]);}),
    ...(groups.length?[]:[Note('Nothing saved matches.')]),
    ...(locked&&onUnlock?[unlock()]:[])];
}
