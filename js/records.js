'use strict';
let recordId=crypto.randomUUID(), recordState='draft', recordPending=false, recordPaidMarkedAt='', recordBusy=false, recordDirty=false, recordRevision=0, recordTimer, restoring=false;
const panel=$('recordPanel'), recordStatus=$('recordStatus');
const fields=()=>Array.from(document.querySelectorAll('main input, main select, main textarea')).filter(e=>!e.closest('#items, #extraAdvanceTransactions')&&e.id!=='weightChargeStatus'&&e.id!=='outstandingAmount'&&e.id!=='primaryAdvanceAmount'&&e.id!=='showFullPaidDetails');
function snapshot(pending=recordPending){const f={};fields().forEach((e,i)=>f[e.id||'field_'+i]=e.value);for(const id of ['customerName','customerPhone','customerAddress'])f[id]=$(id).value.trim();f.weightChargeStatus=$('weightChargeStatus').value;f.outstandingAmount=$('outstandingAmount').value;f.primaryAdvanceAmount=$('primaryAdvanceAmount').value;f.advanceTransactions=JSON.stringify(readAdvanceTransactions());f.manualUnitPrices=JSON.stringify(readManualUnitPrices());f.showFullPaidDetails=$('showFullPaidDetails').checked?'1':'0';f.pendingEdit=pending?'1':'0';if(recordPaidMarkedAt)f.paidMarkedAt=recordPaidMarkedAt;return {fields:f,rows:Array.from($('items').rows,tr=>Array.from(tr.querySelectorAll('input:not(.product-delivered):not(.manual-unit-price)'),e=>e.value)),delivered:Array.from($('items').rows,tr=>tr.querySelector('.product-delivered').checked)};}
function money(id){return Number($(id).textContent.replace(/[^0-9.]/g,''))||0;}
function changed(){if(restoring)return;recordDirty=true;recordRevision++;clearTimeout(recordTimer);recordTimer=setTimeout(()=>{if(recordState==='draft'&&recordDirty&&dbKey)saveInvoiceRecord('draft');},5000);}
async function saveInvoiceRecord(status,pending=status==='final'?false:recordPending){if(recordBusy){recordStatus.textContent='Save in progress; try again.';return false;}if(!dbKey){recordStatus.textContent='Connect database to save invoices.';return false;}if(!$('outstandingAmount').checkValidity()){recordStatus.textContent='Enter a valid outstanding balance in whole BDT.';$('outstandingAmount').focus();return false;}if(status==='final'&&['advance','paid'].includes($('paymentType').value)&&!validateTransactionAmounts()){recordStatus.textContent='Enter valid whole BDT transaction amounts.';return false;}if(status==='final'&&firstInvalidManualUnitPrice()){recordStatus.textContent='Enter a valid whole BDT unit price or restore Auto.';firstInvalidManualUnitPrice().focus();return false;}if(status==='final'&&!$('customerName').value.trim()){recordStatus.textContent='Enter customer name before saving invoice.';$('customerName').focus();return false;}recordBusy=true;const revision=recordRevision;try{calc();const r=await customerRequest('/invoices/save',{id:recordId,status,data:snapshot(pending),total:money('total'),due:money('due'),received:Math.max(0,money('total')-money('due'))});recordState=r.status;recordPending=pending;pendingFlagCache.delete(recordId);recordDirty=revision!==recordRevision;recordStatus.textContent=recordDirty?'Unsaved changes':recordPending?'Saved to Pending Invoices':'Saved to database';updatePendingControls();return true;}catch(e){recordStatus.textContent=e.message;return false;}finally{recordBusy=false;}}
async function preserve(){if(recordBusy){alert('Wait for the current save.');return false;}if(!recordDirty)return true;if(await saveInvoiceRecord(recordState,recordPending))return true;return confirm('Save failed. Discard unsaved changes?');}
async function newInvoice(){if(await preserve())location.reload();}
async function reopen(id){if(!await preserve())return;try{const {record:r}=await customerRequest('/invoices/get',{id});restoring=true;$('outstandingAmount').value=typeof r.data.fields.outstandingAmount==='string'?r.data.fields.outstandingAmount:'';$('outstandingRow').hidden=outstandingBalance()<=0;$('weightChargeStatus').value=r.data.fields.weightChargeStatus==='paid'?'paid':'pending';clearTimeout(recordTimer);++lookupVersion;clearTimeout(lookupTimer);fields().forEach((e,i)=>{const v=r.data.fields[e.id||'field_'+i];if(typeof v==='string')e.value=v;});$('primaryAdvanceAmount').value=typeof r.data.fields.primaryAdvanceAmount==='string'?r.data.fields.primaryAdvanceAmount:(typeof r.data.fields.advance==='string'?r.data.fields.advance:'');$('showFullPaidDetails').checked=r.data.fields.showFullPaidDetails==='1';restoreAdvanceTransactions(r.data.fields.advanceTransactions);for(const [id,fallback] of [['customerName',r.customer],['customerPhone',r.phone],['customerAddress',r.address]]){const saved=r.data.fields[id];$(id).value=typeof saved==='string'&&saved.trim()?saved:(typeof fallback==='string'?fallback:'');}if(!$('customerAddress').value.trim()&&normalizePhone($('customerPhone').value)){try{const customer=await customerRequest('/lookup',{phone:normalizePhone($('customerPhone').value)});if(!$('customerAddress').value.trim()&&customer.address)$('customerAddress').value=customer.address;if(!$('customerName').value.trim()&&customer.name)$('customerName').value=customer.name;}catch{}}const manualPrices=parseManualUnitPrices(r.data.fields.manualUnitPrices);$('items').replaceChildren();for(const [rowIndex,row] of r.data.rows.entries()){add();const tr=$('items').lastElementChild;Array.from(tr.querySelectorAll('input:not(.product-delivered):not(.manual-unit-price)')).forEach((e,i)=>e.value=row[i]??'');tr.querySelector('.manual-unit-price').value=manualPrices[rowIndex]??'';tr.querySelector('.product-delivered').checked=r.data.delivered?.[rowIndex]===true;}const method=$('paymentMethod').value;const icons={'bKash':'bkash.webp','Bank Transfer':'bank.webp','Cash':'cash.webp'};if(icons[method])selectPayment(method,icons[method]);else{$('selectedPaymentText').textContent='Select payment method';$('printPaymentText').textContent='';$('selectedPaymentIcon').hidden=true;$('printPaymentIcon').hidden=true;}previousPhone=normalizePhone(phoneField.value);calc();updateNotes();recordId=r.id;recordState=r.status;recordPending=r.data.fields.pendingEdit==='1';recordPaidMarkedAt=typeof r.data.fields.paidMarkedAt==='string'?r.data.fields.paidMarkedAt:'';recordDirty=false;updatePendingControls();panel.hidden=true;recordStatus.textContent='Opened '+r.number;window.scrollTo(0,0);}catch(e){alert(e.message);}finally{restoring=false;}}
function node(tag,text,parent){const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;}
function action(parent,label,fn){const b=node('button',label,parent);b.type='button';b.onclick=fn;return b;}
// Pending is stored in the existing invoice data. A final invoice stays final,
// and finishing a pending invoice clears only the pending marker.
function updatePendingControls(message) {
    $('savePending').textContent=recordPending?'Save Pending Changes':'Save as Pending';
    $('pendingToolbarStatus').textContent=message ?? (recordPending?'This invoice is in the Pending Invoice list.':'');
}
async function saveCurrentAsPending() {
    const button=$('savePending');
    if(recordBusy){updatePendingControls('Save in progress; try again.');return;}
    // Avoid adding an untouched blank form to the queue.
    const hasCustomer=['customerName','customerPhone','customerAddress'].some(id=>$(id).value.trim());
    const hasProduct=Array.from($('items').rows).some(row=>row.querySelector('input[aria-label="Product name"]')?.value.trim() || Number(row.querySelector('.rm')?.value)>0 || Number(row.querySelector('.flat-price')?.value)>0 || Number(row.querySelector('.manual-unit-price')?.value)>0);
    if(!hasCustomer&&!hasProduct&&!recordPending) {
        updatePendingControls('Enter a customer or product before saving as pending.');
        return;
    }
    button.disabled=true;
    updatePendingControls('Saving pending invoice…');
    try {
        if(await saveInvoiceRecord(recordState,true)) {
            updatePendingControls(recordDirty?'Pending invoice saved; newer edits are not saved yet.':'Saved as pending. Open Pending Invoice to edit it later.');
        } else updatePendingControls(recordStatus.textContent);
    } finally {button.disabled=false;}
}

// Existing server list returns metadata only. Read flags using authenticated
// record requests in small parallel batches, not browser-only storage.
const pendingFlagCache=new Map();
async function findPendingInvoices(records, isCurrent, onProgress) {
    const pending=[], failed=[];
    let next=0, completed=0;
    async function worker() {
        while(isCurrent() && next<records.length) {
            const record=records[next++];
            try {
                let marked;
                const cached=pendingFlagCache.get(record.id);
                if(cached && record.updated_at!=null && cached.updated_at===record.updated_at) marked=cached.marked;
                else {
                    const {record:full}=await customerRequest('/invoices/get',{id:record.id});
                    marked=full.data?.fields?.pendingEdit==='1';
                    pendingFlagCache.set(record.id,{updated_at:full.updated_at,marked});
                }
                if(marked) pending.push(record);
            } catch {failed.push(record.id);}
            finally {if(isCurrent())onProgress(++completed,records.length);}
        }
    }
    await Promise.all(Array.from({length:Math.min(6,records.length)},worker));
    const ids=new Set(pending.map(r=>r.id));
    return {records:records.filter(r=>ids.has(r.id)),failed:failed.length};
}
// Settle the outstanding balance without modifying earlier transactions or
// changing delivery, pricing, pending-edit or expiry information.
const settlementMethods=['','Cash','Bank Transfer','bKash'];
function paidRecordData(record,method='',date='',reference='') {
    if(record.status!=='final' || !Number.isSafeInteger(record.total) || !Number.isSafeInteger(record.due) ||
       record.total<=0 || record.due<=0 || record.due>record.total) {
        throw Error('This invoice no longer has a valid outstanding balance. Refresh the list.');
    }
    if(!settlementMethods.includes(method))throw Error('Select a valid payment method.');
    const data=structuredClone(record.data);
    const f=data.fields;
    if(!f || !Array.isArray(data.rows))throw Error('Invoice details are incomplete. Open and edit the invoice first.');
    let transactions=[];
    if(f.advanceTransactions) {
        try { transactions=JSON.parse(f.advanceTransactions); } catch { throw Error('Existing transaction details are invalid. Open and edit this invoice first.'); }
        if(!Array.isArray(transactions) || transactions.some(t=>!t || typeof t!=='object'))throw Error('Existing transaction details are invalid. Open and edit this invoice first.');
    }
    const primary=typeof f.primaryAdvanceAmount==='string'?f.primaryAdvanceAmount:
        (typeof f.advance==='string'?f.advance:'');
    const priorPayments=[{method:f.paymentMethod||'',amount:primary},...transactions];
    if(priorPayments.some(t=>!Number.isSafeInteger(Number(t.amount??0)) || Number(t.amount??0)<0 ||
        (t.method && !settlementMethods.includes(t.method))))throw Error('Check the existing transaction amounts and methods before marking this invoice paid.');

    const previousNet=transactionTotals(priorPayments).net;
    // If the saved summary and payment history disagree, do not invent or erase money.
    // Direct payment modes ignore all advance fields, so any hidden non-zero stale
    // amounts must be corrected in the editor before switching to Fully Paid.
    if(previousNet!==record.total-record.due ||
       (['none','cod','bank','unpaid'].includes(f.paymentType) && transactionTotals(priorPayments).gross!==0)) {
        throw Error('Saved transaction amounts do not match the outstanding balance. Open / Edit / Print and review the payment details first.');
    }

    const gross=grossPaymentForNet(record.due,method);
    transactions.push({date,method,reference:reference.trim(),amount:String(gross)});
    f.paymentType='paid';
    f.primaryAdvanceAmount=primary;
    f.advanceTransactions=JSON.stringify(transactions);
    f.advance=String(transactionTotals([...priorPayments,{amount:gross,method}]).gross);
    f.paidMarkedAt=new Date().toISOString();
    return data;
}

async function markInvoicePaid(row,method,date,reference) {
    if(recordBusy)throw Error('A save is already in progress. Try again.');
    if(row.id===recordId && recordDirty)throw Error('Save the currently open invoice first, then refresh Pending Payments.');
    // Prevent the open editor from changing while its own payment is being saved.
    const sameInvoice=row.id===recordId;
    const main=document.querySelector('main');
    const wasInert=main.inert;
    recordBusy=true;
    if(sameInvoice)main.inert=true;
    try {
        const {record:full}=await customerRequest('/invoices/get',{id:row.id});
        if(full.updated_at!==row.updated_at || full.total!==row.total || full.due!==row.due){
            throw Error('This invoice has changed. Close and reopen Pending Payments to get its latest balance.');
        }
        const data=paidRecordData(full,method,date,reference);
        await customerRequest('/invoices/save',{id:full.id,status:'final',data,total:full.total,due:0,received:full.total});
        pendingFlagCache.delete(full.id);
        if(sameInvoice) {
            // Synchronize the open copy without firing the Fully Paid selection
            // change handler, which would replace the primary transaction.
            restoring=true;
            try {
                recordPaidMarkedAt=data.fields.paidMarkedAt;
                $('paymentType').value='paid';
                $('primaryAdvanceAmount').value=data.fields.primaryAdvanceAmount;
                restoreAdvanceTransactions(data.fields.advanceTransactions);
                calc();
                recordDirty=money('total')!==full.total || money('due')!==0;
                if(recordDirty) {
                    recordStatus.textContent='Paid saved. Review the open invoice: its recalculated total differs from the saved total.';
                } else {
                    recordStatus.textContent='Payment received — '+full.number;
                }
            } finally {restoring=false;}
        } else recordStatus.textContent='Payment received — '+full.number;
    } finally {
        if(sameInvoice)main.inert=wasInert;
        recordBusy=false;
    }
}

function showPaidConfirmation(article,row,current) {
    if(article.querySelector('.payment-settlement'))return;
    const form=node('div','',article);
    form.className='payment-settlement';
    node('strong','Confirm full payment',form);
    const message=node('p','',form);
    const fields=node('div','',form);
    fields.className='settlement-fields';
    const methodLabel=node('label','Payment method (optional)',fields);
    const method=node('select','',methodLabel);
    for(const value of settlementMethods){
        const option=node('option',value||'Not specified',method);
        option.value=value;
    }
    const dateLabel=node('label','Payment date (optional)',fields);
    const date=node('input','',dateLabel);
    date.type='date';
    const refLabel=node('label','Transaction reference (optional)',fields);
    const reference=node('input','',refLabel);
    reference.placeholder='Transaction ID';
    reference.maxLength=300;
    const feedback=node('p','',form);
    feedback.className='settlement-status';
    feedback.setAttribute('role','status');
    const update=()=>{
        const gross=grossPaymentForNet(row.due,method.value);
        const fee=gross-row.due;
        message.textContent='Confirm receipt of '+fmt(gross)+(fee?' (including '+fmt(fee)+' bKash charge)':'')+
            '. Remaining due: '+fmt(row.due)+' → 0 Tk.';
    };
    method.onchange=update;
    update();
    const confirmButton=action(form,'Confirm Paid',async()=>{
        confirmButton.disabled=true;
        cancelButton.disabled=true;
        method.disabled=date.disabled=reference.disabled=true;
        feedback.textContent='Saving payment…';
        try {
            await markInvoicePaid(row,method.value,date.value,reference.value);
            if(current())await showRecords('due');
        } catch(e) {
            feedback.textContent=e.message;
            confirmButton.disabled=cancelButton.disabled=false;
            method.disabled=date.disabled=reference.disabled=false;
        }
    });
    confirmButton.className='mark-paid-button';
    const cancelButton=action(form,'Cancel',()=>form.remove());
    method.focus();
}

let panelGeneration=0;
function closeRecords() {++panelGeneration;panel.hidden=true;}
async function showRecords(view) {
    if(view==='new'){await newInvoice();return;}
    const generation=++panelGeneration;
    const current=()=>generation===panelGeneration&&!panel.hidden;
    const titles={draft:'Draft Invoices',final:'Invoice History',due:'Pending Payments',paid:'Paid',dashboard:'Dashboard',pending:'Pending Invoice'};
    panel.hidden=false;
    panel.replaceChildren();
    node('h2',titles[view],panel);
    action(panel,'Close',closeRecords);
    const loading=node('p','Loading records…',panel);
    if(view==='pending')panel.scrollIntoView({behavior:'smooth',block:'start'});
    try {
        const {records}=await customerRequest('/invoices/list',{});
        if(!current())return;
        let visibleRecords=records, failures=0;
        if(view==='pending'){
            const result=await findPendingInvoices(records,current,(done,total)=>{
                loading.textContent='Checking pending invoices… '+done+' / '+total;
            });
            if(!current())return;
            visibleRecords=result.records;failures=result.failed;
        }
        panel.replaceChildren();
        node('h2',titles[view],panel);
        action(panel,'Close',closeRecords);
        const final=records.filter(r=>r.status==='final');
        if(view==='dashboard'){
            for(const [k,v] of Object.entries({'Final invoices':final.length,'Drafts':records.length-final.length,'Total sales':fmt(final.reduce((a,r)=>a+r.total,0)),'Applied payments':fmt(final.reduce((a,r)=>a+r.received,0)),'Outstanding due':fmt(final.reduce((a,r)=>a+r.due,0))}))node('p',k+': '+v,panel);
            return;
        }
        if(view==='pending'&&failures){
            node('p','Could not check '+failures+' invoice(s). Some pending invoices may be missing.',panel);
            action(panel,'Retry',()=>showRecords('pending'));
        }
        const search=node('input','',panel);
        search.placeholder='Search name, phone or invoice number';
        const list=node('div','',panel);
        const draw=()=>{
            list.replaceChildren();
            const q=search.value.toLowerCase();
            const rows=visibleRecords.filter(r=>(view==='pending'||(view==='due'?r.status==='final'&&r.due>0:view==='paid'?r.status==='final'&&r.total>0&&r.due===0:r.status===view))&&[r.customer,r.phone,r.number].join(' ').toLowerCase().includes(q));
            if(!rows.length)node('p',view==='pending'?'No pending invoices found.':view==='paid'?'No paid invoices found.':'No records found.',list);
            for(const r of rows){
                const a=node('article','',list);
                node('strong',(r.customer||'Unnamed customer')+' — '+r.number,a);
                node('p',`Total: ${fmt(r.total)} | Due: ${fmt(r.due)} | Expires: ${new Date(r.expires_at).toLocaleDateString()}`,a);
                action(a,view==='draft'||view==='pending'?'Resume editing':'Open / Edit / Print',()=>reopen(r.id));
                if(view!=='pending')action(a,'Delete',async()=>{
                    if(r.id===recordId){alert('Open a new invoice before deleting this record.');return;}
                    if(!confirm('Permanently delete this invoice?'))return;
                    try{await customerRequest('/invoices/delete',{id:r.id});pendingFlagCache.delete(r.id);showRecords(view);}catch(e){alert(e.message);}
                });
                if(view==='due'){
                    const paid=action(a,'Paid',()=>showPaidConfirmation(a,r,current));
                    paid.className='mark-paid-button';
                }
                if(view==='paid')node('span',' PAID',a).className='paid-list-badge';
            }
        };
        search.oninput=draw;draw();
    }catch(e){
        if(!current())return;
        panel.replaceChildren();node('p',e.message,panel);action(panel,'Close',closeRecords);
    }
}
$('savePending').onclick=saveCurrentAsPending;
$('openPendingInvoices').onclick=()=>showRecords('pending');
$('recordNav').querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>showRecords(b.dataset.view));$('saveDraft').onclick=()=>saveInvoiceRecord('draft');$('saveFinal').onclick=()=>saveInvoiceRecord('final');document.querySelector('main').addEventListener('input',changed);document.querySelector('main').addEventListener('change',changed);document.querySelector('main').addEventListener('click',e=>{if(e.target.closest('button')&&(/add\(|remove\(|selectPayment\(/.test(e.target.closest('button').getAttribute('onclick')||'')))changed();});window.addEventListener('beforeunload',e=>{if(recordDirty||recordBusy){e.preventDefault();e.returnValue='';}});
