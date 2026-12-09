'use strict';
(() => {
  function followDictionaryBookmark() {
    if (location.hash !== '#dictionary') return false;
    location.replace('download.html#dictionary');
    return true;
  }
  window.addEventListener('hashchange',followDictionaryBookmark);
  if (followDictionaryBookmark()) return;
  const release = window.TB_RELEASE;
  if (release) document.querySelectorAll('[data-download]').forEach(a => {
    const meta = release.downloads[a.dataset.download];
    if (meta) a.href = meta.file;
  });
  for (const button of document.querySelectorAll('[data-copy]')) button.addEventListener('click', async () => {
    const target = document.getElementById(button.dataset.copy);
    if (!target) return;
    try { await navigator.clipboard.writeText(target.innerText); }
    catch {
      const box = document.createElement('textarea'); box.value = target.innerText;
      document.body.append(box); box.select(); document.execCommand('copy'); box.remove();
    }
    const label = button.textContent; button.textContent = 'Copied';
    setTimeout(() => { button.textContent = label; }, 1400);
  });
})();
