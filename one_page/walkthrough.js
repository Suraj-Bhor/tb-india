(() => {
  const byId=id=>document.getElementById(id);
  const editionRows=JSON.parse(byId('edition-data').textContent);
  const maxTables=Math.max(...editionRows.map(r=>r.tables));
  function edition(row){
    byId('edition-info').textContent=row.year+' report · '+row.tables+' tables ('+row.annexures+' annexure, '+row.chapters+' chapter)';
    const download=byId('annual-file');download.href='../dist/'+row.file;download.setAttribute('aria-label','Download '+row.year+' annual table archive');
    for(const b of byId('edition-bars').children)b.setAttribute('aria-pressed',String(+b.dataset.year===row.year));
  }
  for(const [index,row] of editionRows.entries()){
    const b=document.createElement('button');b.type='button';b.dataset.year=row.year;
    b.title=b.ariaLabel=row.year+' report: '+row.tables+' tables';
    for(const key of ['chapters','annexures']){const i=document.createElement('i');i.style.height=row[key]/maxTables*100+'%';b.append(i)}
    b.onclick=()=>edition(row);
    b.onkeydown=ev=>{const step={ArrowLeft:-1,ArrowRight:1}[ev.key];if(step){ev.preventDefault();const ix=Math.max(0,Math.min(editionRows.length-1,index+step));byId('edition-bars').children[ix].focus();edition(editionRows[ix])}};
    byId('edition-bars').append(b);
  }
  edition(editionRows.at(-1));
  function showFigure(id){
    const host=byId(id);if(!host?.classList.contains('chart-host'))return false;
    const chapter=host.closest('.chapter');
    for(const node of chapter.querySelectorAll('.chart-host'))node.hidden=node!==host;
    for(const b of chapter.querySelectorAll('[data-figure]'))b.setAttribute('aria-pressed',String(b.dataset.figure===id));
    host.dispatchEvent(new Event('figure:show'));return true;
  }
  function updateHash(hash,query=''){const url=new URL(location.href);url.hash=hash;if(query)url.searchParams.set('toolQuery',query);else url.searchParams.delete('toolQuery');history.replaceState(null,'',url)}
  for(const btn of document.querySelectorAll('[data-figure]')){
    btn.onclick=()=>{showFigure(btn.dataset.figure);updateHash(btn.dataset.figure)};
  }
  const frames=new Map(),buttons=Array.from(document.querySelectorAll('[data-tool]'));
  function closeRecord(){byId('record-view').hidden=true;byId('record-view').querySelector('iframe')?.remove();byId('workspace').hidden=false}
  byId('close-record').onclick=()=>{closeRecord();buttons.find(b=>b.dataset.tool==='measures')?.focus()};
  function openTool(key,{query='',fragment='',scroll=true,sync=true}={}){
    const button=buttons.find(b=>b.dataset.tool===key);if(!button)return;
    closeRecord();
    let frame=frames.get(key);
    if(!frame){frame=document.createElement('iframe');frame.title=button.textContent;frames.set(key,frame);byId('workspace').append(frame)}
    if(!frame.hasAttribute('src')||query||fragment)frame.src='views/'+key+'.html'+query+fragment;
    for(const [k,f] of frames)f.hidden=k!==key;
    for(const b of buttons)b.setAttribute('aria-pressed',String(b===button));
    byId('tool-status').hidden=true;
    if(sync)updateHash('tool-'+key,query||frame.dataset.query||'');
    if(scroll)byId('explore').scrollIntoView();
  }
  for(const b of buttons)b.onclick=()=>openTool(b.dataset.tool,{scroll:false});
  for(const b of document.querySelectorAll('[data-open-tool]'))b.onclick=()=>openTool(b.dataset.openTool);
  addEventListener('message',ev=>{
    const f=Array.from(frames.values()).find(frame=>frame.contentWindow===ev.source);
    const m=ev.data;if(!f||m?.channel!=='tb-walkthrough')return;
    if(m.type==='size'&&Number.isFinite(m.height)&&m.height>0){f.style.height=Math.ceil(m.height)+'px';return}
    if(m.type==='query'){
      f.dataset.query=m.query;
      const key=Array.from(frames).find(([,frame])=>frame===f)[0];
      if(!f.hidden&&location.hash==='#tool-'+key)updateHash('tool-'+key,m.query);
      return;
    }
    if(f.hidden||byId('workspace').hidden)return;
    if(m.type==='offset'&&Number.isFinite(m.offset)){window.scrollTo(0,f.getBoundingClientRect().top+scrollY+m.offset-86);return}
    if(m.type==='measure'&&/^[a-z0-9_-]+$/.test(m.id)){
      const view=byId('record-view'),doc=document.createElement('iframe');view.querySelector('iframe')?.remove();doc.title='Measure documentation';doc.src='../dist/measures/'+m.id+'/index.html';doc.style.height='75vh';
      view.append(doc);view.hidden=false;byId('workspace').hidden=true;view.scrollIntoView();byId('close-record').focus({preventScroll:true});return;
    }
    if(m.type==='navigate'){
      if(m.to.startsWith('tool-'))openTool(m.to.slice(5),{query:m.query,fragment:m.fragment});
      else if(byId(m.to)){showFigure(m.to);updateHash(m.to);byId(m.to).scrollIntoView()}
    }
  });
  function followHash(){
    const id=location.hash.slice(1);
    if(id.startsWith('tool-'))openTool(id.slice(5),{query:new URL(location.href).searchParams.get('toolQuery')||''});
    else if(showFigure(id))byId(id).scrollIntoView();
  }
  addEventListener('hashchange',followHash);if(location.hash)requestAnimationFrame(followHash);
  const preload=new IntersectionObserver(entries=>{
    if(entries.some(entry=>entry.isIntersecting)){if(!frames.size)openTool('states',{scroll:false,sync:false});preload.disconnect()}
  },{rootMargin:'160px'});
  preload.observe(byId('explore'));
  const stops=['collection','reporting','explore','download','about'].map(byId);
  let queued=false;
  function progress(){
    queued=false;
    const height=document.documentElement.scrollHeight-innerHeight;
    document.querySelector('.progress').style.width=(height>0?Math.min(100,100*scrollY/height):0)+'%';
    const current=stops.filter(s=>s.getBoundingClientRect().top<innerHeight*.42).at(-1);
    for(const a of document.querySelectorAll('.mast nav a')){if(current&&a.hash==='#'+current.id)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')}
  }
  addEventListener('scroll',()=>{if(!queued){queued=true;requestAnimationFrame(progress)}},{passive:true});
  addEventListener('resize',progress);progress();
})();
