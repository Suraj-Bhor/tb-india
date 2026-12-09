/* Source-linked, offline findings. Each view retains its place and observation year. */
(() => {
  'use strict';
  const index=window.TB_STORY_INDEX;
  if(!index)return;
  const $=id=>document.getElementById(id);
  const create=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el};
  const svgEl=(tag,attrs,text)=>{const el=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs||{}))el.setAttribute(k,String(v));if(text!==undefined)el.textContent=text;return el};
  const params=new URLSearchParams(location.search);
  let area=index.states.includes(params.get('state'))?params.get('state'):'India';
  let year=index.years.includes(Number(params.get('year')))?Number(params.get('year')):2023;
  let active=null,updateId=0,firstRender=true;
  const loads=new Map(),figures=new Map();
  const number=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2});
  const short=value=>Math.abs(value)>=100000?(value/100000).toLocaleString('en-IN',{maximumSignificantDigits:3})+' lakh':number.format(value);
  const pct=value=>Number(value).toLocaleString('en-IN',{maximumFractionDigits:1})+'%';
  const palette=['#b72c38','#245675','#688579','#886142','#725b85','#467c87'];
  const outcomeColours={success:'#245675',died:'#b72c38',ltfu:'#a57538',failed:'#725b85',not_evaluated:'#8b969e',other:'#58928f',remainder:'#bac6cd'};
  const outcomeLabels={success:'Successful treatment',died:'Died',ltfu:'Lost to follow-up',failed:'Treatment failed',not_evaluated:'Not evaluated',other:'Regimen changed / other',remainder:'Unaccounted for'};
  const sourcesFor=rows=>[...new Map(rows.filter(r=>r.source_report&&r.source_page).map(r=>[r.source_report+'|'+r.source_page+'|'+r.source_table,r])).values()].sort((a,b)=>Number(b.report_year)-Number(a.report_year));
  const definitions={
    burden:{title:'Estimated burden and recorded cases',note:'The difference is between a model estimate and notifications. It does not count individual people missed by care. The published estimate range overlaps notifications in some years.'},
    notifications:{title:'TB notifications over time',note:'Report years differ from observation years. Early records cover the public programme; later notifications include both sectors. Lines stop at definition changes and missing years. COVID marks timing, without attributing a causal effect.'},
    'private-share':{title:'Private providers’ share of notifications',note:'Shares are calculated from public and private counts in the same report. They describe reporting through providers, rather than a population prevalence or treatment-quality measure.'},
    testing:{title:'Testing for suspected TB',note:'Earlier figures describe microscopy examinations. Later figures include molecular tests. A person can receive multiple tests. Lines stop when the measure or reporting period changes.'},
    treatment:{title:'What happened during TB treatment?',note:'Success combines cured and completed treatment. Each bar uses the cohort and denominator named by its source. For the 2024 report, outcomes among people who started drug-sensitive TB treatment are divided by notified drug-sensitive TB cases. Any remainder is shown explicitly.'},
    sectors:{title:'Treatment outcomes by provider sector',note:'Public and private values use the same report and their own printed denominators. Outcome recording and the mix of patients can differ. The comparison alone does not measure provider quality.'},
    children:{title:'Children among recorded TB patients',note:'The early programme series, public-sector notifications and later all-sector notifications cover different patient groups. The share is the printed percentage, with each source definition preserved.'},
    targets:{title:'Progress towards the 2025 targets',note:'The 2024 report presents one model version for 2015–2023. Progress compares the selected year with 2015. The 2025 targets are an 80% incidence-rate reduction and a 90% mortality-rate reduction. These are national estimates.'}
  };
  for(const s of index.states)$('story-state').add(new Option(s==='India'?'All India':s,s));
  for(const y of [...index.years].reverse())$('story-year').add(new Option(String(y),String(y)));
  $('story-state').value=area;$('story-year').value=year;
  if(params.get('embed'))document.body.classList.add('embed');

  function load(state){
    if(window.TB_STORY?.[state])return Promise.resolve(window.TB_STORY[state]);
    if(!loads.has(state))loads.set(state,new Promise((resolve,reject)=>{
      const script=create('script');script.src=index.files[state];
      script.onload=()=>resolve(window.TB_STORY[state]);
      script.onerror=()=>{loads.delete(state);reject(new Error('Could not load the local records for '+state+'.'))};
      document.head.append(script);
    }));
    return loads.get(state);
  }
  function records(payload){return payload.rows.map(row=>Object.fromEntries(index.fields.map((k,i)=>[k,row[i]])))}
  function numeric(r){return r&&r.value!==''&&Number.isFinite(Number(r.value))}
  function rowsFor(id,sector){return active.rows.filter(r=>r.indicator_id===id&&(!sector||r.sector===sector))}
  function rowFor(id,sector,edition=year+1){const matches=rowsFor(id,sector).filter(r=>Number(r.report_year)===edition);return matches.find(numeric)||matches[0]}
  function dataRow(value,source,extra={}){return {state:area,report_year:year+1,data_year:year,value:String(value),...source,...extra}}
  function readableVersion(version){
    if(version.includes('drug')||version.includes('dstb'))return 'Drug-sensitive cohort';
    if(version.includes('listed_outcome'))return 'Notified cohort';
    if(version.includes('smear'))return 'New smear-positive';
    if(version.includes('laboratory')||version.includes('microbiologically'))return 'New lab-confirmed';
    if(version.includes('all_notifications')||version.includes('all_sector')||version.includes('all_notified')||version.includes('public_private'))return 'Both sectors';
    if(version.includes('microscopy')||version.includes('programme_testing'))return 'Microscopy';
    if(version.includes('presumptive'))return 'Including molecular tests';
    if(version.includes('children_new'))return 'New programme patients';
    if(version.includes('public'))return 'Public programme';
    if(version.includes('rntcp'))return 'Public programme';
    return 'Reported series';
  }
  function chart(id,title,subtitle,unit){
    const item=create('section',undefined,'finding');item.id=id;
    if(params.get('embed')&&params.get('embed')!==id)item.hidden=true;
    item.append(create('h2',title),create('p',subtitle,'standfirst'));
    const frame=create('div',undefined,'chart-frame');frame.append(create('p',unit,'chart-unit'));
    item.append(frame);$('findings').append(item);
    const f={id,item,frame,title,unit,rows:[],sources:[],notes:definitions[id].note};figures.set(id,f);return f;
  }
  function newSvg(f,height=300){
    const width=Math.max(300,f.frame.getBoundingClientRect().width-32),svg=svgEl('svg',{viewBox:'0 0 '+width+' '+height,role:'img','aria-label':f.title});
    svg.append(svgEl('rect',{x:0,y:0,width,height,fill:'#fff'}));f.frame.append(svg);f.svg=svg;f.width=width;return svg;
  }
  function noData(f,text){f.frame.append(create('p',text,'empty'))}
  function footer(f){
    const actions=create('div',undefined,'chart-footer');
    const refs=sourcesFor(f.rows);f.sources=refs;
    for(const ref of refs.slice(0,3)){
      const first=String(ref.source_page).split('|')[0],a=create('a','p.'+ref.source_page+' ↗','source-chip');
      a.href='sources/'+encodeURIComponent(ref.source_report)+'#page='+encodeURIComponent(first);a.target='_blank';a.rel='noopener';
      a.title=ref.source_report+', Table '+ref.source_table;actions.append(a);
    }
    for(const [label,action] of [['Share',()=>copy(viewURL(f.id),'Link copied.')],['CSV',()=>saveCsv(f)],['SVG',()=>saveSvg(f)],['PNG',()=>savePng(f)],['Embed',()=>copy('<iframe src="'+viewURL(f.id,true)+'" title="'+f.title.replaceAll('"','&quot;')+'" width="100%" height="600" loading="lazy"></iframe>','Embed code copied.')]]){
      const button=create('button',label);button.type='button';button.onclick=async()=>{await action();if(label==='Share')f.status.textContent='Link copied.';if(label==='Embed')f.status.textContent='Embed code copied.'};button.disabled=!f.rows.length;actions.append(button);
    }
    f.item.append(actions);
    const details=create('details',undefined,'more-info');details.append(create('summary','What to know'));
    details.append(create('p',f.notes));
    const about=create('a','About the data');about.href='about.html';details.append(about);f.item.append(details);
    const table=create('details',undefined,'table-note');table.append(create('summary','View the figures'));
    const dataTable=create('table'),caption=create('caption',f.title);dataTable.append(caption);
    const head=create('tr');for(const h of ['Place','Data / cohort year','Report','Measure','Value','Unit','Source page'])head.append(create('th',h));
    const thead=create('thead');thead.append(head);dataTable.append(thead);const body=create('tbody');
    for(const r of f.rows){const tr=create('tr');for(const value of [r.state||area,r.data_year||'Unconfirmed',r.report_year,r.label||r.indicator_id||'',r.value,r.unit||'',r.source_page||''])tr.append(create('td',String(value??'')));body.append(tr)}
    dataTable.append(body);table.append(dataTable);f.item.append(table);
    f.status=create('p','','action-status');f.status.setAttribute('role','status');f.item.append(f.status);
  }
  function addSourceText(f){
    if(!f.svg)return;
    const height=Number(f.svg.viewBox.baseVal.height),width=f.width;
    const refs=sourcesFor(f.rows),source=refs.length?'Sources: '+refs.slice(0,2).map(r=>r.report_year+' report · Table '+r.source_table+' · p.'+r.source_page).join('; '):'India TB reports';
    f.svg.append(svgEl('desc',{},refs.map(r=>r.source_report+', Table '+r.source_table+', PDF page '+r.source_page).join('; ')));
    f.svg.append(svgEl('text',{x:10,y:height-6,fill:'#5a6c76','font-family':'Arial, sans-serif','font-size':Math.max(8,Math.min(10,width/60))},source));
  }
  function trend(f,sourceRows,options={}){
    const points=sourceRows.filter(numeric).filter(r=>/^\d{4}$/.test(r.data_year)).sort((a,b)=>a.data_year-b.data_year||a.report_year-b.report_year);
    f.rows=sourceRows.map(r=>({...r,state:area,label:options.label||r.indicator_id}));
    if(!points.length){noData(f,'This edition supplies no eligible figures for '+area+'.');return}
    const svg=newSvg(f,330),W=f.width,L=45,R=W<520?45:140,T=52,B=58;
    const first=Math.min(...points.map(r=>+r.data_year)),last=Math.max(...points.map(r=>+r.data_year));
    const max=Math.max(...points.map(r=>+r.value)),ceil=options.percent?Math.min(100,Math.max(10,Math.ceil(max/10)*10)):Math.ceil(max/(10**Math.floor(Math.log10(max||1))))*10**Math.floor(Math.log10(max||1));
    const x=v=>L+(v-first)/Math.max(1,last-first)*(W-L-R),y=v=>330-B-v/Math.max(1,ceil)*(330-T-B);
    for(let i=0;i<=4;i++){
      const value=ceil*i/4;svg.append(svgEl('line',{x1:L,x2:W-R,y1:y(value),y2:y(value),stroke:'#d5dfe5'}),svgEl('text',{x:L-6,y:y(value)+4,'text-anchor':'end',fill:'#526773','font-size':11,'font-family':'Arial'},options.percent?Math.round(value):short(value)));
    }
    for(const yearPoint of [...new Set([first,Math.round((first+last)/2),last])])svg.append(svgEl('text',{x:x(yearPoint),y:330-B+22,'text-anchor':'middle',fill:'#526773','font-size':11,'font-family':'Arial'},yearPoint));
    const segments=[];
    for(const point of points){const prior=segments.at(-1)?.at(-1);if(!prior||prior.series_version!==point.series_version||Number(prior.data_year)+1!==Number(point.data_year)||prior.unit!==point.unit)segments.push([]);segments.at(-1).push(point)}
    const used=[];
    segments.forEach((segment,i)=>{
      const colour=palette[i%palette.length];
      if(segment.length>1)svg.append(svgEl('polyline',{points:segment.map(r=>x(+r.data_year)+','+y(+r.value)).join(' '),fill:'none',stroke:colour,'stroke-width':2.8}));
      for(const row of segment){const dot=svgEl('circle',{cx:x(+row.data_year),cy:y(+row.value),r:3.3,fill:'white',stroke:colour,'stroke-width':2,'data-year':row.data_year,'data-value':row.value,'data-version':row.series_version});dot.append(svgEl('title',{},row.data_year+': '+number.format(+row.value)+' '+row.unit+' · '+row.source_report+', p.'+row.source_page));svg.append(dot)}
      const end=segment.at(-1);let labelY=y(+end.value)-9;while(used.some(v=>Math.abs(v-labelY)<14))labelY+=15;used.push(labelY);
      const label=readableVersion(end.series_version);svg.append(svgEl('text',{x:Math.min(W-10,x(+end.data_year)+5),y:Math.max(T,Math.min(330-B-4,labelY)),fill:colour,'font-size':W<520?9:11,'text-anchor':W<520?'end':'start','font-family':'Arial'},label));
    });
    if(options.events){let n=0;for(const [eventYear,label] of [[2006,'Nationwide programme coverage'],[2012,'Mandatory notification'],[2016,'Both sectors in notification series'],[2020,'COVID-19']]){if(eventYear<first||eventYear>last)continue;n++;svg.append(svgEl('line',{x1:x(eventYear),x2:x(eventYear),y1:T-8,y2:330-B,stroke:'#a4b1b8','stroke-dasharray':'3 4'}));const pin=svgEl('g',{});pin.append(svgEl('circle',{cx:x(eventYear),cy:22,r:9,fill:'#e8edf0'}),svgEl('text',{x:x(eventYear),y:26,'text-anchor':'middle',fill:'#375468','font-size':10,'font-family':'Arial'},n));pin.append(svgEl('title',{},eventYear+' · '+label));svg.append(pin);f.notes+=' '+n+'. '+eventYear+' — '+label+'.'}}
    svg.append(svgEl('text',{x:L,y:310,fill:'#526773','font-size':11,'font-family':'Arial'},options.cohort?'Treatment cohort year':'Data year'));
    addSourceText(f);
  }
  function bars(f,items,{max=null,suffix='',percent=false}={}){
    if(!items.length){noData(f,'This edition has no eligible figure for '+area+'.');return}
    const height=items.length*64+62,svg=newSvg(f,height),W=f.width,L=W<520?8:180,R=75,T=W<520?23:10;
    const top=max??Math.max(...items.map(r=>r.high??r.value));const x=value=>L+value/Math.max(1,top)*(W-L-R);
    items.forEach((item,i)=>{
      const y=T+i*64;svg.append(svgEl('text',{x:W<520?L:L-12,y:W<520?y-7:y+19,'text-anchor':W<520?'start':'end',fill:'#29485c','font-size':12,'font-family':'Arial'},item.label));
      svg.append(svgEl('rect',{x:L,y:y+4,width:Math.max(0,x(item.value)-L),height:22,fill:item.colour||palette[i%palette.length],'data-value':item.value}));
      if(item.low!=null)svg.append(svgEl('line',{x1:x(item.low),x2:x(item.high),y1:y+15,y2:y+15,stroke:'#163548','stroke-width':2}),svgEl('line',{x1:x(item.low),x2:x(item.low),y1:y+9,y2:y+21,stroke:'#163548'}),svgEl('line',{x1:x(item.high),x2:x(item.high),y1:y+9,y2:y+21,stroke:'#163548'}));
      svg.append(svgEl('text',{x:Math.min(W-3,x(item.high ?? item.value)+6),y:y+20,fill:'#163548','font-size':12,'font-weight':700,'font-family':'Arial'},percent?pct(item.value):short(item.value)+suffix));
    });addSourceText(f);
  }
  function recordSource(source){return {report_year:Number(source.report_year||String(source.file).slice(0,4)),source_report:source.file,source_table:String(source.table),source_page:String(source.pdf_page||source.page)}}
  function nationalModel(){return index.burden.national.find(r=>r.data_year===year)}

  function renderBurden(){
    const model=nationalModel(),notification=active.indiaRows.find(r=>r.indicator_id==='tb_notifications'&&Number(r.data_year)===year&&numeric(r));
    const f=chart('burden',model&&notification?'The model midpoint exceeds notifications by '+short(model.incidence_count.middle-Number(notification.value)):'Estimated burden and recorded cases','India · '+year+' · Model estimate and programme notifications','People / estimated TB episodes');
    if(!model||!notification){noData(f,'A matched model estimate and notification total are available for 2016–2023.');footer(f);return}
    if(model.incidence_count.low <= Number(notification.value) && Number(notification.value) <= model.incidence_count.high){
      f.item.querySelector('.standfirst').textContent += ' · Notifications fall within the model range.';
    }
    const source=recordSource(index.burden.source);
    f.rows=[dataRow(model.incidence_count.middle,source,{state:'India',label:'Estimated incident TB episodes',unit:'count',low:model.incidence_count.low,high:model.incidence_count.high,flag:'model estimate'}),{...notification,state:'India',label:'TB notifications'}];
    bars(f,[{label:'Estimated new episodes',value:model.incidence_count.middle,low:model.incidence_count.low,high:model.incidence_count.high},{label:'Notified patients',value:+notification.value}]);
    f.notes+=' In '+year+', the estimate range is '+short(model.incidence_count.low)+' to '+short(model.incidence_count.high)+'. The difference from notifications ranges from '+short(model.incidence_count.low-Number(notification.value))+' to '+short(model.incidence_count.high-Number(notification.value))+'.';
    if(area!=='India')f.item.querySelector('.standfirst').textContent+=' · National estimates are shown for this finding.';
    footer(f);
  }
  function renderNotifications(){
    const source=rowsFor('tb_notifications'),latest=source.find(r=>Number(r.data_year)===year&&numeric(r));
    const prior=source.find(r=>Number(r.data_year)===2019&&numeric(r));
    let title=latest?short(+latest.value)+' TB notifications in '+year:'TB notifications over time';
    if(latest&&prior&&year>2020&&Number(latest.value)>Number(prior.value))title='Notifications exceed the level before COVID';
    const f=chart('notifications',title,area+' · '+(latest?short(+latest.value)+' notifications in '+year:'Source reporting coverage'),'Notifications');
    trend(f,source.filter(r=>Number(r.data_year)<=year),{events:true,label:'TB notifications'});footer(f);
  }
  function sectorCounts(){
    if(area==='India')return active.payload.sectors.map(r=>({data_year:String(r.period),report_year:String(r.year),value:String(100*r.private/r.total),numerator:r.private,denominator:r.total,unit:'percent',series_version:'public_private_notifications',source_report:r.file,source_page:r.page,source_table:r.table,flag:'Calculated from printed public and private counts',label:'Private share of notifications'}));
    const pairs=[];
    for(const pub of rowsFor('notified_public')){
      const pri=rowsFor('notified_private').find(r=>r.report_year===pub.report_year&&r.data_year===pub.data_year);
      if(numeric(pub)&&numeric(pri)&&Number(pub.value)+Number(pri.value)>0)pairs.push({...pri,value:String(100*Number(pri.value)/(Number(pub.value)+Number(pri.value))),numerator:pri.value,denominator:Number(pub.value)+Number(pri.value),unit:'percent',series_version:'public_private_notifications',flag:'Calculated from printed public and private counts',label:'Private share of notifications'});
    }return pairs;
  }
  function renderPrivate(){
    const rows=sectorCounts().filter(r=>Number(r.data_year)<=year),latest=rows.find(r=>+r.data_year===year);
    const f=chart('private-share',latest?'Private providers reported '+pct(latest.value)+' of notifications':'Private providers contribute to TB reporting',area+' · Public and private notifications in the same year','Private share (%)');
    trend(f,rows,{percent:true,label:'Private share of notifications'});footer(f);
  }
  function renderTesting(){
    const latest=rowFor('tb_examinations'),share=rowFor('naat_share');
    const f=chart('testing',numeric(latest)?short(+latest.value)+' examinations for suspected TB':'Testing for suspected TB',area+' · '+year+(numeric(share)?' · Molecular tests account for '+pct(share.value):''),'Examinations / tests as specified by source');
    trend(f,rowsFor('tb_examinations').filter(r=>Number(r.data_year)<=year),{label:'Examinations for suspected TB'});
    if(numeric(share))f.rows.push({...share,state:area,label:'Molecular share of examinations'});footer(f);
  }
  function selectedComposition(sector){return active.payload.outcomes.find(r=>r.year===year+1&&r.sector===sector)}
  function renderTreatment(){
    const selected=selectedComposition('all')||selectedComposition('public'),success=selected?.outcomes.success;
    const f=chart('treatment',success?.percent!=null?pct(success.percent)+' were recorded as treatment successes':'What happened during TB treatment?',area+' · '+(selected?selected.cohort+' treatment cohort · '+selected.scope:'No eligible cohort for this edition'),'Share of the specified notified or treatment cohort (%)');
    if(!selected){noData(f,'This edition supplies no full eligible outcome breakdown for this place.');footer(f);return}
    const source=recordSource(selected.source),parts=[];
    for(const [key,item] of Object.entries(selected.outcomes)){
      if(item.percent==null)continue;parts.push({key,value:item.percent,raw:item.raw,width:item.count!=null&&selected.denominator>0?100*item.count/selected.denominator:item.percent});
      f.rows.push(dataRow(item.percent,source,{label:outcomeLabels[key],data_year:selected.cohort,unit:'percent',count:item.count??'',raw:item.raw,sector:selected.sector,flag:item.basis||'',population_group:selected.scope}));
    }
    let remainder=null;
    if(selected.countResidual!=null&&selected.denominator>0)remainder=100*selected.countResidual/selected.denominator;
    else if(parts.reduce((sum,p)=>sum+p.value,0)<99.8)remainder=100-parts.reduce((sum,p)=>sum+p.value,0);
    if(remainder!=null&&remainder>0){parts.push({key:'remainder',value:remainder,width:remainder});f.rows.push(dataRow(remainder,source,{label:'Unaccounted for remainder',data_year:selected.cohort,unit:'percent',count:selected.countResidual??'',flag:'Calculated remainder; no outcome category assigned'}))}
    parts.sort((a,b)=>Object.keys(outcomeLabels).indexOf(a.key)-Object.keys(outcomeLabels).indexOf(b.key));
    const svg=newSvg(f,100+parts.length*25),W=f.width,L=10,barW=W-20;
    let start=0;
    for(const p of parts){const amount=Math.max(0,p.width??p.value);svg.append(svgEl('rect',{x:L+start/100*barW,y:10,width:amount/100*barW,height:25,fill:outcomeColours[p.key]}));start+=amount}
    parts.forEach((p,i)=>{const y=65+i*25;svg.append(svgEl('rect',{x:L,y:y-9,width:9,height:9,fill:outcomeColours[p.key]}),svgEl('text',{x:L+17,y,fill:'#29485c','font-family':'Arial','font-size':12},outcomeLabels[p.key]),svgEl('text',{x:W-10,y,'text-anchor':'end',fill:'#18374b','font-family':'Arial','font-size':12},pct(p.value)))});addSourceText(f);
    if(selected.denominatorNote)f.notes+=' '+selected.denominatorNote;
    f.item.append(create('p','Unaccounted for denotes the gap between the denominator and listed outcomes.','chart-note'));footer(f);
  }
  function renderSectors(){
    const rows=['public','private'].map(sector=>rowFor('treatment_success_pct',sector)).filter(numeric);
    const f=chart('sectors',rows.length===2?(Number(rows[0].value)===Number(rows[1].value)?'Both sectors recorded '+pct(rows[0].value)+' treatment success':'Treatment success differs between reporting sectors'):'Treatment outcomes by provider sector',area+' · '+(rows[0]?rows[0].data_year+' cohort':'Selected edition'),'Successful treatment (%)');
    f.rows=rows.map(r=>({...r,state:area,label:r.sector==='public'?'Public providers':'Private providers'}));
    bars(f,f.rows.map(r=>({label:r.label,value:+r.value})),{max:100,percent:true});footer(f);
  }
  function renderChildren(){
    const latest=rowFor('child_tb_share_pct');
    const f=chart('children',numeric(latest)?'Children account for '+pct(latest.value)+' of recorded patients':'Children among recorded TB patients',area+' · '+year,'Children as a share of the source patient group (%)');
    trend(f,rowsFor('child_tb_share_pct').filter(r=>Number(r.data_year)<=year),{percent:true,label:'Children among recorded TB patients'});footer(f);
  }
  function renderTargets(){
    const model=nationalModel(),baseline=index.burden.national.find(r=>r.data_year===2015),target=index.burden.targets;
    const f=chart('targets','How far are the 2025 targets?', 'India · Modelled change from 2015 to '+year,'Reduction from the 2015 rate (%)');
    if(!model||!baseline){noData(f,'The same model series covers 2015–2023.');footer(f);return}
    const rate=(key)=>100*(1-model[key].middle/baseline[key].middle),source=recordSource(index.burden.source);
    const values=[{label:'Incidence reduction',value:rate('incidence_rate'),target:target.incidence_reduction_percent},{label:'Mortality reduction',value:rate('mortality_rate'),target:target.mortality_reduction_percent}];
    f.rows=values.map(r=>dataRow(r.value,source,{state:'India',label:r.label,unit:'percent',target:r.target,flag:'Calculated from the same 2024 model series and 2015 baseline'}));
    bars(f,values,{max:100,percent:true});
    values.forEach((item,i)=>{const W=f.width,L=W<520?8:180,R=75,x=L+item.target/100*(W-L-R),y=(W<520?23:10)+i*64;f.svg.append(svgEl('line',{x1:x,x2:x,y1:y-2,y2:y+30,stroke:'#b72c38','stroke-width':2,'stroke-dasharray':'3 3'}),svgEl('text',{x,y:y+46,'text-anchor':'end',fill:'#9b2b35','font-size':10,'font-family':'Arial'},'Target '+item.target+'%'))});
    f.notes+=' The 2024 report’s target page is p.'+target.pdf_page+'. The national estimates are shown even when a state is selected.';footer(f);
  }
  function viewURL(id,embed=false){const url=new URL(location.href);url.search=new URLSearchParams({state:area,year:String(year),...(embed?{embed:id}:{})}).toString();url.hash=id;return url.href}
  async function copy(text,message){try{await navigator.clipboard.writeText(text)}catch{const box=create('textarea');box.value=text;document.body.append(box);box.select();document.execCommand('copy');box.remove()}const f=figures.get(location.hash.slice(1));if(f)f.status.textContent=message}
  function save(blob,name){const a=create('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),3000)}
  function saveCsv(f){const fields=[...new Set(f.rows.flatMap(Object.keys))],quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';save(new Blob(['\ufeff'+[fields,...f.rows.map(r=>fields.map(k=>r[k]))].map(row=>row.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'India_TB_'+f.id+'_'+area+'_'+year+'.csv');f.status.textContent='CSV saved with source references.'}
  function svgString(f){const svg=f.svg.cloneNode(true);svg.setAttribute('xmlns','http://www.w3.org/2000/svg');svg.insertBefore(svgEl('title',{},f.title),svg.firstChild);return new XMLSerializer().serializeToString(svg)}
  function saveSvg(f){if(!f.svg)return;save(new Blob([svgString(f)],{type:'image/svg+xml'}),'India_TB_'+f.id+'_'+area+'_'+year+'.svg');f.status.textContent='SVG saved.'}
  async function savePng(f){if(!f.svg)return;try{const blob=new Blob([svgString(f)],{type:'image/svg+xml'}),url=URL.createObjectURL(blob),image=new Image();await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=url});const canvas=document.createElement('canvas');canvas.width=Math.ceil(f.width*2);canvas.height=Math.ceil(f.svg.viewBox.baseVal.height*2);const ctx=canvas.getContext('2d');ctx.scale(2,2);ctx.drawImage(image,0,0,f.width,f.svg.viewBox.baseVal.height);URL.revokeObjectURL(url);canvas.toBlob(result=>{if(result)save(result,'India_TB_'+f.id+'_'+area+'_'+year+'.png')},'image/png');f.status.textContent='PNG saved.'}catch{f.status.textContent='PNG export failed. The SVG export remains available.'}}
  async function update(){
    const token=++updateId;$('story-status').textContent='Loading the selected figures…';
    area=$('story-state').value;year=Number($('story-year').value);
    const query=new URLSearchParams({state:area,year:String(year)});if(params.get('embed'))query.set('embed',params.get('embed'));
    history.replaceState(null,'',location.pathname+'?'+query+location.hash);
    try{
      const [payload,india]=await Promise.all([load(area),load('India')]);if(token!==updateId)return;
      active={payload,rows:records(payload),indiaRows:records(india)};figures.clear();$('findings').replaceChildren();
      $('year-context').textContent=year+' data · '+(year+1)+' report. Treatment panels name their earlier cohort.';
      renderBurden();renderNotifications();renderPrivate();renderTesting();renderTreatment();renderSectors();renderChildren();renderTargets();
      $('story-status').textContent='';
      if(firstRender&&location.hash){document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'start'});}firstRender=false;
    }catch(error){$('story-status').textContent=error.message}
  }
  $('story-state').onchange=update;$('story-year').onchange=update;
  let resize;window.addEventListener('resize',()=>{clearTimeout(resize);resize=setTimeout(update,160)});
  update();
})();
