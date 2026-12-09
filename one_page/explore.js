'use strict';
const $=id=>document.getElementById(id);
const make=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
const btn=(text,action)=>{const b=make('button',text);b.onclick=action;return b;};
const fmt=v=>new Intl.NumberFormat('en-IN',{maximumFractionDigits:5}).format(v);
const opts=(entries,val)=>entries.map(([key,label])=>new Option(label,key,false,key===val));
const params=new URLSearchParams(location.search);
if(!params.has('dataset') && params.has('q')){
 params.set('dataset','core');params.set('f.indicator_id',params.get('q'));
 if(params.get('place'))params.set('f.state',params.get('place'));
 if(params.get('report'))params.set('f.report_year',params.get('report'));
}
const friendly={indicator_id:'Measure',state:'State / UT',reporting_geography:'Reporting area',data_year:'Data year',report_year:'Report edition',value:'Value',value_as_printed:'As printed',unit:'Unit',sector:'Sector',source_page:'PDF page',source_column:'Source column',series_version:'Definition version',period_basis:'Period evidence'};
const definitions={indicator_id:'Identifier for the measure in the release dictionary.',state:'Geographic key in the research panel. Check reporting area for historical boundaries.',reporting_geography:'Area represented by this source observation.',data_year:'Data or cohort year where established. An empty field means the period was unconfirmed.',report_year:'Edition of the annual report containing this observation.',value:'Numeric analysis value. Consult the printed value and flag for symbols, calculations and missingness.',value_as_printed:'Text retained from the source cell.',series_version:'Identifies the definition used for this observation.',sector:'Provider scope of the observation.',population_group:'Patients or reporting population covered by the measure.',unit:'Unit for this observation.',flag:'Source marker or interpretation note retained with the observation.'};
const numeric=s=>/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(s);
const sortText=new Intl.Collator('en',{numeric:true,sensitivity:'base'}).compare;
const datasets=new Map(tableCatalog.map(d=>[d.key,d]));
let meta,data,rows=[],indices=[],matches=[],visible=[],filter=new Map(),mode='rows',page=0,sort='',desc=false;
let profile='',pickMode='',pickLimit=60,schemaLimit=60,recordLimit=60,recordIndex=0,libraryLimit=35;
const pageSize=25;
function name(f){
 if(meta?.key==='wide' && data.info[f])return (data.info[f][0]||f)+' · '+data.info[f][2];
 return friendly[f]||data.info[f]?.[0]||f.replaceAll('_',' ');
}
const index=f=>data.fields.indexOf(f);
const ix=new Map();
const val=(r,f)=>ix.has(f)?data.strings[r[ix.get(f)]]:'';
const label=(f,v)=>f==='indicator_id'?(measureLabels[v]||v):v;
let rules=[],ruleField='';
function chooseDataset(id,restore=false){
 if(!datasets.has(id))id='core';
 meta=datasets.get(id);data=null;rows=[];matches=[];filter=new Map();rules=[];visible=[];
 $('tools').hidden=true;$('export').disabled=true;$('status').hidden=false;$('status').textContent='Opening dataset…';
 $('title').textContent=meta.title;$('kind').textContent=[meta.year,meta.group,meta.number].filter(Boolean).join(' · ');
 $('description').textContent=meta.key==='core'?'State, UT and national observations for 60 indicators across 23 report editions.':
 meta.key==='wide'?'One row per State or UT. Search the column dictionary to choose year-labelled measures.':
 meta.group==='State panel'?'State-level source observations for this report edition. Printed values and historical areas are retained.':
 [meta.section==='chapter'?'Chapter table':'Annexure table','PDF pages '+meta.pages].join(' · ');
 $('library-toggle').setAttribute('aria-expanded','false');renderLibrary();
 const script=make('script');script.src='browser-data/'+id+'.js';script.onerror=()=>{if(meta.key===id)$('status').textContent='Could not open this dataset. Select it again to retry.';};
 script.onload=()=>script.remove();restoreNext=restore;document.head.append(script);
}
let restoreNext=false;
window.receiveTable=(id,payload)=>{
 if(meta.key!==id)return;
 data=payload;rows=data.rows;ix.clear();data.fields.forEach((f,i)=>ix.set(f,i));indices=rows.map((_,i)=>i);
 visible=['state','indicator_id','value','unit','data_year','report_year','sector'].filter(f=>ix.has(f));
 if(!visible.length){
  const first=['State_UT','Row_Label_As_Printed','Printed_Geography','PDF_Page','PDF_Pages'].filter(f=>ix.has(f));
  const measurements=data.fields.filter(f=>/^TB_|^STATE_UT_AS_PRINTED$/.test(f)||meta.key==='wide');
  visible=[...new Set([...first,...measurements,...data.fields])].slice(0,7);
 }
 $('query').value='';$('schema-search').value='';mode='rows';sort=ix.has('report_year')?'report_year':'';desc=!!sort;page=0;profile=ix.has('indicator_id')?'indicator_id':visible[0];
 if(restoreNext){
  const currentField = f => data.aliases && Object.hasOwn(data.aliases,f) ? data.aliases[f] : f;
  $('query').value=params.get('search')||'';mode=['rows','profile','schema'].includes(params.get('view'))?params.get('view'):'rows';
  for(const [k,v] of params)if(k.startsWith('f.')&&ix.has(currentField(k.slice(2))))filter.set(currentField(k.slice(2)),v);
  for(const raw of params.getAll('rule')){
   try{const item=JSON.parse(raw);item.f=currentField(item.f);if(validRule(item))rules.push(item);}catch{/* Ignore malformed links. */}
  }
  if(ix.has(currentField(params.get('sort')))){sort=currentField(params.get('sort'));desc=params.get('dir')==='desc';}
  if(ix.has(currentField(params.get('field'))))profile=currentField(params.get('field'));
  const cols=params.getAll('col').map(currentField).filter(f=>ix.has(f));if(cols.length)visible=[...new Set(cols)];
  page=Math.max(0,parseInt(params.get('page'),10)-1||0);
 }
 $('tools').hidden=false;$('status').hidden=true;$('export').disabled=false;schemaLimit=60;refresh();
};
function renderLibrary(){
 const needle=$('find-set').value.toLowerCase(),year=$('year').value,group=$('group').value;
 const found=tableCatalog.filter(d=>(!group||group===d.group)&&(!year||year===d.year)&&[d.title,d.year,d.group,d.section,d.number,d.file].join(' ').toLowerCase().includes(needle));
 const priority=d=>d.key==='core'?0:d.key==='wide'?1:2;
 found.sort((a,b)=>priority(a)-priority(b)||Number(b.year||0)-Number(a.year||0));
 $('catalog-count').textContent=fmt(found.length)+' datasets';$('catalog').replaceChildren();
 for(const d of found.slice(0,libraryLimit)){
  const b=btn('',()=>chooseDataset(d.key));b.setAttribute('aria-current',String(meta?.key===d.key));
  b.append(make('strong',d.title),make('small',[d.year,d.number,d.group,fmt(d.count)+' rows'].filter(Boolean).join(' · ')));$('catalog').append(b);
 }
 $('more-sets').hidden=found.length<=libraryLimit;
}
function persist(){
 const p=new URLSearchParams({dataset:meta.key});if(mode!=='rows')p.set('view',mode);if($('query').value)p.set('search',$('query').value);
 for(const [k,v] of filter)p.set('f.'+k,v);for(const rule of rules)p.append('rule',JSON.stringify(rule));
 if(sort){p.set('sort',sort);if(desc)p.set('dir','desc');}
 if(mode==='profile')p.set('field',profile);if(page)p.set('page',page+1);
 for(const f of visible)p.append('col',f);
 history.replaceState(null,'','?'+p);
}
function sortedResult(){
 if(!sort)return;
 const i=ix.get(sort);
 matches.sort((a,b)=>{
  const left=data.strings[rows[a][i]],right=data.strings[rows[b][i]];
  if(!left || !right)return left? -1:right?1:a-b;
  const ln=numeric(left),rn=numeric(right);const order=ln&&rn?Number(left)-Number(right):ln!==rn?(ln?-1:1):sortText(label(sort,left),label(sort,right));
  return (desc?-order:order)||a-b;
 });
}
function refresh(){
 const words=$('query').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
 const searched=words.length?indices.filter(i=>{
  const r=rows[i],wordsInRow=r.map(code=>data.strings[code]).join(' ').toLowerCase()+' '+(measureLabels[val(r,'indicator_id')]||'').toLowerCase();
  return words.every(w=>wordsInRow.includes(w));
 }):indices;
 const base=rules.length?searched.filter(i=>rules.every(rule=>passesRule(rows[i],rule))):searched;
 const pass=(r,skip)=>{for(const [f,v] of filter)if(f!==skip && val(r,f)!==v)return false;return true;};
 matches=base.filter(i=>pass(rows[i]));sortedResult();page=Math.min(page,Math.max(0,Math.ceil(matches.length/pageSize)-1));
 const allFacets=['report_year','data_year','state','indicator_id','sector','Row_Type','Row_Label_As_Printed','Printed_Geography','State_UT','Geographic_Qualifier'].filter(f=>ix.has(f));
 $('facets').replaceChildren();
 for(const f of allFacets.filter(f=>f!=='indicator_id'||meta.key==='core').slice(0,5)){
  const counts=new Map();
  for(const i of base){const r=rows[i];if(pass(r,f)){const v=val(r,f);counts.set(v,(counts.get(v)||0)+1);}}
  const l=make('label',name(f)),s=make('select');s.setAttribute('aria-label','Filter '+name(f));
  s.append(new Option('All',''));for(const [v,n] of [...counts].sort((a,b)=>sortText(label(f,a[0]),label(f,b[0])))){
   s.append(new Option((label(f,v)||'(blank)')+' · '+fmt(n),'v'+v));
  }
  if(filter.has(f)&&!counts.has(filter.get(f)))s.append(new Option((label(f,filter.get(f))||'(blank)')+' · 0','v'+filter.get(f)));
  s.value=filter.has(f)?'v'+filter.get(f):'';s.onchange=()=>{if(s.value)filter.set(f,s.value.slice(1));else filter.delete(f);page=0;refresh();};l.append(s);$('facets').append(l);
 }
 $('active').replaceChildren();for(const [f,v] of filter)$('active').append(btn(name(f)+' · '+(label(f,v)||'(blank)')+' ×',()=>{filter.delete(f);page=0;refresh();}));
 rules.forEach((rule,i)=>{
  const summary=rule.op==='blank'?'is blank':rule.op==='between'?rule.lo+' to '+(rule.open?' < ':'')+rule.hi:rule.op+' '+rule.lo;
  $('active').append(btn(name(rule.f)+' · '+summary+' ×',()=>{rules.splice(i,1);page=0;refresh();}));
 });
 if(filter.size||words.length||rules.length)$('active').append(btn('Clear filters',()=>{filter.clear();rules=[];$('query').value='';page=0;refresh();}));
 $('metrics').replaceChildren();for(const [n,t] of [[matches.length,'matching rows'],[rows.length,'dataset rows'],[data.fields.length,'columns']]){
  const el=make('span');el.append(make('strong',fmt(n)),' '+t);$('metrics').append(el);
 }
 $('export').disabled=!matches.length;draw();
}
function draw(){
 for(const v of ['rows','profile','schema']){$(v).hidden=mode!==v;document.querySelector('[data-view="'+v+'"]').setAttribute('aria-pressed',String(mode===v));}
 if(mode==='rows')drawTable();else if(mode==='profile')drawProfile();else drawSchema();persist();
}
function drawTable(){
 const tr=make('tr');tr.append(make('th','Row'));
 for(const f of visible){
  const th=make('th'),b=btn(name(f)+(sort===f?(desc?' ↓':' ↑'):''),()=>{desc=sort===f?!desc:false;sort=f;page=0;sortedResult();draw();});
  th.setAttribute('aria-sort',sort===f?(desc?'descending':'ascending'):'none');b.title=f;th.append(b);tr.append(th);
 }
 $('head').replaceChildren(tr);$('body').replaceChildren();
 for(const i of matches.slice(page*pageSize,(page+1)*pageSize)){
  const line=make('tr'),first=make('td'),b=btn(String(i+1),()=>openRecord(i));b.setAttribute('aria-label','Inspect record '+(i+1));first.append(b);line.append(first);
  for(const f of visible){const v=val(rows[i],f),td=make('td',v===''?'(blank)':label(f,v));if(v==='')td.className='empty';td.title=v;line.append(td);}
  $('body').append(line);
 }
 $('range').textContent=matches.length?fmt(page*pageSize+1)+'–'+fmt(Math.min((page+1)*pageSize,matches.length))+' of '+fmt(matches.length):'No matching records. Clear a filter or change the search.';
 $('prev').disabled=!page;$('next').disabled=(page+1)*pageSize>=matches.length;
}
function filterTo(f,v){filter.set(f,v);page=0;mode='rows';refresh();}
function fieldMatch(f,q){return (f+' '+name(f)+' '+(data.info[f]||[]).join(' ')).toLowerCase().includes(q.toLowerCase());}
function drawProfile(){
 const f=profile,values=matches.map(i=>val(rows[i],f));$('field-title').textContent=name(f);
 const counts=new Map();for(const v of values)counts.set(v,(counts.get(v)||0)+1);
 const blank=counts.get('')||0,nums=values.filter(numeric).map(Number);
 const out=$('profile-content');out.replaceChildren();const stats=make('div');stats.className='statgrid';out.append(stats);
 const stat=(n,k)=>{const d=make('div');d.append(make('strong',fmt(n)),make('small',k));stats.append(d);};
 stat(values.length,'Rows');stat(counts.size-(blank?1:0),'Distinct nonblank');stat(blank,'Blank');stat(nums.length,'Numeric');
 if(!values.length){out.append(make('p','No records in this selection.'));return;}
 const observedFields=['indicator_id','unit','series_version','sector','population_group'];
 const mixed=['value','numerator','denominator','value_as_printed'].includes(f)&&observedFields.some(k=>ix.has(k)&&new Set(matches.map(i=>val(rows[i],k))).size>1);
 const categorical=['report_year','data_year','source_page','PDF_Page','Report_Year','Year','Source_Row','Printed_Page'].includes(f);
 const bar=(text,n,max,action)=>{const b=action?btn('',action):make('div');b.className='bar';const track=make('div'),mark=make('i');mark.style.width=(100*n/max)+'%';track.append(mark);b.append(make('span',text),track,make('span',fmt(n)));out.append(b);};
 if(!mixed&&!categorical&&nums.length&&nums.length===values.length-blank){
  nums.sort((a,b)=>a-b);const lo=nums[0],hi=nums.at(-1),mid=Math.floor(nums.length/2);stat(lo,'Minimum');stat(nums.length%2?nums[mid]:(nums[mid-1]+nums[mid])/2,'Median');stat(hi,'Maximum');
  out.append(make('h3','Numeric distribution'),make('p','Select a range to inspect its records.'));
  if(lo===hi){bar(fmt(lo),nums.length,nums.length,()=>applyRule({f,op:'between',lo:String(lo),hi:String(hi)}));return;}
  const bins=Array(8).fill(0),step=(hi-lo)/bins.length;for(const n of nums)bins[Math.min(7,Math.floor((n-lo)/step))]++;
  bins.forEach((n,j)=>bar(fmt(lo+j*step)+(j===7?' – ':' to < ')+fmt(j===7?hi:lo+(j+1)*step),n,Math.max(...bins),()=>applyRule({f,op:'between',lo:String(lo+j*step),hi:String(j===7?hi:lo+(j+1)*step),open:j<7})));return;
 }
 if(mixed){out.append(make('p','This selection mixes measures or reporting groups. Filter to a single measure, definition, sector and group to inspect its numeric distribution.'));return;}
 const popular=[...counts].sort((a,b)=>b[1]-a[1]||sortText(a[0],b[0])).slice(0,12);
 out.append(make('h3','Most frequent values'),make('p','Select a value to filter the records.'));
 for(const [v,n] of popular)bar(label(f,v)||'(blank)',n,popular[0][1],()=>filterTo(f,v));
}
function drawSchema(){
 const found=data.fields.filter(f=>fieldMatch(f,$('schema-search').value));$('schema-list').replaceChildren();
 for(const f of found.slice(0,schemaLimit)){
  const box=make('div');box.className='schema-entry';box.append(btn(name(f),()=>{profile=f;mode='profile';draw();}));
  const code=make('p',f);code.className='schema-code';box.append(code);
  const definition=definitions[f]||data.info[f]?.[3]||'',unit=data.info[f]?.[1];if(definition||unit)box.append(make('p',[definition,unit?'Unit: '+unit:''].filter(Boolean).join(' · ')));$('schema-list').append(box);
 }
 if(!found.length)$('schema-list').append(make('p','No matching fields.'));
 $('schema-more').hidden=found.length<=schemaLimit;
}
function openPicker(which){
 pickMode=which;pickLimit=60;$('pick-title').textContent=which==='columns'?'Visible columns':which==='filter'?'Choose a column to filter':'Profile a column';
 $('pick-search').value='';drawPicker();$('picker').showModal();$('pick-search').focus();
}
function drawPicker(){
 const found=data.fields.filter(f=>fieldMatch(f,$('pick-search').value));$('pick-list').replaceChildren();
 for(const f of found.slice(0,pickLimit)){
  if(pickMode==='filter'){$('pick-list').append(btn(name(f),()=>openCondition(f)));continue;}
  if(pickMode==='profile'){$('pick-list').append(btn(name(f),()=>{profile=f;$('picker').close();draw();}));continue;}
  const wrap=make('label');wrap.className='field-choice';const check=make('input');check.type='checkbox';check.checked=visible.includes(f);check.disabled=check.checked&&visible.length===1;
  check.onchange=()=>{visible=check.checked?[...visible,f]:visible.filter(k=>k!==f);draw();drawPicker();};
  wrap.append(check,make('span',name(f)));$('pick-list').append(wrap);
 }
 if(!found.length)$('pick-list').append(make('p','No matching columns.'));$('pick-more').hidden=found.length<=pickLimit;
}
function openRecord(i){recordIndex=i;recordLimit=60;$('record-search').value='';const row=rows[i];
 const file=val(row,'source_report')||val(row,'Source_File'),pg=val(row,'source_page')||val(row,'PDF_Page')||val(row,'PDF_Pages');
 $('record-source').replaceChildren();for(const p of new Set(pg.split(/[,| ]+/).filter(x=>/^\d+$/.test(x)))){
  if(file){const a=make('a',file+' · PDF page '+p);a.href='../dist/sources/'+encodeURIComponent(file)+'#page='+p;a.target='_blank';a.rel='noopener';$('record-source').append(a,make('br'));}
 }drawRecord();$('record').showModal();
}
function drawRecord(){
 const found=data.fields.filter(f=>fieldMatch(f,$('record-search').value));$('record-fields').replaceChildren();
 for(const f of found.slice(0,recordLimit)){$('record-fields').append(make('dt',name(f)),make('dd',val(rows[recordIndex],f)||'(blank)'));}
 $('record-more').hidden=found.length<=recordLimit;
}
function validRule(r){
 if(!r||!ix.has(r.f))return false;
 if(r.op==='blank')return true;
 if(['contains','is'].includes(r.op))return typeof r.lo==='string' && r.lo.length>0;
 return r.op==='between' && typeof r.lo==='string' && typeof r.hi==='string' &&
   r.lo.trim()!=='' && r.hi.trim()!=='' && Number.isFinite(Number(r.lo)) && Number.isFinite(Number(r.hi)) && Number(r.lo)<=Number(r.hi);
}
function passesRule(row,r){
 const v=val(row,r.f);
 if(r.op==='blank')return v==='';
 if(r.op==='is')return v===r.lo;
 if(r.op==='contains')return (v+' '+label(r.f,v)).toLowerCase().includes(r.lo.toLowerCase());
 return numeric(v)&&Number(v)>=Number(r.lo)&&(r.open?Number(v)<Number(r.hi):Number(v)<=Number(r.hi));
}
function applyRule(r){rules.push(r);mode='rows';page=0;refresh();}
function openCondition(f){
 ruleField=f;$('picker').close();$('rule-field').textContent=name(f);$('rule-error').textContent='';
 $('operator').value='is';$('operand').value='';$('upper').value='';showOperands();$('condition').showModal();
}
function showOperands(){
 const op=$('operator').value;$('bounds').hidden=op==='blank';$('upper-label').hidden=op!=='between';
 $('operand-label').firstElementChild.textContent=op==='between'?'Minimum':'Value';
 $('operand').type=op==='between'?'number':'text';$('operand').step='any';
}
$('add-filter').onclick=()=>openPicker('filter');
$('operator').onchange=showOperands;
$('rule-form').onsubmit=e=>{
 e.preventDefault();const rule={f:ruleField,op:$('operator').value,lo:$('operand').value,hi:$('upper').value};
 if(!validRule(rule)){$('rule-error').textContent='Enter a value or a numeric range with the minimum first.';return;}
 $('condition').close();applyRule(rule);
};
function download(fields){
 const quote=s=>'"'+s.replaceAll('"','""')+'"';const lines=[fields.map(quote).join(',')+'\r\n'];const cols=fields.map(index);
 for(const i of matches)lines.push(cols.map(k=>quote(data.strings[rows[i][k]])).join(',')+'\r\n');
 const url=URL.createObjectURL(new Blob(lines,{type:'text/csv;charset=utf-8'}));const a=make('a');a.href=url;a.download=meta.key+'-selection.csv';a.click();$('export-dialog').close();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
$('group').replaceChildren(...opts([['','All collections'],...['Research panel','Wide CSV','State panel','Annual tables'].map(g=>[g,g])],''));
$('year').replaceChildren(...opts([['','All editions'],...Array.from({length:23},(_,i)=>[String(2024-i),String(2024-i)])],''));
for(const id of ['find-set','group','year'])$(id).oninput=()=>{libraryLimit=35;renderLibrary();};
$('more-sets').onclick=()=>{libraryLimit+=50;renderLibrary();};
$('library-toggle').onclick=()=>{$('library-toggle').setAttribute('aria-expanded',String($('library-toggle').getAttribute('aria-expanded')!=='true'));};
let searchTimer;$('query').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{if(data){page=0;refresh();}},120);};
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>{mode=b.dataset.view;draw();};
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>$(b.dataset.close).close();
$('prev').onclick=()=>{page--;draw();};$('next').onclick=()=>{page++;draw();};
$('schema-search').oninput=()=>{schemaLimit=60;drawSchema();};$('schema-more').onclick=()=>{schemaLimit+=60;drawSchema();};
$('cols').onclick=()=>openPicker('columns');$('choose-profile').onclick=()=>openPicker('profile');$('pick-search').oninput=()=>{pickLimit=60;drawPicker();};$('pick-more').onclick=()=>{pickLimit+=60;drawPicker();};
$('record-search').oninput=()=>{recordLimit=60;drawRecord();};$('record-more').onclick=()=>{recordLimit+=60;drawRecord();};
$('export').onclick=()=>{$('export-summary').textContent=fmt(matches.length)+' matching rows · '+visible.length+' visible columns · '+fmt(data.fields.length)+' total columns.';$('export-dialog').showModal();};
$('export-all').onclick=()=>download(data.fields);$('export-visible').onclick=()=>download(visible);
chooseDataset(params.get('dataset')||'core',true);
