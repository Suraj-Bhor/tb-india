(() => {
  const url = new URL(location.href);
  const care = document.querySelector('#home-care');
  if (url.searchParams.get('embed') === 'cascade') {
    document.body.classList.add('embed');
    care.open = true;
  }
  function showLinkedChart() { if (location.hash === '#cascade') care.open = true; }
  showLinkedChart();
  addEventListener('hashchange', showLinkedChart);
  const moved = {'#dictionary':'about.html#dictionary','#downloads':'download.html','#guide':'about.html','#preview':'download.html#preview'};
  if (moved[url.hash]) location.replace(moved[url.hash]);
  function script(src) {
    return new Promise((ok,fail) => {
      const node = document.createElement('script');
      node.src = src; node.onload = ok; node.onerror = fail; document.head.append(node);
    });
  }
  const browse = document.querySelector('#home-explore');
  let loading = false;
  browse.addEventListener('toggle', async () => {
    if (!browse.open || loading) return;
    loading = true;
    try {
      await script('assets/coverage-grid.js'); await script('topic-map-ui.js');
    } catch { loading=false; document.querySelector('#home-measure-status').textContent='Could not load measures. Close and reopen to retry.'; }
  });
  document.querySelectorAll('[data-copy]').forEach(button => button.addEventListener('click', async () => {
    const link = new URL(location.href);link.hash='cascade';link.search='';
    const embed = button.dataset.copy === 'embed';
    if (embed) link.searchParams.set('embed','cascade');
    const citing = button.dataset.copy === 'cite';
    const value = citing ? 'India TB Data (2026). India’s TB numbers, 2002–2024. Local review v2026.12.08. Source publications: Central TB Division, Government of India.' : embed ? '<iframe title="TB care in India" width="100%" height="450" src="'+link.href+'"></iframe>' : link.href;
    const status = document.querySelector(citing ? '#cite-status' : '#copy-status');
    try { await navigator.clipboard.writeText(value);status.textContent='Copied'; }
    catch {const field=document.createElement('textarea');field.value=value;field.setAttribute('aria-label','Copy this link');status.replaceChildren(field);field.select();}
  }));
})();
