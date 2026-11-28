function positive(value){return typeof value==='number'&&Number.isFinite(value)&&value>0}

const dietAliases=new Map([
  ['gf','gluten-free'],['gluten','gluten-free'],
  ['df','dairy-free'],['dairy','dairy-free']
]);

function needs(value){
  const tags=String(value||'').toLowerCase().split(/[,;&]+|\s+and\s+/)
    .map(tag=>tag.trim().replace(/^(gluten|dairy)\s+free$/,'$1-free')).filter(Boolean);
  return [...new Set(tags.map(tag=>dietAliases.get(tag)??tag))].sort();
}

function variant(r,diet){if(!diet.length)return {label:'Standard',ingredients:r.ingredients};let options=[{label:'Gluten-free',tags:['gluten-free'],ingredients:r.gf},{label:'Dairy-free',tags:['dairy-free'],ingredients:r.df},{label:'Gluten-free & dairy-free',tags:['gluten-free','dairy-free'],ingredients:r.gfdf}];if(r.natural==='on')options.unshift({label:'Naturally GF/DF',tags:['gluten-free','dairy-free'],ingredients:r.ingredients});return options.find(v=>v.ingredients?.trim()&&diet.every(t=>v.tags.includes(t)))||null}

function flexNeedsReview(r,a,dietTags){
  const saved=Array.isArray(a.flex)?a.flex:[];
  const groupsById=new Map((r.flex||[]).map(group=>[group.id,group]));
  if(saved.length!==groupsById.size)return true;
  if(saved.some(choice=>!choice||!Array.isArray(choice.lines)||!choice.lines.length||
    !choice.lines.every(line=>groupsById.get(choice.id)?.options.includes(line))))return true;
  if([...groupsById.keys()].some(id=>!saved.some(choice=>choice.id===id)))return true;
  const diet=dietTags.join(',');
  return saved.length>0&&(a.flexDiet??'')!==diet;
}

function requirementSignature(lines,key){
  return JSON.stringify(lines.filter(line=>line.key===key).map(({credit,qty})=>[credit,qty]).sort(([a],[b])=>a.localeCompare(b)));
}

function comparable(value){
 if(Array.isArray(value))return value.map(comparable);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(key=>[key,comparable(value[key])]));
 return value;
}
function same(a,b){return JSON.stringify(comparable(a??null))===JSON.stringify(comparable(b??null))}

function rebase(key,base,local,server){
 if(same(server,base)||same(server,local))return {value:local};
 if(!/^(people|recipes|days|extras)\|/.test(key)||!base||!local||!server)return {conflict:true};
 const merged={...server};
 for(const field of new Set([...Object.keys(base),...Object.keys(local)])){
   if(same(base[field],local[field]))continue;
   if(!same(base[field],server[field])&&!same(server[field],local[field]))return {conflict:true};
   if(Object.hasOwn(local,field))merged[field]=local[field];
   else delete merged[field];
 }
 return {value:merged};
}

function canonicalIngredient(rawKey){
  const [rawName,rawUnit='']=rawKey.split('|');
  const name=rawName.trim().replace(/\s+/g,' ');
  const unit=rawUnit.trim().replace(/\s+/g,' ').toLowerCase();
  const factor=unit==='kg'||unit==='l'?1000:1;
  const displayUnit=unit==='kg'?'g':unit==='l'?'ml':unit;
  return {key:name.toLowerCase()+'|'+displayUnit,name,unit:displayUnit,factor};
}

function allocatePurchase(lines,amount=Infinity){
  const credited=[];
  let remaining=amount;
  for(const line of [...lines].sort((a,b)=>a.day.localeCompare(b.day))){
    const quantity=Math.min(line.qty,remaining);
    if(quantity<=1e-8)break;
    credited.push({line,amount:quantity});
    remaining-=quantity;
  }
  return credited;
}

export {positive, needs, variant, flexNeedsReview, requirementSignature, same, rebase, allocatePurchase, canonicalIngredient};
