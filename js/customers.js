
const CUSTOMER_API = 'https://mars-customer-address.mars-express-bd.workers.dev';

// Persistent Database Connection
let dbKey = localStorage.getItem('mars-db-key') || '';
let dbURL = CUSTOMER_API || localStorage.getItem('mars-db-url') || '';

let lookupTimer;
let lookupVersion = 0;
let addressVersion = 0;
let nameVersion = 0;

const phoneField = $('customerPhone');
const addressField = $('customerAddress');
const nameField = $('customerName');

// Normalize Bangladesh Phone Number
function normalizePhone(raw) {
  let p = raw.replace(/[^0-9]/g, '');

  if (p.startsWith('00880')) {
    p = '0' + p.slice(5);
  } else if (p.startsWith('880')) {
    p = '0' + p.slice(3);
  }

  return /^01[3-9]\d{8}$/.test(p) ? p : '';
}

// Database Status
function dbStatus(message) {
  $('dbStatus').textContent = message;
}

// Database API Request
async function customerRequest(path, body) {
  if (!dbURL || !dbKey) {
    throw new Error('Connect the database first.');
  }

  const response = await fetch(
    dbURL.replace(/\/$/, '') + path,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + dbKey
      },
      body: JSON.stringify(body || {}),
      cache: 'no-store',
      signal: AbortSignal.timeout(12000)
    }
  );

  if (!response.ok) {
    throw new Error(
      response.status === 401
        ? 'Invalid staff access key.'
        : 'Database request failed (' + response.status + ').'
    );
  }

  return response.json();
}

// Connect Database
$('connectDB').onclick = async () => {
  const url = CUSTOMER_API ||
    prompt('Enter your deployed Cloudflare Worker HTTPS URL:', dbURL);

  if (!url) return;

  try {
    const u = new URL(url);

    if (
      u.protocol !== 'https:' ||
      !u.hostname.endsWith('.workers.dev') ||
      u.username ||
      u.password ||
      u.search ||
      u.hash ||
      u.pathname !== '/'
    ) throw Error();

    dbURL = u.origin;

  } catch {
    dbStatus('Enter a valid workers.dev HTTPS URL.');
    return;
  }

  const key = prompt('Enter your staff access key:');

  if (!key) return;

  dbKey = key;

  try {
    await customerRequest('/auth');

    // Save connection permanently in browser
    localStorage.setItem('mars-db-key', dbKey);
    localStorage.setItem('mars-db-url', dbURL);

    dbStatus('Customer database connected.');

    scheduleLookup();

  } catch (e) {
    dbKey = '';

    localStorage.removeItem('mars-db-key');

    dbStatus(e.message);
  }
};

// Disconnect Database
$('disconnectDB').onclick = () => {
  dbKey = '';

  // Remove saved connection
  localStorage.removeItem('mars-db-key');
  localStorage.removeItem('mars-db-url');

  ++lookupVersion;
  clearTimeout(lookupTimer);

  dbStatus('Database disconnected.');

  $('lookupStatus').textContent = '';
};

// Track Manual Customer Details Edits
addressField.addEventListener('input', () => ++addressVersion);

nameField.addEventListener('input', () => ++nameVersion);

let previousPhone = normalizePhone(phoneField.value);

// Phone Number Input
phoneField.addEventListener('input', () => {
  const p = normalizePhone(phoneField.value);

  if (previousPhone && p !== previousPhone) {
    addressField.value = '';
    nameField.value = '';

    ++addressVersion;
    ++nameVersion;
  }

  previousPhone = p;

  scheduleLookup();
});

// Customer Name & Address Auto-fill
function scheduleLookup() {
  clearTimeout(lookupTimer);

  const version = ++lookupVersion;
  const editedAddress = addressVersion;
  const editedName = nameVersion;
  const phone = normalizePhone(phoneField.value);

  $('lookupStatus').textContent = '';

  if (!phone || !dbKey) return;

  lookupTimer = setTimeout(async () => {
    try {
      const data = await customerRequest('/lookup', {
        phone
      });

      if (
        version !== lookupVersion ||
        phone !== normalizePhone(phoneField.value)
      ) return;

      if (data.address || data.name) {

        // Auto-fill Customer Name
        if (
          data.name &&
          editedName === nameVersion &&
          !nameField.value.trim()
        ) {
          nameField.value = data.name;
        }

        // Auto-fill Customer Address
        if (
          data.address &&
          editedAddress === addressVersion &&
          !addressField.value.trim()
        ) {
          addressField.value = data.address;
        }

        $('lookupStatus').textContent =
          'Returning customer found.';

      } else {
        $('lookupStatus').textContent =
          'New customer.';
      }

    } catch (e) {
      if (version === lookupVersion) {
        $('lookupStatus').textContent = e.message;
      }
    }
  }, 400);
}

// Save Customer Name, Phone & Address
async function saveCustomerBeforePrint() {
  const phone = normalizePhone(phoneField.value);
  const name = nameField.value.trim();
  const address = addressField.value.trim();

  if (!phone || !name || !address || !dbKey) {
    return confirm(
      'Customer details cannot be saved. Valid phone, name, address and database connection are required. Print without saving?'
    );
  }

  try {
    await customerRequest('/save', {
      phone,
      name,
      address
    });

    dbStatus('Customer name and address saved.');

    return true;

  } catch (e) {
    dbStatus(e.message);

    return confirm(
      'Customer details were not saved. Print anyway?'
    );
  }
}

// Automatically Restore Database Connection
if (dbKey && dbURL) {

  dbStatus('Connecting to customer database...');

  customerRequest('/auth')
    .then(() => {

      dbStatus('Customer database connected.');

      scheduleLookup();

    })
    .catch(e => {

      dbStatus(e.message);

    });

} else {

  dbStatus('Database not connected.');

}
