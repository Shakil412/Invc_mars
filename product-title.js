// Independent enhancement: no changes to invoice pricing or customer database.
(() => {
  const API = 'https://morning-sky-5a1amars-product-title.mars-express-bd.workers.dev';
  const items = document.getElementById('items');
  const selector = 'input[aria-label="Product name"]';
  const pending = new WeakMap();
  function urlOf(value) {
    if (!/^https:\/\/\S+$/i.test(value.trim())) return null;
    try { const u = new URL(value.trim()); return u.protocol === 'https:' ? u.href : null; } catch { return null; }
  }
  function cancel(field) {
    const job = pending.get(field);
    if (job) { job.abort(); pending.delete(field); }
    field.removeAttribute('aria-busy');
    field.parentElement.querySelector('.product-title-status')?.remove();
  }
  function status(field, message) {
    let el = field.parentElement.querySelector('.product-title-status');
    if (!el) { el = document.createElement('small'); el.className = 'noprint product-title-status'; el.setAttribute('role','status'); el.style.cssText='display:block;font-size:11px;color:#68717b;overflow-wrap:anywhere'; field.after(el); }
    el.textContent = message;
  }
  async function extract(field) {
    const original = field.value, url = urlOf(original);
    if (!url || pending.has(field)) return;
    const job = new AbortController(); pending.set(field, job);
    field.setAttribute('aria-busy','true'); status(field,'Extracting product title…');
    const timer = setTimeout(() => job.abort(), 25000);
    const current = () => pending.get(field) === job && field.isConnected && field.value === original;
    try {
      if (API.includes('YOUR-WORKER')) throw new Error('Configure product title Worker first.');
      const response = await fetch(API.replace(/\/$/,'')+'/extract', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url}),signal:job.signal});
      const data = await response.json();
      if (!response.ok || typeof data.title !== 'string' || !data.title.trim()) throw new Error(data.error || 'Title unavailable.');
      if (!current()) return;
      pending.delete(field); field.value = data.title.trim();
      field.dispatchEvent(new Event('input',{bubbles:true}));
    } catch (err) {
      if (current()) status(field, (err.name === 'AbortError' ? 'Request timed out.' : err.message) + ' Enter title manually or press Enter to retry.');
    } finally {
      clearTimeout(timer);
      if (pending.get(field) === job) { pending.delete(field); field.removeAttribute('aria-busy'); }
    }
  }
  items.addEventListener('input', e => { if (e.target.matches(selector)) cancel(e.target); });
  items.addEventListener('paste', e => {
    const field = e.target;
    if (!field.matches(selector) || !urlOf(e.clipboardData?.getData('text') || '')) return;
    // Preserve native paste behavior, including existing text and selection.
    setTimeout(() => { if (field.isConnected && urlOf(field.value)) extract(field); }, 0);
  });
  items.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing && e.target.matches(selector) && urlOf(e.target.value)) { e.preventDefault(); extract(e.target); }
  });
})();
