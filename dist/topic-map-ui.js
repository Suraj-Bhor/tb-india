/* Accessible subject-by-edition coverage grid for the local data library. */
(() => {
  const data = window.TB_COVERAGE_GRID;
  if (!data) return;
  const table = document.getElementById('coverage-table');
  const head = table.querySelector('thead');
  const body = table.querySelector('tbody');
  const tierControl = document.getElementById('coverage-tier');
  const expandButton = document.getElementById('coverage-expand');
  const summary = document.getElementById('coverage-summary');
  const format = new Intl.NumberFormat('en-GB');
  const stageOrder = ['find','test','treat','outcome','prevent','cross-cutting','population','programme'];
  const stageNames = {
    find:'FIND · Case finding and notifications', test:'TEST · Testing and diagnosis',
    treat:'TREAT · Treatment initiation', outcome:'OUTCOMES · Treatment results',
    prevent:'PREVENT · Contacts and preventive treatment',
    'cross-cutting':'CROSS-CUTTING · Drug resistance, HIV and other conditions',
    population:'WHO · Children and other population groups', programme:'PROGRAMME · Facilities, workforce and support'
  };
  const expanded = new Set();
  const topicById = new Map(data.topics.map(topic => [topic.id, topic]));
  const stages = [...new Set(data.sections.map(section => section.stage))].sort((a,b) => stageOrder.indexOf(a)-stageOrder.indexOf(b));

  function tierCounts(section, tier) {
    if (tier === 'core') return section.coreCounts || {};
    if (tier === 'detailed') return section.detailedCounts || {};
    return section.availableCounts || {};
  }
  function linkFor(topic, stage, year, tier, sub='') {
    const params = new URLSearchParams({subject:topic, stage, from:String(year), to:String(year), tier, coverage:'numeric'});
    if (sub) params.set('section', sub);
    return 'indicators.html?' + params.toString();
  }
  function levelText(sections, tier, year) {
    const count = level => sections.reduce((sum, section) => sum + (section.levelCounts?.[level]?.[tier==='all'?'archive':tier]?.[String(year)] || 0), 0);
    const state = count('state'), district = count('district'), out = [];
    if (state) out.push(format.format(state) + ' State/UT families');
    if (district) out.push(format.format(district) + ' district families');
    return out.length ? out.join('; ') : 'No numeric State/UT or district value counted at this tier';
  }
  function periodText(sections, year) {
    const values = [...new Set(sections.flatMap(section => section.periods?.[String(year)] || []))].sort();
    if (!values.length) return 'Source period not confirmed';
    if (values.length > 4) return 'Source period text varies across ' + values.length + ' reported labels';
    return 'Source period text: ' + values.join('; ');
  }
  function heat(value) { return value >= 31 ? 4 : value >= 11 ? 3 : value >= 4 ? 2 : value > 0 ? 1 : 0; }
  function appendCell(row, {topic, stage, sections, year, value, max, tier, sub=''}) {
    const td = document.createElement('td');
    td.className = 'coverage-cell coverage-level-' + heat(value);
    const subjectName = topicById.get(topic)?.name || topic;
    const sectionNames = sub ? sections.map(section => section.name).join(', ') : '';
    const label = subjectName + (sectionNames ? ' · ' + sectionNames : ' · ' + (stageNames[stage] || stage));
    const info = label + ', report edition ' + year + ', ' + format.format(value) + ' distinct measure families. ' + levelText(sections, tier, year) + '. ' + periodText(sections, year);
    if (!value) {
      td.textContent = '·'; td.title = subjectName + ', report edition ' + year + ', no populated measure family at this tier.';
      td.setAttribute('aria-label', td.title); row.append(td); return;
    }
    const a = document.createElement('a');
    a.href = linkFor(topic, stage, year, tier, sub);
    a.className = 'coverage-count'; a.textContent = format.format(value);
    a.title = info; a.setAttribute('aria-label', info + ' Open matching measures.');
    td.append(a); row.append(td);
  }
  function sumCounts(sections, tier, year) {
    return sections.reduce((sum, section) => sum + (tierCounts(section, tier)[String(year)] || 0), 0);
  }
  function render() {
    const tier = tierControl.value;
    const years = data.reports;
    const heading = document.createElement('tr');
    const stub = document.createElement('th'); stub.scope = 'col'; stub.className = 'coverage-subject-heading'; stub.textContent = 'Subject and section'; heading.append(stub);
    for (const year of years) { const th = document.createElement('th'); th.scope='col'; th.className='coverage-year'; th.textContent=String(year); th.title=year+' report edition'; heading.append(th); }
    head.replaceChildren(heading); body.replaceChildren();

    for (const stage of stages) {
      const stageTopics = data.topics.filter(topic => data.sections.some(section => section.topic === topic.id && section.stage === stage));
      if (!stageTopics.length) continue;
      const stageRow = document.createElement('tr'); stageRow.className='coverage-stage';
      const stageCell = document.createElement('th'); stageCell.colSpan=years.length+1; stageCell.scope='colgroup'; stageCell.textContent=stageNames[stage] || stage; stageRow.append(stageCell); body.append(stageRow);
      for (const topic of stageTopics) {
        const sections = data.sections.filter(section => section.topic === topic.id && section.stage === stage);
        const key = stage + '::' + topic.id, disclosureId = 'coverage-sections-' + stage + '-' + topic.id;
        const topicRow = document.createElement('tr'); topicRow.className='coverage-topic';
        const label = document.createElement('th'); label.scope='row';
        const button = document.createElement('button'); button.type='button'; button.className='coverage-topic-toggle';
        button.textContent=(expanded.has(key)?'− ':'+ ')+topic.name;
        button.setAttribute('aria-expanded',String(expanded.has(key))); button.setAttribute('aria-controls',disclosureId+'-0');
        button.addEventListener('click',()=>{ expanded.has(key)?expanded.delete(key):expanded.add(key); render(); body.querySelector('[data-topic-toggle="'+key+'"]').focus(); });
        button.dataset.topicToggle=key; label.append(button); topicRow.append(label);
        for (const year of years) appendCell(topicRow,{topic:topic.id,stage,sections,year,value:sumCounts(sections,tier,year),max:Math.max(1,...years.map(y=>sumCounts(sections,tier,y))),tier});
        body.append(topicRow);
        if (expanded.has(key)) {
          sections.forEach((section,index)=>{
            const row=document.createElement('tr'); row.className='coverage-section'; row.dataset.topic=topic.id; row.id=disclosureId+'-'+index;
            const th=document.createElement('th'); th.scope='row'; th.textContent='↳ '+section.name; row.append(th);
            const counts=tierCounts(section,tier), max=Math.max(1,...years.map(year=>counts[String(year)]||0));
            for(const year of years) appendCell(row,{topic:topic.id,stage,sections:[section],year,value:counts[String(year)]||0,max,tier,sub:section.sub});
            body.append(row);
          });
        }
      }
    }
    const stats=data.stats||{};
    summary.textContent=tier==='core'
      ? format.format(stats.core_families||0)+' curated core measure families across the collection. Expand a subject to view its sections.'
      : tier==='detailed' ? 'Core and detailed measure families. Archive fields remain hidden.'
      : 'All measure families, including historical geography copies, source notes and administrative fields.';
    const allKeys=new Set(data.sections.map(section=>section.stage+'::'+section.topic));
    expandButton.textContent=expanded.size===allKeys.size?'Collapse subjects':'Expand subjects';
  }
  const subjectControl=document.getElementById('coverage-subject');
  for(const topic of data.topics)subjectControl.add(new Option(topic.name,topic.id));
  subjectControl.value='treatment';

  const list=document.getElementById('home-measure-list');
  const more=document.getElementById('home-measure-more');
  const query=document.getElementById('home-measure-query');
  const sectionFilter=document.getElementById('home-measure-section');
  const filterBox=document.getElementById('home-measure-filters');
  const status=document.getElementById('home-measure-status');
  const requests=new Map();
  let current=[],limit=4,browsing=false;

  function rangeLabel(years){
    const spans=[];
    for(const year of years){
      const last=spans.at(-1);
      if(last && last[1]+1===year)last[1]=year;
      else spans.push([year,year]);
    }
    return spans.map(([first,last])=>first===last?String(first):first+'–'+last).join(', ');
  }

  function element(tag,text,cls){
    const el=document.createElement(tag);el.textContent=text;
    if(cls)el.className=cls;
    return el;
  }

  function measureRow(measure){
    const row=document.createElement('details');
    row.className='home-measure'; row.dataset.family=measure.id;
    const heading=document.createElement('summary');
    heading.append(element('strong',measure.label),element('span',measure.years.length?rangeLabel(measure.years):'No numeric figure','home-years'));
    row.append(heading);
    const body=element('div','','home-measure-definition');
    body.append(element('p',measure.definition));
    const levels={state:'State/UT',national:'India',district:'District'};
    body.append(element('p','Geography: '+measure.levels.map(l=>levels[l]||l).join(' · ')));
    if(measure.districtYears.length)body.append(element('p','District reports: '+rangeLabel(measure.districtYears)));
    if(measure.definitionReports.length)body.append(element('p','Definition notes apply in the '+rangeLabel(measure.definitionReports)+' reports.','home-caution'));
    else if(measure.years.length>1)body.append(element('p','Check the source definitions before comparing years.','home-caution'));
    if(!measure.years.length)body.append(element('p','Archive fields appear in these reports: '+rangeLabel(measure.allYears)));
    const e=measure.example;
    if(e){
      const number=new Intl.NumberFormat('en-GB',{maximumFractionDigits:12}).format(Number(e.value));
      const value=e.unit==='percent'?number+'%':e.unit==='count'?number:number+' '+e.unit;
      const example=element('div','','home-measure-example');
      example.append(element('strong','India · '+value));
      example.append(element('span',e.measure+' · '+e.population_group));
      const period=e.data_year?(e.period_basis==='treatment cohort'?e.data_year+' cohort':'Data period '+e.data_year):'Data period unconfirmed';
      example.append(element('small',period+' · '+e.report_year+' report · Table '+e.source_table+', PDF p. '+e.source_page));
      if(e.flag)example.append(element('small',e.flag));
      body.append(example);
    }
    row.append(body);return row;
  }

  function renderMeasures(){
    const words=query.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches=current.filter(m=>(!sectionFilter.value||m.sub===sectionFilter.value)&&words.every(w=>(m.label+' '+m.definition).toLowerCase().includes(w)));
    const shown=matches.slice(0,limit);
    list.replaceChildren(...shown.map(measureRow));
    status.textContent=browsing?(matches.length?shown.length+' of '+matches.length+' indicators':'No indicators match these filters.'):'';
    more.hidden=browsing?shown.length===matches.length:current.length<=limit;
    more.textContent=browsing?'Show more indicators':'Browse all '+current.length+' indicators';
  }

  function loadSubjectMeasures(subject){
    limit=4;browsing=false;current=[];filterBox.hidden=true;more.hidden=true;
    query.value='';sectionFilter.replaceChildren(new Option('All sections',''));
    list.replaceChildren();status.textContent='Loading indicators…';
    document.getElementById('home-measure-title').textContent=topicById.get(subject).name+' indicators';
    if(!requests.has(subject)){
      requests.set(subject,new Promise((resolve,reject)=>{
        const script=document.createElement('script');script.src='assets/families/home_'+subject+'.js';
        script.onload=()=>resolve(window.TB_HOME_MEASURES[subject]);
        script.onerror=()=>{requests.delete(subject);reject(new Error('Could not load the indicators for this subject.'));};
        document.head.append(script);
      }));
    }
    requests.get(subject).then(rows=>{
      if(subjectControl.value!==subject)return;
      const tierRank={core:0,detailed:1,archive:2};
      const treatmentOrder=['core_treatment_success_pct','core_outcome_died','core_loss_to_followup','core_outcome_failed'];
      const priority=id=>treatmentOrder.includes(id)?treatmentOrder.indexOf(id):treatmentOrder.length;
      current=[...rows].sort((a,b)=>priority(a.id)-priority(b.id)||
        tierRank[a.tier]-tierRank[b.tier]||b.years.length-a.years.length||a.label.localeCompare(b.label)||a.id.localeCompare(b.id));
      for(const sub of topicById.get(subject).subtopics)if(current.some(m=>m.sub===sub.id))sectionFilter.add(new Option(sub.name,sub.id));
      renderMeasures();
    }).catch(error=>{if(subjectControl.value===subject)status.textContent=error.message});
  }

  more.addEventListener('click',()=>{
    if(!browsing){browsing=true;filterBox.hidden=false;limit=12;query.focus();}
    else limit+=12;
    renderMeasures();
  });
  for(const [control,event] of [[query,'input'],[sectionFilter,'change']])control.addEventListener(event,()=>{limit=12;renderMeasures()});

  function showSubject(){
    const subject=subjectControl.value;
    const sections=data.sections.filter(section=>section.topic===subject);
    const available=data.reports.filter(year=>sumCounts(sections,'all',year)>0);
    const label=rangeLabel(available);
    document.getElementById('coverage-years').textContent=label||'No report editions with figures';
    const timeline=document.getElementById('coverage-timeline');
    timeline.replaceChildren(...data.reports.map(year=>{
      const mark=document.createElement('span');
      mark.className=available.includes(year)?'reported':'';
      return mark;
    }));
    const target=document.getElementById('coverage-browse');
    target.href='indicators.html?'+new URLSearchParams({subject,tier:'archive',coverage:'numeric'});
    target.hidden=!available.length;
    loadSubjectMeasures(subject);
  }
  subjectControl.addEventListener('change',showSubject);
  showSubject();

  const comparison=document.getElementById('coverage-comparison');
  comparison.addEventListener('toggle',()=>{if(comparison.open&&!body.children.length)render()});
  tierControl.addEventListener('change',render);
  expandButton.addEventListener('click',()=>{
    const allKeys=data.sections.filter(s=>s.stage).map(s=>s.stage+'::'+s.topic);
    const unique=[...new Set(allKeys)];
    if(expanded.size===unique.length) expanded.clear(); else unique.forEach(key=>expanded.add(key));
    render();
  });
})();
