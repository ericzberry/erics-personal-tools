import {Stack,ToolTitle,Note,Text,Link,ActionGroup,PressRecord} from './ui.js';
export function AttentionView(){return Stack([
  ToolTitle('Needs attention',{actionsId:'attention-actions',statusId:'attention-status'}),
  Stack([],{id:'attention-coverage'}),Stack([],{id:'attention-records'})
]);}
// One thing to do. Pressed, it goes to where that is done; its arrow opens in
// place to what the thing is, how to use it, and the two ways on.
export function AttentionRow({title,subtitle,href,onPress,detail,open,expanded,onToggle}){
  const more=detail.lead||detail.facts.length||detail.url||open;
  return PressRecord({title,subtitle,href,onPress,open:expanded,onToggle,children:more?[Stack([
    ...(detail.lead?[Text(detail.lead,{className:'attention-lead'})]:[]),
    ...detail.facts.map(([label,value])=>Note(`${label}: ${value}`)),
    ...(detail.url||open?[ActionGroup([...(detail.url?[Link('Open website',detail.url)]:[]),...(open?[open]:[])],{compact:true})]:[])],{className:'attention-detail'})]:[]});
}
