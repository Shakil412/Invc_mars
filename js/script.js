
const $ = id => document.getElementById(id);

const fmt = n => n.toLocaleString('en-BD', {
    maximumFractionDigits: 0
}) + ' Tk';

const num = e => (
    Number.isFinite(Number(e.value))
        ? Math.max(0, Number(e.value))
        : 0
);


// =================================
// PRODUCT PRICE CALCULATION
// =================================

function price(rm) {

    let rate = $('pricingMode').value === 'wholesale'
        ? 1 + num($('wholesalePercent')) / 100
        : rm <= 50 ? 1.30
        : rm <= 100 ? 1.20
        : rm <= 300 ? 1.15
        : rm <= 600 ? 1.12
        : rm <= 13000 ? 1.10
        : 1.08;

    return rm * num($('fx')) * rate;
}


// =================================
// ADD PRODUCT ROW
// =================================

function add() {

    let tr = document.createElement('tr');

    tr.innerHTML = `
        <td>
            <input aria-label="Product name"
                placeholder="Product / reference">
        </td>

        <td>
            <input aria-label="Quantity"
                class="qty"
                type="number"
                min="1"
                step="1"
                value="1"
                style="width:65px">
        </td>

        <td class="internal">
            <input aria-label="RM price"
                class="rm"
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00">
            <input aria-label="Unit Price BDT" class="flat-price" type="number" min="0" step="0.01" placeholder="0.00" hidden disabled> 
        </td>

        <td class="weight-unit-column">
            <input aria-label="Weight per unit in grams"
                class="grams"
                type="number"
                min="0"
                step="1"
                placeholder="0">
        </td>

        <td class="money unit"></td>

        <td class="money amount"></td>

        <td class="noprint">
            <button class="secondary"
                aria-label="Remove product"
                onclick="this.closest('tr').remove();calc()">
                ×
            </button>
        </td>
    `;

    $('items').append(tr);

    calc();
}


// =================================
// MAIN INVOICE CALCULATION
// =================================

function calc() {

    const paymentType = $('paymentType').value;
    const isCOD = paymentType === 'cod';
    const isBank = paymentType === 'bank';
    const isDirectPayment = isCOD || isBank;

    const isFlat = $('pricingMethod').value === 'flat';
    $('fx').disabled = isFlat;
    $('pricingMode').disabled = isFlat;
    $('wholesaleSettings').hidden = isFlat || $('pricingMode').value !== 'wholesale';
    $('entryPriceHeading').textContent = isFlat ? 'Unit Price BDT' : 'RM / unit';
    $('pricingHint').textContent = isFlat ? 'Flat Price: enter the final BDT unit price. No exchange rate or markup applies.' : 'Retail markup by RM unit price: 30%, 20%, 15%, 12%, 10%, 8%.';
    $('orderPricingHint').textContent = isFlat ? 'Enter the BDT unit price directly and the estimated weight per unit.' : 'Change the exchange rate or weight charge above to recalculate all products. Enter estimated weight per unit.';

    for (const id of [
        'advanceDetails',
        'advanceRow',
        'paymentStatusRow'
    ]) {
        $(id).hidden = isDirectPayment;
    }

    $('codHighlight').hidden = !isDirectPayment;
    $('paymentHeading').textContent = isBank ? 'BANK TRANSFER' : 'CASH ON DELIVERY (COD)';
    $('paymentDescription').textContent = isBank ? 'Payment via bank transfer' : 'Full payment upon delivery';


    // Product subtotal and weight

    let subtotal = 0;
    let shipping = 0;

    const manualWeightInput = $('manualWeightCharge');

    const useManualWeight =
        manualWeightInput.value.trim() !== '';

    document.body.classList.toggle('manual-weight-mode', useManualWeight);


    // =================================
    // CALCULATE EACH PRODUCT
    // =================================

    for (let tr of $('items').rows) {

        let rm = num(tr.querySelector('.rm'));

        let q = Math.floor(
            num(tr.querySelector('.qty'))
        );

        const rmInput = tr.querySelector('.rm');
        const flatInput = tr.querySelector('.flat-price');
        rmInput.hidden = rmInput.disabled = isFlat;
        flatInput.hidden = flatInput.disabled = !isFlat;
        let v = isFlat ? num(flatInput) : price(rm);

        const gramsInput = tr.querySelector('.grams');

        tr.querySelector('.unit').textContent = fmt(v);

        tr.querySelector('.amount').textContent = fmt(v * q);

        subtotal += v * q;


        // Automatic weight calculation
        // Only active when manual charge is empty

        if (!useManualWeight) {

            shipping +=
                num(gramsInput) *
                q *
                num($('weightRate')) / 1000;

        }

        gramsInput.disabled = useManualWeight;
    }


    // =================================
    // AUTOMATIC / MANUAL WEIGHT CHARGE
    // =================================

    $('weightRate').disabled = useManualWeight;

    if (useManualWeight) {

        shipping = Math.round(
            num(manualWeightInput)
        );

    } else {

        shipping = Math.round(shipping);

    }


    // Update automatic weight charge

    $('shipping').textContent =
        fmt(useManualWeight ? 0 : shipping);


    // Update manual weight charge

    $('manualWeightPrint').textContent =
        fmt(useManualWeight ? shipping : 0);


    // Hide automatic weight charge in PDF
    // when manual charge is active or weight is zero

    $('weightChargeRow').classList.toggle(
        'hide-weight',
        useManualWeight || shipping <= 0
    );


    // Hide manual weight charge in PDF
    // when manual charge is empty or zero

    $('manualWeightRow').classList.toggle(
        'hide-weight',
        !useManualWeight || shipping <= 0
    );


    // =================================
    // DELIVERY CHARGE
    // =================================

    let delivery = num($('delivery'));

    $('deliveryPrint').textContent = fmt(delivery);


    // =================================
    // DISCOUNT CALCULATION
    // =================================

    let gross = Math.round(
        subtotal + shipping + delivery
    );

    let discount = Math.min(
        gross,
        Math.round(num($('discount')))
    );

    $('discountRow').classList.toggle(
        'hide-discount-print',
        discount <= 0
    );

    $('discountPrint').textContent =
        discount > 0 ? '- ' + fmt(discount) : '';


    // =================================
    // ROUNDING TO NEAREST 10 BDT
    // =================================

    let rawTotal = gross - discount;

    let total = Math.round(rawTotal / 10) * 10;

    let rounding = total - rawTotal;

    $('roundingPrint').textContent =
        (
            rounding > 0 ? '+ ' :
            rounding < 0 ? '- ' : ''
        ) + fmt(Math.abs(rounding));


    // =================================
    // ADVANCE PAYMENT & DUE AMOUNT
    // =================================

    let a = isDirectPayment ? 0 : num($('advance'));

    $('subtotal').textContent = fmt(subtotal);

    $('total').textContent = fmt(total);

    $('due').textContent =
        fmt(Math.max(0, total - a));


    // Credit amount

    $('creditrow').hidden = !(a > total);

    $('creditrow').style.display =
        a > total ? 'flex' : 'none';

    $('credit').textContent =
        fmt(Math.max(0, a - total));


    // Payment status

    $('status').textContent =
        gross === 0 ? 'NO ORDER' :
        a >= total ? 'PAID' :
        a > 0 ? 'PARTIALLY PAID' :
        'UNPAID';

}


// =================================
// PRINT / SAVE PDF
// =================================

async function printInvoice(download = false) {

    calc();


    // Validate exchange rate

    if (
        $('pricingMethod').value !== 'flat' &&
        (!$('fx').checkValidity() || num($('fx')) <= 0)
    ) {
        alert('Enter a valid positive exchange rate.');
        return;
    }


    if ($('pricingMethod').value === 'flat' && Array.from($('items').rows).some(tr => {
        const field = tr.querySelector('.flat-price');
        return field.value.trim() === '' || !field.checkValidity();
    })) {
        alert('Enter a valid BDT unit price for every product.');
        return;
    }

    // Validate manual weight charge

    if (!$('manualWeightCharge').checkValidity()) {

        alert(
            'Enter a valid total weight charge in whole BDT.'
        );

        return;
    }


    // Validate automatic weight rate
    // Only when manual charge is not active

    if (
        $('manualWeightCharge').value.trim() === '' &&
        !$('weightRate').checkValidity()
    ) {

        alert(
            'Enter a valid non-negative weight charge per KG.'
        );

        return;
    }


    // Validate delivery charge

    if (!$('delivery').checkValidity()) {

        alert(
            'Enter a valid delivery charge in whole BDT.'
        );

        return;
    }


    // Validate wholesale percentage

    if (
        $('pricingMethod').value !== 'flat' &&
        $('pricingMode').value === 'wholesale' &&
        (
            !$('wholesalePercent').checkValidity() ||
            $('wholesalePercent').value === ''
        )
    ) {

        alert('Enter a valid wholesale percentage.');

        return;
    }


    // Validate discount and advance payment

    if (
        !$('discount').checkValidity() ||
        (
            $('paymentType').value === 'advance' &&
            !$('advance').checkValidity()
        )
    ) {

        alert('Enter a valid discount or advance amount.');

        return;
    }


    // Save customer details to database

    if (await saveCustomerBeforePrint()) {
        if (download) { await downloadInvoicePDF(); return; }

        const previousTitle = document.title;

        const invoiceNumber = $('inv').value.trim();

        if (invoiceNumber) {
            document.title = invoiceNumber;
        }

        try {
            window.print();
        } finally {
            document.title = previousTitle;
        }

    }

}


// =================================
// AUTOMATIC CALCULATION EVENTS
// =================================

document.addEventListener('input', calc);

document.addEventListener('change', calc);

window.addEventListener('beforeprint', calc);


// =================================
// AUTOMATIC DATE & INVOICE NUMBER
// =================================

let d = new Date();

$('date').value = [

    d.getFullYear(),

    String(d.getMonth() + 1).padStart(2, '0'),

    String(d.getDate()).padStart(2, '0')

].join('-');


$('inv').value =
    'MARS-' +
    $('date').value.replaceAll('-', '') +
    '-' +
    String(Date.now()).slice(-5);


// Add initial product row

add();


// =================================
// OPTIONAL ORDER / DELIVERY NOTES
// =================================

function updateNotes() {

    const notes = $('notes').value.trim();

    $('notesPrint').textContent = notes;

    $('notesSection').classList.toggle(
        'hide-notes-print',
        notes === ''
    );

}

$('notes').addEventListener(
    'input',
    updateNotes
);

window.addEventListener(
    'beforeprint',
    updateNotes
);

updateNotes();


// =================================
// SHOW FULL CUSTOMER ADDRESS IN PDF
// =================================

window.addEventListener('beforeprint', () => {

    $('addressPrint').textContent =
        $('customerAddress').value;

});

// Direct PDF export: use a separate print-style snapshot, never the live editor.
async function downloadInvoicePDF() {
    const button = $('downloadPDF');
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = 'Preparing PDF...';
    let host;
    try {
        if (typeof window.html2pdf !== 'function') throw new Error('PDF library unavailable. Check your internet connection and retry.');
        calc();
        updateNotes();
        $('addressPrint').textContent = $('customerAddress').value;
        const source = document.querySelector('main');
        const copy = source.cloneNode(true);
        const originals = source.querySelectorAll('input, textarea, select');
        copy.querySelectorAll('input, textarea, select').forEach((field, i) => {
            const original = originals[i];
            if (field.closest('.internal, .noprint, [hidden]') || field.id === 'customerAddress' || field.id === 'notes') return;
            const text = document.createElement('span');
            text.className = 'pdf-field';
            if (field.id) text.id = field.id;
            text.style.cssText = field.style.cssText;
            text.textContent = original.value;
            field.replaceWith(text);
        });
        host = document.createElement('div');
        host.className = 'pdf-export' + (document.body.classList.contains('manual-weight-mode') ? ' manual-weight-mode' : '');
        copy.classList.add('pdf-export-page');
        if (document.body.classList.contains('manual-weight-mode')) copy.classList.add('manual-weight-mode');
        host.appendChild(copy);
        document.body.appendChild(host);
        await Promise.all(Array.from(copy.querySelectorAll('img'), img => img.decode ? img.decode().catch(() => {}) : Promise.resolve()));
        if (document.fonts) await document.fonts.ready;
        const filename = ($('inv').value.trim() || 'MARS-Invoice').replace(/[\\/:*?"<>|]/g, '-') + '.pdf';
        await window.html2pdf().set({
            margin: 10,
            filename,
            image: {type: 'jpeg', quality: 0.98},
            html2canvas: {scale: 2, backgroundColor: '#ffffff', useCORS: true, windowWidth: 794},
            jsPDF: {unit: 'mm', format: 'a4', orientation: 'portrait'},
            pagebreak: {mode: ['css', 'legacy'], avoid: ['tr', '.line', '.terms li', '#codHighlight', 'header']}
        }).from(copy).save();
    } catch (error) {
        alert('PDF download failed: ' + error.message + ' You can still use Print / Save as PDF.');
    } finally {
        if (host) host.remove();
        button.disabled = false;
        button.textContent = 'Download PDF';
    }
}
