'use strict';
const release = window.TB_RELEASE;
window.TB_YEARS = window.TB_YEARS || {};
const $ = id => document.getElementById(id);
const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const node = (tag, text, cls) => {const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const svgNode = (tag, attrs, text) => {const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text!=null)e.textContent=text;return e};
const downloads = release.downloads;
const size = n => n>=1048576?(n/1048576).toFixed(1)+' MiB':Math.ceil(n/1024)+' KiB';
for(const [name,value] of Object.entries({years:release.stats.years,tables:release.stats.tables,states:release.stats.states,fields:release.stats.fields}))$('stat-'+name).textContent=number.format(value);
for(const el of document.querySelectorAll('[data-download]')){const meta=downloads[el.dataset.download];el.href=meta.file;if(el.querySelector('small'))el.querySelector('small').textContent=size(meta.bytes)}
const fileTypes=[
 ['xlsx','Combined state workbook','Two data sheets and a dictionary sheet. Use this version in Excel.','XLSX'],
 ['csv','Combined state CSV','All year-labelled fields in one file. Its width exceeds Excel’s limit for one sheet.','CSV'],
 ['dictionary','Column dictionary','Exact column names, printed headings, units, periods and geographic qualifiers.','CSV'],
 ['lineage','Source rows and issue logs','Trace each linked entry to its original geography, printed value, table and page.','ZIP'],
 ['verification','Verification summary','Annual coverage, source links and the results of the CSV-to-Excel comparison.','Markdown'],
 ['codebook','Release codebook','How to read the files, interpret blanks and work with historical boundaries.','Markdown']
];
for(const [key,title,desc,type] of fileTypes){
 const block=node('div',null,'file'),copy=node('div');copy.append(node('h3',title),node('p',desc));
 const a=node('a',type+' · '+size(downloads[key].bytes));a.href=downloads[key].file;a.download='';a.setAttribute('aria-label','Download '+title+' ('+type+')');block.append(copy,a);$('file-list').append(block);
}
const years=release.years.slice().sort((a,b)=>b.year-a.year);
for(const id of ['preview-year','dict-year','annual-year'])for(const item of years)$(id).add(new Option(item.year,item.year));
function annual(){const item=years.find(y=>y.year===Number($('annual-year').value));$('annual-summary').textContent=item.year+' edition · '+item.tables+' separate tables ('+item.annexures+' annexure and '+item.chapters+' chapter) · '+number.format(item.fields)+' combined-file fields.';$('annual-download').href=item.file;$('annual-download').textContent='Download ZIP · '+size(item.bytes)}
$('annual-year').onchange=annual;annual();

const map=release.map;
const colors=['#dcebf4','#a8ccdf','#70a8c7','#357da4','#144a70'];
const bounds=[100,150,200,250];
const areaPaths=new Map(),values=new Map(map.areas.map(a=>[a.name,a.value]));
const national=map.trend.at(-1)[2];
const paint=n=>n==null?'#d7d9d4':colors[bounds.filter(v=>n>=v).length];
const mapSource='Source: '+map.report+' India TB report, table 1.2, PDF page '+map.page+'.';
$('figure-note').textContent=mapSource+' A low rate can mean fewer cases or more missed cases. Compare with estimated incidence before drawing conclusions.';
$('hero-state').add(new Option('All India','India'));for(const name of release.states)$('hero-state').add(new Option(name,name));
function showArea(name){const value=name==='India'?national:values.get(name);$('rate-value').textContent=value==null?'No figure':number.format(value);for(const [key,p] of areaPaths)p.classList.toggle('chosen',key===name)}
for(const area of map.areas){
 const path=svgNode('path',{d:area.d,fill:paint(area.value),'data-state':area.name});
 path.append(svgNode('title',{},area.name+' · '+(area.value==null?'No figure':number.format(area.value)+' per 100,000')));
 path.onclick=()=>{$('hero-state').value=area.name;showArea(area.name)};
 $('india').append(path);areaPaths.set(area.name,path);
}
for(const [i,label] of ['Under 100','100 to under 150','150 to under 200','200 to under 250','250 or more'].entries()){const chip=node('i');chip.style.background=colors[i];chip.title=label+' per 100,000';$('mapscale').append(chip)}
for(const limit of ['<100','100','150','200','250+'])$('mapscale').append(node('small',limit));
$('hero-state').onchange=()=>showArea($('hero-state').value);showArea('India');
function drawLine(){
 const svg=$('hero-trend'),W=Math.max(270,svg.getBoundingClientRect().width),H=255,l=38,r=20,t=62,b=30;
 const container=$('trend-view');container.style.height='auto';container.style.minHeight='300px';svg.style.height=H+'px';
 svg.replaceChildren();svg.setAttribute('viewBox','0 0 '+W+' '+H);
 const pts=map.trend,first=Math.min(...pts.map(row=>row[1])),last=Math.max(...pts.map(row=>row[1]));
 const ceiling=Math.ceil(Math.max(...pts.map(row=>row[2]))/50)*50;
 const x=y=>l+(y-first)*(W-r-l)/Math.max(1,last-first),Y=v=>H-b-v*(H-t-b)/ceiling;
 const definitions={
  changing_programme_coverage:['Changing programme coverage','#406e91'],
  nationwide_programme_detection:['Nationwide programme · detection rate','#986729'],
  public_programme_notifications:['Public programme · notifications','#bb3037'],
  public_private_notifications:['Public and private notifications','#427b6b']
 };
 const category=row=>row[3]||(row[1]<2006?'changing_programme_coverage':row[1]<2010?'nationwide_programme_detection':row[1]<2016?'public_programme_notifications':'public_private_notifications');
 const groups=new Map();for(const point of pts){const id=category(point);if(!groups.has(id))groups.set(id,[]);groups.get(id).push(point)}
 for(let v=0;v<=ceiling;v+=50)svg.append(svgNode('line',{x1:l,x2:W-r,y1:Y(v),y2:Y(v),stroke:'#cfdbd6'}),svgNode('text',{x:l-6,y:Y(v)+4,'text-anchor':'end'},v));
 for(const yr of [...new Set([first,2006,2012,2018,last])].filter(y=>y>=first&&y<=last))svg.append(svgNode('text',{x:x(yr),y:H-9,'text-anchor':'middle'},yr));
 const rows=[-1000,-1000,-1000];
 for(const [year,label] of [[2006,'Nationwide coverage'],[2012,'Mandatory notification'],[2016,'Both sectors in series'],[2020,'COVID-19']]){
  if(year<first||year>last)continue;
  const width=label.length*5.1,left=Math.max(l,Math.min(W-r-width,x(year)-width/2));let row=rows.findIndex(end=>left>end+5);if(row<0)row=2;rows[row]=left+width;
  svg.append(svgNode('line',{x1:x(year),x2:x(year),y1:t-4,y2:H-b,stroke:'#9baab3','stroke-width':.8,'stroke-dasharray':'3 4','data-event-year':year}),svgNode('text',{x:left,y:12+row*14,style:'font-size:10px'},label));
 }
 for(const [id,points] of groups){
  const [label,color]=definitions[id];
  const d=points.map(([report,period,value],i)=>{const prev=points[i-1];const join=id!=='changing_programme_coverage'&&prev&&period===prev[1]+1&&report===prev[0]+1;return (join?'L':'M')+x(period).toFixed(2)+','+Y(value).toFixed(2)}).join(' ');
  svg.append(svgNode('path',{d,fill:'none',stroke:color,'stroke-width':2.8,'stroke-linejoin':'round','data-definition':id}));
  for(const [report,period,value] of points){const dot=svgNode('circle',{cx:x(period),cy:Y(value),r:3,fill:color,'data-year':period,'data-report':report,'data-definition':id});dot.append(svgNode('title',{},period+' data · '+report+' report · '+label+' · '+value+' per 100,000'));svg.append(dot)}
 }
 const latest=pts.at(-1),latestLabel=number.format(latest[2]);
 svg.append(svgNode('text',{x:x(latest[1]),y:Y(latest[2])-10,'text-anchor':'end',style:'font-weight:700;fill:#427b6b'},latestLabel));
 let legend=$('hero-trend-key');if(!legend){legend=node('div',null,'hero-trend-key');legend.id='hero-trend-key';legend.style.cssText='display:flex;flex-wrap:wrap;gap:4px 12px;font-size:11px;color:#405462;margin:5px 0 7px';svg.after(legend)}legend.replaceChildren();
 for(const [id] of groups){const [label,color]=definitions[id],entry=node('span'),chip=node('i');entry.style.cssText='display:flex;align-items:center;gap:5px';chip.style.cssText='display:inline-block;width:15px;height:2px;background:'+color;entry.append(chip,document.createTextNode(label));legend.append(entry)}
 container.querySelector('.axis-label').textContent='Data year';
}

function drawCaseGraphic(){
 const data=map.sectors,privateShare=100*data.private/data.total,privateDots=Math.round(privateShare);
 const lungs=$('case-lungs'),counts=[2,3,4,5,6,6,7,7,6,4],inset=[22,17,13,10,9,10,14,18,24,34];
 const colours={public:'#296a94',private:'#c52f37'};
 // A pair of lungs drawn with 100 equal dots. Fill the lower rows according to the rounded private share.
 const outline='M88 22C73 19 52 46 38 71C23 96 10 126 11 151C11 168 17 179 28 178C46 176 64 169 78 165C88 150 98 123 102 94C105 67 101 32 88 22Z';
 for(const transform of ['','translate(220 0) scale(-1 1)'])lungs.append(svgNode('path',{d:outline,transform,fill:'#e1eaf0',stroke:'#c2d2db','stroke-width':1.2}));
 lungs.append(svgNode('path',{d:'M110 8V48 M110 48Q103 59 92 64 M110 48Q117 59 128 64',fill:'none',stroke:'#9baeb8','stroke-width':5,'stroke-linecap':'round'}));
 let count=0;
 for(let row=0;row<counts.length;row++)for(let col=0;col<counts[row];col++)for(const side of [-1,1]){
  const sector=count++<100-privateDots?'public':'private';
  lungs.append(svgNode('circle',{cx:110+side*(inset[row]+col*11.4),cy:35+row*14+col*(row<5?2.3:-1.6),r:4.7,fill:colours[sector],'data-sector':sector}));
 }
 $('lung-desc').textContent='Of 100 dots representing TB notifications in India in '+data.period+', '+privateDots+' stand for private providers and '+(100-privateDots)+' for public providers.';
 $('case-total').textContent=number.format(data.total/100000)+' lakh';
 $('case-total').title=number.format(data.total)+' TB notifications';
 $('case-period').textContent='TB notifications in '+data.period;
 for(const [key,name] of [['public','Public providers'],['private','Private providers']]){
  const line=node('div',null,'sector-line'),chip=node('i');chip.style.background=colours[key];
  line.append(chip,node('span',name),node('b',(100*data[key]/data.total).toFixed(1)+'%'));line.title=number.format(data[key])+' notifications';$('case-sectors').append(line);
 }
}
function drawIncidence(){
 const svg=$('incidence-chart'), data=map.incidence;
 const width=Math.max(250,svg.getBoundingClientRect().width), height=215;
 const left=34,right=25,top=15,bottom=29;
 const first=data[0],last=data[data.length-1];
 const ceiling=Math.ceil(Math.max(...data.map(p=>p.high))/50)*50;
 const x=year=>left+(year-first.year)/(last.year-first.year)*(width-left-right);
 const y=value=>height-bottom-value/ceiling*(height-top-bottom);
 const points=(rows,field)=>rows.map(p=>x(p.year)+','+y(p[field])).join(' ');
 svg.setAttribute('viewBox','0 0 '+width+' '+height);
 svg.replaceChildren(svgNode('title',{id:'incidence-chart-desc'},'Estimated new TB episodes per 100,000 people in India fell from '+first.middle+' in '+first.year+' to '+last.middle+' in '+last.year+'. The shaded area shows the published low and high estimates.'));
 for(let value=0;value<=ceiling;value+=100){
  svg.append(svgNode('line',{x1:left,x2:width-right,y1:y(value),y2:y(value),stroke:'#ccd6dc'}),
   svgNode('text',{x:left-7,y:y(value)+4,'text-anchor':'end',class:'incidence-axis'},value));
 }
 svg.append(svgNode('polygon',{points:points(data,'high')+' '+points([...data].reverse(),'low'),fill:'#b7cbd7','fill-opacity':.74}));
 svg.append(svgNode('polyline',{points:points(data,'middle'),fill:'none',stroke:'#ad252f','stroke-width':3,'stroke-linejoin':'round'}));
 for(const p of data){
  const dot=svgNode('circle',{cx:x(p.year),cy:y(p.middle),r:3.3,fill:'#fff',stroke:'#ad252f','stroke-width':2,'data-year':p.year,'data-estimate':p.middle,'data-low':p.low,'data-high':p.high});
  dot.append(svgNode('title',{},p.year+' · '+p.middle+' per 100,000 (range '+p.low+'–'+p.high+')'));svg.append(dot);
  if((p.year-first.year)%2===0)svg.append(svgNode('text',{x:x(p.year),y:height-9,'text-anchor':'middle',class:'incidence-axis'},p.year));
 }
 for(const p of [first,last])svg.append(svgNode('text',{x:x(p.year),y:y(p.middle)-11,'text-anchor':'middle',class:'incidence-value'},p.middle));
 const change=Math.round(100*(last.middle-first.middle)/first.middle);
 $('figure-title').textContent='India’s estimated TB incidence '+(change<0?'fell ':'rose ')+Math.abs(change)+'%';
}
function drawTreatment(){
 const data=map.treatment, results=data.results;
 $('treatment-scope').textContent='India · Drug-sensitive TB patients notified in '+data.cohort+' · Public and private care';
 $('treatment-success').textContent=results.success.percent.toFixed(1)+'%';
 const labels={success:'Successful treatment',died:'Died',ltfu:'Lost to follow-up',failed:'Treatment failed',
  other:'Treatment regimen changed',not_evaluated:'Not evaluated',remainder:'Unaccounted for in the table'};
 const counts=new Intl.NumberFormat('en-GB');
 for(const [key,label] of Object.entries(labels)){
  const item=results[key], percent=item.percent.toFixed(1)+'%';
  const swatchClass='outcome-'+key;
  const segment=node('span',null,swatchClass);
  segment.style.width=(100*item.count/data.denominator)+'%';
  $('treatment-bar').append(segment);
  const li=node('li'),chip=node('i',null,swatchClass);
  chip.setAttribute('aria-hidden','true');
  li.append(chip,node('span',label),node('b',percent));
  li.title=counts.format(item.count)+' of '+counts.format(data.denominator);
  li.dataset.outcome=key;li.dataset.count=item.count;
  $('treatment-legend').append(li);
 }
}
function treatmentNote(){
 const d=map.treatment, counts=new Intl.NumberFormat('en-GB');
 return 'Outcomes cover patients who started treatment. Percentages use all '+counts.format(d.denominator)+' notified patients. The listed outcomes leave '+counts.format(d.results.remainder.count)+' patients unaccounted for. Source: India TB Report 2024, Table '+d.source.table+', PDF page '+d.source.page+'.';
}
function view(mode){
 for(const k of ['treatment','incidence','cases','map','trend']){$(k+'-view').hidden=mode!==k;$(k+'-tab').setAttribute('aria-pressed',String(mode===k))}
 $('figure-title').textContent={treatment:'How often did TB treatment succeed?',incidence:'India’s estimated TB incidence',cases:'Who reported India’s TB cases?',map:'Where TB cases were reported',trend:'India’s case-reporting rate'}[mode];
 $('figure-note').textContent=mode==='treatment'?treatmentNote():mode==='incidence'?'The 2024 report estimates TB incidence for each year using the same model series. Source: India TB Report 2024, Table 2, PDF page 44.':mode==='cases'?'Each dot represents about 1% of notifications. Source: '+map.sectors.year+' India TB report, table '+map.sectors.table+', PDF page '+map.sectors.page+'.':mode==='map'?mapSource+' A low rate can mean fewer cases or more missed cases. Compare with estimated incidence before drawing conclusions.':'Source: India TB annual reports. Coloured lines follow one reporting definition. Early dots use changing programme coverage. The 2017 report includes public and private notifications for 2016.';
 if(mode==='incidence')drawIncidence();
 if(mode==='trend')drawLine();
}
drawTreatment();drawCaseGraphic();view('treatment');
for(const k of ['treatment','incidence','cases','map','trend'])$(k+'-tab').onclick=()=>view(k);
window.addEventListener('resize',()=>{if(!$('incidence-view').hidden)drawIncidence();if(!$('trend-view').hidden)drawLine()});

const loads=new Map();
function loadYear(y){
 if(window.TB_YEARS[y])return Promise.resolve(window.TB_YEARS[y]);
 if(!loads.has(y))loads.set(y,new Promise((resolve,reject)=>{
  const el=document.createElement('script');el.src='assets/years/'+y+'.js';
  el.onload=()=>window.TB_YEARS[y]?resolve(window.TB_YEARS[y]):reject(new Error('Edition data unavailable'));
  el.onerror=()=>{loads.delete(y);reject(new Error('Edition file unavailable'))};document.head.append(el);
 }));
 return loads.get(y);
}
let previewPage=0,dictPage=0,pickedColumn=null,previewData=null,dictData=null;
const pageSize=6,dictSize=5;
const displayHeading=s=>s.replace(/([a-z])[-]\s+([a-z])/gi,'$1$2').replace(/\b(Pulmonary|Completed|Transferred)\d+\b/gi,'$1').replace(/[*†‡]+(?=\s|$)/g,'').trim();
const columnTitle=c=>displayHeading(c.label||c.code);
function previewTitle(c){
 const name=c.code.replace(/__\d{4}$/,'');
 const count=name.match(/^tb_notified_cases_(public|private|total)_count$/);
 if(count)return {public:'Public notifications',private:'Private notifications',total:'Total notifications'}[count[1]];
 const rate=name.match(/^tb_notification_rate_(public|private|total)_per_100000$/);
 if(rate)return {public:'Public notification rate',private:'Private notification rate',total:'Overall notification rate'}[rate[1]];
 return columnTitle(c);
}

function lookup(year,code){
 $('dict-year').value=String(year);$('field-query').value=code;dictPage=0;
 refreshDictionary(true);document.getElementById('dictionary').scrollIntoView();
}
function renderPreview(){
 if(!previewData)return;
 const data=previewData,chosen=pickedColumn==null?data.preview:[pickedColumn],year=$('preview-year').value;
 const scope=$('preview-scope');scope.hidden=pickedColumn==null;
 if(pickedColumn!=null){const c=data.columns[pickedColumn];scope.textContent=[c.section+' table '+c.table,c.qualifier,c.scope,c.period].filter(Boolean).join(' · ')}
 const head=node('tr'),first=node('th','State / Union Territory');first.scope='col';head.append(first);
 for(const index of chosen){const c=data.columns[index],th=node('th'),b=node('button',previewTitle(c));th.scope='col';b.title=c.code;b.onclick=()=>lookup(year,c.code);th.append(b,node('small',c.unit||'Unit unspecified'));head.append(th)}
 $('preview-table').tHead.replaceChildren(head);const tbody=$('preview-table').tBodies[0];tbody.replaceChildren();
 const start=previewPage*pageSize,end=Math.min(start+pageSize,release.states.length);
 for(let i=start;i<end;i++){const tr=node('tr'),label=node('th',release.states[i]);label.scope='row';tr.append(label);for(const k of chosen){const value=data.rows[i][k];tr.append(node('td',value===''||value==null?'—':value))}tbody.append(tr)}
 $('preview-count').replaceChildren(document.createTextNode('States and UTs '+(start+1)+'–'+end+' of '+release.states.length+' · '+chosen.length+' of '+number.format(data.columns.length)+' fields'));
 if(pickedColumn!=null){const reset=node('button','Restore sample','field-preview');reset.onclick=()=>{pickedColumn=null;renderPreview()};$('preview-count').append(document.createTextNode(' '),reset)}
 $('preview-prev').disabled=start===0;$('preview-next').disabled=end>=release.states.length;
}
async function refreshPreview(){
 const year=$('preview-year').value;try{const data=await loadYear(year);if(year!==$('preview-year').value)return;previewData=data;renderPreview()}catch{if(year!==$('preview-year').value)return;previewData=null;$('preview-table').tHead.replaceChildren();$('preview-table').tBodies[0].replaceChildren();$('preview-count').textContent='The preview file could not be opened. Download the combined CSV below.'}
}
$('preview-year').onchange=()=>{pickedColumn=null;previewPage=0;refreshPreview()};$('preview-prev').onclick=()=>{previewPage--;renderPreview()};$('preview-next').onclick=()=>{previewPage++;renderPreview()};
function previewField(year,index){$('preview-year').value=year;pickedColumn=index;previewPage=0;refreshPreview();$('preview').scrollIntoView()}
function renderDictionary(openFirst=false){
 if(!dictData)return;const y=$('dict-year').value,query=$('field-query').value.trim().toLowerCase(),terms=query.split(/\s+/).filter(Boolean);
 const matches=[];
 for(const [index,c] of dictData.columns.entries()){
  if(query!==c.code.toLowerCase()&&!$('dict-variants').checked&&(c.code.split('__').length>2||c.code.includes('_source_note')))continue;
  const hay=[c.code,c.label,c.table,c.unit,c.scope,c.definition].join(' ').toLowerCase();
  if(terms.every(t=>hay.includes(t)))matches.push(index);
 }
 if(query){const relevance=c=>c.code.toLowerCase()===query?3:c.label.toLowerCase().includes(query)?2:c.code.includes(query)?1:0;matches.sort((a,b)=>relevance(dictData.columns[b])-relevance(dictData.columns[a]))}
 const start=dictPage*dictSize,end=Math.min(start+dictSize,matches.length),results=$('dict-results');results.replaceChildren();
 $('dict-status').textContent=number.format(matches.length)+' matching '+(matches.length===1?'field':'fields')+' in the '+y+' edition';
 for(const index of matches.slice(start,end)){
  const c=dictData.columns[index],el=node('details',null,'field'),summary=node('summary');
  const label=node('span',null,'dict-label');label.append(node('b',columnTitle(c)));
  summary.append(label,node('small',c.unit||'Unit unspecified'));el.append(summary);
  const body=node('div',null,'field-body');body.append(node('code',c.code));const dl=node('dl');
  for(const [key,value] of [['Printed definition',c.definition],['Unit',c.unit],['Source table',c.table],['Section',c.section],['Data period',c.period||'Unspecified in the dictionary'],['Geographic scope',c.scope],['Geographic qualifier',c.qualifier],['Comparable editions',c.comparable]])if(value){dl.append(node('dt',key),node('dd',value))}
  const show=node('button','View state values for this field','field-preview');show.onclick=()=>previewField(y,index);
  body.append(dl,show);el.append(body);el.open=openFirst&&index===matches[0];results.append(el);
 }
 if(!matches.length)results.append(node('p','Try another term or choose a different report edition.','note'));
 $('dict-page').textContent=matches.length?'Fields '+(start+1)+'–'+end+' of '+number.format(matches.length):'';
 $('dict-prev').disabled=start===0;$('dict-next').disabled=end>=matches.length;
}
async function refreshDictionary(open=false){
 const y=$('dict-year').value;try{const data=await loadYear(y);if(y!==$('dict-year').value)return;dictData=data;renderDictionary(open)}
 catch{if(y!==$('dict-year').value)return;dictData=null;$('dict-results').replaceChildren();$('dict-status').textContent='The edition file could not be opened. Download the full dictionary above.'}
}
$('dict-variants').onchange=()=>{dictPage=0;renderDictionary()};
$('dict-year').onchange=()=>{dictPage=0;refreshDictionary()};$('field-query').oninput=()=>{dictPage=0;refreshDictionary()};$('dict-prev').onclick=()=>{dictPage--;renderDictionary()};$('dict-next').onclick=()=>{dictPage++;renderDictionary()};
refreshPreview();refreshDictionary();
const maxTables=Math.max(...years.map(item=>item.tables));
const coverage=$('coverage-list');
for(const item of years){
 const row=node('div',null,'coverage-row'),track=node('span',null,'coverage-track');
 for(const [name,n] of [['annex',item.annexures],['chapter',item.chapters]]){const bar=node('i',null,name);bar.style.width=(100*n/maxTables)+'%';track.append(bar)}
 track.setAttribute('aria-hidden','true');row.append(node('b',item.year),track,node('span',item.tables+' tables · '+item.annexures+' annexure, '+item.chapters+' chapter'));coverage.append(row);
}
$('verification-summary').textContent='The combined-file check compared '+number.format(release.stats.checkedCells)+' data cells between CSV and Excel, including blanks. The file contains '+number.format(release.stats.filledCells)+' nonempty data cells. The source-row file contains '+number.format(release.stats.sourceRows)+' entries linking released values to the reports.';
let catalogPage=0;
function renderCatalog(){
 const year=$('annual-year').value,needle=$('table-query').value.toLowerCase().trim(),tables=window.TB_TABLES[year];
 const filtered=tables.filter(r=>[r.name,r.id,r.section,r.file].join(' ').toLowerCase().includes(needle));
 const start=catalogPage*6,end=Math.min(start+6,filtered.length),list=$('catalog-list');list.replaceChildren();
 $('catalog-count').textContent=filtered.length?'Showing '+(start+1)+'–'+end+' of '+filtered.length+' tables in the '+year+' package.':'No matching tables in this edition.';
 for(const r of filtered.slice(start,end)){
  const item=node('div',null,'catalog-item');item.append(node('b',r.name||r.file),node('span',r.section+' · '+r.id+(r.pages?' · PDF page '+r.pages:'')+(r.source&&year==='2016'?' · '+r.source:'')),node('code',r.file));list.append(item);
 }
 $('catalog-prev').disabled=start===0;$('catalog-next').disabled=end>=filtered.length;
}
$('annual-year').onchange=()=>{annual();catalogPage=0;renderCatalog()};
$('table-query').oninput=()=>{catalogPage=0;renderCatalog()};$('catalog-prev').onclick=()=>{catalogPage--;renderCatalog()};$('catalog-next').onclick=()=>{catalogPage++;renderCatalog()};renderCatalog();
