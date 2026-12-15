'use strict';
let recordId=crypto.randomUUID(), recordState='draft', recordPending=false, recordBusy=false, recordDirty=false, recordRevision=0, recordTimer, restoring=false;
const panel=$('recordPanel'), recordStatus=$('recordStatus');
const fields=()=>Array.from(document.querySelectorAll('main input, main select, main textarea')).filter(e=>!e.closest('#items, #extraAdvanceTransactions')&&e.id!=='weightChargeStatus'&&e.id!=='outstandingAmount'&&e.id!=='primaryAdvanceAmount'&&e.id!=='showFullPaidDetails');
function snapshot(pending=recordPending){const f={};fields().forEach((e,i)=>f[e.id||'field_'+i]=e.value);for(const id of ['customerName','customerPhone','customerAddress'])f[id]=$(id).value.trim();f.weightChargeStatus=$('weightChargeStatus').value;f.outstandingAmount=$('outstandingAmount').value;f.primaryAdvanceAmount=$('primaryAdvanceAmount').value;f.advanceTransactions=JSON.stringify(readAdvanceTransactions());f.manualUnitPrices=JSON.stringify(readManualUnitPrices());f.showFullPaidDetails=$('showFullPaidDetails').checked?'1':'0';f.pendingEdit=pending?'1':'0';return {fields:f,rows:Array.from($('items').rows,tr=>Array.from(tr.querySelectorAll('input:not(.product-delivered):not(.manual-unit-price)'),e=>e.value)),delivered:Array.from($('items').rows,tr=>tr.querySelector('.product-delivered').checked)};}
function money(id){return Number($(id).textContent.replace(/[^0-9.]/g,''))||0;}
function changed(){if(restoring)return;recordDirty=true;recordRevision++;clearTimeout(recordTimer);recordTimer=setTimeout(()=>{if(recordState==='draft'&&recordDirty&&dbKey)saveInvoiceRecord('draft');},5000);}
async function saveInvoiceRecord(status,pending=status==='final'?false:recordPending){if(recordBusy){recordStatus.textContent='Save in progress; try again.';return false;}if(!dbKey){recordStatus.textContent='Connect database to save invoices.';return false;}if(!$('outstandingAmount').checkValidity()){recordStatus.textContent='Enter a valid outstanding balance in whole BDT.';$('outstandingAmount').focus();return false;}if(status==='final'&&['advance','paid'].includes($('paymentType').value)&&!validateTransactionAmounts()){recordStatus.textContent='Enter valid whole BDT transaction amounts.';return false;}if(status==='final'&&firstInvalidManualUnitPrice()){recordStatus.textContent='Enter a valid whole BDT unit price or restore Auto.';firstInvalidManualUnitPrice().focus();return false;}if(status==='final'&&!$('customerName').value.trim()){recordStatus.textContent='Enter customer name before saving invoice.';$('customerName').focus();return false;}recordBusy=true;const revision=recordRevision;try{calc();const r=await customerRequest('/invoices/save',{id:recordId,status,data:snapshot(pending),total:money('total'),due:money('due'),received:Math.max(0,money('total')-money('due'))});recordState=r.status;recordPending=pending;pendingFlagCache.delete(recordId);recordDirty=revision!==recordRevision;recordStatus.textContent=recordDirty?'Unsaved changes':recordPending?'Saved to Pending Invoices':'Saved to database';updatePendingControls();return true;}catch(e){recordStatus.textContent=e.message;return false;}finally{recordBusy=false;}}
async function preserve(){if(recordBusy){alert('Wait for the current save.');return false;}if(!recordDirty)return true;if(await saveInvoiceRecord(recordState,recordPending))return true;return confirm('Save failed. Discard unsaved changes?');}
async function newInvoice(){if(await preserve())location.reload();}
async function reopen(id){if(!await preserve())return;try{const {record:r}=await customerRequest('/invoices/get',{id});restoring=true;$('outstandingAmount').value=typeof r.data.fields.outstandingAmount==='string'?r.data.fields.outstandingAmount:'';$('outstandingRow').hidden=outstandingBalance()<=0;$('weightChargeStatus').value=r.data.fields.weightChargeStatus==='paid'?'paid':'pending';clearTimeout(recordTimer);++lookupVersion;clearTimeout(lookupTimer);fields().forEach((e,i)=>{const v=r.data.fields[e.id||'field_'+i];if(typeof v==='string')e.value=v;});$('primaryAdvanceAmount').value=typeof r.data.fields.primaryAdvanceAmount==='string'?r.data.fields.primaryAdvanceAmount:(typeof r.data.fields.advance==='string'?r.data.fields.advance:'');$('showFullPaidDetails').checked=r.data.fields.showFullPaidDetails==='1';restoreAdvanceTransactions(r.data.fields.advanceTransactions);for(const [id,fallback] of [['customerName',r.customer],['customerPhone',r.phone],['customerAddress',r.address]]){const saved=r.data.fields[id];$(id).value=typeof saved==='string'&&saved.trim()?saved:(typeof fallback==='string'?fallback:'');}if(!$('customerAddress').value.trim()&&normalizePhone($('customerPhone').value)){try{const customer=await customerRequest('/lookup',{phone:normalizePhone($('customerPhone').value)});if(!$('customerAddress').value.trim()&&customer.address)$('customerAddress').value=customer.address;if(!$('customerName').value.trim()&&customer.name)$('customerName').value=customer.name;}catch{}}const manualPrices=parseManualUnitPrices(r.data.fields.manualUnitPrices);$('items').replaceChildren();for(const [rowIndex,row] of r.data.rows.entries()){add();const tr=$('items').lastElementChild;Array.from(tr.querySelectorAll('input:not(.product-delivered):not(.manual-unit-price)')).forEach((e,i)=>e.value=row[i]??'');tr.querySelector('.manual-unit-price').value=manualPrices[rowIndex]??'';tr.querySelector('.product-delivered').checked=r.data.delivered?.[rowIndex]===true;}const method=$('paymentMethod').value;const icons={'bKash':'bkash.webp','Bank Transfer':'bank.webp','Cash':'cash.webp'};if(icons[method])selectPayment(method,icons[method]);else{$('selectedPaymentText').textContent='Select payment method';$('printPaymentText').textContent='';$('selectedPaymentIcon').hidden=true;$('printPaymentIcon').hidden=true;}previousPhone=normalizePhone(phoneField.value);calc();updateNotes();recordId=r.id;recordState=r.status;recordPending=r.data.fields.pendingEdit==='1';recordDirty=false;updatePendingControls();panel.hidden=true;recordStatus.textContent='Opened '+r.number;window.scrollTo(0,0);}catch(e){alert(e.message);}finally{restoring=false;}}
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
let panelGeneration=0;
function closeRecords() {++panelGeneration;panel.hidden=true;}
async function showRecords(view) {
    if(view==='new'){await newInvoice();return;}
    const generation=++panelGeneration;
    const current=()=>generation===panelGeneration&&!panel.hidden;
    const titles={draft:'Draft Invoices',final:'Invoice History',due:'Pending Payments',dashboard:'Dashboard',pending:'Pending Invoice'};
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
            const rows=visibleRecords.filter(r=>(view==='pending'||(view==='due'?r.status==='final'&&r.due>0:r.status===view))&&[r.customer,r.phone,r.number].join(' ').toLowerCase().includes(q));
            if(!rows.length)node('p',view==='pending'?'No pending invoices found.':'No records found.',list);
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
