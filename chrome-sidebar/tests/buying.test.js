import test from 'node:test';
import assert from 'node:assert/strict';
import {parseBuyingResearch,buyingPlan} from '../src/buying-data.js';
const option=(seller,price,extra={})=>({seller,price,url:`https://${seller.toLowerCase()}.example/p`,shipping:0,condition:'new',...extra});
const cards=[{id:'00000000-0000-4000-8000-000000000001',name:'Synthetic Cash',unit:'cash',base:2,cpp:1,rules:JSON.stringify([{category:'Online shopping',channel:'Any',merchant:'Alpha',rate:10,remaining:null,active:true,condition:'',end:''}]),source:'',checked:'2026-12-01',notes:''}];
test('sellers are ranked by what is paid after the card, and untried savings never move the total',()=>{
  const research=parseBuyingResearch({item:'Synthetic Laptop',category:'Online shopping',options:[
    option('Beta',950,{code:'SAVE100',codeOff:100,codeTerms:'new customers',portal:'Rakuten',portalRate:5}),
    option('Alpha',1000),option('Gamma',700,{condition:'used'}),option('Delta',900,{shipping:80})]});
  const plan=buyingPlan(research,{cards,today:'2026-12-28',perks:[{sentence:'You get 5% off at Beta',source:'Synthetic Cash',merchant:'Beta'}]});
  assert.deepEqual(plan.options.map(o=>[o.seller,o.net]),[['Alpha',900],['Beta',931],['Delta',960.4],['Gamma',686]]);
  assert.equal(plan.options[0].card,'Synthetic Cash');
  assert.deepEqual(plan.options[1].extras,['Try code SAVE100 for $100.00 off: new customers','Start at Rakuten for about 5% ($47.50) back','You get 5% off at Beta (Synthetic Cash)']);
});
test('a result without a seller, a price and a page is not a result',()=>{
  assert.throws(()=>parseBuyingResearch({options:[option('Alpha',0),{seller:'Beta',price:5},option('Gamma',5,{url:'http://gamma.example'})]}),/No current price/);
  assert.equal(buyingPlan(parseBuyingResearch({options:[option('Alpha',10)]})).options[0].card,'');
});
