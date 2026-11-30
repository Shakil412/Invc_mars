const $=id=>document.getElementById(id);const fmt=n=>n.toLocaleString('en-BD',{maximumFractionDigits:0})+' Tk';const num=e=>Math.max(0,Number(e.value)||0);function price(rm){let rate=rm<=50?1.3:rm<=100?1.2:rm<=300?1.15:rm<=600?1.12:rm<=13000?1.1:1.08;return rm*num($('fx'))*rate}function add(){let tr=document.createElement('tr');tr.innerHTML='<td><input aria-label="Product name" placeholder="Product / reference"></td><td><input aria-label="Quantity" class="qty" type="number" min="1" step="1" value="1" style="width:65px"></td><td class="internal"><input aria-label="RM price" class="rm" type="number" min="0" step="0.01" placeholder="0.00"></td><td><input aria-label="Weight per unit in grams" class="grams" type="number" min="0" step="1" placeholder="0"></td><td class="money unit"></td><td class="money amount"></td><td class="noprint"><button class="secondary" aria-label="Remove product" onclick="this.closest(\'tr\').remove();calc()">×</button></td>';$('items').append(tr);calc()}function calc(){let subtotal=0,shipping=0;for(let tr of $('items').rows){let rm=num(tr.querySelector('.rm')),q=Math.floor(num(tr.querySelector('.qty'))),v=price(rm);tr.querySelector('.unit').textContent=fmt(v);tr.querySelector('.amount').textContent=fmt(v*q);subtotal+=v*q;shipping+=num(tr.querySelector('.grams'))*q*num($('weightRate'))/1000}shipping=Math.round(shipping);let delivery=num($('delivery'));$('deliveryPrint').textContent=fmt(delivery);let total=Math.round(subtotal+shipping+delivery),a=num($('advance'));$('subtotal').textContent=fmt(subtotal);$('shipping').textContent=fmt(shipping);$('total').textContent=fmt(total);$('due').textContent=fmt(Math.max(0,total-a));$('creditrow').style.display=a>total?'flex':'none';$('credit').textContent=fmt(Math.max(0,a-total));$('status').textContent=total===0?'NO ORDER':a>=total?'PAID':a>0?'PARTIALLY PAID':'UNPAID'}function printInvoice(){calc();if(!$('fx').checkValidity()||num($('fx'))<=0){alert('Enter a valid positive exchange rate.');return;}if(!$('weightRate').checkValidity()){alert('Enter a valid non-negative weight charge per KG.');return;}if(!$('delivery').checkValidity()){alert('Enter a valid delivery charge in whole BDT.');return;}window.print()}document.addEventListener('input',calc);let d=new Date();$('date').value=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');$('inv').value='MARS-'+$('date').value.replaceAll('-','')+'-'+String(Date.now()).slice(-5);add();

const discountInput = document.getElementById("discount");

const discount = Math.max(
    0,
    Number(discountInput.value) || 0
);

const grossTotal = subtotal + shipping + delivery;

const appliedDiscount = Math.min(discount, grossTotal);

const total = grossTotal - appliedDiscount;

const due = Math.max(0, total - advance);


// Update discount on printed invoice

const discountValue =
    Number(document.getElementById("discount").value) || 0;

const discountRow = document.getElementById("discountRow");
const discountPrint = document.getElementById("discountPrint");

if (discountValue > 0) {

    discountRow.classList.remove("hide-discount-print");

    discountPrint.textContent =
        "- " + discountValue.toLocaleString("en-BD") + " Tk";

} else {

    discountRow.classList.add("hide-discount-print");

    discountPrint.textContent = "";

}

document.getElementById("discount")
    .addEventListener("input", calculate);



document.getElementById("discount")
    .addEventListener("input", calculate);




