import {Stack,ToolTitle,Note,Text,Link,ActionGroup,ExpandableRecord} from './ui.js';
export function AttentionView(){return Stack([
  ToolTitle('Needs attention',{actionsId:'attention-actions',statusId:'attention-status'}),
  Stack([],{id:'attention-coverage'}),Stack([],{id:'attention-records'})
]);}
// One thing to do. Closed, it says what and where it comes from; pressed, it
// opens in place to what the thing is, how to use it, and the two ways on.
export function AttentionRow({title,subtitle,detail,open,expanded,onToggle}){
  return ExpandableRecord({title,subtitle,open:expanded,onToggle,children:[Stack([
    ...(detail.lead?[Text(detail.lead,{className:'attention-lead'})]:[]),
    ...detail.facts.map(([label,value])=>Note(`${label}: ${value}`)),
    ActionGroup([...(detail.url?[Link('Open website',detail.url)]:[]),open],{compact:true})],{className:'attention-detail'})]});
}
