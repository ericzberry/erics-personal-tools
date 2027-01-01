import * as UI from './ui.js';
import {PERSONAL_CATEGORIES} from '../personal-data.js';
import {DOCUMENT_IMAGE_TYPES} from '../document-image.js';
const {Stack,Note,Notice,Button,ActionGroup,Disclosure,SettingsGroup,FormField,FindField,UploadField,AttachmentCard,DocumentImage,Form,GroupTitle,Section,ToolTitle}=UI;
// One side of a document: the place to drop its photo until there is one, then
// the photo itself. Both are here and the tool shows whichever applies.
const ImageSlot=(side,label)=>Stack([
  UploadField({id:`personal-${side}-drop`,inputId:`personal-${side}-file`,statusId:`personal-${side}-status`,label,formats:'JPEG, PNG or WebP',accept:DOCUMENT_IMAGE_TYPES.join(','),status:''}),
  Stack([],{id:`personal-${side}-image`,hidden:true})
]);
export const PersonalImageCard=({side,detail,src,onRemove})=>[AttachmentCard({label:side,detail,onRemove}),DocumentImage({src,label:side,captioned:false})];
export const PersonalImages=images=>Stack(images.map(DocumentImage),{className:'document-images'});
export function PersonalView(){
  return Stack([
    ToolTitle('Personal information',{actionsId:'personal-actions',statusId:'personal-status'}),
    SettingsGroup({title:'Expiring soon',level:2,children:[Stack([],{id:'personal-expiring'})]}),
    SettingsGroup({title:'Your records',level:2,children:[
      FindField({id:'personal-search',label:'Find a record',placeholder:'Name, category, person…'}),
      Stack([],{id:'personal-list',className:'travel-list'})
    ]}),
    Disclosure('Add or edit a record',[
      Form([
        UI.Strong('New record',{id:'personal-editor-title'}),
        FormField({id:'personal-category',label:'Category',kind:'select',options:PERSONAL_CATEGORIES.map(text=>({text,value:text}))}),
        FormField({id:'personal-label',label:'Record name',kind:'text',placeholder:'e.g. Passport'}),
        FormField({id:'personal-person',label:'Who this is about (optional)',kind:'text',placeholder:'e.g. Eric'}),
        FormField({id:'personal-hint',label:'Hint shown in the list (optional)',kind:'text',placeholder:'e.g. ends 7781'}),
        FormField({id:'personal-expires',label:'Expires (optional)',kind:'date'}),
        ImageSlot('front','Front or photo page'),
        ImageSlot('back','Back (optional)'),
        FormField({id:'personal-value',label:'Protected number or text',kind:'textarea',rows:2}),
        FormField({id:'personal-notes',label:'Protected notes (optional)',kind:'textarea',rows:3}),
        Note('',{id:'personal-value-state',role:'status',hidden:true}),
        Notice('',{id:'personal-form-status',role:'status'}),
        ActionGroup([Button('Save record',{id:'personal-save',variant:'primary',type:'submit'}),Button('Cancel edit',{id:'personal-cancel',variant:'secondary'})])
      ],{id:'personal-form',className:'form-stack'})
    ],{id:'personal-editor'}),
  ],{className:'personal-records'});
}
export function PersonalGroup(category,rows){
  return Section([GroupTitle(category,{className:'record-group-title'}),...rows],{className:'record-group'});
}
