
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

    // Payment Type Selection

    const paymentType = $('paymentType').value;

    const isCOD = paymentType === 'cod';

    const isBank = paymentType === 'bank';

    const isDirectPayment = isCOD || isBank;


    // Wholesale Settings

    $('wholesaleSettings').hidden =
        $('pricingMode').value !== 'wholesale';


    // Hide Advance Payment Details
    // for COD and Bank Transfer

    for (const id of [
        'advanceDetails',
        'advanceRow',
        'paymentStatusRow'
    ]) {

        $(id).hidden = isDirectPayment;

    }


    // =================================
    // PAYMENT TYPE HIGHLIGHT
    // =================================

    $('codHighlight').hidden = !isDirectPayment;

    $('paymentHeading').textContent = isBank
        ? 'BANK TRANSFER'
        : 'CASH ON DELIVERY (COD)';

    $('paymentDescription').textContent = isBank
        ? 'Payment via bank transfer'
        : 'Full payment upon delivery';


    // =================================
    // PRODUCT SUBTOTAL & WEIGHT
    // =================================

    let subtotal = 0;

    let shipping = 0;

    const manualWeightInput = $('manualWeightCharge');

    const useManualWeight =
        manualWeightInput.value.trim() !== '';


    // Hide Weight/Unit Column in PDF
    // when Manual Weight Charge is active

    document.body.classList.toggle(
        'manual-weight-mode',
        useManualWeight
    );


    // =================================
    // CALCULATE EACH PRODUCT
    // =================================

    for (let tr of $('items').rows) {

        let rm = num(tr.querySelector('.rm'));

        let q = Math.floor(
            num(tr.querySelector('.qty'))
        );

        let v = price(rm);

        const gramsInput = tr.querySelector('.grams');

        tr.querySelector('.unit').textContent = fmt(v);

        tr.querySelector('.amount').textContent = fmt(v * q);

        subtotal += v * q;


        // Automatic Weight Calculation

        if (!useManualWeight) {

            shipping +=
                num(gramsInput) *
                q *
                num($('weightRate')) / 1000;

        }


        // Disable individual weight inputs
        // when Manual Weight Charge is active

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


    // Update Automatic Weight Charge

    $('shipping').textContent =
        fmt(useManualWeight ? 0 : shipping);


    // Update Manual Weight Charge

    $('manualWeightPrint').textContent =
        fmt(useManualWeight ? shipping : 0);


    // Hide Automatic Weight Charge in PDF

    $('weightChargeRow').classList.toggle(
        'hide-weight',
        useManualWeight || shipping <= 0
    );


    // Hide Manual Weight Charge in PDF
    // when unused or zero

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


    // Hide Discount when Zero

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

    // COD and Bank Transfer have no advance deduction

    let a = isDirectPayment
        ? 0
        : num($('advance'));


    // Product Subtotal

    $('subtotal').textContent = fmt(subtotal);


    // Final Total Amount

    $('total').textContent = fmt(total);


    // Final Due Amount

    $('due').textContent =
        fmt(Math.max(0, total - a));


    // =================================
    // CREDIT AMOUNT
    // =================================

    $('creditrow').hidden = !(a > total);

    $('creditrow').style.display =
        a > total ? 'flex' : 'none';

    $('credit').textContent =
        fmt(Math.max(0, a - total));


    // =================================
    // PAYMENT STATUS
    // =================================

    $('status').textContent =
        gross === 0 ? 'NO ORDER' :
        a >= total ? 'PAID' :
        a > 0 ? 'PARTIALLY PAID' :
        'UNPAID';

}


// =================================
// PRINT / SAVE PDF
// =================================

async function printInvoice() {

    calc();


    // Validate Exchange Rate

    if (
        !$('fx').checkValidity() ||
        num($('fx')) <= 0
    ) {

        alert('Enter a valid positive exchange rate.');

        return;

    }


    // Validate Manual Weight Charge

    if (!$('manualWeightCharge').checkValidity()) {

        alert(
            'Enter a valid total weight charge in whole BDT.'
        );

        return;

    }


    // Validate Automatic Weight Rate
    // only when Manual Weight is not active

    if (
        $('manualWeightCharge').value.trim() === '' &&
        !$('weightRate').checkValidity()
    ) {

        alert(
            'Enter a valid non-negative weight charge per KG.'
        );

        return;

    }


    // Validate Delivery Charge

    if (!$('delivery').checkValidity()) {

        alert(
            'Enter a valid delivery charge in whole BDT.'
        );

        return;

    }


    // Validate Wholesale Percentage

    if (
        $('pricingMode').value === 'wholesale' &&
        (
            !$('wholesalePercent').checkValidity() ||
            $('wholesalePercent').value === ''
        )
    ) {

        alert('Enter a valid wholesale percentage.');

        return;

    }


    // Validate Discount & Advance Payment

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


    // =================================
    // SAVE CUSTOMER TO DATABASE
    // =================================

    if (await saveCustomerBeforePrint()) {

        const previousTitle = document.title;

        const invoiceNumber = $('inv').value.trim();


        // Set PDF Filename as Invoice Number

        if (invoiceNumber) {

            document.title = invoiceNumber;

        }


        // Print Invoice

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


// Generate Invoice Number

$('inv').value =
    'MARS-' +
    $('date').value.replaceAll('-', '') +
    '-' +
    String(Date.now()).slice(-5);


// Add Initial Product Row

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


// Update Notes on Input

$('notes').addEventListener(
    'input',
    updateNotes
);


// Update Notes Before Printing

window.addEventListener(
    'beforeprint',
    updateNotes
);


// Initialize Notes

updateNotes();


// =================================
// SHOW FULL CUSTOMER ADDRESS IN PDF
// =================================

window.addEventListener('beforeprint', () => {

    $('addressPrint').textContent =
        $('customerAddress').value;

});
