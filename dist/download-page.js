'use strict';
(() => {
  const release = window.TB_RELEASE;
  if (!release) return;
  const $ = id => document.getElementById(id);
  const fmt = new Intl.NumberFormat('en-IN');
  const bytes = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MiB' : Math.ceil(n / 1024) + ' KiB';
  const safe = text => String(text ?? '');
  const allYears = [...release.years].sort((a,b) => b.year - a.year);
  const downloads = release.downloads;
  const fileInfo = [
    ['csv','Combined State/UT CSV','One row per current State/UT, with year-labelled archive fields. The 16,991 data columns exceed Excel’s worksheet limit.','CSV'],
    ['dictionary','Column dictionary','Printed headings, units, periods, source tables and geographic qualifiers.','CSV'],
    ['lineage','Source lineage and issue logs','Source-row links and reported source issues.','ZIP'],
    ['verification','Verification summary','Release checks and their scope.','Markdown'],
    ['codebook','Release codebook','File guide, conventions, known limits and source issues.','Markdown']
  ];
  document.querySelectorAll('[data-download]').forEach(a => {
    const meta = downloads[a.dataset.download];
    if (meta) { a.href = meta.file; if (a.querySelector('small')) a.querySelector('small').textContent = bytes(meta.bytes); }
  });
  for (const [key,title,description,type] of fileInfo) {
    const meta = downloads[key], item = document.createElement('article');
    item.className = 'release-file';
    item.innerHTML = '<div><h3></h3><p></p></div><a download></a>';
    item.querySelector('h3').textContent = title;
    item.querySelector('p').textContent = description;
    const link = item.querySelector('a'); link.href = meta.file; link.textContent = type + ' · ' + bytes(meta.bytes);
    link.setAttribute('aria-label', 'Download ' + title + ' (' + type + ')');
    $('file-list').append(item);
  }
  for (const id of ['annual-year','preview-year','dict-year']) {
    const select = $(id);
    for (const item of allYears) select.add(new Option(String(item.year), String(item.year)));
  }

  function updateAnnual() {
    const item = allYears.find(y => y.year === Number($('annual-year').value));
    $('annual-summary').textContent = `${item.year} edition · ${item.tables} separate tables (${item.annexures} annexure, ${item.chapters} chapter) · ${fmt.format(item.fields)} combined-file fields.`;
    $('annual-download').href = item.file;
    $('annual-download').textContent = 'Download ' + item.year + ' ZIP · ' + bytes(item.bytes);
  }
  let catalogPage = 0;
  function renderCatalog() {
    const year = $('annual-year').value, needle = $('table-query').value.toLowerCase().trim();
    const records = (window.TB_TABLES || {})[year] || [];
    const matches = records.filter(r => [r.name,r.id,r.section,r.file,r.pages].join(' ').toLowerCase().includes(needle));
    const start = catalogPage * 8, end = Math.min(start + 8, matches.length), list = $('catalog-list');
    list.replaceChildren();
    for (const r of matches.slice(start,end)) {
      const row = document.createElement('div'); row.className = 'catalog-item';
      const title = document.createElement('b'); title.textContent = r.name || r.file;
      const meta = document.createElement('span'); meta.textContent = `${r.section} · ${r.id}${r.pages ? ' · PDF page ' + r.pages : ''}`;
      const file = document.createElement('code'); file.textContent = r.file;
      row.append(title,meta,file);
      if (r.source && r.pages) {
        const page = String(r.pages).split(',')[0].trim();
        const source = document.createElement('a');
        source.href = 'sources/' + encodeURIComponent(r.source) + '#page=' + encodeURIComponent(page);
        source.textContent = 'Open source PDF · p. ' + page; source.target = '_blank'; source.rel = 'noopener';
        row.append(source);
      }
      list.append(row);
    }
    $('catalog-count').textContent = matches.length ? `Showing ${start+1}–${end} of ${matches.length} tables in the ${year} edition.` : 'No matching tables in this edition.';
    $('catalog-prev').disabled = start === 0; $('catalog-next').disabled = end >= matches.length;
  }
  $('annual-year').onchange = () => {updateAnnual();catalogPage=0;renderCatalog()};
  $('table-query').oninput = () => {catalogPage=0;renderCatalog()};
  $('catalog-prev').onclick = () => {catalogPage--;renderCatalog()};
  $('catalog-next').onclick = () => {catalogPage++;renderCatalog()};
  updateAnnual(); renderCatalog();

  const loaded = new Map();
  function loadYear(year) {
    if (window.TB_YEARS?.[year]) return Promise.resolve(window.TB_YEARS[year]);
    if (loaded.has(year)) return loaded.get(year);
    const p = new Promise((resolve,reject) => {
      const script = document.createElement('script'); script.src = `assets/years/${year}.js`;
      script.onload = () => window.TB_YEARS?.[year] ? resolve(window.TB_YEARS[year]) : reject(Error('Year data missing'));
      script.onerror = () => reject(Error('Could not load year data'));
      document.head.append(script);
    });
    loaded.set(year,p); return p;
  }
  let previewData = null, previewPage = 0, selectedColumns = null;
  const pageSize = 6;
  function currentColumns() {
    if (selectedColumns) return selectedColumns;
    return (previewData?.preview || []).slice(0,3);
  }
  function renderPreview() {
    const data = previewData, states = release.states, cols = currentColumns();
    const head = $('preview-table').tHead, body = $('preview-table').tBodies[0];
    head.replaceChildren(); body.replaceChildren();
    const tr = document.createElement('tr');
    const area = document.createElement('th'); area.scope = 'col'; area.textContent = 'State / UT'; tr.append(area);
    for (const index of cols) {
      const column = data.columns[index], th = document.createElement('th'), button = document.createElement('button');
      button.type = 'button'; button.textContent = column.label || column.code; button.title = column.code;
      button.onclick = async () => {
        const year=$('preview-year').value; $('dict-year').value=year; $('dict-query').value=column.code;
        $('dict-variants').checked=true;dictPage=0;
        try{dictData=await loadYear(year);if(year!==$('dict-year').value)return;renderDictionary(true);$('dictionary').open=true;$('dictionary').scrollIntoView({block:'nearest'});}
        catch{$('dict-status').textContent='The edition dictionary could not be opened.'}
      };
      const unit = document.createElement('small'); unit.textContent = column.unit || 'Unit unspecified'; th.append(button,unit); tr.append(th);
    }
    head.append(tr);
    const start = previewPage * pageSize, end = Math.min(start + pageSize, states.length);
    for (let i=start;i<end;i++) {
      const row = document.createElement('tr'), name = document.createElement('th'); name.scope='row'; name.textContent=states[i]; row.append(name);
      for (const index of cols) { const cell=document.createElement('td'); cell.textContent=data.rows[i][index] === '' ? '—' : data.rows[i][index]; row.append(cell); }
      body.append(row);
    }
    $('preview-page').textContent = `States ${start+1}–${end} of ${states.length}`;
    $('preview-prev').disabled = start === 0; $('preview-next').disabled = end >= states.length;
    $('preview-count').replaceChildren(document.createTextNode(`${fmt.format(data.columns.length)} fields in the ${$('preview-year').value} edition · `));
    const reset = document.createElement('button'); reset.type='button'; reset.className='field-preview'; reset.textContent='Show featured fields'; reset.onclick=()=>{selectedColumns=null;renderPreview()}; $('preview-count').append(reset);
    $('preview-scope').hidden = !selectedColumns;
    $('preview-scope').textContent = selectedColumns ? 'One selected column from the edition dictionary. A blank is shown as an em dash in this preview; the downloadable CSV retains the empty cell.' : '';
  }
  async function refreshPreview() {
    const year=$('preview-year').value;
    try { previewData=await loadYear(year); if(year!==$('preview-year').value)return; previewPage=0;renderPreview(); }
    catch { $('preview-count').textContent='This edition preview could not be opened. Download the combined CSV below.'; }
  }
  $('preview-year').onchange=()=>{selectedColumns=null;previewPage=0;refreshPreview()};
  $('preview-prev').onclick=()=>{previewPage--;renderPreview()}; $('preview-next').onclick=()=>{previewPage++;renderPreview()};
  $('field-query').oninput=()=>{dictPage=0;$('dict-year').value=$('preview-year').value;$('dict-query').value=$('field-query').value;renderDictionary();$('dictionary').open=Boolean($('field-query').value.trim())};

  let dictData=null,dictPage=0; const dictSize=6;
  function isVariant(c) { const all=(c.code+' '+c.label+' '+c.qualifier+' '+c.scope).toLowerCase(); return all.includes('source note')||all.includes('indicator note')||all.includes('historical')||all.includes('undivided')||all.includes('former jammu')||all.includes('daman and diu')||all.includes('dnh'); }
  function renderDictionary(openFirst=false) {
    if(!dictData)return;
    const q=$('dict-query').value.trim().toLowerCase(), terms=q.split(/\s+/).filter(Boolean), include=$('dict-variants').checked;
    const matches=[];
    for(let i=0;i<dictData.columns.length;i++) {
      const c=dictData.columns[i]; if(!include&&isVariant(c))continue;
      const hay=[c.code,c.label,c.indicator,c.unit,c.table,c.section,c.period,c.definition,c.scope,c.qualifier].join(' ').toLowerCase();
      if(terms.every(t=>hay.includes(t)))matches.push(i);
    }
    const start=dictPage*dictSize,end=Math.min(start+dictSize,matches.length),results=$('dict-results');results.replaceChildren();
    $('dict-status').textContent=`${fmt.format(matches.length)} matching ${matches.length===1?'field':'fields'} in the ${$('dict-year').value} edition`;
    for(const index of matches.slice(start,end)) {
      const c=dictData.columns[index],details=document.createElement('details');details.className='field';
      const summary=document.createElement('summary'),label=document.createElement('span'),b=document.createElement('b'),unit=document.createElement('small');
      label.className='dict-label';b.textContent=c.label||c.code;unit.textContent=c.unit||'Unit unspecified';label.append(b);summary.append(label,unit);details.append(summary);
      const body=document.createElement('div');body.className='field-body';const code=document.createElement('code');code.textContent=c.code;body.append(code);
      const dl=document.createElement('dl');
      for(const [name,value] of [['Printed definition',c.definition],['Unit',c.unit],['Source table',c.table],['Section',c.section],['Data period',c.period||'Unspecified in the dictionary'],['Geographic scope',c.scope],['Geographic qualifier',c.qualifier],['Comparable editions',(c.comparable||[]).join(', ')]])if(value){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=name;dd.textContent=value;dl.append(dt,dd)}
      body.append(dl);const button=document.createElement('button');button.type='button';button.className='field-preview';button.textContent='Preview State/UT values';button.onclick=()=>{ $('preview-year').value=$('dict-year').value; selectedColumns=[index]; previewPage=0; refreshPreview(); document.querySelector('#state-preview').scrollIntoView({behavior:'smooth'}); };
      body.append(button);details.append(body);if(openFirst&&index===matches[0])details.open=true;results.append(details);
    }
    if(!matches.length){const p=document.createElement('p');p.className='note';p.textContent='Try another term or choose a different report edition.';results.append(p)}
    $('dict-page').textContent=matches.length?`Fields ${start+1}–${end} of ${fmt.format(matches.length)}`:'';
    $('dict-prev').disabled=start===0;$('dict-next').disabled=end>=matches.length;
  }
  async function refreshDictionary(open=false) {
    const year=$('dict-year').value;
    try{dictData=await loadYear(year);if(year!==$('dict-year').value)return;renderDictionary(open)}
    catch{$('dict-status').textContent='The edition dictionary could not be opened. Download the full column dictionary.';$('dict-results').replaceChildren()}
  }
  $('dict-year').onchange=()=>{dictPage=0;refreshDictionary()};$('dict-query').oninput=()=>{dictPage=0;renderDictionary()};
  $('dict-variants').onchange=()=>{dictPage=0;renderDictionary()};$('dict-prev').onclick=()=>{dictPage--;renderDictionary()};$('dict-next').onclick=()=>{dictPage++;renderDictionary()};
  function followBookmark() {
    if(location.hash==='#dictionary') {
      $('dictionary').open=true;
      $('dictionary').scrollIntoView({block:'start'});
    }
  }
  window.addEventListener('hashchange',followBookmark);
  for(const button of document.querySelectorAll('[data-copy]')) button.addEventListener('click',async()=>{
    const target=$(button.dataset.copy),text=target.innerText;
    try{await navigator.clipboard.writeText(text)}catch{const area=document.createElement('textarea');area.value=text;document.body.append(area);area.select();document.execCommand('copy');area.remove()}
    const old=button.textContent;button.textContent='Copied';setTimeout(()=>button.textContent=old,1400);
  });
  refreshPreview();refreshDictionary();followBookmark();
})();
