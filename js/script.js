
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

    return Math.round((rm * num($('fx')) * rate) / 10) * 10;
}


// Optional row-level override: blank means use the existing MARS formula.
// Overrides use whole BDT, consistent with the displayed unit prices.
function validManualUnitPrice(field) {
    return field.checkValidity() &&
        (field.value.trim() === '' || (Number.isSafeInteger(Number(field.value)) && Number(field.value) >= 0));
}

function resolvedUnitPrice(automatic, field) {
    return field.value.trim() !== '' && validManualUnitPrice(field) ? Number(field.value) : automatic;
}

function firstInvalidManualUnitPrice() {
    if ($('pricingMethod').value === 'flat') return null;
    return Array.from($('items').rows, row => row.querySelector('.manual-unit-price'))
        .find(field => !validManualUnitPrice(field)) || null;
}

function editManualUnitPrice(button) {
    const row = button.closest('tr');
    if ($('pricingMethod').value === 'flat') return;
    row.dataset.manualUnitEditing = 'true';
    calc();
    row.querySelector('.manual-unit-price').focus();
}

function resetManualUnitPrice(button) {
    const row = button.closest('tr');
    const field = row.querySelector('.manual-unit-price');
    field.value = '';
    delete row.dataset.manualUnitEditing;
    // Recalculate and mark the invoice dirty for draft/history storage.
    field.dispatchEvent(new Event('input', {bubbles: true}));
}

function readManualUnitPrices() {
    return Array.from($('items').rows, row => row.querySelector('.manual-unit-price').value);
}

function parseManualUnitPrices(saved) {
    try {
        const values = JSON.parse(saved || '[]');
        return Array.isArray(values) ? values.map(value => typeof value === 'string' ? value : '') : [];
    } catch {
        return [];
    }
}


// =================================
// ADD PRODUCT ROW
// =================================

function add() {

    let tr = document.createElement('tr');

    tr.innerHTML = `
        <td>
            <div class="product-entry">
                <label class="product-delivered-control noprint" title="Mark product as delivered">
                    <input type="checkbox" class="product-delivered" aria-label="Mark product as delivered">
                </label>
                <input aria-label="Product name"
                    placeholder="Product / reference">
            </div>
            <span class="product-delivered-label printonly" hidden>✓ Delivered</span>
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

            <input aria-label="Unit Price BDT"
                class="flat-price"
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                hidden disabled>

        </td>

        <td class="weight-unit-column">
            <input aria-label="Weight per unit in grams"
                class="grams"
                type="number"
                min="0"
                step="1"
                placeholder="0">
        </td>

        <td class="wholesale-pdf-column wholesale-rm-unit"></td>
        <td class="money unit unit-price-cell">
            <span class="unit-value"></span>
            <button type="button" class="unit-edit-button noprint"
                aria-label="Edit BDT unit price" title="Override the automatic BDT unit price"
                onclick="editManualUnitPrice(this)">Edit</button>
            <div class="unit-manual-editor noprint" hidden>
                <input type="number" class="manual-unit-price" min="0" step="1" inputmode="numeric"
                    aria-label="Manual BDT unit price" title="Leave blank to use the automatic price">
                <button type="button" class="unit-edit-button"
                    aria-label="Reset to automatic unit price" title="Restore automatic MARS pricing"
                    onclick="resetManualUnitPrice(this)">Auto</button>
            </div>
        </td>

        <td class="money amount"></td>

        <td class="noprint">
            <button class="secondary"
                aria-label="Remove product"
                onclick="this.closest('tr').remove();calc()">
                ×
            </button>
        </td>
        <td class="wholesale-pdf-column wholesale-fx"></td>
        <td class="wholesale-pdf-column wholesale-markup"></td>
    `;

    $('items').append(tr);

    calc();

}


// Previous balance is entered directly in BDT, not as a product.
function addOutstanding() {
    $('outstandingRow').hidden = false;
    $('outstandingAmount').focus();
}

function removeOutstanding() {
    $('outstandingAmount').value = '';
    $('outstandingRow').hidden = true;
    $('outstandingAmount').dispatchEvent(new Event('input', { bubbles: true }));
}

function outstandingBalance() {
    return Math.round(num($('outstandingAmount')));
}

// =================================
// MAIN INVOICE CALCULATION
// =================================

function calc(fillFullPayment = false) {

    const paymentType = $('paymentType').value;

    const isNone = paymentType === 'none' || !paymentType;

    const isCOD = paymentType === 'cod';

    const isBank = paymentType === 'bank';

    const isUnpaid = paymentType === 'unpaid';

    const isDirectPayment = isCOD || isBank || isUnpaid;


    // =================================
    // PRICING METHOD
    // =================================

    const isFlat =
        $('pricingMethod').value === 'flat';

    const showWholesaleRates = !isFlat && $('pricingMode').value === 'wholesale';
    document.body.classList.toggle('wholesale-pdf-mode', showWholesaleRates);

    $('fx').disabled = isFlat;

    $('pricingMode').disabled = isFlat;

    $('wholesaleSettings').hidden =
        isFlat ||
        $('pricingMode').value !== 'wholesale';

    $('entryPriceHeading').textContent =
        isFlat ? 'Unit Price BDT' : 'RM / unit';

    $('pricingHint').textContent = isFlat
        ? 'Flat Price: enter the final BDT unit price. No exchange rate or markup applies.'
        : 'Retail markup by RM unit price: 30%, 20%, 15%, 12%, 10%, 8%.';

    $('orderPricingHint').textContent = isFlat
        ? 'Enter the BDT unit price directly and the estimated weight per unit.'
        : 'Change the exchange rate or weight charge to recalculate automatic prices and weight. Click Edit beside BDT / unit to override one product; Auto restores the formula.';


    // =================================
    // PAYMENT TYPE
    // =================================

    for (const id of [
        'advanceDetails',
        'advanceRow',
        'paymentStatusRow'
    ]) {

        $(id).hidden = isDirectPayment || isNone;

    }

    $('paymentDetailsHeading').classList.toggle('no-payment-type', isNone);
    syncAdvanceTransactionControls();

    $('codHighlight').hidden = !isDirectPayment;

    $('paymentHeading').textContent = isUnpaid
        ? 'UNPAID'
        : isBank ? 'BANK TRANSFER/DEPOSIT' : 'CASH ON DELIVERY (COD)';

    $('paymentDescription').textContent = isUnpaid
        ? 'Payment not yet received'
        : isBank ? 'Payment via bank transfer/deposit' : 'Full payment upon delivery';


    // =================================
    // PRODUCT SUBTOTAL AND WEIGHT
    // =================================

    let subtotal = 0;

    let shipping = 0;

    const manualWeightInput =
        $('manualWeightCharge');

    const useManualWeight =
        manualWeightInput.value.trim() !== '';

    document.body.classList.toggle(
        'manual-weight-mode',
        useManualWeight
    );


    // =================================
    // CALCULATE EACH PRODUCT
    // =================================

    for (let tr of $('items').rows) {

        tr.querySelector('.product-delivered-label').hidden =
            !tr.querySelector('.product-delivered').checked;

        let rm = num(
            tr.querySelector('.rm')
        );

        let q = Math.floor(
            num(tr.querySelector('.qty'))
        );

        const rmInput =
            tr.querySelector('.rm');

        const flatInput =
            tr.querySelector('.flat-price');

        rmInput.hidden =
            rmInput.disabled = isFlat;

        flatInput.hidden =
            flatInput.disabled = !isFlat;

        const autoPrice = price(rm);
        const manualInput = tr.querySelector('.manual-unit-price');
        const manualOpen = !isFlat &&
            (tr.dataset.manualUnitEditing === 'true' || manualInput.value.trim() !== '');

        manualInput.disabled = isFlat;
        manualInput.placeholder = String(autoPrice);
        tr.querySelector('.unit-edit-button').hidden = isFlat || manualOpen;
        tr.querySelector('.unit-manual-editor').hidden = !manualOpen;
        tr.classList.toggle('manual-unit-open', manualOpen);
        manualInput.setAttribute('aria-invalid', String(!isFlat && !validManualUnitPrice(manualInput)));

        let v = isFlat ? num(flatInput) : resolvedUnitPrice(autoPrice, manualInput);

        const gramsInput =
            tr.querySelector('.grams');

        // This plain-text value is always used for both PDF export methods.
        tr.querySelector('.unit-value').textContent = fmt(v);

        tr.querySelector('.amount').textContent =
            fmt(v * q);

        tr.querySelector('.wholesale-rm-unit').textContent = showWholesaleRates
            ? rm.toFixed(2) : '';
        tr.querySelector('.wholesale-fx').textContent = showWholesaleRates
            ? num($('fx')).toFixed(2) : '';
        const hasManualPrice = !isFlat && manualInput.value.trim() !== '' && validManualUnitPrice(manualInput);
        const wholesaleBase = rm * num($('fx'));
        tr.querySelector('.wholesale-markup').textContent = showWholesaleRates
            ? (hasManualPrice
                ? (wholesaleBase > 0 ? ((v / wholesaleBase - 1) * 100).toFixed(2) + '%' : '—')
                : num($('wholesalePercent')).toString() + '%')
            : '';

        subtotal += v * q;


        // Automatic weight calculation

        if (!useManualWeight) {

            shipping +=
                num(gramsInput) *
                q *
                num($('weightRate')) / 1000;

        }

        gramsInput.disabled =
            useManualWeight;

    }


    // =================================
    // AUTOMATIC / MANUAL WEIGHT CHARGE
    // =================================

    $('weightRate').disabled =
        useManualWeight;

    if (useManualWeight) {

        shipping = Math.round(
            num(manualWeightInput)
        );

    } else {

        shipping = Math.round(shipping);

    }


    // Show pending weight notice only in print / PDF when no charge exists.
    const weightPending = shipping <= 0 && paymentType !== 'paid' && $('weightChargeStatus').value !== 'paid';
    $('pendingWeightRow').hidden = !weightPending;
    $('pendingWeightNote').hidden = !weightPending;

    // Update automatic weight charge

    $('shipping').textContent =
        fmt(useManualWeight ? 0 : shipping);


    // Update manual weight charge

    $('manualWeightPrint').textContent =
        fmt(useManualWeight ? shipping : 0);


    // Hide automatic weight charge in PDF

    $('weightChargeRow').classList.toggle(
        'hide-weight',
        useManualWeight || shipping <= 0
    );


    // Hide manual weight charge in PDF

    $('manualWeightRow').classList.toggle(
        'hide-weight',
        !useManualWeight || shipping <= 0
    );


    // =================================
    // OPTIONAL AUTOMATIC FREE DELIVERY
    // =================================

    const autoFreeDelivery =
        $('autoFreeDelivery').checked;

    const isFreeDelivery =
        autoFreeDelivery &&
        subtotal >= 10000;

    let delivery = isFreeDelivery
        ? 0
        : num($('delivery'));

    $('delivery').disabled =
        isFreeDelivery;

    $('deliveryPrint').textContent =
        isFreeDelivery
            ? 'Free Delivery'
            : fmt(delivery);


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
        discount > 0
            ? '- ' + fmt(discount)
            : '';


    // =================================
    // ROUNDING TO NEAREST 10 BDT
    // =================================

    let rawTotal = gross - discount;

    let total =
        Math.round(rawTotal / 10) * 10;

    let rounding =
        total - rawTotal;

    // Carry the exact previous balance after current-order discounts and rounding.
    const outstanding = outstandingBalance();
    total += outstanding;
    $('outstandingPrint').textContent = fmt(outstanding);
    $('outstandingSummaryAmount').textContent = fmt(outstanding);
    $('outstandingSummary').hidden = outstanding <= 0;
    $('outstandingRow').classList.toggle('no-outstanding', outstanding <= 0);
    if (outstanding > 0) $('outstandingRow').hidden = false;


    $('roundingPrint').textContent =
        (
            rounding > 0 ? '+ ' :
            rounding < 0 ? '- ' : ''
        ) + fmt(Math.abs(rounding));


    // =================================
    // AUTOMATIC BKASH CHARGE
    // =================================

    const paymentMethod = $('paymentMethod').value;
    const additionalPayments = readAdvanceTransactions();

    // On explicit Fully Paid selection, fill only the remaining amount in the primary row.
    if (fillFullPayment === true && paymentType === 'paid') {
        const extra = transactionTotals(additionalPayments);
        $('primaryAdvanceAmount').value = grossPaymentForNet(
            Math.max(0, total - extra.net), paymentMethod
        );
    }

    // Calculate each payment independently. Only bKash payments incur 1.5%.
    const payments = transactionTotals([
        { amount: $('primaryAdvanceAmount').value, method: paymentMethod },
        ...additionalPayments
    ]);
    const advanceReceived = isDirectPayment || isNone ? 0 : payments.gross;
    const bkashCharge = isDirectPayment || isNone ? 0 : payments.fee;
    const isBkash = !isDirectPayment && !isNone && payments.hasBkash;

    $('advance').value = isUnpaid ? 0 : payments.gross;
    $('advanceTotalText').textContent = fmt(advanceReceived);
    syncAdvanceTransactionControls();

    // Net advance after deducting charge

    let a = Math.max(
        0,
        advanceReceived - bkashCharge
    );

    $('bkashChargePrint').textContent =
        '- ' + fmt(bkashCharge);

    $('netAdvancePrint').textContent =
        fmt(a);

    $('bkashChargeRow').hidden =
        !isBkash;

    $('netAdvanceRow').hidden =
        !isBkash;


    // =================================
    // FINAL AMOUNT
    // =================================

    $('subtotal').textContent =
        fmt(subtotal);

    $('total').textContent =
        fmt(total);

    $('due').textContent =
        fmt(Math.max(0, total - a));


    // =================================
    // CREDIT / OVERPAYMENT
    // =================================

    $('creditrow').hidden =
        !(a > total);

    $('creditrow').style.display =
        a > total ? 'flex' : 'none';

    $('credit').textContent =
        fmt(Math.max(0, a - total));


    // =================================
    // PAYMENT STATUS
    // =================================

    $('status').textContent =
        gross === 0 && outstanding === 0 ? 'NO ORDER' :
        a >= total ? 'PAID' :
        a > 0 ? 'PARTIALLY PAID' :
        'UNPAID';


    // =================================
    // FLAT PRICE PDF MODE
    // =================================

    document.body.classList.toggle(
        'flat-price-mode',
        isFlat
    );


    // =================================
    // UPDATE DELIVERY STATUS
    // =================================

    updateDeliveryStatus();

}


// =================================
// PRINT / SAVE PDF
// =================================

async function printInvoice(download = false) {

    calc();


    // Validate exchange rate

    if (
        $('pricingMethod').value !== 'flat' &&
        (
            !$('fx').checkValidity() ||
            num($('fx')) <= 0
        )
    ) {

        alert('Enter a valid positive exchange rate.');

        return;

    }


    const invalidManualPrice = firstInvalidManualUnitPrice();
    if (invalidManualPrice) {
        alert('Enter a valid non-negative whole BDT unit price, or click Auto to restore MARS pricing.');
        invalidManualPrice.focus();
        return;
    }

    // Validate flat price

    if (
        $('pricingMethod').value === 'flat' &&
        Array.from($('items').rows).some(tr => {

            const field =
                tr.querySelector('.flat-price');

            return field.value.trim() === '' ||
                !field.checkValidity();

        })
    ) {

        alert('Enter a valid BDT unit price for every product.');

        return;

    }


    if (!$('outstandingAmount').checkValidity()) {
        alert('Enter a valid outstanding balance in whole BDT.');
        $('outstandingAmount').focus();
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


    // Validate discount and advance

    if (
        !$('discount').checkValidity() ||
        (
            ['advance', 'paid'].includes($('paymentType').value) &&
            !validateTransactionAmounts()
        )
    ) {

        alert('Enter a valid non-negative whole BDT discount or transaction amount.');

        return;

    }


    // Save customer details to database

    if (await saveCustomerBeforePrint()) {
        if (typeof saveInvoiceRecord === "function" && !(await saveInvoiceRecord("final"))) {
            if (!confirm("Invoice history was not saved. Continue printing without history?")) return;
        }

        if (download) {

            await downloadInvoicePDF();

            return;

        }

        const previousTitle =
            document.title;

        const invoiceNumber =
            $('inv').value.trim();

        if (invoiceNumber) {

            document.title =
                invoiceNumber;

        }

        try {

            window.print();

        } finally {

            document.title =
                previousTitle;

        }

    }

}


// =================================
// AUTOMATIC CALCULATION EVENTS
// =================================

document.addEventListener(
    'input',
    calc
);

document.addEventListener(
    'change',
    calc
);

window.addEventListener(
    'beforeprint',
    calc
);


// =================================
// AUTOMATIC DATE & INVOICE NUMBER
// =================================

let d = new Date();

$('date').value = [

    d.getFullYear(),

    String(d.getMonth() + 1)
        .padStart(2, '0'),

    String(d.getDate())
        .padStart(2, '0')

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

    const notes =
        $('notes').value.trim();

    $('notesPrint').textContent =
        notes;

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

window.addEventListener(
    'beforeprint',
    () => {

        $('addressPrint').textContent =
            $('customerAddress').value;

    }
);


// =================================
// DIRECT PDF DOWNLOAD
// =================================

// All measurements use the exact desktop-sized document that html2canvas renders.
// The editor's mobile viewport and Android's text autosizing must not affect the PDF.
const PDF_VIEWPORT_WIDTH = 794;
const PDF_VIEWPORT_HEIGHT = 1123;
const PDF_CONTENT_WIDTH = 718;
const PDF_RENDER_SCALE = 1.8;

function measureInvoicePDFLayout(page) {
    const bounds = page.getBoundingClientRect();
    const visibleRect = element => {
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 ? rect : null;
    };

    const candidates = Array.from(page.querySelectorAll(
        'header, h2, tr, #advanceDetails, .advance-transaction, #compactPaidPaymentDetails, ' +
        '#codHighlight, #outstandingRow, .line, #pendingWeightNote, ' +
        '#notesSection, .terms, .terms > ol > li, .terms .agreement, footer'
    )).map(visibleRect).filter(Boolean);

    // Do not leave a section heading alone at the bottom of a page.
    // Keep it with its first visible content, not with an entire long table/list.
    const headingRanges = [];
    for (const heading of page.querySelectorAll('h2')) {
        const headingRect = visibleRect(heading);
        if (!headingRect) continue;
        let next = heading.nextElementSibling;
        while (next && !visibleRect(next)) next = next.nextElementSibling;
        if (!next) continue;

        let firstContent = visibleRect(next);
        if (next.matches('.scroll')) {
            const rows = Array.from(next.querySelectorAll('tbody tr')).map(visibleRect).filter(Boolean);
            firstContent = rows[0] || visibleRect(next.querySelector('thead') || next);
        } else if (next.matches('ol, ul')) {
            firstContent = Array.from(next.children).map(visibleRect).find(Boolean) || firstContent;
        } else if (next.id === 'advanceDetails') {
            // The first four cells form one transaction row.
            const cells = Array.from(next.children).slice(0, 4).map(visibleRect).filter(Boolean);
            if (cells.length) firstContent = {bottom: Math.max(...cells.map(rect => rect.bottom))};
        }
        if (firstContent) headingRanges.push({
            top: headingRect.top,
            bottom: firstContent.bottom
        });
    }

    const breaks = candidates
        .map(rect => rect.top)
        .filter(top => !headingRanges.some(range => top > range.top + 0.5 && top < range.bottom - 0.5))
        .map(top => top - bounds.top)
        .filter(top => top >= 0 && top < bounds.height)
        .sort((a, b) => a - b);

    return {width: Math.ceil(bounds.width), height: Math.ceil(bounds.height), breaks};
}

function chooseInvoicePDFPageEnd(start, canvasHeight, maxSlice, breaks) {
    const limit = Math.min(start + maxSlice, canvasHeight);
    if (limit === canvasHeight) return limit;

    // An earlier clean break is preferable to slicing through a heading or a row.
    // For an oversized single block, fall back to the available page height.
    const safe = breaks.filter(point => point > start + 8 && point <= limit).pop();
    return safe === undefined ? limit : safe;
}

async function prepareInvoicePDFClone(clonedDocument, clonedPage) {
    const clonedHost = clonedPage.closest('.pdf-export');
    if (!clonedHost) throw new Error('PDF export container was not found.');

    // Keep only the export snapshot; remove the responsive editor and duplicate IDs
    // from the rendering document (the actual invoice editor remains unchanged).
    clonedDocument.body.replaceChildren(clonedHost);
    const viewport = clonedDocument.querySelector('meta[name="viewport"]');
    if (viewport) viewport.content = 'width=794, initial-scale=1';

    const style = clonedDocument.createElement('style');
    style.textContent = `
        html, body {
            width: ${PDF_VIEWPORT_WIDTH}px !important;
            min-width: ${PDF_VIEWPORT_WIDTH}px !important;
            max-width: ${PDF_VIEWPORT_WIDTH}px !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
            -webkit-text-size-adjust: none !important;
            text-size-adjust: none !important;
        }
        .pdf-export, .pdf-export * {
            -webkit-text-size-adjust: none !important;
            text-size-adjust: none !important;
        }
        .pdf-export {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: ${PDF_CONTENT_WIDTH}px !important;
            margin: 0 !important;
            padding: 0 !important;
        }
        main.pdf-export-page {
            width: ${PDF_CONTENT_WIDTH}px !important;
            min-width: ${PDF_CONTENT_WIDTH}px !important;
            max-width: ${PDF_CONTENT_WIDTH}px !important;
            margin: 0 !important;
            padding: 0 !important;
            box-sizing: border-box !important;
        }
    `;
    clonedDocument.head.appendChild(style);

    if (clonedDocument.fonts) await clonedDocument.fonts.ready;
    await Promise.all(Array.from(clonedPage.querySelectorAll('img'), img =>
        img.decode ? img.decode().catch(() => {}) : Promise.resolve()
    ));

    // Reading geometry here forces layout AFTER the fixed viewport/fonts are applied.
    return measureInvoicePDFLayout(clonedPage);
}

async function downloadInvoicePDF() {

    const button = $('downloadPDF');

    if (button.disabled) return;

    button.disabled = true;

    button.textContent = 'Preparing PDF...';

    let host;

    try {

        if (
            typeof window.html2canvas !== 'function' ||
            !window.jspdf?.jsPDF
        ) {

            throw new Error(
                'PDF library unavailable. Check your internet connection and retry.'
            );

        }

        calc();

        updateNotes();

        updateDeliveryStatus();

        $('addressPrint').textContent =
            $('customerAddress').value;

        const source =
            document.querySelector('main');

        const copy =
            source.cloneNode(true);

        const originals =
            source.querySelectorAll(
                'input:not([type="hidden"]), textarea, select'
            );

        copy.querySelectorAll(
            'input:not([type="hidden"]), textarea, select'
        ).forEach((field, i) => {

            const original = originals[i];

            if (
                field.closest('.internal, .noprint, [hidden]') ||
                field.id === 'customerAddress' ||
                field.id === 'notes'
            ) return;

            const text =
                document.createElement('span');

            text.className =
                'pdf-field';

            if (field.id) {

                text.id = field.id;

            }

            text.style.cssText =
                field.style.cssText;

            text.textContent =
                original.value;

            field.replaceWith(text);

        });


        // Create PDF export container

        host = document.createElement('div');

        host.className =
            'pdf-export' +
            (
                document.body.classList.contains(
                    'manual-weight-mode'
                )
                    ? ' manual-weight-mode'
                    : ''
            );

        copy.classList.add(
            'pdf-export-page'
        );

        if (
            document.body.classList.contains(
                'manual-weight-mode'
            )
        ) {

            copy.classList.add(
                'manual-weight-mode'
            );

        }

        copy.classList.toggle('wholesale-pdf-mode', document.body.classList.contains('wholesale-pdf-mode'));
        copy.classList.toggle('paid-method-only-pdf', document.body.classList.contains('paid-method-only-pdf'));

        host.appendChild(copy);
        // Do not stretch the phone's visible page or change its scroll position.
        // The real export position is set inside html2canvas's cloned document.
        host.style.position = 'fixed';
        host.style.left = '-10000px';
        host.style.top = '0';
        host.setAttribute('aria-hidden', 'true');

        document.body.appendChild(host);


        // Wait for images

        await Promise.all(

            Array.from(
                copy.querySelectorAll('img'),
                img => img.decode
                    ? img.decode().catch(() => {})
                    : Promise.resolve()
            )

        );


        // Wait for fonts

        if (document.fonts) {

            await document.fonts.ready;

        }


        // Invoice number as filename

        const filename = (
            $('inv').value.trim() ||
            'MARS-Invoice'
        ).replace(
            /[\\/:*?"<>|]/g,
            '-'
        ) + '.pdf';


        // Wait for rendering

        await new Promise(resolve =>
            requestAnimationFrame(() =>
                requestAnimationFrame(resolve)
            )
        );


        // Render at one fixed desktop viewport on both mobile and desktop.
        // Do not pass live-page width/height: html2canvas must measure the
        // final cloned layout, otherwise text scaling can crop the last page.
        let renderLayout;
        const canvas = await window.html2canvas(copy, {
            scale: PDF_RENDER_SCALE,
            backgroundColor: '#ffffff',
            useCORS: true,
            scrollX: 0,
            scrollY: 0,
            windowWidth: PDF_VIEWPORT_WIDTH,
            windowHeight: PDF_VIEWPORT_HEIGHT,
            onclone: async (clonedDocument, clonedPage) => {
                renderLayout = await prepareInvoicePDFClone(clonedDocument, clonedPage);
            }
        });

        // Check canvas

        if (
            !canvas ||
            !canvas.width ||
            !canvas.height
        ) {

            throw new Error(
                'Invoice rendering returned an empty canvas.'
            );

        }


        // Detect blank PDF

        const sample =
            document.createElement('canvas');

        sample.width = 100;

        sample.height = 150;

        const sc =
            sample.getContext('2d');

        sc.drawImage(
            canvas,
            0,
            0,
            100,
            150
        );

        const pixels =
            sc.getImageData(
                0,
                0,
                100,
                150
            ).data;

        let ink = 0;

        for (
            let i = 0;
            i < pixels.length;
            i += 4
        ) {

            if (
                pixels[i + 3] > 0 &&
                Math.min(
                    pixels[i],
                    pixels[i + 1],
                    pixels[i + 2]
                ) < 225
            ) {

                ink++;

            }

        }

        if (ink < 10) {

            throw new Error(
                'Invoice rendered blank. Please use Print / Save as PDF.'
            );

        }


        // =================================
        // CREATE A4 PDF
        // =================================

        const pdf =
            new window.jspdf.jsPDF({

                unit: 'mm',

                format: 'a4',

                orientation: 'portrait'

            });

        const pageWidth = 190;

        const pageHeight = 277;

        const maxSlice = Math.floor(
            canvas.width *
            pageHeight /
            pageWidth
        );

        if (!renderLayout || renderLayout.width <= 0 || renderLayout.height <= 0) {
            throw new Error('Could not measure the PDF export layout.');
        }

        // Convert CSS-pixel break positions from the exact rendered clone
        // to image pixels, using its actual canvas height.
        const ratio = canvas.height / renderLayout.height;
        const breaks = [...new Set(renderLayout.breaks.map(top => Math.floor(top * ratio)))]
            .filter(point => point > 0 && point < canvas.height)
            .sort((a, b) => a - b);


        // Generate PDF pages

        let y = 0;

        while (y < canvas.height) {

            const end = chooseInvoicePDFPageEnd(y, canvas.height, maxSlice, breaks);

            const slice =
                document.createElement('canvas');

            slice.width =
                canvas.width;

            slice.height =
                end - y;

            slice.getContext('2d').drawImage(

                canvas,

                0,

                y,

                canvas.width,

                slice.height,

                0,

                0,

                canvas.width,

                slice.height

            );

            if (y) {

                pdf.addPage();

            }

            pdf.addImage(

                slice.toDataURL('image/png'),

                'PNG',

                10,

                10,

                pageWidth,

                slice.height *
                pageWidth /
                canvas.width

            );

            y = end;

            slice.width = 1;

            slice.height = 1;

        }


        // Download PDF

        pdf.save(filename);


    } catch (error) {

        alert(
            'PDF download failed: ' +
            error.message +
            ' You can still use Print / Save as PDF.'
        );

    } finally {

        if (host) {

            host.remove();

        }

        button.disabled = false;

        button.textContent =
            'Download PDF';

    }

}


// =================================
// PAYMENT METHOD SELECTION
// =================================

function togglePaymentMenu() {

    const menu =
        $('paymentOptions');

    menu.hidden =
        !menu.hidden;

    $('paymentSelected').setAttribute(

        'aria-expanded',

        String(!menu.hidden)

    );

}


function selectPayment(method, image) {

    const imagePath =
        'assets/' + image;


    // Save selected payment method

    $('paymentMethod').value =
        method;


    // Update website dropdown

    $('selectedPaymentText').textContent =
        method;

    $('selectedPaymentIcon').src =
        imagePath;

    $('selectedPaymentIcon').hidden =
        false;


    // Update PDF payment method

    $('printPaymentText').textContent =
        method;

    $('printPaymentIcon').src =
        imagePath;

    $('printPaymentIcon').hidden =
        false;


    // Close dropdown

    $('paymentOptions').hidden =
        true;

    $('paymentSelected').setAttribute(
        'aria-expanded',
        'false'
    );

    calc();

}


// Close dropdown when clicking outside

document.addEventListener(
    'click',
    function(e) {

        if (
            !$('paymentDropdown').contains(e.target)
        ) {

            $('paymentOptions').hidden =
                true;

            $('paymentSelected').setAttribute(
                'aria-expanded',
                'false'
            );

        }

    }
);


// Close dropdown using Escape key

document.addEventListener(
    'keydown',
    function(e) {

        if (e.key === 'Escape') {

            $('paymentOptions').hidden =
                true;

            $('paymentSelected').setAttribute(
                'aria-expanded',
                'false'
            );

        }

    }
);


// =================================
// DELIVERY STATUS FUNCTION
// =================================

function updateDeliveryStatus() {

    const statusField =
        $('deliveryStatus');

    const statusElement =
        $('deliveryStatusPrint');

    const highlight =
        $('codHighlight');

    const heading =
        $('paymentHeading');

    const description =
        $('paymentDescription');


    // Prevent missing HTML element errors

    if (
        !statusField ||
        !statusElement ||
        !highlight ||
        !heading ||
        !description
    ) return;


    const status =
        statusField.value;

    const paymentType =
        $('paymentType').value;


    // Delivery status labels

    const statusLabels = {

        pending: 'DELIVERY PENDING',

        partial: 'PARTIAL DELIVERY',

        completed: 'DELIVERY COMPLETED'

    };


    // Update delivery status text

    statusElement.textContent =
        statusLabels[status] ||
        statusLabels.pending;


    // Remove previous status classes

    statusElement.classList.remove(

        'pending',

        'partial',

        'completed'

    );


    // Apply selected status class

    statusElement.classList.add(

        statusLabels[status]
            ? status
            : 'pending'

    );


    // Always display highlight box

    highlight.hidden = false;

    highlight.style.display = 'block';


    // Payment type conditions

    const isAdvance =
        paymentType === 'advance' || paymentType === 'none' || !paymentType;

    const isFullyPaid = paymentType === 'paid';
    highlight.classList.toggle('fully-paid-highlight', isFullyPaid);

    const isCOD =
        paymentType === 'cod';

    const isBank =
        paymentType === 'bank';


    // Cash on Delivery

    if (isCOD) {

        heading.textContent =
            'CASH ON DELIVERY (COD)';

        description.textContent =
            'Full payment upon delivery';

    }


    // Bank Transfer

    else if (isBank) {

        heading.textContent =
            'BANK TRANSFER/DEPOSIT';

        description.textContent =
            'Payment via bank transfer/deposit';

    }


    // Explicit Unpaid: unlike None, display the payment status in the PDF.
    else if (paymentType === 'unpaid') {
        heading.textContent = 'UNPAID';
        description.textContent = 'Payment not yet received';
    }

    // Fully Paid: use the existing payment highlight in screen and PDF.
    else if (isFullyPaid) {
        heading.textContent = 'FULL PAYMENT RECEIVED';
        description.textContent = 'Full payment received';
    }

    // Advance payment:
    // Only show delivery status

    heading.style.display =
        isAdvance ? 'none' : '';

    description.style.display =
        isAdvance ? 'none' : '';


    // Remove divider for advance payment

    statusElement.classList.toggle(

        'status-only',

        isAdvance

    );

}


// =================================
// DELIVERY STATUS EVENTS
// =================================

$('deliveryStatus')?.addEventListener(

    'change',

    updateDeliveryStatus

);

$('paymentType').addEventListener(

    'change',

    updateDeliveryStatus

);

window.addEventListener(

    'beforeprint',

    updateDeliveryStatus

);


// Explicit selection records the current full payment once.
$('paymentType').addEventListener('change', () => {
    if ($('paymentType').value === 'paid') calc(true);
});

// Initialize delivery status

updateDeliveryStatus();


// =================================
// ADDITIONAL ADVANCE TRANSACTION DETAILS
// Each transaction has its own gross amount and payment method.
// =================================

function advanceTransactionRows() {
    return Array.from($('extraAdvanceTransactions').children);
}

function readAdvanceTransactions() {
    return advanceTransactionRows().map(row => ({
        date: row.querySelector('.transaction-date').value,
        method: row.querySelector('.transaction-method').value,
        reference: row.querySelector('.transaction-reference').value,
        amount: row.querySelector('.transaction-amount').value
    }));
}

// Whole BDT, matching the existing invoice currency precision.
function transactionTotals(payments) {
    let gross = 0, fee = 0, hasBkash = false;
    for (const payment of payments) {
        const amount = Number(payment.amount);
        const received = Number.isFinite(amount) && amount > 0 ? Math.round(amount) : 0;
        gross += received;
        if (received > 0 && payment.method === 'bKash') {
            hasBkash = true;
            fee += Math.round(received * 0.015);
        }
    }
    return { gross, fee, net: gross - fee, hasBkash };
}

function grossPaymentForNet(net, method) {
    const target = Math.max(0, Math.round(net));
    if (method !== 'bKash') return target;
    let gross = Math.round(target / 0.985);
    while (gross - Math.round(gross * 0.015) < target) gross++;
    while (gross > 0 && gross - 1 - Math.round((gross - 1) * 0.015) >= target) gross--;
    return gross;
}

function validateTransactionAmounts() {
    const inputs = [$('primaryAdvanceAmount'), ...advanceTransactionRows().map(row => row.querySelector('.transaction-amount'))];
    return inputs.every(input => input.checkValidity() && Number.isSafeInteger(Number(input.value)));
}

// PDF preference is separate from transaction amounts and saved records.
function syncPaidPaymentPDF() {
    const isPaid = $('paymentType').value === 'paid';
    const compact = isPaid && !$('showFullPaidDetails').checked;
    $('fullyPaidPdfSettings').hidden = !isPaid;
    $('compactPaidPaymentDetails').hidden = !compact;
    document.body.classList.toggle('paid-method-only-pdf', compact);

    const methods = [
        $('paymentMethod').value,
        ...readAdvanceTransactions().map(transaction => transaction.method)
    ];
    const distinct = [...new Set(methods.filter(Boolean))];
    $('compactPaidPaymentMethods').textContent = compact
        ? distinct.join(', ') || 'Not specified'
        : '';
}

function syncAdvanceTransactionControls() {
    const primaryDate = $('advanceDetails').querySelector('input[type="date"]');
    const primaryReference = $('advanceDetails').querySelector('input[placeholder="Transaction ID"]');
    $('primaryDatePrint').textContent = primaryDate.value;
    $('primaryReferencePrint').textContent = primaryReference.value;
    const primaryAmount = $('primaryAdvanceAmount').value;
    $('primaryAmountPrint').textContent = primaryAmount === '' ? '' : fmt(num($('primaryAdvanceAmount')));

    $('advanceTransactionTools').hidden = $('paymentType').value !== 'advance';
    const rows = advanceTransactionRows();
    let filled = false;
    for (const row of rows) {
        const date = row.querySelector('.transaction-date').value;
        const method = row.querySelector('.transaction-method').value;
        const reference = row.querySelector('.transaction-reference').value;
        row.querySelector('.transaction-date-print').textContent = date;
        row.querySelector('.transaction-reference-print').textContent = reference;
        const amountField = row.querySelector('.transaction-amount');
        row.querySelector('.transaction-amount-print').textContent = amountField.value === '' ? '' : fmt(num(amountField));
        const empty = !date && !method && !reference.trim() && amountField.value === '';
        row.classList.toggle('is-empty-transaction', empty);
        filled = filled || !empty;
    }
    $('extraAdvanceTransactions').classList.toggle('no-filled-transactions', !filled);
    syncPaidPaymentPDF();
}

function addAdvanceTransactionRow(saved = null, markDirty = true) {
    const row = document.createElement('div');
    row.className = 'grid advance-transaction';
    row.innerHTML = `
        <div>
            <label>Advance payment date</label>
            <input class="transaction-date noprint" type="date" aria-label="Additional advance payment date">
            <div class="transaction-date-print transaction-print-value printonly"></div>
        </div>
        <div>
            <label>Payment method</label>
            <div class="payment-dropdown noprint">
                <button type="button" class="payment-selected" aria-label="Select additional payment method" aria-expanded="false">
                    <img class="transaction-selected-icon" alt="" hidden>
                    <span class="transaction-selected-text">Select payment method</span>
                    <span class="payment-arrow">▾</span>
                </button>
                <div class="payment-options" hidden>
                    <button type="button" data-method="bKash"><img src="assets/bkash.webp" alt=""><span>bKash</span></button>
                    <button type="button" data-method="Bank Transfer"><img src="assets/bank.webp" alt=""><span>Bank Transfer</span></button>
                    <button type="button" data-method="Cash"><img src="assets/cash.webp" alt=""><span>Cash</span></button>
                </div>
            </div>
            <input class="transaction-method noprint" type="hidden">
            <div class="payment-method-print printonly">
                <img class="transaction-print-icon" alt="" hidden>
                <span class="transaction-method-print"></span>
            </div>
        </div>
        <div>
            <label>Transaction reference</label>
            <input class="transaction-reference noprint" placeholder="Transaction ID" aria-label="Additional transaction reference">
            <div class="transaction-reference-print transaction-print-value printonly"></div>
        </div>
        <div>
            <label>Amount (BDT)</label>
            <input class="transaction-amount noprint" type="number" min="0" step="1" placeholder="0" aria-label="Additional transaction amount in BDT">
            <div class="transaction-amount-print transaction-print-value printonly"></div>
        </div>
        <button type="button" class="secondary transaction-remove noprint">× Remove transaction</button>
    `;
    const icons = {'bKash':'bkash.webp', 'Bank Transfer':'bank.webp', 'Cash':'cash.webp'};
    const dropdown = row.querySelector('.payment-dropdown');
    const selected = row.querySelector('.payment-selected');
    const options = row.querySelector('.payment-options');
    const methodInput = row.querySelector('.transaction-method');
    function close() {
        options.hidden = true;
        selected.setAttribute('aria-expanded','false');
    }
    function choose(method, notify = false) {
        method = Object.hasOwn(icons, method) ? method : '';
        methodInput.value = method;
        row.querySelector('.transaction-selected-text').textContent = method || 'Select payment method';
        row.querySelector('.transaction-method-print').textContent = method;
        for (const img of row.querySelectorAll('.transaction-selected-icon, .transaction-print-icon')) {
            img.hidden = !method;
            if (method) img.src = 'assets/' + icons[method];
        }
        close();
        if (notify) methodInput.dispatchEvent(new Event('input', {bubbles:true}));
    }
    selected.onclick = () => {
        options.hidden = !options.hidden;
        selected.setAttribute('aria-expanded', String(!options.hidden));
    };
    options.onclick = event => {
        const button = event.target.closest('[data-method]');
        if (button) choose(button.dataset.method, true);
    };
    row.querySelector('.transaction-remove').onclick = () => {
        row.remove();
        calc();
        if (typeof changed === 'function') changed();
    };
    if (saved && typeof saved === 'object') {
        row.querySelector('.transaction-date').value = typeof saved.date === 'string' ? saved.date : '';
        row.querySelector('.transaction-reference').value = typeof saved.reference === 'string' ? saved.reference : '';
        row.querySelector('.transaction-amount').value = typeof saved.amount === 'string' ? saved.amount : '';
        choose(saved.method);
    }
    $('extraAdvanceTransactions').append(row);
    syncAdvanceTransactionControls();
    if (markDirty && typeof changed === 'function') changed();
    return row;
}

function restoreAdvanceTransactions(serialized) {
    $('extraAdvanceTransactions').replaceChildren();
    let rows = [];
    try {
        const parsed = JSON.parse(serialized || '[]');
        if (Array.isArray(parsed)) rows = parsed;
    } catch {}
    for (const row of rows) {
        if (row && typeof row === 'object') addAdvanceTransactionRow(row, false);
    }
    syncAdvanceTransactionControls();
}

function closeExtraPaymentMenus(event) {
    for (const row of advanceTransactionRows()) {
        const dropdown = row.querySelector('.payment-dropdown');
        if (event.type === 'click' && dropdown.contains(event.target)) continue;
        if (event.type === 'keydown' && event.key !== 'Escape') continue;
        dropdown.querySelector('.payment-options').hidden = true;
        dropdown.querySelector('.payment-selected').setAttribute('aria-expanded', 'false');
    }
}
document.addEventListener('click', closeExtraPaymentMenus);
document.addEventListener('keydown', closeExtraPaymentMenus);
