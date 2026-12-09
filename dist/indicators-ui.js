'use strict';

const $ = id => document.getElementById(id);
const make = (tag, text, cls) => {
  const node=document.createElement(tag);
  if(text!==undefined&&text!==null)node.textContent=text;
  if(cls)node.className=cls;
  return node;
};
const catalog=window.TB_FAMILIES;
const years=window.TB_RELEASE.years.map(r=>Number(r.year)).sort((a,b)=>a-b);
const topicById=new Map(catalog.topics.map(t=>[t.id,t]));
const topicRank=new Map(catalog.stages.map((s,i)=>[s,i]));
const allFamilies=new Map((catalog.families||[]).map(f=>[f.id,f]));
const loadedTopics=new Set();
const loadingTopics=new Map();
const detailsLoading=new Map();
const selected=new Map();
const filters={tier:'core',stage:'',topic:'',section:'',sector:'',sex:'',cohort:'',population:'',unit:'',level:'',from:'',to:'',search:''};
let filtered=[],page=0;
const pageSize=60;
const nf=new Intl.NumberFormat('en-IN');
const measureSlug=id=>({core_treatment_success_pct:'treatment-success',core_notifications:'tb-notifications',core_tb_case_reporting_rate:'notification-rate'}[id]||id);
const measureHref=id=>'measures/'+measureSlug(id)+'/index.html';

function normalized(text){
 let value=String(text||'').toLowerCase().replace(/paediatric/g,'pediatric').replace(/[_\W]+/g,' ').trim();
 for(const [pattern,replacement] of catalog.synonyms||[])value=value.replace(new RegExp(pattern,'gi'),replacement);
 return value.replace(/\s+/g,' ');
}
function expandedQuery(query){
 // Acronyms route to their subject; the literal acronym need not appear in a measure name.
 const aliases={pmdt:'drug resistant',ppsa:'private',plhiv:'hiv',tpt:'preventive treatment'};
 const text=String(query||'').replace(/\b(pmdt|ppsa|plhiv|tpt)\b/gi,word=>aliases[word.toLowerCase()]);
 return normalized(text).split(' ').filter(Boolean);
}
function reportLabel(y){return String(y)}
function linkedYearParams(params){
 const from=Number(params.get('from')||params.get('fromYear')||'');
 const to=Number(params.get('to')||params.get('toYear')||'');
 if(years.includes(from))filters.from=String(from);
 if(years.includes(to))filters.to=String(to);
}
function loadTopic(topicId){
 if(loadedTopics.has(topicId))return Promise.resolve();
 if(loadingTopics.has(topicId))return loadingTopics.get(topicId);
 const topic=topicById.get(topicId);
 const filename=topic?.file||catalog.catalog?.find(item=>item.id===topicId)?.file;
 if(!filename){loadedTopics.add(topicId);return Promise.resolve()}
 const promise=new Promise((resolve,reject)=>{
  const script=make('script');script.src='assets/'+filename;
  script.onload=()=>{
   const rows=window.TB_FAMILY_INDEX?.[topicId]||[];
   for(const family of rows)allFamilies.set(family.id,family);
   loadedTopics.add(topicId);loadingTopics.delete(topicId);resolve();
  };
  script.onerror=()=>{loadingTopics.delete(topicId);reject(new Error('Could not load '+topic.name+' measures.'))};
  document.head.append(script);
 });
 loadingTopics.set(topicId,promise);return promise;
}
function loadSourceAsset(file){
 if(!file)return Promise.reject(new Error('Source file is unavailable.'));
 if(!detailsLoading.has(file)){
  const promise=new Promise((resolve,reject)=>{
   const script=make('script');script.src='assets/'+file;script.onload=resolve;
   script.onerror=()=>{detailsLoading.delete(file);reject(new Error('Could not open '+file));};
   document.head.append(script);
  });
  detailsLoading.set(file,promise);
 }
 return detailsLoading.get(file);
}
async function loadFamilyDetail(family){
 await loadSourceAsset(family.detail);
 const result=window.TB_FAMILY_DETAILS?.[family.id];
 if(!result)throw new Error('Missing source metadata for '+family.label);
 return result;
}
async function loadDistrictDetail(family){
 await loadSourceAsset(family.districtDetail);
 const rows=window.TB_FAMILY_DISTRICTS?.[family.id];
 if(!rows)throw new Error('Missing district rows for '+family.label);
 return rows;
}
function populateYearSelect(select,allowBlank=true){
 select.replaceChildren();if(allowBlank)select.add(new Option('Any year',''));
 for(const y of years)select.add(new Option(reportLabel(y),String(y)));
}
for(const id of ['from-year','to-year','export-from','export-to'])populateYearSelect($(id));
for(const topic of [...catalog.topics].sort((a,b)=>topicRank.get(a.stage)-topicRank.get(b.stage)||a.name.localeCompare(b.name)))
 $('subject').add(new Option(topic.name,topic.id));

function makePathway(){
 const labels={find:'FIND',test:'TEST',treat:'TREAT',outcome:'OUTCOMES',prevent:'PREVENT','cross-cutting':'CROSS-CUTTING',population:'POPULATION GROUPS',programme:'PROGRAMME'};
 const container=$('pathway');
 for(const stage of catalog.stages){const section=make('div',null,'path-stage '+stage),button=make('button',labels[stage]||stage);button.type='button';button.dataset.stage=stage;button.onclick=()=>{filters.stage=stage;filters.topic='';filters.section='';$('subject').value='';updateSections();filtersChanged()};section.append(button);container.append(section)}
 const subjects=$('subject-links');for(const topic of [...catalog.topics].sort((a,b)=>topicRank.get(a.stage)-topicRank.get(b.stage)||a.name.localeCompare(b.name))){const button=make('button',topic.name);button.type='button';button.dataset.topic=topic.id;button.onclick=()=>setTopic(topic.id);subjects.append(button)}
}
function setTopic(id){filters.stage='';$('subject').value=id;filters.topic=id;filters.section='';updateSections();filtersChanged(true)}
function updateSections(){
 const topic=topicById.get(filters.topic),select=$('section'),keep=filters.section,nav=$('section-nav');
 select.replaceChildren(new Option('All sections',''));
 nav.replaceChildren();
 if(topic)for(const section of topic.subtopics||[]){const count=[...allFamilies.values()].filter(f=>f.topic===filters.topic&&f.sub===section.id&&familyMatches(f,true)).length;select.add(new Option(section.name+' ('+nf.format(count)+' measures)',section.id));const button=make('button',section.name+' · '+nf.format(count)+' measures','section-link');button.type='button';button.dataset.section=section.id;button.setAttribute('aria-pressed',String(section.id===keep));button.onclick=()=>{$('section').value=section.id;filters.section=section.id;filtersChanged()};nav.append(button);}
 if(topic&&topic.subtopics?.length){const all=make('button','All sections','section-link all-sections');all.type='button';all.setAttribute('aria-pressed',String(!keep));all.onclick=()=>{$('section').value='';filters.section='';filtersChanged()};nav.prepend(all)}
 select.disabled=!topic;
 nav.hidden=!topic||!topic.subtopics?.length;
 if(keep&&[...select.options].some(o=>o.value===keep))select.value=keep;else filters.section='';
}
function updatePathwayState(){for(const b of $('pathway').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.stage===filters.stage));for(const b of $('subject-links').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.topic===filters.topic))}
function tierAllowed(family){
 if(filters.tier==='all')return true;
 if(filters.tier==='detailed')return family.tier==='core'||family.tier==='detailed';
 return family.tier==='core';
}
function eligibleYears(variant){
 const yearsInScope=filters.coverage==='numeric'?variant.years:(variant.allYears||variant.years);
 const bindings=matchingSourceFields(filters.search);
 if(!bindings)return yearsInScope||[];
 const bound=new Set(bindings.filter(r=>r[1]===variant.id).map(r=>Number(r[2])));
 return (yearsInScope||[]).filter(y=>bound.has(+y));
}
function familyMatches(family,ignoreSection=false){
 if(!tierAllowed(family))return false;
 if(filters.stage&&family.stage!==filters.stage)return false;
 if(filters.topic&&family.topic!==filters.topic)return false;
 if(!ignoreSection&&filters.section&&family.sub!==filters.section)return false;
 const query=expandedQuery(filters.search);
 const hay=normalized([family.label,family.definition,family.concept_id,topicById.get(family.topic)?.name,topicById.get(family.topic)?.subtopics?.find(section=>section.id===family.sub)?.name,family.topic,family.sub,family.stage,...(family.searchTerms||[]),...(family.variants||[]).flatMap(v=>[v.label,v.cohort,v.sector,v.sex,v.population,v.geo_variant,v.unit,v.component])].join(' '));
 const bindings=matchingSourceFields(filters.search);
 if(bindings ? !bindings.some(r=>r[0]===family.id) : query.length&&!query.every(word=>hay.includes(word)))return false;
 const lo=Number(filters.from)||years[0],hi=Number(filters.to)||years.at(-1);
 const variants=(family.variants||[]).filter(variantTierAllowed);
 return variants.some(v=>{
  if(filters.sector&&!sectorMatch(v.sector,filters.sector))return false;
  if(filters.sex&&!sexMatch(v.sex,filters.sex))return false;
  if(filters.cohort&&!dimensionContains(v.cohort,filters.cohort))return false;
  if(filters.population&&!dimensionContains(v.population,filters.population))return false;
  if(filters.unit&&!unitMatch(v.unit,filters.unit,v.component))return false;
  if(filters.level&&!levelMatch(v.level,filters.level))return false;
  return eligibleYears(v).some(y=>Number(y)>=lo&&Number(y)<=hi);
 });
}
function sectorMatch(value,filter){const s=String(value||'').toLowerCase();if(filter==='Unspecified')return s===''||s==='all';if(filter==='Total')return s==='total';return s===filter.toLowerCase()}
function sexMatch(value,filter){return String(value||'').toLowerCase()===filter.toLowerCase()}
function dimensionContains(value,filter){return String(value||'').toLowerCase().includes(filter.toLowerCase())||filter==='Other groups'&&['other','vulnerable','tribal','prison','pregnan'].some(s=>String(value).toLowerCase().includes(s))}
function unitMatch(unit,filter,component){if(filter==='Count')return component==='count';if(filter==='Percent')return component==='percentage';if(filter==='Rate')return component==='rate';return !['count','percentage','rate'].includes(component)}
function levelMatch(level,filter){const s=String(level).toLowerCase();if(filter==='District')return s==='district';if(filter==='India')return s==='national';return ['state','state/ut','state_ut'].includes(s)}
function variantTierAllowed(v){if(filters.tier==='all')return true;if(filters.tier==='detailed')return v.tier==='core'||v.tier==='detailed';return v.tier==='core'}
function selectedVariants(family){return (family.variants||[]).filter(variantTierAllowed).filter(v=>{
 if(filters.stage&&family.stage!==filters.stage)return false;
 if(filters.sector&&!sectorMatch(v.sector,filters.sector))return false;
 if(filters.sex&&!sexMatch(v.sex,filters.sex))return false;
 if(filters.cohort&&!dimensionContains(v.cohort,filters.cohort))return false;
 if(filters.population&&!dimensionContains(v.population,filters.population))return false;
 if(filters.unit&&!unitMatch(v.unit,filters.unit,v.component))return false;
 if(filters.level&&!levelMatch(v.level,filters.level))return false;
 const lo=Number(filters.from)||years[0],hi=Number(filters.to)||years.at(-1);return eligibleYears(v).some(y=>Number(y)>=lo&&Number(y)<=hi);
})}
function dimensionsForFamily(family){
 const all=selectedVariants(family),values={};
 for(const key of ['sector','sex','cohort','component','geo_variant','population','level'])values[key]=[...new Set(all.map(v=>v[key]).filter(Boolean))];
 return values;
}
function coverageStrip(available,printed){
 const strip=make('div',null,'family-years');
 strip.setAttribute('role','img');
 strip.setAttribute('aria-label','Numeric coverage in the selected variants and report range: '+ranges([...available]));
 for(const year of years){
  const status=available.has(year)?'has-value':printed.has(year)?'marker-only':'no-column';
  const cell=make('span',null,'family-year '+status);
  cell.title=year+(available.has(year)?' · reported figure':printed.has(year)?' · marker or blank':' · outside this selection');
  cell.setAttribute('aria-hidden','true');strip.append(cell);
 }
 return strip;
}
function periodDetails(variants,printed){
 const byYear=new Map();
 for(const v of variants)for(const y of printed){
  for(const period of v.periods?.[y]||[]){
   if(!byYear.has(y))byYear.set(y,new Set());
   byYear.get(y).add(period);
  }
 }
 const detail=make('details',null,'family-periods');
 detail.append(make('summary','Report editions '+ranges([...printed])+' · View data periods'));
 const list=make('ul');
 for(const y of [...printed].sort((a,b)=>a-b)){
  const span=[...(byYear.get(y)||[])].join(', ')||'Period unconfirmed';
  list.append(make('li',y+' report · '+span));
 }
 detail.append(list);return detail;
}
function breaksBlock(family){
 const details=make('details',null,'family-breaks'),allNotes=family.breaks||[];
 const versions=new Set(selectedVariants(family).map(v=>v.version).filter(Boolean));
 const applicable=allNotes.filter(note=>versions.has(note.version));
 const breaks=applicable.length?applicable:allNotes;
 const summary=make('summary',breaks.length?(applicable.length?'Selected definition notes · reports ':'Family definition notes · reports ')+ranges(breaks.map(b=>b.report)):'Comparability not assessed');const list=make('ul');
 for(const br of breaks){const li=make('li'),desc=String(br.description||''),first=/^(first reported|start of|initially reported)/i.test(desc),status=String(br.comparability||'').toLowerCase(),label=first?'First reported':status==='unassessed'?'Comparability unassessed':status==='n'?'Definition change':'Definition note';li.append(make('strong',label+' · report '+br.report+(br.data_year?' · data '+br.data_year:'')),document.createTextNode(' '+desc+' '));if(br.source){const a=make('a',br.source);a.href=/^[0-9]{4}.*\.pdf$/.test(br.source)?'sources/'+encodeURIComponent(br.source):'download.html';li.append(a)}list.append(li)}
 if(!breaks.length)list.append(make('li','Comparability has not been assessed across all editions. Check the report year, cohort, sector and source definition before comparing.'));
 details.append(summary,list);return details;
}
function renderVariantChips(family){
 const dimensions=dimensionsForFamily(family),box=make('div',null,'family-chips');
 const names={sector:'Sector',sex:'Sex',cohort:'Cohort / definition',component:'Measure',geo_variant:'Geography',population:'Population',level:'Geographic level'};
 for(const [key,values] of Object.entries(dimensions)){
  if(values.length<2)continue;
  const row=make('div',null,'chip-row'),label=make('span',names[key]);label.className='chip-label';row.append(label);
 for(const value of values){const b=make('button',key==='sector'&&value==='all'?'Sector unspecified':pretty(value),'variant-chip');b.type='button';b.setAttribute('aria-pressed','false');b.dataset.dimension=key;b.dataset.value=value;b.onclick=()=>{const pickedValue=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',String(pickedValue));b.classList.toggle('on',pickedValue)};row.append(b)}box.append(row);
 }
 if(!box.children.length)box.append(make('p',(dimensions.sector?.[0]&&dimensions.sector[0]!=='all'?pretty(dimensions.sector[0]):'Sector unspecified')+' · '+pretty(dimensions.sex?.[0]||'all sexes')+' · '+pretty(dimensions.cohort?.[0]||'cohort unspecified')+' · '+pretty(dimensions.component?.[0]||'all measures')+' · '+pretty(dimensions.level?.[0]||'State / UT')));
 return box;
}
function pretty(value){return String(value||'').replaceAll('_',' ').replace(/\bstate ut\b/gi,'State / UT').replace(/\bas printed\b/gi,'Current State / UT')}
function addVariants(family,card){
 const selectedDimensions={};for(const b of card.querySelectorAll('.variant-chip[aria-pressed="true"]'))(selectedDimensions[b.dataset.dimension]??=new Set()).add(b.dataset.value);
 const variants=selectedVariants(family).filter(v=>Object.entries(selectedDimensions).every(([key,values])=>values.has(v[key])));
 if(!variants.length){$('export-status').textContent='No variants match these filters and report years.';return}
 const bindings=matchingSourceFields(filters.search), sourceCode=filters.search.replace(/__20[0-9]{2}$/,'');
 for(const variant of variants){
  const first=Number(filters.from)||years[0],last=Number(filters.to)||years.at(-1);
  const added=eligibleYears(variant).filter(y=>y>=first && y<=last).map(Number);
  const prior=selected.get(variant.id);
  const entry={family,variant,years:[...new Set([...(prior?.years||[]),...added])].sort((a,b)=>a-b)};
  if(variant.source==='archive'){
   entry.fieldsByEdition={...(prior?.fieldsByEdition||{})};
   for(const y of added){
    const previous=entry.fieldsByEdition[y];
    entry.fieldsByEdition[y]=!bindings||previous===null?null:[...new Set([...(previous||[]),sourceCode+'__'+y])];
   }
  }
  selected.set(variant.id,entry);
 }
 persistSelection();
 renderBasket();$('export-status').textContent='Added '+nf.format(variants.length)+' variants of '+family.label+'.';
}
function makeCard(family){
 const article=make('article',null,'family-card');article.dataset.family=family.id;
 const top=make('div',null,'family-card-top'),title=make('h3'),link=make('a',family.label),button=make('button','+ Add','add-family');
 link.href=measureHref(family.id);title.append(link);button.type='button';top.append(title,button);article.append(top);
 const words=(family.definition||'').split(/\s+/),short=words.slice(0,15).join(' ')+(words.length>15?'…':'');
 article.append(make('p',short,'family-definition'));
 const variants=selectedVariants(family),low=Number(filters.from)||years[0],high=Number(filters.to)||years.at(-1),inRange=y=>+y>=low&&+y<=high;
 const printed=new Set(variants.flatMap(v=>eligibleYears(v).filter(inRange)).map(Number));
 const available=new Set(variants.flatMap(v=>(v.years||[]).filter(y=>printed.has(+y))).map(Number));
 const strip=make('div',null,'card-coverage');strip.append(coverageStrip(available,printed),make('span',ranges([...printed]),'card-years'));article.append(strip);
 const detail=make('details',null,'measure-options'),summary=make('summary',(family.breaks?.length?'⚠ Definition notes · ':'')+'Choose variants');
 detail.append(summary,make('p',family.definition,'full-definition'),periodDetails(variants,printed),breaksBlock(family),renderVariantChips(family));article.append(detail);
 button.onclick=()=>addVariants(family,article);
 return article;
}
function ranges(values){const nums=[...new Set(values||[])].map(Number).filter(Number.isFinite).sort((a,b)=>a-b),parts=[];for(let i=0;i<nums.length;){let j=i;while(j+1<nums.length&&nums[j+1]===nums[j]+1)j++;parts.push(i===j?String(nums[i]):nums[i]+'–'+nums[j]);i=j+1}return parts.join(', ')||'none'}
function drawFamilies(){
 const list=$('family-list');list.replaceChildren();filtered=[...allFamilies.values()].filter(f=>familyMatches(f)).sort((a,b)=>tierRank(a)-tierRank(b)||a.label.localeCompare(b.label)||a.id.localeCompare(b.id));
 const sectionFirst=Boolean(filters.topic&&!filters.section&&filtered.length>60);
 const start=page*pageSize,end=Math.min(start+pageSize,filtered.length);
 $('family-count').textContent=nf.format(filtered.length)+' measures · showing '+(filtered.length?nf.format(start+1)+'–'+nf.format(end):'0');
 if(sectionFirst){$('family-count').textContent=nf.format(filtered.length)+' measures across these sections';list.append(make('p','Choose a section to see its measures.','section-prompt'));updatePathwayState();return;}
 else for(const family of filtered.slice(start,end))list.append(makeCard(family));
 if(!filtered.length)list.append(make('p','No measures match these filters. Try another subject, year or detail level.'));
 const tools=make('div',null,'family-pages'),previous=make('button','Previous'),next=make('button','Next'),label=make('span',filtered.length?'Page '+(page+1)+' of '+Math.ceil(filtered.length/pageSize):'');
 previous.disabled=page===0;next.disabled=end>=filtered.length;previous.onclick=()=>{page--;drawFamilies();$('family-list').scrollIntoView({block:'start'})};next.onclick=()=>{page++;drawFamilies();$('family-list').scrollIntoView({block:'start'})};tools.append(previous,label,next);if(filtered.length>pageSize)list.append(tools);
 updatePathwayState();
}
function tierRank(family){return family.tier==='core'?0:family.tier==='detailed'?1:2}
function renderBasket(){
 const basket=$('basket-list');basket.replaceChildren();
 const byFamily=new Map();for(const entry of selected.values()){const id=entry.family.id;if(!byFamily.has(id))byFamily.set(id,{family:entry.family,entries:[]});byFamily.get(id).entries.push(entry)}
 $('selection-summary').textContent=selected.size?nf.format(selected.size)+' variants across '+nf.format(byFamily.size)+' measures. Each variant keeps its selected report years.':'Add a measure and its variants.';
 for(const {family,entries} of [...byFamily.values()].slice(0,12)){
  const row=make('div',null,'basket-row'),text=make('span',family.label+' · '+entries.map(e=>e.variant.label+' ('+ranges(e.years)+')').join('; ')),remove=make('button','Remove');remove.type='button';remove.onclick=()=>{for(const e of entries)selected.delete(e.variant.id);persistSelection();renderBasket()};row.append(text,remove);basket.append(row);
 }
 $('clear-selection').disabled=!selected.size;
 updateDownloadControls();
}
function persistSelection(){try{localStorage.setItem('tb-family-selection-v1',JSON.stringify([...selected.values()].map(e=>({family:e.family.id,topic:e.family.topic,variant:e.variant.id,years:e.years,...(e.fieldsByEdition?{fieldsByEdition:e.fieldsByEdition}:{})}))))}catch{}}
async function restoreSelection(){
 let saved=[];try{saved=JSON.parse(localStorage.getItem('tb-family-selection-v1')||'[]')}catch{}
 if(!Array.isArray(saved)||!saved.length)return;
 const topicIds=new Set(saved.map(s=>s.topic||allFamilies.get(s.family)?.topic).filter(Boolean));
 await Promise.all([...topicIds].map(loadTopic));
 for(const item of saved){const family=allFamilies.get(item.family),variant=family?.variants?.find(v=>v.id===item.variant);if(!family||!variant)continue;const allowed=new Set((variant.allYears||variant.years||[]).map(Number));selected.set(variant.id,{family,variant,years:(item.years||[]).map(Number).filter(y=>allowed.has(y)),...(item.fieldsByEdition?{fieldsByEdition:item.fieldsByEdition}:{})})}
 renderBasket();
}
function updateDownloadControls(){
 const has=source=>typeof selectedEntries==='function'&&selectedEntries(source).length>0;
 $('download-tidy').disabled=!has();
 for(const [id,source] of [['download-core','core'],['download-archive','archive'],['download-district','district']])$(id).disabled=!has(source);
 $('download-dictionary').disabled=!has();
 const reason=selected.size?'Selected variants have no report years in the export range.':'Add measures to enable downloads.';
 for(const id of ['download-core','download-archive','download-dictionary','download-district'])$(id).title=([['download-core','core'],['download-archive','archive'],['download-district','district']].find(x=>x[0]===id)?!has([['download-core','core'],['download-archive','archive'],['download-district','district']].find(x=>x[0]===id)[1]):!has())?reason:'';
}
async function loadMetaForCurrent(){
 if(filters.tier==='core')return;
 let topics=filters.topic?[topicById.get(filters.topic)]:catalog.topics;
 if(filters.stage)topics=topics.filter(t=>t.stage===filters.stage||t.subtopics.some(sub=>sub.stage===filters.stage));
 if(filters.tier==='detailed')topics=topics.filter(t=>{
  const counts=catalog.stats.subjects[t.id]||{};
  return counts.detailed||counts.core;
 });
 await Promise.all(topics.map(t=>loadTopic(t.id)));
}
let updateToken=0;
async function filtersChanged(resetPage=true){
 if(resetPage)page=0;filters.topic=$('subject').value;filters.section=$('section').value;filters.sector=$('sector').value;filters.sex=$('sex').value;filters.cohort=$('cohort')?.value||'';filters.population=$('population').value;filters.unit=$('unit').value;filters.level=$('level').value;filters.from=$('from-year').value;filters.to=$('to-year').value;filters.search=$('family-search').value.trim();
 const token=++updateToken;$('family-count').textContent='Loading measures…';
 try{await Promise.all([loadMetaForCurrent(),loadMatchingFields(filters.search)]);if(token!==updateToken)return;updateSections();drawFamilies();syncUrl()}catch(error){if(token===updateToken)$('family-count').textContent=error.message}
}
let fieldIndexPromise;
function looksLikeCode(query){return /^[a-z][a-z0-9]*(?:_[a-z0-9]*){2,}$/i.test(query)}
function matchingSourceFields(query){
 if(!looksLikeCode(query) || !window.TB_FIELD_INDEX)return null;
 const suffix=/__(20[0-9]{2})$/.exec(query);
 const code=suffix?query.slice(0,-6):query;
 const matches=window.TB_FIELD_INDEX[code]||[];
 return matches.filter(r=>!suffix || Number(r[2])===Number(suffix[1]));
}
async function loadMatchingFields(query){
 if(!looksLikeCode(query)||window.TB_FIELD_INDEX)return;
 if(!fieldIndexPromise)fieldIndexPromise=new Promise((resolve,reject)=>{
  const script=make('script');script.src='assets/families/field-index.js';
  script.onload=resolve;script.onerror=()=>{fieldIndexPromise=null;reject(new Error('Could not open the source-code index.'))};
  document.head.append(script);
 });
 await fieldIndexPromise;
}
const filterAliases={'State / UT':'state','Total / all':'total',India:'national',Percent:'percentage','Other groups':'other-groups'};
function filterSlug(value){return filterAliases[value]||String(value||'').toLowerCase()}
function restoreSelect(id,raw){
 const select=$(id);
 if(!select || !raw)return '';
 const input=raw.toLowerCase();
 const found=[...select.options].find(option=>filterSlug(option.value)===input || option.value.toLowerCase()===input ||
  (id==='unit'&&raw==='%'&&option.value==='Percent'));
 select.value=found?.value||'';
 return select.value;
}
function syncUrl(){
 const filterCount=['topic','section','sector','sex','cohort','population','unit','level','from','to'].filter(key=>filters[key]).length;
 $('filters-summary').textContent='Filters ('+filterCount+')';
 const params=new URLSearchParams();
 const values={subject:filters.topic,section:filters.section,stage:filters.stage,sector:filterSlug(filters.sector),
  sex:filterSlug(filters.sex),cohort:filters.cohort,population:filterSlug(filters.population),unit:filterSlug(filters.unit),
  level:filterSlug(filters.level),from:filters.from,to:filters.to,tier:filters.tier==='all'?'archive':filters.tier,
  q:filters.search,coverage:filters.coverage};
 for(const [key,value] of Object.entries(values))if(value)params.set(key,value);
 const url=new URL(location.href);url.search=params.toString();
 if(url.href!==location.href)try{history.replaceState(null,'',url.href)}catch{}
}
function readUrl(){
 const p=new URLSearchParams(location.search);
 const subject=p.get('subject')||p.get('topic')||'';
 filters.topic=topicById.has(subject)?subject:'';
 filters.stage=catalog.stages.includes(p.get('stage'))?p.get('stage'):'';
 filters.section=p.get('section')||p.get('sub')||'';
 filters.coverage=p.get('coverage')==='numeric'?'numeric':'';
 const tier=p.get('tier');
 filters.tier=tier==='archive'||tier==='all'?'all':tier==='detailed'?'detailed':'core';
 filters.search=p.get('q')||'';
 // Resolve the original home-page bookmarks against the reviewed source bindings.
 const features={
  tb_notified_cases_total_count:'core_notifications',tb_presumptive_cases_examined_total_count:'core_tb_examinations',
  tb_pediatric_cases_notified_diagnosing_phi_total_count:'core_child_notifications',
  tb_outcome_all_tb_all_sectors_treatment_success_percentage_bare_parentheses_among_notified_cohort_report_minus_2:'core_treatment_success_pct'
 };
 const legacy=p.get('indicator'), feature=legacy && allFamilies.get(features[legacy]);
 if(feature){
  filters.topic=feature.topic;filters.section=feature.sub;filters.search=feature.label;
 }else if(legacy){
  filters.search=legacy;
  filters.tier='all';
 }
 $('subject').value=filters.topic;
 updateSections();
 $('family-search').value=filters.search;
 for(const key of ['sector','sex','cohort','population','unit','level']){
  filters[key]=restoreSelect(key,p.get(key)||'');
 }
 linkedYearParams(p);$('from-year').value=filters.from;$('to-year').value=filters.to;
 syncTierButtons();
}
function renderMeasureCoverage(){
 const table=$('measure-coverage-table');table.replaceChildren();
 const tier=filters.tier==='all'?'archive':filters.tier;
 $('measure-coverage-caption').textContent=(tier==='core'?'Core':tier==='detailed'?'Core and detailed':'All')+' measures with reported figures. Select a year to show those measures here.';
 const head=make('thead'),row=make('tr');row.append(make('th','Subject'));
 for(const year of years)row.append(make('th',String(year)));head.append(row);table.append(head);
 const body=make('tbody');
 for(const topic of catalog.topics){
  const tr=make('tr');tr.append(make('th',topic.name));
  for(const year of years){
   const td=make('td'),count=catalog.topicYearCounts?.[topic.id]?.[year]?.[tier]||0;
   if(count){const button=make('button',String(count));button.type='button';button.setAttribute('aria-label',topic.name+', '+year+', '+count+' measures');button.onclick=()=>{
    clearListByFilters();filters.topic=topic.id;filters.section='';filters.coverage='numeric';$('subject').value=topic.id;$('from-year').value=year;$('to-year').value=year;updateSections();$('measure-coverage').open=false;filtersChanged();
   };td.append(button)}else td.textContent='—';tr.append(td);
  }
  body.append(tr);
 }
 table.append(body);
}
$('measure-coverage').addEventListener('toggle',()=>{if($('measure-coverage').open)renderMeasureCoverage()});
function syncTierButtons(){for(const button of document.querySelectorAll('[data-tier]'))button.setAttribute('aria-pressed',String(button.dataset.tier===filters.tier))}
function initTierButtons(){for(const button of document.querySelectorAll('[data-tier]'))button.onclick=()=>{filters.tier=button.dataset.tier;syncTierButtons();filtersChanged(true)}}
function makeCsv(rows){return '\ufeff'+rows.map(row=>row.map(value=>'"'+String(value??'').replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n'}
function saveCsv(name,rows){const blob=new Blob([makeCsv(rows)],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=make('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function reportRange(){
 const from=Number($('export-from').value)||years[0], to=Number($('export-to').value)||years.at(-1);
 return [Math.min(from,to), Math.max(from,to)];
}
function chosenYears(entry){
 const [first,last]=reportRange();
 return new Set([...entry.years].map(Number).filter(year=>year>=first && year<=last));
}
function selectedEntries(source){
 return [...selected.values()].filter(entry=>(!source || entry.variant.source===source) && chosenYears(entry).size);
}
function downloadRecords(name,records){
 if(!records.length)throw new Error('No selected records fall within these report years.');
 const headers=[...new Set(records.flatMap(Object.keys))];
 saveCsv(name,[headers,...records.map(row=>headers.map(key=>row[key]??''))]);
}
async function selectedArchiveFields(entries){
 const fields=[];
 for(const entry of entries){
  const detail=await loadFamilyDetail(entry.family), allowed=chosenYears(entry);
  if(!detail)throw new Error('The source fields could not be loaded.');
  for(const field of detail.archiveFields){
   if(field.variant_id===entry.variant.id && allowed.has(Number(field.report_year)) && (!entry.fieldsByEdition?.[field.report_year] || entry.fieldsByEdition[field.report_year].includes(field.column)))fields.push({entry,field});
  }
 }
 return fields.sort((a,b)=>a.field.report_year-b.field.report_year || a.field.position-b.field.position);
}
const editionLoads=new Map();
async function editionAsset(year,dictionary=false){
 const bank=dictionary?'TB_DICTIONARY':'TB_YEARS', directory=dictionary?'indicator-dictionary':'years';
 window[bank]??={};
 if(window[bank][year])return window[bank][year];
 const key=bank+year;
 if(!editionLoads.has(key)){
  const promise=new Promise((resolve,reject)=>{
   const script=make('script');
   script.src='assets/'+directory+'/'+year+'.js';
   script.onload=()=>window[bank][year]?resolve(window[bank][year]):reject(new Error('Missing source metadata for '+year));
   script.onerror=()=>reject(new Error('Could not open report data for '+year));
   document.head.append(script);
  }).finally(()=>editionLoads.delete(key));
  editionLoads.set(key,promise);
 }
 return editionLoads.get(key);
}
async function downloadTidy(source){
 const records=[];
 for(const entry of selectedEntries(source)){
  const {family,variant}=entry, allowed=chosenYears(entry);
  const rows=source==='district'?await loadDistrictDetail(family):(await loadFamilyDetail(family)).coreRows;
  for(const row of rows){
   if(row.variant_id===variant.id && allowed.has(Number(row.report_year))){
    records.push({...row,family_id:family.id,family_label:family.label,variant_label:variant.label});
   }
  }
 }
 records.sort((a,b)=>a.report_year-b.report_year || a.state.localeCompare(b.state) ||
  String(a.district||'').localeCompare(b.district||'') || a.indicator_id.localeCompare(b.indicator_id));
 const name=source==='district'?'India_TB_selected_district_records.csv':'India_TB_selected_core_tidy.csv';
 downloadRecords(name,records);
 setStatus(nf.format(records.length)+' source records downloaded.');
}
async function downloadCore(){try{await downloadTidy('core')}catch(error){setStatus(error.message)}}
async function downloadDistrict(){try{await downloadTidy('district')}catch(error){setStatus(error.message)}}
async function downloadArchive(){
 try{
  const columns=await selectedArchiveFields(selectedEntries('archive'));
  if(!columns.length)throw new Error('No archive columns match the selection and report years.');
  const editions=new Map(await Promise.all([...new Set(columns.map(({field})=>field.report_year))]
   .map(async year=>[year,await editionAsset(year)])));
  const states=window.TB_RELEASE.states;
  const output=[['State_UT',...columns.map(({field})=>field.column)]];
  for(let i=0;i<states.length;i++){
   const values=columns.map(({field})=>{
    const edition=editions.get(field.report_year);
    if(edition.columns[field.position]?.code!==field.column || typeof edition.rows[i]?.[field.position]!=='string'){
     throw new Error('The archive index differs from its source for '+field.column+'.');
    }
    return edition.rows[i][field.position];
   });
   output.push([states[i],...values]);
  }
  saveCsv('India_TB_selected_archive_fields.csv',output);
  setStatus(states.length+' State/UT rows and '+nf.format(columns.length)+' original archive columns downloaded.');
 }catch(error){setStatus(error.message)}
}
function describeVariant({family,variant},year){
 return {family_id:family.id,concept_id:family.concept_id,label:family.label,definition:family.definition,
  subject:family.topic,section:family.sub,tier:variant.tier,variant_id:variant.id,source:variant.source,
  sector:variant.sector,sex:variant.sex,component:variant.component,geo_variant:variant.geo_variant,
  population:variant.population,cohort:variant.cohort,level:variant.level,unit:variant.unit,report_year:year,
  source_periods:(variant.periods?.[year]||[]).join(' | '),series_version:variant.series_version||variant.version||'',
  definition_breaks:JSON.stringify(family.breaks||[])};
}
async function downloadDictionary(){
 try{
  const records=[], columns=await selectedArchiveFields(selectedEntries('archive'));
  const headers=window.TB_INDICATORS.dictionaryHeader;
  for(const {entry,field} of columns){
   const edition=await editionAsset(field.report_year,true), original=edition[field.position];
   if(original?.[headers.indexOf('Column_Name')]!==field.column)throw new Error('Dictionary field does not match '+field.column);
   records.push({...Object.fromEntries(headers.map((h,i)=>[h,original[i]])),...describeVariant(entry,field.report_year),
    source_page:field.source_page,source_report:field.source_report,browse_metadata_note:field.browse_metadata_note});
  }
  for(const entry of selectedEntries().filter(e=>e.variant.source!=='archive')){
   const rows=entry.variant.source==='district'?await loadDistrictDetail(entry.family):(await loadFamilyDetail(entry.family)).coreRows;
   const byBinding=new Map(), allowed=chosenYears(entry);
   for(const row of rows){
    if(row.variant_id!==entry.variant.id || !allowed.has(Number(row.report_year)))continue;
    const record={...describeVariant(entry,row.report_year),indicator_id:row.indicator_id,source_column:row.source_column,
     source_report:row.source_report,source_table:row.source_table,source_page:row.source_page,data_year:row.data_year,
     series_version:row.series_version};
    byBinding.set(JSON.stringify(record),record);
   }
   records.push(...byBinding.values());
  }
  downloadRecords('India_TB_selected_family_dictionary.csv',records);
  setStatus(nf.format(records.length)+' selected dictionary and source entries downloaded.');
 }catch(error){setStatus(error.message)}
}
async function downloadCombinedTidy(){
 try{
  const rows=[];
  for(const entry of selectedEntries().filter(e=>e.variant.source!=='archive')){
   const records=entry.variant.source==='district'?await loadDistrictDetail(entry.family):(await loadFamilyDetail(entry.family)).coreRows;
   const allowed=chosenYears(entry);
   for(const row of records)if(row.variant_id===entry.variant.id&&allowed.has(+row.report_year))rows.push({...row,family_id:entry.family.id,family_label:entry.family.label,source_kind:entry.variant.source});
  }
  for(const {entry,field} of await selectedArchiveFields(selectedEntries('archive'))){
   const data=await editionAsset(field.report_year);
   if(data.columns[field.position]?.code!==field.column)throw new Error('Source field index changed.');
   window.TB_RELEASE.states.forEach((state,index)=>{
    const raw=data.rows[index][field.position];
    const number=/^[+−-]?[\d,]+(?:\.\d+)?%?$/.test(raw.trim())?raw.trim().replaceAll(',','').replace('%','').replace('−','-'):'';
    rows.push({state,reporting_geography:state,level:'state',data_year:field.period==='Unconfirmed'?'':field.period,report_year:field.report_year,
     indicator_id:entry.family.concept_id,family_id:entry.family.id,family_label:entry.family.label,variant_id:entry.variant.id,source_kind:'archive',
     sector:entry.variant.sector,population_group:entry.variant.cohort||entry.variant.population,value:number,value_as_printed:raw,
     unit:field.unit,source_column:field.column,source_report:field.source_report,source_table:field.table,source_page:field.source_page,
     flag:number===''?(raw===''?'printed blank or structural absence':raw):'',series_version:entry.variant.version});
   });
  }
  rows.sort((a,b)=>a.family_id.localeCompare(b.family_id)||a.report_year-b.report_year||a.state.localeCompare(b.state)||String(a.district||'').localeCompare(String(b.district||''))||a.variant_id.localeCompare(b.variant_id));
  downloadRecords('India_TB_selected_tidy.csv',rows);setStatus(nf.format(rows.length)+' records downloaded with source values and provenance.');
 }catch(error){setStatus(error.message)}
}
function setStatus(text){$('export-status').textContent=text}
function clearListByFilters(){for(const id of ['sector','sex','cohort','population','unit','level','from-year','to-year'])if($(id))$(id).value='';filters.stage='';filters.coverage='';}

makePathway();readUrl();updateSections();initTierButtons();
$('subject').onchange=()=>{filters.topic=$('subject').value;filters.section='';updateSections();filtersChanged()};
$('section').onchange=()=>{filters.section=$('section').value;filtersChanged()};
for(const id of ['sector','sex','cohort','population','unit','level','from-year','to-year'])if($(id))$(id).onchange=()=>filtersChanged();
$('family-search').oninput=()=>{filters.search=$('family-search').value;filtersChanged()};
$('reset-filters').onclick=()=>{filters.tier='core';filters.topic='';filters.section='';filters.stage='';filters.coverage='';filters.search='';filters.from='';filters.to='';$('subject').value='';$('section').value='';$('family-search').value='';$('from-year').value='';$('to-year').value='';clearListByFilters();updateSections();syncTierButtons();filtersChanged()};
$('download-tidy').onclick=downloadCombinedTidy;
$('download-core').onclick=downloadCore;$('download-archive').onclick=downloadArchive;$('download-dictionary').onclick=downloadDictionary;$('download-district').onclick=downloadDistrict;
$('clear-selection').onclick=()=>{selected.clear();try{localStorage.removeItem('tb-family-selection-v1')}catch{};renderBasket()};
$('export-from').value=String(years[0]);$('export-to').value=String(years.at(-1));
for(const id of ['export-from','export-to'])$(id).onchange=renderBasket;
renderBasket();restoreSelection().then(()=>filtersChanged());
