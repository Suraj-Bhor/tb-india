'use strict';
(() => {
 const data=JSON.parse(document.getElementById('measure-data').textContent),points=data.preview;
 const container=document.getElementById('measure-chart'),status=document.getElementById('measure-status');
 const make=(tag,attrs,text)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;return e};
 const width=760,left=185,right=90,top=24,rowHeight=29,height=Math.max(150,points.length*rowHeight+74);
 const svg=make('svg',{viewBox:`0 0 ${width} ${height}`,role:'img','aria-label':data.preview_title||data.label});
 svg.append(make('title',{},data.preview_title||data.label),make('rect',{width,height,fill:'#fff'}));
 if(points.length){
  const low=Math.min(0,...points.map(p=>p.value)),high=Math.max(1,...points.map(p=>p.value));
  const xpos=value=>left+(width-left-right)*(value-low)/(high-low);
  for(const [i,p] of points.entries()){
   const y=top+i*rowHeight;
   svg.append(make('text',{x:left-12,y:y+4,'text-anchor':'end',fill:'#294556','font-size':13},p.label));
   svg.append(make('line',{x1:left,x2:width-right,y1:y,y2:y,stroke:'#e0e5e8'}));
   svg.append(make('circle',{cx:xpos(p.value),cy:y,r:4.5,fill:'#ad2932'}));
   svg.append(make('text',{x:width-right+10,y:y+4,fill:'#294556','font-size':13},p.value_as_printed||String(p.value)));
  }
  svg.append(make('text',{x:left,y:height-32,fill:'#586d79','font-size':12},points[0].unit));
  const source=points[points.length-1];svg.append(make('text',{x:12,y:height-10,fill:'#586d79','font-size':11},'Source: '+source.source_report+' · Table '+source.source_table+' · PDF page '+source.source_page));
 }else svg.append(make('text',{x:24,y:70,fill:'#526775','font-size':14},'Source fields contain markers or text. Use the source CSV to inspect them.'));
 container.append(svg);
 const table=document.createElement('table');
 const header=document.createElement('tr');for(const t of ['Area / period','Value as printed','Report','Data period','Source page']){const c=document.createElement('th');c.textContent=t;header.append(c)}table.append(header);
 for(const p of points){const tr=document.createElement('tr');for(const t of [p.label,p.value_as_printed,p.report_year,p.data_year,p.source_page]){const c=document.createElement('td');c.textContent=t;tr.append(c)}table.append(tr)}document.getElementById('measure-values').append(table);
 function blobSave(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
 const markup=()=>new XMLSerializer().serializeToString(svg);
 document.getElementById('save-svg').onclick=()=>blobSave(new Blob([markup()],{type:'image/svg+xml'}),data.id+'.svg');
 document.getElementById('save-png').onclick=()=>{const image=new Image(),url=URL.createObjectURL(new Blob([markup()],{type:'image/svg+xml'}));image.onload=()=>{const canvas=document.createElement('canvas');canvas.width=width*2;canvas.height=height*2;const ctx=canvas.getContext('2d');ctx.scale(2,2);ctx.drawImage(image,0,0);canvas.toBlob(blob=>blobSave(blob,data.id+'.png'));URL.revokeObjectURL(url)};image.src=url};
 async function copy(text){try{await navigator.clipboard.writeText(text);status.textContent='Copied.'}catch{status.textContent=text}}
 document.getElementById('copy-link').onclick=()=>copy(location.href);
 const fullUrl=new URL(location.href);fullUrl.searchParams.delete('embed');
 const embedUrl=new URL(fullUrl);embedUrl.searchParams.set('embed','1');embedUrl.hash='';
 const attribute=text=>String(text).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 document.getElementById('copy-embed').onclick=()=>{
  const section=document.getElementById('measure-preview');
  const height=Math.ceil(section.scrollHeight+24);
  copy(`<iframe src="${attribute(embedUrl.href)}" title="${attribute(data.label)}" width="100%" height="${height}" loading="lazy"></iframe>`);
 };
 if(new URLSearchParams(location.search).get('embed')==='1'){
  document.body.classList.add('embedded');
  const back=document.createElement('a');back.className='embed-back';back.href=fullUrl.href;back.textContent='India TB Data · '+data.label;
  document.getElementById('measure-preview').append(back);
 }

})();
