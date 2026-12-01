const $=id=>document.getElementById(id);const fmt=n=>n.toLocaleString('en-BD',{maximumFractionDigits:0})+' Tk';const num=e=>(Number.isFinite(Number(e.value))?Math.max(0,Number(e.value)):0);function price(rm){let rate=$('pricingMode').value==='wholesale'?1+num($('wholesalePercent'))/100:rm<=50?1.3:rm<=100?1.2:rm<=300?1.15:rm<=600?1.12:rm<=13000?1.1:1.08;return rm*num($('fx'))*rate}function add(){let tr=document.createElement('tr');tr.innerHTML='<td><input aria-label="Product name" placeholder="Product / reference"></td><td><input aria-label="Quantity" class="qty" type="number" min="1" step="1" value="1" style="width:65px"></td><td class="internal"><input aria-label="RM price" class="rm" type="number" min="0" step="0.01" placeholder="0.00"></td><td><input aria-label="Weight per unit in grams" class="grams" type="number" min="0" step="1" placeholder="0"></td><td class="money unit"></td><td class="money amount"></td><td class="noprint"><button class="secondary" aria-label="Remove product" onclick="this.closest(\'tr\').remove();calc()">×</button></td>';$('items').append(tr);calc()}function calc(){const isCOD=$('paymentType').value==='cod';$('wholesaleSettings').hidden=$('pricingMode').value!=='wholesale';for(const id of ['advanceDetails','advanceRow','paymentStatusRow'])$(id).hidden=isCOD;$('codHighlight').hidden=!isCOD;let subtotal=0,shipping=0;for(let tr of $('items').rows){let rm=num(tr.querySelector('.rm')),q=Math.floor(num(tr.querySelector('.qty'))),v=price(rm);tr.querySelector('.unit').textContent=fmt(v);tr.querySelector('.amount').textContent=fmt(v*q);subtotal+=v*q;shipping+=num(tr.querySelector('.grams'))*q*num($('weightRate'))/1000}
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         
// Automatic & Manual Weight Charge System

shipping = Math.round(shipping);

const manualWeightInput = $('manualWeightCharge');

const useManualWeight =
    manualWeightInput.value.trim() !== '';

// Disable automatic weight inputs in manual mode
document.querySelectorAll('.grams').forEach(input => {
    input.disabled = useManualWeight;
});

$('weightRate').disabled = useManualWeight;

// Override automatic weight charge
if (useManualWeight) {
    shipping = Math.round(num(manualWeightInput));
}

// Show manual weight charge in PDF
$('manualWeightPrint').textContent = fmt(shipping);

// Hide automatic weight charge when manual mode is active
$('weightChargeRow').classList.toggle(
    'hide-weight',
    useManualWeight || shipping <= 0
);

// Hide manual weight charge in PDF when unused
$('manualWeightRow').classList.toggle(
    'hide-weight',
    !useManualWeight || shipping <= 0
);

                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     let delivery=num($('delivery'));$('deliveryPrint').textContent=fmt(delivery);let gross=Math.round(subtotal+shipping+delivery),discount=Math.min(gross,Math.round(num($('discount'))));$('discountRow').classList.toggle('hide-discount-print',discount<=0);$('discountPrint').textContent=discount>0?'- '+fmt(discount):'';
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     

// Automatic rounding to nearest 10 BDT

let rawTotal = gross - discount;

let total = Math.round(rawTotal / 10) * 10;

let rounding = total - rawTotal;

$('roundingPrint').textContent =
    (rounding > 0 ? '+ ' : rounding < 0 ? '- ' : '') +
    fmt(Math.abs(rounding));

let a = isCOD ? 0 : num($('advance'));

                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     $('subtotal').textContent=fmt(subtotal);$('shipping').textContent = fmt(shipping);  $('weightChargeRow').classList.toggle(     'hide-weight',     shipping <= 0 );$('total').textContent=fmt(total);$('due').textContent=fmt(Math.max(0,total-a));$('creditrow').hidden=!(a>total);$('creditrow').style.display=a>total?'flex':'none';$('credit').textContent=fmt(Math.max(0,a-total));$('status').textContent=gross===0?'NO ORDER':a>=total?'PAID':a>0?'PARTIALLY PAID':'UNPAID'}async function printInvoice(){calc();if(!$('fx').checkValidity()||num($('fx'))<=0){alert('Enter a valid positive exchange rate.');return;}if(!$('weightRate').checkValidity()){alert('Enter a valid non-negative weight charge per KG.');return;}if(!$('delivery').checkValidity()){alert('Enter a valid delivery charge in whole BDT.');return;}if($('pricingMode').value==='wholesale'&&(!$('wholesalePercent').checkValidity()||$('wholesalePercent').value==='')){alert('Enter a valid wholesale percentage.');return;}if(!$('discount').checkValidity()||($('paymentType').value==='advance'&&!$('advance').checkValidity())){alert('Enter a valid discount or advance amount.');return;}if(await saveCustomerBeforePrint())window.print()}document.addEventListener('input',calc);document.addEventListener('change',calc);window.addEventListener('beforeprint',calc);let d=new Date();$('date').value=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');$('inv').value='MARS-'+$('date').value.replaceAll('-','')+'-'+String(Date.now()).slice(-5);add();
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

// Update when notes are entered

$('notes').addEventListener('input', updateNotes);

// Update before printing PDF

window.addEventListener('beforeprint', updateNotes);

// Initialize notes

updateNotes();

// Show full customer address in PDF

window.addEventListener('beforeprint', () => {
    document.getElementById('addressPrint').textContent =
        document.getElementById('customerAddress').value;
});


// Automatic PDF filename using Invoice Number

let originalPageTitle = document.title;

window.addEventListener('beforeprint', () => {
    const invoiceNumber =
        document.getElementById('inv').value.trim();

    originalPageTitle = document.title;

    if (invoiceNumber) {
        document.title = invoiceNumber;
    }
});

window.addEventListener('afterprint', () => {
    document.title = originalPageTitle;
});

$('weightChargeRow').classList.toggle(
    'hide-weight',
    weightCharge <= 0
);
