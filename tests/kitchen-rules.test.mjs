import test from 'node:test';
import assert from 'node:assert/strict';
import {positive, needs, variant, flexNeedsReview, requirementSignature, rebase, allocatePurchase, canonicalIngredient} from '../kitchen-rules.mjs';

test('diet aliases retain unknown needs and mixed diets require a single compatible variant',()=>{
  const recipe={ingredients:'standard',gf:'gf',df:'df'};
  const mixed=needs('gluten free and dairy free');
  assert.deepEqual(mixed,['dairy-free','gluten-free']);
  assert.equal(variant(recipe,mixed),null);
  assert.equal(variant({...recipe,gfdf:'combined'},mixed).ingredients,'combined');
  assert.equal(variant({...recipe,natural:'on'},mixed).ingredients,'standard');
  assert.equal(variant(recipe,needs('nut allergy')),null);
  assert.equal(variant(recipe,needs('gf')).ingredients,'gf');
  assert.equal(variant(recipe,needs('df')).ingredients,'df');
});

test('flex review detects outdated groups, choices and dietary requirements',()=>{
  const line='200 | g | Carrots';
  const recipe={flex:[{id:'veg',options:[line]}]};
  const day={flex:[{id:'veg',lines:[line]}],flexDiet:'gluten-free'};
  assert.equal(flexNeedsReview(recipe,day,['gluten-free']),false);
  assert.equal(flexNeedsReview(recipe,day,['dairy-free','gluten-free']),true);
  assert.equal(flexNeedsReview({flex:[]},day,['gluten-free']),true);
  assert.equal(flexNeedsReview({flex:[{id:'veg',options:['200 | g | Peas']}]},day,['gluten-free']),true);
  assert.equal(flexNeedsReview(recipe,{...day,flexDiet:undefined},['gluten-free']),true);
  assert.equal(flexNeedsReview(recipe,{flex:[]},[]),true);
});

const lines=[
  {key:'rice|g',day:'2026-11-29',credit:'later',qty:200},
  {key:'rice|g',day:'2026-11-28',credit:'earlier',qty:100}
];

test('partial credits allocate to earlier days and never exceed demand',()=>{
  assert.deepEqual(allocatePurchase(lines,150),[
    {line:lines[1],amount:100},{line:lines[0],amount:50}
  ]);
  assert.equal(allocatePurchase(lines,400).reduce((total, entry)=>total+entry.amount,0),300);
  assert.deepEqual(allocatePurchase(lines,0),[]);
});

test('shopping tick signatures depend on demand and are stable across ordering',()=>{
  const signature=requirementSignature(lines,'rice|g');
  assert.equal(requirementSignature([...lines].reverse(),'rice|g'),signature);
  assert.notEqual(requirementSignature([{...lines[0],qty:101},lines[1]],'rice|g'),signature);
  assert.notEqual(requirementSignature([{...lines[0],credit:'new recipe'},lines[1]],'rice|g'),signature);
});

test('known disjoint shared edits merge and conflicting edits or deletes are detected',()=>{
  const base={name:'Pork chops',favourite:false};
  assert.deepEqual(rebase('recipes|r',base,{...base,name:'Pork'},{...base,favourite:true}),{value:{name:'Pork',favourite:true}});
  assert.deepEqual(rebase('recipes|r',base,{...base,name:'Pork'},{...base,name:'Chops'}),{conflict:true});
  assert.deepEqual(rebase('recipes|r',base,{...base,favourite:true},null),{conflict:true});
  assert.deepEqual(rebase('checks|bought',100,150,120),{conflict:true});
});

test('positive quantities reject blank, non-numeric, zero and infinite stored values',()=>{
  for(const value of ['', '1',null,undefined,0,-1,Infinity,NaN])assert.equal(positive(value),false);
  assert.equal(positive(0.5),true);
});

test('metric grouping preserves qualifiers and gives a reversible unit factor',()=>{
  assert.deepEqual(canonicalIngredient('  Potato  |KG'),{key:'potato|g',name:'Potato',unit:'g',factor:1000});
  assert.equal(canonicalIngredient('potato|g').key,'potato|g');
  assert.notEqual(canonicalIngredient('GF Flour|g').key,canonicalIngredient('flour|g').key);
  assert.equal(canonicalIngredient('Milk|L').key,'milk|ml');
  assert.equal(canonicalIngredient('Milk|pint').factor,1);
});
