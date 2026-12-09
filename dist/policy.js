'use strict';
const fields=window.POLICY_FIELDS, data=window.POLICY_VALUES={}, national=window.POLICY_NATIONAL;
const stateNames=window.TB_RELEASE.states, el=id=>document.getElementById(id), pending=new Map();
const ns='http://www.w3.org/2000/svg';
const topics={score:'Core',diagnosis:'Diagnosis',treatment:'Treatment',resistance:'Drug resistance',comorbidity:'HIV & comorbidity',prevention:'Prevention & support'};
const score=['tb_case_reporting_rate','confirmed_pct','treatment_success_pct','hiv_status_pct','hh_tpt_pct','npy_paid_n'];
const trendKeys=['tb_notifications','tb_case_reporting_rate','treatment_success_pct','tb_examination_rate','child_tb_share_pct','hiv_status_pct'];
const shortLabels={tb_case_reporting_rate:'Notifications / lakh',confirmed_pct:'Lab-confirmed %',treatment_success_pct:'Success %',hiv_status_pct:'HIV status known %',hh_tpt_pct:'Contacts starting TPT %',npy_paid_n:'Nutrition beneficiaries',rif_result_pct:'Rifampicin result %',mdr_start_pct:'MDR treatment started %',art_pct:'ART started %',dm_status_pct:'Diabetes status known %',notified_public:'Public notifications',notified_private:'Private notifications',started_pct:'Treatment started %',tb_examination_rate:'Examinations / lakh',child_tb_share_pct:'Children %',loss_to_followup_pct:'Lost to follow-up %'};
const formatter=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2});
const params=new URLSearchParams(location.search);
let ascending=params.get('order')==='asc',sortKey=params.get('sort')||'tb_case_reporting_rate',renderId=0;
let selectedState=stateNames.includes(params.get('state'))?params.get('state'):'',districtBundle=null,currentKeys=[],currentRows=[];
function node(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n}
function svgNode(tag,attrs,text){const n=document.createElementNS(ns,tag);for(const [k,v]of Object.entries(attrs))n.setAttribute(k,v);if(text!==undefined)n.textContent=text;return n}
function get(key){
 if(!pending.has(key))pending.set(key,new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src='assets/policy/'+encodeURIComponent(key)+'.js';
  s.onload=()=>resolve(data[key]);s.onerror=()=>{pending.delete(key);reject(new Error('Could not read '+fields[key].label))};document.head.append(s);
 }));return pending.get(key);
}
function group(d){if(['Diagnostics','Testing'].includes(d.topic))return 'diagnosis';if(['Treatment','Treatment outcomes'].includes(d.topic))return 'treatment';if(d.topic==='Drug resistance')return 'resistance';if(['HIV','Diabetes'].includes(d.topic))return 'comorbidity';if(['Prevention','Social support'].includes(d.topic))return 'prevention';return 'score'}
function unit(key,row){const u=row?.[14]||fields[key].unit;return u==='percent'?'%':u==='count'?'people':u.replace('per 100000 population','per lakh')}
function valueText(key,row,plain){if(!row)return '—';const v=+row[7];return !plain&&unit(key,row)==='people'&&Math.abs(v)>=100000?(v/100000).toLocaleString('en-IN',{maximumFractionDigits:2})+' lakh':formatter.format(v)+(unit(key,row)==='%'?'%':'')}
function periodText(row){return row[2]?row[2]+(row[4].includes('outcome')||row[4].includes('success')?' cohort':' data'):'Period not stated'}
function sourceLink(row){const a=node('a','p.'+row[10]);a.href='sources/'+encodeURIComponent(row[8])+'#page='+String(row[10]).split('|')[0];a.title=row[8]+', table '+row[9];a.target='_blank';return a}
function sameDefinition(a,b){return a[1]===b[1]&&a[4]===b[4]&&a[5]===b[5]&&a[6]===b[6]}
function availableRows(key,state,year){return (state==='India'?national[key]||[]:data[key]||[]).filter(r=>r[0]===state&&r[3]===String(year))}
function preferredRows(rows){
 const full=rows.filter(r=>['all','all sectors','total'].includes(r[5]));
 if(full.length)return full;
 const publicRows=rows.filter(r=>r[5]==='public');
 return publicRows.length?publicRows:rows;
}
function oneRow(key,state,year){const rows=preferredRows(availableRows(key,state,year));return rows.length===1?rows[0]:null}
function sourceText(row,key){return [row[1],fields[key].label,valueText(key,row),periodText(row),row[3]+' report',row[6],row[8]+', table '+row[9]+', PDF page '+row[10],row[15]].filter(Boolean).join(' · ')}
function showSource(row,key){el('detail').replaceChildren(node('span',sourceText(row,key)+' '),sourceLink(row))}
function comparableRows(key,current){
 const rows=(data[key]||[]).filter(r=>sameDefinition(r,current)&&/^\d{4}$/.test(r[2])&&+r[2]<=+current[2]).sort((a,b)=>a[2]-b[2]);
 if(rows.length<4||new Set(rows.map(r=>r[2])).size!==rows.length||current[4].includes('expanding_coverage')||current[4].includes('programme_covered_population'))return [];
 const tail=[rows.at(-1)];for(let i=rows.length-2;i>=0&&+rows[i+1][2]-+rows[i][2]===1;i--)tail.unshift(rows[i]);return tail.length>=4?tail:[];
}
function miniTrend(key,current){
 const rows=comparableRows(key,current);if(!rows.length)return null;
 const vals=rows.map(r=>+r[7]),lo=Math.min(...vals),hi=Math.max(...vals),first=+rows[0][2],last=+rows.at(-1)[2];
 const svg=svgNode('svg',{class:'trendline',viewBox:'0 0 82 24',role:'img','aria-label':'Comparable observations '+first+'–'+last});
 const d=rows.map((r,i)=>(i?'L':'M')+(3+76*(r[2]-first)/(last-first))+','+(20-16*(r[7]-lo)/(hi-lo||1))).join('');
 svg.append(svgNode('path',{d,stroke:'#27627d','stroke-width':1.7,fill:'none'}));return svg;
}
function referenceClass(key,row){
 if(!row||row[0]!==row[1]||unit(key,row)!=='%')return '';
 const matches=(national[key]||[]).filter(n=>n[3]===row[3]&&n[4]===row[4]&&n[5]===row[5]&&n[6]===row[6]);
 if(matches.length!==1)return '';
 const delta=+row[7]-+matches[0][7];return Math.abs(delta)<.05?'at-reference':delta>0?'above':'below';
}
function options(){
 const old=el('measures').value,topic=el('topic').value;
 el('measures').replaceChildren();
 const matches=Object.values(fields).filter(d=>group(d)===topic).sort((a,b)=>a.label.localeCompare(b.label));
 for(const d of matches)el('measures').add(new Option(d.label,d.indicator_id));
 el('measure-control').hidden=topic==='score';
 const wanted=params.get('measure')||old;if(matches.some(d=>d.indicator_id===wanted))el('measures').value=wanted;
 if(topic!=='score')sortKey=el('measures').value;else if(!score.includes(sortKey))sortKey='tb_case_reporting_rate';
}
function syncUrl(){const q=new URLSearchParams({report:el('edition').value,topic:el('topic').value});if(params.get('embed'))q.set('embed',params.get('embed'));if(el('topic').value!=='score')q.set('measure',el('measures').value);if(selectedState)q.set('state',selectedState);if(sortKey)q.set('sort',sortKey);q.set('order',ascending?'asc':'desc');if(selectedState&&el('district-edition').value){q.set('districtReport',el('district-edition').value);q.set('districtMeasure',el('district-measure').value)}try{history.replaceState(null,'','?'+q)}catch{}}
function exportCSV(name,headers,rows){const csv='\ufeff'+[headers,...rows].map(r=>r.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n';const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=node('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
async function draw(){
 const id=++renderId,y=el('edition').value,topic=el('topic').value;
 const keys=topic==='score'?score.filter(k=>fields[k]):[el('measures').value].filter(Boolean);currentKeys=keys;
 el('scope').textContent='Loading reported figures…';syncUrl();
 try{
 await Promise.all([...new Set([...keys,...(selectedState?trendKeys:[])])].map(get));if(id!==renderId)return;
 const observations=new Map();currentRows=[];
 for(const key of keys)for(const state of stateNames){const rows=preferredRows(availableRows(key,state,y));observations.set(state+'|'+key,rows);for(const row of rows)currentRows.push({key,row})}
 const single=(state,key)=>{const a=observations.get(state+'|'+key)||[];return a.length===1?a[0]:null};
 const header=node('tr');for(const key of ['state',...keys]){const th=node('th'),b=node('button',key==='state'?'State / UT':shortLabels[key]||fields[key].label);b.title=key==='state'?'Sort by State/UT':fields[key].label+' · '+fields[key].unit;b.onclick=()=>{ascending=sortKey===key?!ascending:key==='state';sortKey=key;draw()};if(key===sortKey)th.setAttribute('aria-sort',ascending?'ascending':'descending');th.append(b);header.append(th)}el('head').replaceChildren(header);el('states').replaceChildren();
 const sorted=stateNames.slice().sort((a,b)=>{if(!keys.includes(sortKey))return (ascending?1:-1)*a.localeCompare(b);const va=single(a,sortKey),vb=single(b,sortKey);return (!va)-(!vb)||(va&&vb?(ascending?1:-1)*(+va[7]-+vb[7]):0)||a.localeCompare(b)});
 for(const state of sorted){const tr=node('tr'),th=node('th'),open=node('button',state);open.onclick=()=>selectState(state);th.append(open);tr.append(th);
  for(const key of keys){const td=node('td'),rows=observations.get(state+'|'+key)||[];for(const row of rows){const b=node('button',valueText(key,row,true));b.title=sourceText(row,key);b.onclick=()=>showSource(row,key);td.append(b);const spark=rows.length===1?miniTrend(key,row):null;if(spark)td.append(spark);if(rows.length>1||row[1]!==state)td.append(node('small',row[1]+' · '+row[5]));else td.append(node('small',periodText(row)));}if(!rows.length)td.textContent='—';td.className=referenceClass(key,single(state,key));tr.append(td)}el('states').append(tr);
 }
 const total=node('tr');total.append(node('th','India reference'));for(const key of keys){const td=node('td'),row=oneRow(key,'India',y);td.textContent=valueText(key,row,true);if(row)td.title=sourceText(row,key);total.append(td)}el('national').replaceChildren(total);
 el('scope').textContent=y+' report · '+(keys.includes(sortKey)?(shortLabels[sortKey]||fields[sortKey].label)+' sorted '+(ascending?'low to high':'high to low')+' · ':'')+stateNames.filter(s=>keys.some(k=>(observations.get(s+'|'+k)||[]).length)).length+' of 36 State/UTs have a reported figure.';
 el('comparison').hidden=!!selectedState;el('profile').hidden=!selectedState;document.body.classList.toggle('profile-open',!!selectedState);
 if(selectedState)await drawProfile(y,id);
 }catch(error){if(id===renderId)el('scope').textContent=error.message}
}
function selectState(state){selectedState=state;el('profile-state').value=state;districtBundle=null;draw()}
function currentLink(anchor){
 const url=new URL(location.href);if(anchor)url.hash=anchor;return url.href;
}
function showShare(container,anchor,embed=false){
 let box=container.querySelector('.share-field');if(!box){box=node('textarea');box.className='share-field';box.rows=2;box.readOnly=true;container.append(box)}
 const url=new URL(currentLink(anchor));if(embed){url.searchParams.set('embed',anchor);box.value='<iframe src="'+url.href+'" title="'+(anchor==='district'?'District map':fields[anchor]?.label||anchor)+'" width="100%" height="420" loading="lazy"></iframe>'}else box.value=url.href;
 box.focus();box.select();navigator.clipboard?.writeText(box.value).catch(()=>{});
}
function exportImage(svg,title,source,filename,format){
 const copy=svg.cloneNode(true),box=(svg.getAttribute('viewBox')||'0 0 300 160').split(/\s+/).map(Number),[x,y,width,height]=box;
 const scale=width/600,lines=[''];for(const word of source.split(' ')){if((lines.at(-1)+' '+word).length>90)lines.push(word);else lines[lines.length-1]+=(lines.at(-1)?' ':'')+word}const footer=(48+14*lines.length)*scale;
 copy.setAttribute('xmlns',ns);copy.setAttribute('width','1200');copy.setAttribute('height',String(1200*(height+footer)/width));copy.setAttribute('viewBox',[x,y,width,height+footer].join(' '));
 for(const text of copy.querySelectorAll('text')){text.setAttribute('font-family','Arial, sans-serif');if(!text.hasAttribute('font-size'))text.setAttribute('font-size','10')}
 copy.prepend(svgNode('rect',{x,y,width,height:height+footer,fill:'#fff'}));
 const text=svgNode('text',{x:x+8*scale,y:y+height+17*scale,fill:'#17384e','font-family':'Arial, sans-serif','font-size':12*scale},title);copy.append(text);
 lines.forEach((line,i)=>copy.append(svgNode('text',{x:x+8*scale,y:y+height+(35+i*14)*scale,fill:'#526773','font-family':'Arial, sans-serif','font-size':10*scale},line)));
 const blob=new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml;charset=utf-8'}),url=URL.createObjectURL(blob);
 const save=url=>{const a=node('a');a.href=url;a.download=filename+'.'+format;a.click()};
 if(format==='svg'){save(url);setTimeout(()=>URL.revokeObjectURL(url),2000);return}
 const img=new Image();img.onload=()=>{const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=1200*(height+footer)/width;canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);canvas.toBlob(png=>{const output=URL.createObjectURL(png);save(output);setTimeout(()=>URL.revokeObjectURL(output),2000)},'image/png');URL.revokeObjectURL(url)};img.src=url;
}
function chartTools(container,key,rows,svg){
 const tools=node('div');tools.className='chart-actions';
 const sourceYears=[...new Set(rows.map(r=>r[3]))].sort(),source='India TB Reports '+sourceYears[0]+(sourceYears.length>1?'–'+sourceYears.at(-1):'')+' · Source pages and definition versions are included in the CSV.';
 const add=(label,fn)=>{const b=node('button',label);b.type='button';b.onclick=fn;tools.append(b)};
 add('CSV',()=>exportCSV('India_TB_'+selectedState.replaceAll(' ','_')+'_'+key+'.csv',['State','Indicator','Value','Unit','Data_Year','Report_Year','Series_Version','Sector','Population_Group','Source_Report','Source_Table','PDF_Page'],rows.map(r=>[r[0],key,r[7],r[14]||fields[key].unit,r[2],r[3],r[4],r[5],r[6],r[8],r[9],r[10]])));
 if(svg)for(const format of ['svg','png'])add(format.toUpperCase(),()=>exportImage(svg,selectedState+' · '+fields[key].label+' · '+(unit(key,rows.at(-1))==='people'&&Math.max(...rows.map(r=>+r[7]))>=100000?'lakh people':unit(key,rows.at(-1))),source,'India_TB_'+selectedState.replaceAll(' ','_')+'_'+key,format));
 add('Link',()=>showShare(container,key));add('Embed',()=>showShare(container,key,true));container.append(tools);
}
function profileChart(key,state,year){
 const figure=node('figure');figure.className='profile-chart';figure.id=key;figure.append(node('h3',shortLabels[key]||fields[key].label));
 const candidates=(data[key]||[]).filter(r=>r[0]===state&&+r[3]<=+year),byYear=new Map();for(const r of candidates){if(!byYear.has(r[3]))byYear.set(r[3],[]);byYear.get(r[3]).push(r)}
 const rows=[...byYear.values()].flatMap(r=>{const p=preferredRows(r);return p.length===1?p:[]}).filter(r=>/^\d{4}$/.test(r[2])).sort((a,b)=>a[2]-b[2]);
 if(!rows.length){figure.append(node('p','No dated observations in this selection.'));return figure}
 const labels=new Map();for(const r of rows)labels.set(r[2],r);const points=[...labels.values()];
 if(points.length<4){const latest=points.at(-1),value=node('strong',valueText(key,latest));value.className='profile-latest';figure.append(value,node('p',periodText(latest)+' · '+points.length+' dated observation'+(points.length===1?'':'s')),sourceLink(latest));chartTools(figure,key,points,null);return figure}
 const countScale=unit(key,points.at(-1))==='people'&&Math.max(...points.map(r=>+r[7]))>=100000;figure.append(node('p',(countScale?'lakh people':unit(key,points.at(-1)))+' · data or cohort year'));
 const svg=svgNode('svg',{viewBox:'0 0 300 160',role:'img','aria-label':fields[key].label+' in '+state});
 const minX=+points[0][2],maxX=+points.at(-1)[2],maxY=Math.max(1,...points.map(r=>+r[7]))*1.1,x=v=>34+252*(v-minX)/(maxX-minX||1),Y=v=>130-v/maxY*105;
 for(const v of [0,maxY/2,maxY]){svg.append(svgNode('line',{x1:34,x2:287,y1:Y(v),y2:Y(v),stroke:'#d6e0e5'}));svg.append(svgNode('text',{x:30,y:Y(v)+3,'text-anchor':'end'},countScale?formatter.format(Math.round(v/10000)/10):formatter.format(Math.round(v*10)/10)))}
 for(const y of [...new Set([minX,maxX])])svg.append(svgNode('text',{x:x(y),y:150,'text-anchor':'middle'},y));
 let path='';points.forEach((r,i)=>{const previous=points[i-1],join=previous&&r[4]===previous[4]&&r[5]===previous[5]&&r[6]===previous[6]&&+r[2]-+previous[2]===1;path+=(join?'L':'M')+x(+r[2])+','+Y(+r[7]);const dot=svgNode('circle',{cx:x(+r[2]),cy:Y(+r[7]),r:2.5,fill:'#b32c39'});dot.append(svgNode('title',{},sourceText(r,key)));svg.append(dot)});svg.prepend(svgNode('path',{d:path,fill:'none',stroke:'#b32c39','stroke-width':2}));figure.append(svg,sourceLink(points.at(-1)));
 const details=node('details'),summary=node('summary','Values and source pages'),table=node('table');details.append(summary);for(const r of points){const tr=node('tr');tr.append(node('td',periodText(r)),node('td',valueText(key,r)));const td=node('td');td.append(sourceLink(r));tr.append(td);table.append(tr)}details.append(table);figure.append(details);chartTools(figure,key,points,svg);return figure;
}
async function drawProfile(year,id){
 const state=selectedState;el('profile-title').textContent=state+' · '+year+' report';el('profile-facts').replaceChildren();
 for(const [key,label]of [['tb_notifications','TB notifications'],['started_n','Started treatment'],['treatment_success_pct','Treatment success'],['notified_private','Private notifications']]){
  await get(key);if(id!==renderId)return;const row=oneRow(key,state,year),fact=node('div');fact.className='profile-fact';fact.append(node('strong',valueText(key,row)),node('span',label),node('small',row?periodText(row):'No eligible figure'));if(row)fact.append(sourceLink(row));el('profile-facts').append(fact);
 }
 el('profile-context').textContent='These figures use the periods printed in each source table. Treatment starts may be undated and outcomes may describe an earlier cohort.';
 el('profile-trends').replaceChildren(...trendKeys.map(k=>profileChart(k,state,year)));
 await drawDistrict(true);applyEmbeddedView();
}
function loadDistrict(state){const file='districts/state_'+stateNames.indexOf(state)+'.js';if(!pending.has(file))pending.set(file,new Promise((resolve,reject)=>{const s=node('script');s.src=file;s.onload=()=>resolve(window.TBDistrictBundles[state]);s.onerror=()=>{pending.delete(file);reject(new Error('District file could not be opened'))};document.head.append(s)}));return pending.get(file)}
function districtIsRate(info){return /percent|per cent|%|rate|per lakh|per 100/i.test(info.unit)}
function districtText(row,measure,info){const n=row.values[measure];return n===null||n===undefined?'—':formatter.format(n)+(districtIsRate(info)&&/percent|per cent|%/i.test(info.unit)?'%':'')}
async function drawDistrict(reset=false){
 const state=selectedState;if(!state)return;
 try{const bundle=await loadDistrict(state);if(selectedState!==state)return;districtBundle=bundle;
 const years=Object.keys(bundle.rows).sort((a,b)=>b-a);el('download-district').disabled=!years.length;if(!years.length){el('district-context').textContent='No district table for this state in the release.';el('district-scale').textContent='';el('district-rows').replaceChildren();el('district-map').replaceChildren();return}
 const previous=el('district-edition').value;el('district-edition').replaceChildren(...years.map(y=>new Option(y+' report',y)));
 let selected=reset?params.get('districtReport'):previous;if(!years.includes(selected))selected=years.find(y=>+y<=+el('edition').value)||years[0];el('district-edition').value=selected;
 const edition=window.POLICY_DISTRICTS[selected],rows=bundle.rows[selected]||[],keys=Object.keys(edition.indicators).filter(k=>rows.some(r=>r.values[k]!==null&&r.values[k]!==undefined));
 const old=reset?params.get('districtMeasure'):el('district-measure').value;el('district-measure').replaceChildren(...keys.map(k=>new Option(edition.indicators[k].label,k)));
 el('district-measure').value=keys.includes(old)?old:keys.find(k=>districtIsRate(edition.indicators[k]))||keys[0];
 const measure=el('district-measure').value,info=edition.indicators[measure];if(!info)return;el('district-edition').selectedOptions[0].textContent=(info.period?info.period+(/success|loss/.test(measure)?' cohort':' data')+' · ':'')+selected+' report';
 el('district-unit').textContent=info.unit;const numeric=rows.filter(r=>Number.isFinite(r.values[measure]));
 const filtered=rows.filter(r=>r.district.toLowerCase().includes(el('district-search').value.toLowerCase())&&(measure in r.raw||measure in r.values));
 const order=el('district-order').value;filtered.sort((a,b)=>order==='name'?a.district.localeCompare(b.district):((!Number.isFinite(a.values[measure]))-(!Number.isFinite(b.values[measure])))||(order==='low'?1:-1)*(a.values[measure]-b.values[measure])||a.district.localeCompare(b.district));
 el('district-rows').replaceChildren();for(const row of filtered){const tr=node('tr'),td=node('td'),button=node('button',row.district);button.onclick=()=>{el('district-context').textContent=row.district+' · '+districtText(row,measure,info)+' · '+info.label+' · '+(info.period||'Period not stated')+' · '+row.source+', table '+row.table+', PDF page '+row.pages[measure];};td.append(button);tr.append(td,node('td',districtText(row,measure,info)));const source=node('td'),a=node('a','p.'+(row.pages[measure]||'—'));a.href='sources/'+encodeURIComponent(row.source)+'#page='+(row.pages[measure]||'').split('|')[0];a.target='_blank';source.append(a);tr.append(source);el('district-rows').append(tr)}
 el('district-context').textContent=selected+' report · '+(info.period?'Data or cohort period '+info.period:'Period not stated')+' · '+numeric.length+' district figures · '+info.label+'.';
 drawDistrictMap(bundle,rows,selected,measure,info);
 el('district-map-note').textContent='Reference boundaries combine several years. Unmatched and historical reporting areas remain in the table.';syncUrl();
 }catch(error){el('district-context').textContent=error.message}
}
function drawDistrictMap(bundle,rows,year,measure,info){
 const svg=el('district-map');svg.replaceChildren();if(!bundle.geo){svg.setAttribute('viewBox','0 0 300 180');svg.append(svgNode('text',{x:10,y:70},'No district reference geometry'));return}
 const [x0,y0,x1,y1]=bundle.geo.bbox,pad=Math.max(x1-x0,y1-y0)*.05;svg.setAttribute('viewBox',[x0-pad,y0-pad,x1-x0+2*pad,y1-y0+2*pad].join(' '));
 const byShape=new Map();for(const row of rows){const match=bundle.matches[year]?.[row.state]?.[row.district];if(match&&match.state===selectedState&&!match.locationOnly&&!match.locationOnlyIndicators?.includes(measure)){if(byShape.has(match.district))byShape.set(match.district,null);else byShape.set(match.district,row)}}
 const max=Math.max(1,...rows.map(r=>r.values[measure]).filter(Number.isFinite)),isRate=districtIsRate(info);const colours=['#e9eff3','#c1d3df','#8daec5','#507f9e','#235472'];
 const percent=/percent|per cent|%/i.test(info.unit);
 el('district-scale').textContent=isRate?(percent?'Shading: under 50%, 50–69%, 70–84%, 85–94%, 95% or more.':'Shading: five equal ranges from 0 to '+formatter.format(max)+' '+info.unit+'.'):'Larger circles represent more reported patients.';
 for(const [name,shape]of Object.entries(bundle.geo.districts)){const row=byShape.get(name),value=row?.values[measure],has=Number.isFinite(value),path=svgNode('path',{d:shape.d,fill:has&&isRate?colours[percent?(value<50?0:value<70?1:value<85?2:value<95?3:4):Math.min(4,Math.floor(value/max*4))]:'#e7ecef'});path.append(svgNode('title',{},name+' · '+(has?districtText(row,measure,info):'No matched figure')));path.setAttribute('tabindex','0');path.setAttribute('role','button');path.setAttribute('aria-label',name+' · '+(has?districtText(row,measure,info):'No matched figure'));path.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();path.onclick()}};path.onclick=()=>{if(row)el('district-context').textContent=name+' · '+districtText(row,measure,info)+' · '+(info.period||'Period not stated')+' · PDF page '+row.pages[measure];};svg.append(path);if(has&&!isRate){const radius=Math.max(x1-x0,y1-y0)*.032*Math.sqrt(value/max);svg.append(svgNode('circle',{cx:shape.lx,cy:shape.ly,r:radius,fill:'#2b6588','fill-opacity':.7}))}}
}
for(const y of window.TB_RELEASE.years.map(r=>r.year).sort((a,b)=>b-a)){const notification=oneRow('tb_notifications','India',y);const label=notification?.[2]?y+' report · '+notification[2]+' notifications':y+' report';el('edition').add(new Option(label,y));}
if([...el('edition').options].some(o=>o.value===params.get('report')))el('edition').value=params.get('report');
for(const [key,name]of Object.entries(topics))el('topic').add(new Option(name,key));
const legacy=Object.values(fields).find(f=>f.topic===params.get('topic'));el('topic').value=topics[params.get('topic')]?params.get('topic'):legacy?group(legacy):'score';
for(const state of stateNames)el('profile-state').add(new Option(state,state));el('profile-state').value=selectedState;
el('edition').onchange=draw;el('measures').onchange=()=>{sortKey=el('measures').value;draw()};el('topic').onchange=()=>{options();draw()};el('profile-state').onchange=()=>selectState(el('profile-state').value);el('back-to-comparison').onclick=()=>selectState('');
el('district-edition').onchange=()=>drawDistrict();el('district-measure').onchange=()=>drawDistrict();el('district-search').oninput=()=>drawDistrict();el('district-order').onchange=()=>drawDistrict();
el('print-state').onclick=()=>window.print();el('download-state').onclick=()=>{const out=selectedState?[...new Set([...currentKeys,...trendKeys,'started_n','notified_private'])].flatMap(key=>preferredRows(availableRows(key,selectedState,el('edition').value)).map(row=>({key,row}))):currentRows;exportCSV('India_TB_'+(selectedState||'States').replaceAll(' ','_')+'_'+el('edition').value+'.csv',['State_UT','Indicator','Value','Unit','Data_Year','Report_Year','Reporting_Geography','Series_Version','Sector','Population_Group','Source_Report','Source_Table','PDF_Page'],out.map(({key,row})=>[row[0],key,row[7],row[14]||fields[key].unit,row[2],row[3],row[1],row[4],row[5],row[6],row[8],row[9],row[10]]))};
options();draw();

el('download-district').onclick=()=>{if(!districtBundle)return;const y=el('district-edition').value,k=el('district-measure').value,info=window.POLICY_DISTRICTS[y]?.indicators[k];if(!info)return;exportCSV('India_TB_'+selectedState.replaceAll(' ','_')+'_districts_'+y+'.csv',['State','District_As_Printed','Report_Year','Period_As_Printed','Indicator','Value_As_Printed','Numeric_Value','Unit','Source_Report','Source_Table','PDF_Page'],(districtBundle.rows[y]||[]).filter(r=>k in r.raw||k in r.values).map(r=>[r.state,r.district_as_printed,y,info.period,k,r.raw[k]??'',r.values[k]??'',info.unit,r.source,r.table,r.pages[k]??'']))};

function applyEmbeddedView(){
 const embed=params.get('embed');if(!embed)return;
 document.body.classList.add('embedded-profile');
 for(const chart of document.querySelectorAll('.profile-chart'))chart.hidden=chart.id!==embed;
 document.querySelector('.district-section').hidden=embed!=='district';
}
function districtExport(format){
 const y=el('district-edition').value,k=el('district-measure').value,info=window.POLICY_DISTRICTS[y]?.indicators[k];if(!info)return;
 exportImage(el('district-map'),selectedState+' · '+info.label, y+' report · '+(info.period||'Period not stated')+' · '+el('district-scale').textContent+' Mixed-year reference boundaries; source pages in district CSV.','India_TB_'+selectedState.replaceAll(' ','_')+'_district_'+y,format);
}
for(const format of ['svg','png'])el('district-'+format).onclick=()=>districtExport(format);
el('district-link').onclick=()=>showShare(document.querySelector('.district-section'),'district');
el('district-embed').onclick=()=>showShare(document.querySelector('.district-section'),'district',true);
