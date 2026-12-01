// Set the deployed HTTPS Worker URL here (not the secret key).
const CUSTOMER_API = 'https://mars-customer-address.mars-express-bd.workers.dev';
let dbKey = sessionStorage.getItem('mars-db-key') || '';
let dbURL = CUSTOMER_API || sessionStorage.getItem('mars-db-url') || '';
let lookupTimer, lookupVersion = 0, addressVersion = 0;
const phoneField = $('customerPhone'), addressField = $('customerAddress');
function normalizePhone(raw) {
  let p = raw.replace(/[^0-9]/g, '');
  if (p.startsWith('00880')) p = '0' + p.slice(5);
  else if (p.startsWith('880')) p = '0' + p.slice(3);
  return /^01[3-9]\d{8}$/.test(p) ? p : '';
}
function dbStatus(message) { $('dbStatus').textContent = message; }
async function customerRequest(path, body) {
  if (!dbURL || !dbKey) throw new Error('Connect the database first.');
  const response = await fetch(dbURL.replace(/\/$/, '') + path, {
    method: 'POST', headers: {'Content-Type':'application/json', Authorization:'Bearer '+dbKey},
    body: JSON.stringify(body || {}), cache:'no-store', signal:AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error(response.status === 401 ? 'Invalid staff access key.' : 'Database request failed ('+response.status+').');
  return response.json();
}
$('connectDB').onclick = async () => {
  const url = CUSTOMER_API || prompt('Enter your deployed Cloudflare Worker HTTPS URL:', dbURL);
  if (!url) return;
  try { const u = new URL(url); if (u.protocol !== 'https:' || !u.hostname.endsWith('.workers.dev') || u.username || u.password || u.search || u.hash || u.pathname !== '/') throw Error(); dbURL = u.origin; } catch { dbStatus('Enter a valid workers.dev HTTPS URL.'); return; }
  const key = prompt('Enter your staff access key:'); if (!key) return;
  dbKey = key;
  try { await customerRequest('/auth'); sessionStorage.setItem('mars-db-key',dbKey); sessionStorage.setItem('mars-db-url',dbURL); dbStatus('Customer database connected.'); scheduleLookup(); }
  catch(e) { dbKey=''; sessionStorage.removeItem('mars-db-key'); dbStatus(e.message); }
};
$('disconnectDB').onclick = () => { dbKey=''; sessionStorage.removeItem('mars-db-key'); ++lookupVersion; clearTimeout(lookupTimer); dbStatus('Database disconnected.'); $('lookupStatus').textContent=''; };
addressField.addEventListener('input',()=>++addressVersion);
let previousPhone = normalizePhone(phoneField.value);
phoneField.addEventListener('input',()=>{ const p=normalizePhone(phoneField.value); if(previousPhone && p!==previousPhone) { addressField.value=''; ++addressVersion; } previousPhone=p; scheduleLookup(); });
function scheduleLookup() {
  clearTimeout(lookupTimer); const version=++lookupVersion, edited=addressVersion, phone=normalizePhone(phoneField.value);
  $('lookupStatus').textContent=''; if(!phone || !dbKey) return;
  lookupTimer=setTimeout(async()=>{
    try { const data=await customerRequest('/lookup',{phone}); if(version!==lookupVersion || phone!==normalizePhone(phoneField.value))return;
      if(data.address) { if(edited===addressVersion && !addressField.value.trim()) addressField.value=data.address; $('lookupStatus').textContent='Returning customer found.'; }
      else $('lookupStatus').textContent='New customer.';
    } catch(e) { if(version===lookupVersion) $('lookupStatus').textContent=e.message; }
  },400);
}
async function saveCustomerBeforePrint() {
  const phone=normalizePhone(phoneField.value), address=addressField.value.trim();
  if(!phone || !address || !dbKey) return confirm('Customer address cannot be saved (valid Bangladesh mobile, address and database connection required). Print without saving?');
  try { await customerRequest('/save',{phone,address}); dbStatus('Customer address saved.'); return true; }
  catch(e) { dbStatus(e.message); return confirm('Address was not saved. Print anyway?'); }
}
if(dbKey && dbURL) customerRequest('/auth').then(()=>{dbStatus('Customer database connected.');scheduleLookup();}).catch(e=>dbStatus(e.message));
