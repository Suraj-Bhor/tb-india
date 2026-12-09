(() => {
  const send=(type,detail={})=>parent.postMessage({channel:'tb-walkthrough',type,...detail},'*');
  const announce=()=>send('query',{query:location.search});
  const replace=history.replaceState.bind(history);
  history.replaceState=(state,title,url)=>{const target=url==null?location.href:new URL(url,location.href).href;const result=replace(state,title,target);announce();return result};
  addEventListener('load',announce);addEventListener('popstate',announce);
  let last=0;
  function size(){const height=Math.ceil(document.body.getBoundingClientRect().height)+6;if(Math.abs(last-height)>1){last=height;send('size',{height})}}
  new ResizeObserver(size).observe(document.body);
  addEventListener('load',size);size();
  const destinations={'index.html':'top','story.html':'reporting','story-explorer.html':'tool-profiles','atlas.html':'tool-districts','policy.html':'tool-states','indicators.html':'tool-measures','download.html':'tool-files','about.html':'tool-methods'};
  document.addEventListener('click',event=>{
    const a=event.target.closest('a[href]');if(!a||event.defaultPrevented||a.hasAttribute('download')||event.ctrlKey||event.metaKey||event.shiftKey)return;
    const raw=a.getAttribute('href'),url=new URL(a.href);
    if(raw.startsWith('#')){const node=document.getElementById(raw.slice(1));if(node){event.preventDefault();send('offset',{offset:node.getBoundingClientRect().top+scrollY})}return}
    const match=url.pathname.match(/\/measures\/([a-z0-9_-]+)\/index\.html$/);
    if(match){event.preventDefault();send('measure',{id:match[1]});return}
    const name=url.pathname.split('/').pop();
    if(destinations[name]){event.preventDefault();send('navigate',{to:name==='story.html'&&url.hash.startsWith('#c-')?url.hash.slice(1):destinations[name],query:url.search,fragment:url.hash});return}
    if(url.pathname.match(/\.(pdf|md|json|txt)$/i)||['http:','https:'].includes(url.protocol)&&url.origin!==location.origin){
      a.target='_blank';a.rel='noopener';
    }
  });
  const fragment=location.hash.slice(1);
  if(fragment) addEventListener('load',()=>{const el=document.getElementById(fragment);if(el)send('offset',{offset:el.getBoundingClientRect().top+scrollY})});
})();
