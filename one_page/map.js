(() => {
  const panel = document.getElementById('reporting-map');
  if (!panel) return;
  const get = id => document.getElementById(id);
  const records = JSON.parse(get('home-map-data').textContent);
  const slider = get('map-year'), place = get('map-place'), tip = get('map-tip');
  const shapes = Array.from(panel.querySelectorAll('path[data-area]'));
  const colors = ['#d9e8e9','#accbd0','#79a7b3','#477b91','#204a63'];
  const thresholds = [100,150,200,300];
  const canvas = panel.querySelector('.map-canvas');
  const areas = ['India',...shapes.map(path=>path.dataset.area).sort()];
  for (const name of areas) place.add(new Option(name,name));
  const params = new URLSearchParams(location.search);
  if (Object.hasOwn(records,params.get('mapYear'))) slider.value=params.get('mapYear');
  if (areas.includes(params.get('mapState'))) place.value=params.get('mapState');
  function unavailable(record,name) {
    return record.history.includes(name) ? 'Historical boundaries' : 'No comparable figure';
  }
  function draw(save) {
    const year = slider.value, record = records[year], name = place.value;
    const value = name==='India' ? record.national : record.states[name];
    const detection = record.segment==='rntcp_case_detection_rate';
    get('map-unit').textContent = detection ? 'Detections per lakh' : 'Notifications per lakh';
    get('map-scope').textContent = record.segment==='all_sector' ? 'Public + private' :
      (+year<2006 ? 'Public programme · partial coverage' : 'Public programme');
    get('map-rate').textContent = value==null ? '—' : String(value);
    const comparison = get('map-comparison');
    comparison.hidden = name==='India';
    comparison.textContent = (value==null ? unavailable(record,name)+' · ' : '') + 'India '+record.national;
    get('map-year-value').textContent = year;
    slider.setAttribute('aria-valuetext',year+' data, '+record.year+' report');
    get('map-period-note').textContent = detection ? 'These editions report case detection in the public programme. Programme coverage expanded through 2006.' :
      record.segment==='all_sector' ? 'From 2016 the notification series includes both public and private providers.' : 'The 2010–2015 series counts notifications in the public programme.';
    const pages = name==='India' ? record.page : record.georefs[name];
    const source = get('map-source');source.replaceChildren();
    if (pages) {
      source.append(record.year+' report ');
      String(pages).split('|').forEach((page,i)=>{
        if(i) source.append(' / ');
        const link=document.createElement('a'); link.href='../dist/sources/'+encodeURIComponent(record.file)+'#page='+page;
        link.textContent='p.'+page;link.title='Table '+record.table+' · '+name;source.append(link);
      });
    } else source.textContent=record.year+' report';
    for (const path of shapes) {
      const area=path.dataset.area, rate=record.states[area];
      path.setAttribute('fill',rate==null?'#e4e3df':colors[thresholds.filter(limit=>rate>=limit).length]);
      path.setAttribute('aria-pressed',String(area===name));
      path.setAttribute('aria-label',area+', '+(rate==null?unavailable(record,area):rate+' per lakh')+', '+year);
    }

    tip.hidden=true;
    if(save) {
      const url=new URL(location.href);
      url.searchParams.set('mapYear',year);
      if(name==='India') url.searchParams.delete('mapState'); else url.searchParams.set('mapState',name);
      history.replaceState(null,'',url.href);
    }
  }
  function inspect(path, event) {
    const box=canvas.getBoundingClientRect(), shape=path.getBoundingClientRect(), area=path.dataset.area;
    const rate=records[slider.value].states[area];
    tip.textContent=area+' · '+(rate==null?unavailable(records[slider.value],area):rate+' per lakh');tip.hidden=false;
    const x=(event?.clientX??(shape.left+shape.width/2))-box.left;
    const y=(event?.clientY??(shape.top+shape.height/2))-box.top;
    tip.style.left=Math.max(2,Math.min(x+9,box.width-tip.offsetWidth-2))+'px';
    tip.style.top=Math.max(2,Math.min(y-tip.offsetHeight-8,box.height-tip.offsetHeight-2))+'px';
  }
  for(const path of shapes){
    path.addEventListener('pointermove',ev=>{if(ev.pointerType!=='touch')inspect(path,ev)});
    path.addEventListener('pointerleave',()=>{tip.hidden=true});
    path.addEventListener('focus',()=>inspect(path));
    path.addEventListener('blur',()=>{tip.hidden=true});
    const select=()=>{place.value=path.dataset.area;draw(true)};
    path.addEventListener('click',select);
    path.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();select()}});
  }
  slider.addEventListener('input',()=>draw(true));
  place.addEventListener('change',()=>draw(true));
  draw(false);
})();
