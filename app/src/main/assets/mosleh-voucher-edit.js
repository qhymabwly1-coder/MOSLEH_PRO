(function () {
  'use strict';

  let editingInvoiceId = null;
  let editingInvoiceNo = '';

  const getCur = () => (window.MoslehSettings ? (window.MoslehSettings.get().currency || 'ر.ي') : 'ر.ي');

  function refreshAllViews() {
    if (typeof loadDashboard === 'function') loadDashboard();
    if (typeof loadInvoices === 'function' && activeTab === 'invoices') loadInvoices(true);
    if (typeof loadParties === 'function' && activeTab === 'parties') loadParties(true);
    if (typeof window.mpRefreshActiveAccount === 'function') window.mpRefreshActiveAccount();
  }

  // --- 1. معاينة السند أو القيد ---
  window.openVoucherDetails = function (sourceType, sourceId, entryId) {
    if (sourceType === 'sales_invoice') {
      if (typeof openInvoiceDetails === 'function') openInvoiceDetails(sourceId);
      return;
    }

    const cur = getCur();
    if (sourceType === 'receipt' || sourceType === 'payment' || sourceType === 'advance') {
      const isRec = sourceType === 'receipt';
      const isPay = sourceType === 'payment';
      const tbl = isRec ? 'receipts' : (isPay ? 'payments' : 'grower_advances');
      const noCol = isRec ? 'receipt_no' : (isPay ? 'payment_no' : 'advance_no');
      const dtCol = isRec ? 'receipt_date' : (isPay ? 'payment_date' : 'advance_date');
      const pCol = isRec || isPay ? 'party_id' : 'grower_id';
      const noteCol = isRec || isPay ? 't.notes' : "'' AS notes";
      const title = isRec ? 'سند قبض' : (isPay ? 'سند صرف' : 'سلفة رعوي');

      const res = dbQuery(`
        SELECT t.id, t.${noCol} AS no, t.${dtCol} AS dt, t.amount_minor AS amt,
               t.status, ${noteCol}, p.full_name, p.phone
        FROM ${tbl} t JOIN parties p ON p.id = t.${pCol}
        WHERE t.id = ? LIMIT 1
      `, [sourceId]);
      if (!res.ok || !res.rows.length) return toast('تعذر فتح السند');
      const r = res.rows[0];
      const isReversed = r.status === 'reversed';

      openModal(`${title} ${r.no}`, `
        <div class="summary-box" style="margin-top:0">
          <div class="summary-row"><span>الرقم:</span><strong>${esc(r.no)}</strong></div>
          <div class="summary-row"><span>التاريخ:</span><strong>${esc(r.dt)}</strong></div>
          <div class="summary-row"><span>الطرف:</span><strong>${esc(r.full_name)}</strong></div>
          ${r.notes ? `<div class="summary-row"><span>البيان:</span><strong>${esc(r.notes)}</strong></div>` : ''}
          <div class="summary-row total"><span>المبلغ:</span><span>${fmt(r.amt)} ${cur}</span></div>
        </div>
        ${isReversed
          ? `<div class="badge closed" style="display:block;text-align:center;padding:8px;margin-bottom:10px">تم إلغاء هذا السند بقيد عكسي</div>`
          : `<div class="row-2" style="margin-bottom:8px">
               <button class="btn btn-primary" onclick="closeModal();openEditVoucher('${sourceType}',${r.id})">✏️ تعديل السند</button>
               <button class="btn btn-gold" onclick="if(typeof shareSourceRecord==='function') shareSourceRecord(null,'${sourceType}',${r.id})">📤 مشاركة</button>
             </div>
             <button class="btn btn-outline" style="border-color:var(--danger);color:var(--danger)" onclick="confirmReverseVoucher('${sourceType}',${r.id},'${esc(r.no)}')">إلغاء السند (قيد عكسي)</button>`
        }
      `);
      return;
    }

    if (entryId) {
      const jeRes = dbQuery(`
        SELECT je.id, je.entry_no, je.entry_date, je.description, je.source_type, je.status,
               COALESCE(SUM(jl.debit_minor),0) AS amt
        FROM journal_entries je
        JOIN journal_lines jl ON jl.journal_entry_id = je.id
        WHERE je.id = ? GROUP BY je.id LIMIT 1
      `, [entryId]);
      if (!jeRes.ok || !jeRes.rows.length) return;
      const je = jeRes.rows[0];
      const canEdit = je.source_type === 'accrual' && je.status === 'posted';
      openModal(`تفاصيل القيد ${je.entry_no}`, `
        <div class="summary-box" style="margin-top:0">
          <div class="summary-row"><span>رقم القيد:</span><strong>${esc(je.entry_no)}</strong></div>
          <div class="summary-row"><span>التاريخ:</span><strong>${esc(je.entry_date)}</strong></div>
          <div class="summary-row"><span>البيان:</span><strong>${esc(je.description)}</strong></div>
          <div class="summary-row total"><span>المبلغ:</span><span>${fmt(je.amt)} ${cur}</span></div>
        </div>
        ${canEdit ? `<button class="btn btn-outline" style="border-color:var(--danger);color:var(--danger)" onclick="confirmReverseEntry(${je.id},'${esc(je.entry_no)}')">عكس القيد</button>` : ''}
      `);
    }
  };

  // --- 2. تعديل السند ---
  window.openEditVoucher = function (sourceType, sourceId) {
    const isRec = sourceType === 'receipt';
    const isPay = sourceType === 'payment';
    const tbl = isRec ? 'receipts' : (isPay ? 'payments' : 'grower_advances');
    const noCol = isRec ? 'receipt_no' : (isPay ? 'payment_no' : 'advance_no');
    const dtCol = isRec ? 'receipt_date' : (isPay ? 'payment_date' : 'advance_date');
    const pCol = isRec || isPay ? 'party_id' : 'grower_id';
    const noteCol = isRec || isPay ? 'notes' : "'' AS notes";
    const title = isRec ? 'تعديل سند قبض' : (isPay ? 'تعديل سند صرف' : 'تعديل سلفة رعوي');

    const res = dbQuery(`SELECT ${noCol} AS no, ${dtCol} AS dt, amount_minor AS amt, ${pCol} AS pid, ${noteCol} FROM ${tbl} WHERE id = ? LIMIT 1`, [sourceId]);
    if (!res.ok || !res.rows.length) return toast('تعذر قراءة السند');
    const r = res.rows[0];

    openModal(`${title} ${r.no}`, `
      <div class="form-group"><label>المبلغ (${getCur()}) *</label><input type="number" class="input" id="evAmt" value="${r.amt}"></div>
      <div class="form-group"><label>التاريخ *</label><input type="date" class="input" id="evDate" value="${esc(r.dt)}"></div>
      ${isRec || isPay ? `<div class="form-group"><label>ملاحظة / بيان</label><input type="text" class="input" id="evNotes" value="${esc(r.notes || '')}"></div>` : ''}
      <button class="btn btn-primary" onclick="saveEditedVoucher('${sourceType}',${sourceId},'${esc(r.no)}',${r.pid})">حفظ التعديل وتحديث القيد</button>
    `);
  };

  window.saveEditedVoucher = function (sourceType, sourceId, no, partyId) {
    const isRec = sourceType === 'receipt';
    const isPay = sourceType === 'payment';
    const amt = toMinor(document.getElementById('evAmt').value);
    const dt = document.getElementById('evDate').value || todayISO();
    const notesEl = document.getElementById('evNotes');
    const notes = notesEl ? notesEl.value.trim() : '';
    if (amt <= 0) return toast('أدخل مبلغاً صحيحاً');

    const jeRes = dbQuery(`SELECT id FROM journal_entries WHERE source_type = ? AND source_id = ? AND status = 'posted' ORDER BY id DESC LIMIT 1`, [sourceType, sourceId]);
    if (!jeRes.ok || !jeRes.rows.length) return toast('لم يتم العثور على قيد السند الأصلي');
    const jeId = jeRes.rows[0].id;
    const desc = (isRec ? 'سند قبض ' : (isPay ? 'سند صرف ' : 'سلفة رعوي ')) + no + (notes ? ' - ' + notes : '');

    const stmts = [];
    if (isRec) {
      stmts.push({ sql: `UPDATE receipts SET receipt_date=?, amount_minor=?, notes=? WHERE id=?`, params: [dt, amt, notes, sourceId] });
      stmts.push({ sql: `UPDATE journal_entries SET entry_date=?, description=? WHERE id=?`, params: [dt, desc, jeId] });
      stmts.push({ sql: `DELETE FROM journal_lines WHERE journal_entry_id=?`, params: [jeId] });
      stmts.push({ sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,NULL,?,?,0)`, params: [jeId, accountsMap['1000'], desc, amt] });
      stmts.push({ sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,?,?,0,?)`, params: [jeId, accountsMap['1100'], partyId, desc, amt] });
    } else if (isPay) {
      stmts.push({ sql: `UPDATE payments SET payment_date=?, amount_minor=?, notes=? WHERE id=?`, params: [dt, amt, notes, sourceId] });
      stmts.push({ sql: `UPDATE journal_entries SET entry_date=?, description=? WHERE id=?`, params: [dt, desc, jeId] });
      stmts.push({ sql: `DELETE FROM journal_lines WHERE journal_entry_id=?`, params: [jeId] });
      stmts.push({ sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,?,?,?,0)`, params: [jeId, accountsMap['2000'], partyId, desc, amt] });
      stmts.push({ sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,NULL,?,0,?)`, params: [jeId, accountsMap['1000'], desc, amt] });
    } else {
      stmts.push({ sql: `UPDATE grower_advances SET advance_date=?, amount_minor=? WHERE id=?`, params: [dt, amt, sourceId] });
      stmts.push({ sql: `UPDATE journal_entries SET entry_date=?, description=? WHERE id=?`, params: [dt, desc, jeId] });
      stmts.push({ sql: `DELETE FROM journal_lines WHERE journal_entry_id=?`, params: [jeId] });
      stmts.push({ sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,?,?,?,0)`, params: [jeId, accountsMap['1200'], partyId, desc, amt] });
      stmts.push({ sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,NULL,?,0,?)`, params: [jeId, accountsMap['1000'], desc, amt] });
    }

    const res = dbTx(stmts);
    if (!res.ok) return toast('فشل التعديل: ' + res.error);
    closeModal();
    toast('تم تعديل السند وتحديث الأرصدة');
    refreshAllViews();
  };

  // --- 3. إلغاء السند / القيد بقيد عكسي ---
  window.confirmReverseVoucher = function (sourceType, sourceId, no) {
    openModal('تأكيد الإلغاء', `
      <p style="font-size:14px;line-height:1.7;margin-top:0">هل تريد إلغاء <strong>${esc(no)}</strong> بإنشاء قيد عكسي وإرجاع الأرصدة؟</p>
      <div class="row-2">
        <button class="btn btn-outline" style="border-color:var(--danger);color:var(--danger)" onclick="executeReverseVoucher('${sourceType}',${sourceId},'${esc(no)}')">نعم، إلغاء</button>
        <button class="btn btn-outline" onclick="closeModal()">تراجع</button>
      </div>
    `);
  };

  window.executeReverseVoucher = function (sourceType, sourceId, no) {
    const tbl = sourceType === 'receipt' ? 'receipts' : (sourceType === 'payment' ? 'payments' : 'grower_advances');
    const jeRes = dbQuery(`SELECT id FROM journal_entries WHERE source_type=? AND source_id=? AND status='posted' ORDER BY id DESC LIMIT 1`, [sourceType, sourceId]);
    if (!jeRes.ok || !jeRes.rows.length) return toast('تعذر العثور على القيد');
    const lines = dbQuery(`SELECT account_id, party_id, description, debit_minor, credit_minor FROM journal_lines WHERE journal_entry_id=?`, [jeRes.rows[0].id]).rows || [];
    const revNo = genSeqNo('JE', 'journal_entries', 'entry_no');
    const fyId = currentFY ? currentFY.id : null;

    const stmts = [
      { sql: `UPDATE ${tbl} SET status='reversed' WHERE id=?`, params: [sourceId] },
      { sql: `UPDATE journal_entries SET status='reversed' WHERE id=?`, params: [jeRes.rows[0].id] },
      { sql: `INSERT INTO journal_entries (entry_no,entry_date,source_type,source_id,description,status,fiscal_year_id) VALUES (?,?,'reversal',?,?,'posted',?)`, params: [revNo, todayISO(), sourceId, 'عكس ' + no, fyId] }
    ];
    lines.forEach(l => {
      stmts.push({ sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,?,?,?,?)`, params: ['$REF_2', l.account_id, l.party_id, 'عكس: ' + (l.description || ''), l.credit_minor, l.debit_minor] });
    });
    const res = dbTx(stmts);
    if (!res.ok) return toast('فشل الإلغاء: ' + res.error);
    closeModal();
    toast('تم الإلغاء بقيد عكسي');
    refreshAllViews();
  };

  window.confirmReverseEntry = function (entryId, entryNo) {
    const lines = dbQuery(`SELECT account_id, party_id, description, debit_minor, credit_minor FROM journal_lines WHERE journal_entry_id=?`, [entryId]).rows || [];
    if (!lines.length) return;
    if (!confirm(`هل تريد عكس القيد ${entryNo}؟`)) return;
    const revNo = genSeqNo('JE', 'journal_entries', 'entry_no');
    const fyId = currentFY ? currentFY.id : null;
    const stmts = [
      { sql: `UPDATE journal_entries SET status='reversed' WHERE id=?`, params: [entryId] },
      { sql: `INSERT INTO journal_entries (entry_no,entry_date,source_type,source_id,description,status,fiscal_year_id) VALUES (?,?,'reversal',?,?,'posted',?)`, params: [revNo, todayISO(), entryId, 'عكس ' + entryNo, fyId] }
    ];
    lines.forEach(l => {
      stmts.push({ sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,?,?,?,?)`, params: ['$REF_1', l.account_id, l.party_id, 'عكس: ' + (l.description || ''), l.credit_minor, l.debit_minor] });
    });
    const res = dbTx(stmts);
    if (!res.ok) return toast('فشل العكس: ' + res.error);
    closeModal();
    toast('تم عكس القيد');
    refreshAllViews();
  };

  // --- 4. تعديل فاتورة البيع ---
  function setInvoiceFormMode(isEdit, invNo) {
    const h2 = document.querySelector('#screen-new-invoice .section-head h2');
    const btn = document.querySelector('#screen-new-invoice button[onclick="saveInvoice()"]');
    if (h2) h2.textContent = isEdit ? ('تعديل الفاتورة ' + invNo) : 'فاتورة بيع جديدة';
    if (btn) btn.textContent = isEdit ? 'حفظ تعديلات الفاتورة وتحديث القيد' : 'حفظ وترحيل الفاتورة والقيد';
  }

  const origOpenNewInv = window.openNewInvoice;
  window.openNewInvoice = function () {
    editingInvoiceId = null;
    editingInvoiceNo = '';
    origOpenNewInv();
    setInvoiceFormMode(false, '');
  };

  window.openEditInvoice = function (invoiceId) {
    const hRes = dbQuery(`SELECT id, invoice_no, invoice_date, grower_id, notes, status FROM sales_invoices WHERE id=? LIMIT 1`, [invoiceId]);
    if (!hRes.ok || !hRes.rows.length) return toast('تعذر فتح الفاتورة');
    const h = hRes.rows[0];
    if (h.status !== 'posted') return toast('لا يمكن تعديل فاتورة ملغاة');

    const lRes = dbQuery(`SELECT buyer_id, quantity, unit_price_minor, commission_rate, market_expense_minor, grower_advance_deduction_minor, COALESCE(payment_type,'credit') AS payment_type FROM sales_lines WHERE invoice_id=? ORDER BY line_no ASC`, [invoiceId]);
    const lines = lRes.ok ? lRes.rows : [];

    closeModal();
    origOpenNewInv();
    editingInvoiceId = h.id;
    editingInvoiceNo = h.invoice_no;
    setInvoiceFormMode(true, h.invoice_no);

    const gSel = document.getElementById('invGrower');
    if (gSel) {
      gSel.value = String(h.grower_id);
      const gInp = gSel.nextElementSibling?.querySelector('input');
      const opt = gSel.options[gSel.selectedIndex];
      if (gInp && opt) gInp.value = opt.textContent;
    }
    document.getElementById('invDate').value = h.invoice_date;
    document.getElementById('invNotes').value = h.notes || '';
    const rate = lines.length ? Number(lines[0].commission_rate || 0) : 0;
    let expSum = 0, advSum = 0;
    lines.forEach(l => { expSum += +l.market_expense_minor; advSum += +l.grower_advance_deduction_minor; });
    document.getElementById('invCommRate').value = rate;
    document.getElementById('invMarketExp').value = expSum;
    document.getElementById('invAdvanceDed').value = advSum;

    const tbody = document.getElementById('invLinesBody');
    tbody.innerHTML = '';
    lines.forEach(l => {
      addInvoiceLine();
      const tr = tbody.lastElementChild;
      const bSel = tr.querySelector('.ln-buyer');
      bSel.value = String(l.buyer_id);
      const bInp = bSel.nextElementSibling?.querySelector('input');
      const bOpt = bSel.options[bSel.selectedIndex];
      if (bInp && bOpt) bInp.value = bOpt.textContent;
      tr.querySelector('.ln-qty').value = l.quantity;
      tr.querySelector('.ln-price').value = l.unit_price_minor;
      const pBtn = tr.querySelector('.mp-pay-toggle');
      if (pBtn && l.payment_type === 'cash') {
        pBtn.dataset.pay = 'cash';
        pBtn.classList.remove('credit');
        pBtn.classList.add('cash');
        pBtn.textContent = 'نقد';
      }
    });
    recalcInvoice();
  };

  const origSaveInv = window.saveInvoice;
  window.saveInvoice = function () {
    if (!editingInvoiceId) return origSaveInv();
    if (!hasCoreAccounts()) return toast('شجرة الحسابات غير جاهزة');

    const growerId = Number(document.getElementById('invGrower').value);
    const date = document.getElementById('invDate').value || todayISO();
    const rate = parseFloat(document.getElementById('invCommRate').value) || 0;
    const marketExp = toMinor(document.getElementById('invMarketExp').value);
    const advDed = toMinor(document.getElementById('invAdvanceDed').value);
    const notes = document.getElementById('invNotes').value.trim();

    const lines = [];
    let gross = 0;
    document.querySelectorAll('#invLinesBody tr').forEach((tr, idx) => {
      const sel = tr.querySelector('.ln-buyer');
      const buyerId = Number(sel.value);
      const buyerName = sel.options[sel.selectedIndex]?.textContent || '';
      const qty = parseFloat(tr.querySelector('.ln-qty').value) || 0;
      const price = toMinor(tr.querySelector('.ln-price').value);
      const payType = tr.querySelector('.mp-pay-toggle')?.dataset.pay === 'cash' ? 'cash' : 'credit';
      if (buyerId && qty > 0 && price > 0) {
        const lineGross = Math.round(qty * price);
        gross += lineGross;
        lines.push({ lineNo: idx + 1, buyerId, buyerName, qty, price, lineGross, payType });
      }
    });

    if (!growerId || !lines.length) return toast('اختر الرعوي وأضف سطر بيع صحيح');
    const comm = Math.round(gross * (rate / 100));
    if (comm + marketExp + advDed > gross) return toast('مجموع الخصومات يتجاوز الإجمالي');
    const netGrower = gross - comm - marketExp - advDed;

    const jeRes = dbQuery(`SELECT id FROM journal_entries WHERE source_type='sales_invoice' AND source_id=? AND status='posted' ORDER BY id DESC LIMIT 1`, [editingInvoiceId]);
    if (!jeRes.ok || !jeRes.rows.length) return toast('لم يتم العثور على قيد الفاتورة الأصلي');
    const jeId = jeRes.rows[0].id;
    const invId = editingInvoiceId;
    const invNo = editingInvoiceNo;

    const stmts = [
      { sql: `UPDATE sales_invoices SET invoice_date=?, grower_id=?, notes=? WHERE id=?`, params: [date, growerId, notes, invId] },
      { sql: `DELETE FROM sales_lines WHERE invoice_id=?`, params: [invId] }
    ];

    let remComm = comm, remExp = marketExp, remAdv = advDed;
    lines.forEach(l => {
      let avail = l.lineGross;
      const lc = Math.min(avail, remComm); avail -= lc; remComm -= lc;
      const le = Math.min(avail, remExp);  avail -= le; remExp -= le;
      const la = Math.min(avail, remAdv);  avail -= la; remAdv -= la;
      stmts.push({
        sql: `INSERT INTO sales_lines (invoice_id,line_no,buyer_id,item_description,quantity,unit_name,unit_price_minor,gross_amount_minor,commission_rate,commission_amount_minor,market_expense_minor,grower_advance_deduction_minor,net_grower_due_minor,payment_type) VALUES (?,?,?,'',?,?,?,?,?,?,?,?,?,?)`,
        params: [invId, l.lineNo, l.buyerId, String(l.qty), defaultUnit, l.price, l.lineGross, rate, lc, le, la, avail, l.payType]
      });
    });

    stmts.push({ sql: `UPDATE journal_entries SET entry_date=?, description=? WHERE id=?`, params: [date, 'فاتورة بيع ' + invNo, jeId] });
    stmts.push({ sql: `DELETE FROM journal_lines WHERE journal_entry_id=?`, params: [jeId] });

    lines.forEach(l => {
      if (l.payType === 'cash') {
        stmts.push({ sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,NULL,?,?,0)`, params: [jeId, accountsMap['1000'], 'مبيعات نقد ' + invNo + ' - ' + l.buyerName, l.lineGross] });
      } else {
        stmts.push({ sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,?,?,?,0)`, params: [jeId, accountsMap['1100'], l.buyerId, 'مشتريات ' + invNo, l.lineGross] });
      }
    });
    if (netGrower > 0) stmts.push({ sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,?,?,0,?)`, params: [jeId, accountsMap['2000'], growerId, 'صافي مستحقات ' + invNo, netGrower] });
    if (comm > 0) stmts.push({ sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,NULL,?,0,?)`, params: [jeId, accountsMap['4000'], 'إيراد صلحة ' + invNo, comm] });
    if (marketExp > 0) stmts.push({ sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,NULL,?,0,?)`, params: [jeId, accountsMap['2100'], 'مصاريف سوق ' + invNo, marketExp] });
    if (advDed > 0) stmts.push({ sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,?,?,0,?)`, params: [jeId, accountsMap['1200'], growerId, 'استرداد سلفة ' + invNo, advDed] });

    const res = dbTx(stmts);
    if (!res.ok) return toast('فشل التعديل: ' + res.error);
    editingInvoiceId = null;
    editingInvoiceNo = '';
    setInvoiceFormMode(false, '');
    toast('تم تعديل الفاتورة ' + invNo + ' وتحديث الأرصدة');
    switchTab('home');
    refreshAllViews();
  };

  // --- 5. نافذة إضافة قيد استحقاق (بدون تأثير على الصندوق) ---
  window.openAccrualModal = function (prePartyId) {
    loadPartiesCache();
    const opts = (partiesCache || []).map(p =>
      `<option value="${p.id}" ${String(p.id) === String(prePartyId) ? 'selected' : ''}>${esc(p.full_name)}</option>`
    ).join('');
    openModal('إضافة قيد استحقاق', `
      <div class="form-group"><label>الطرف *</label><select id="accParty">${opts}</select></div>
      <div class="form-group">
        <label>نوع القيد *</label>
        <select id="accSide">
          <option value="debit">عليه (مدين — زيادة دين عليه)</option>
          <option value="credit">له (دائن — زيادة مستحق له)</option>
        </select>
      </div>
      <div class="form-group"><label>المبلغ (${getCur()}) *</label><input type="number" class="input" id="accAmt" placeholder="0"></div>
      <div class="row-2">
        <div class="form-group"><label>تاريخ القيد</label><input type="date" class="input" id="accDate" value="${todayISO()}"></div>
        <div class="form-group"><label>تاريخ الاستحقاق</label><input type="date" class="input" id="accDue" value="${todayISO()}"></div>
      </div>
      <div class="form-group"><label>البيان / السبب *</label><input type="text" class="input" id="accDesc" placeholder="مثال: تسوية، إيجار، فرق حساب..."></div>
      <button class="btn btn-primary" onclick="saveAccrualEntry()">حفظ قيد الاستحقاق</button>
    `);
  };

  window.saveAccrualEntry = function () {
    if (!hasCoreAccounts() || !accountsMap['3100']) return toast('شجرة الحسابات غير جاهزة');
    const partyId = Number(document.getElementById('accParty').value);
    const side = document.getElementById('accSide').value;
    const amt = toMinor(document.getElementById('accAmt').value);
    const dt = document.getElementById('accDate').value || todayISO();
    const due = document.getElementById('accDue').value || '';
    const note = document.getElementById('accDesc').value.trim();
    if (!partyId || amt <= 0 || !note) return toast('أكمل الطرف والمبلغ والبيان');

    const pRes = dbQuery('SELECT party_type FROM parties WHERE id=? LIMIT 1', [partyId]);
    const pt = (pRes.ok && pRes.rows.length) ? pRes.rows[0].party_type : 'buyer';
    const partyAcc = pt === 'buyer' ? accountsMap['1100'] : (pt === 'grower' ? accountsMap['2000'] : (side === 'debit' ? accountsMap['1100'] : accountsMap['2000']));
    const contraAcc = accountsMap['3100'];
    const jeNo = genSeqNo('ACC', 'journal_entries', 'entry_no');
    const fyId = currentFY ? currentFY.id : null;
    const desc = `قيد استحقاق: ${note}` + (due ? ` (يستحق ${due})` : '');

    const stmts = [
      { sql: `INSERT INTO journal_entries (entry_no,entry_date,source_type,source_id,description,status,fiscal_year_id) VALUES (?,?,'accrual',?,?,'posted',?)`, params: [jeNo, dt, partyId, desc, fyId] },
      side === 'debit'
        ? { sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,?,?,?,0)`, params: ['$REF_0', partyAcc, partyId, desc, amt] }
        : { sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,?,?,0,?)`, params: ['$REF_0', partyAcc, partyId, desc, amt] },
      side === 'debit'
        ? { sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,NULL,?,0,?)`, params: ['$REF_0', contraAcc, desc, amt] }
        : { sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,NULL,?,?,0)`, params: ['$REF_0', contraAcc, desc, amt] }
    ];

    const res = dbTx(stmts);
    if (!res.ok) return toast('فشل الحفظ: ' + res.error);
    closeModal();
    toast('تم تسجيل قيد الاستحقاق');
    refreshAllViews();
  };

  // --- 6. حقن زر «تعديل الفاتورة» وتفعيل النقر على «آخر العمليات» ---
  const origOpenInvDet = window.openInvoiceDetails;
  window.openInvoiceDetails = function (invoiceId) {
    origOpenInvDet(invoiceId);
    const body = document.getElementById('modalBody');
    const cancelBtn = body?.querySelector('button[onclick="confirmReverseInvoice()"]');
    if (cancelBtn && !body.querySelector('#mp-edit-inv-btn')) {
      const eBtn = document.createElement('button');
      eBtn.id = 'mp-edit-inv-btn';
      eBtn.className = 'btn btn-primary';
      eBtn.style.marginTop = '10px';
      eBtn.textContent = '✏️ تعديل الفاتورة';
      eBtn.onclick = () => openEditInvoice(invoiceId);
      cancelBtn.parentNode.insertBefore(eBtn, cancelBtn);
    }
  };

  const origLoadDash = window.loadDashboard;
  window.loadDashboard = function () {
    origLoadDash();
    const fyId = currentFY ? currentFY.id : 0;
    const recRes = dbQuery(`SELECT id, source_type, source_id FROM journal_entries WHERE status='posted' AND fiscal_year_id=? ORDER BY id DESC LIMIT 6`, [fyId]);
    if (!recRes.ok) return;
    document.querySelectorAll('#recentActivity .list-item').forEach((el, idx) => {
      const r = recRes.rows[idx];
      if (!r || el.dataset.mpClickWired) return;
      el.dataset.mpClickWired = '1';
      el.onclick = () => openVoucherDetails(r.source_type, r.source_id, r.id);
    });
  };
  // --- 7. خصم مصاريف السوق والسلفة النقدية من الصندوق تلقائياً ---
  function ensureAdvCashCheckbox() {
    const inp = document.getElementById('invAdvanceDed');
    if (!inp || document.getElementById('invAdvCash')) return;
    const wrap = document.createElement('label');
    wrap.style.cssText = 'display:flex;align-items:center;gap:6px;margin-top:6px;font-size:11.5px;font-weight:700;color:#063523;cursor:pointer;';
    wrap.innerHTML = '<input type="checkbox" id="invAdvCash" style="width:16px;height:16px;accent-color:#0A4D34"> <span>صُرفت السلفة نقداً من الصندوق الآن (ليست استرداداً لسابقة)</span>';
    inp.parentNode.appendChild(wrap);
  }

  const _origNewInvCash = window.openNewInvoice;
  window.openNewInvoice = function () {
    _origNewInvCash();
    ensureAdvCashCheckbox();
    const cb = document.getElementById('invAdvCash');
    if (cb) cb.checked = false;
  };

  const _origEditInvCash = window.openEditInvoice;
  window.openEditInvoice = function (invoiceId) {
    _origEditInvCash(invoiceId);
    ensureAdvCashCheckbox();
    const cb = document.getElementById('invAdvCash');
    if (!cb) return;
    const chk = dbQuery(`
      SELECT 1 FROM journal_lines jl
      JOIN journal_entries je ON je.id = jl.journal_entry_id
      WHERE je.source_type='sales_invoice' AND je.source_id=? AND je.status='posted'
        AND jl.account_id=? AND jl.credit_minor > 0 AND jl.description LIKE 'سلفة الرعوي%'
      LIMIT 1
    `, [invoiceId, accountsMap['1000'] || 0]);
    cb.checked = !!(chk.ok && chk.rows && chk.rows.length);
  };

  const _origSaveInvCash = window.saveInvoice;
  window.saveInvoice = function () {
    const wasEditId = editingInvoiceId;
    const gSel = document.getElementById('invGrower');
    const growerId = gSel ? Number(gSel.value) : 0;
    const growerName = (gSel && gSel.selectedIndex >= 0) ? (gSel.options[gSel.selectedIndex].textContent || '').trim() : '';
    const marketExp = toMinor(document.getElementById('invMarketExp')?.value || 0);
    const advDed = toMinor(document.getElementById('invAdvanceDed')?.value || 0);
    const isAdvCash = !!document.getElementById('invAdvCash')?.checked;
    const prevMaxId = Number(dbQuery(`SELECT COALESCE(MAX(id),0) AS m FROM journal_entries`).rows?.[0]?.m || 0);

    _origSaveInvCash();

    if ((marketExp <= 0 && !(advDed > 0 && isAdvCash)) || !accountsMap['1000']) return;

    let je = null;
    if (wasEditId) {
      if (editingInvoiceId) return; // فشل التحقق ولم يُحفظ التعديل
      je = dbQuery(`SELECT id, source_id FROM journal_entries WHERE source_type='sales_invoice' AND source_id=? AND status='posted' ORDER BY id DESC LIMIT 1`, [wasEditId]).rows?.[0];
    } else {
      je = dbQuery(`SELECT id, source_id FROM journal_entries WHERE source_type='sales_invoice' AND id > ? AND status='posted' ORDER BY id DESC LIMIT 1`, [prevMaxId]).rows?.[0];
    }
    if (!je) return;

    const invNo = dbQuery(`SELECT invoice_no FROM sales_invoices WHERE id=? LIMIT 1`, [je.source_id]).rows?.[0]?.invoice_no || '';
    const extra = [];

    if (marketExp > 0 && accountsMap['2100']) {
      const hasExp = dbQuery(`SELECT 1 FROM journal_lines WHERE journal_entry_id=? AND account_id=? AND debit_minor=? LIMIT 1`, [je.id, accountsMap['2100'], marketExp]).rows?.length;
      if (!hasExp) {
        const dExp = `مصاريف السوق - ${growerName} (${invNo})`;
        extra.push({ sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,NULL,?,?,0)`, params: [je.id, accountsMap['2100'], dExp, marketExp] });
        extra.push({ sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,NULL,?,0,?)`, params: [je.id, accountsMap['1000'], dExp, marketExp] });
      }
    }

    if (advDed > 0 && isAdvCash && accountsMap['1200']) {
      const hasAdv = dbQuery(`SELECT 1 FROM journal_lines WHERE journal_entry_id=? AND account_id=? AND credit_minor=? AND description LIKE 'سلفة الرعوي%' LIMIT 1`, [je.id, accountsMap['1000'], advDed]).rows?.length;
      if (!hasAdv) {
        const dAdv = `سلفة الرعوي - ${growerName} (${invNo})`;
        extra.push({ sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,?,?,?,0)`, params: [je.id, accountsMap['1200'], growerId, dAdv, advDed] });
        extra.push({ sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,NULL,?,0,?)`, params: [je.id, accountsMap['1000'], dAdv, advDed] });
      }
    }

    if (extra.length) {
      dbTx(extra);
      refreshAllViews();
    }
  };
  // --- 8. توحيد مسمى «دفعة من الحساب» + زر دفع كامل الصافي ---
  const MP_LABEL_RULES = [
    [/تقرير سلف الرعاة/g, 'تقرير دفعات الرعاة'],
    [/سلفة الرعوي/g, 'دفعة من الحساب'],
    [/سلفة رعوي/g, 'دفعة من الحساب'],
    [/سلفة نقدية/g, 'دفعة نقدية'],
    [/سلف الرعاة/g, 'دفعات الرعاة'],
    [/سلف مستردة/g, 'دفعات مخصومة'],
    [/سلف متبقية/g, 'دفعات متبقية'],
    [/خصم السلفة/g, 'دفعة من الحساب'],
    [/خصم سلفة/g, 'دفعة من الحساب'],
    [/استرداد سلفة/g, 'خصم دفعة سابقة'],
    [/صرف سلفة/g, 'صرف دفعة'],
    [/مبلغ السلفة/g, 'مبلغ الدفعة'],
    [/سلف ممنوحة/g, 'دفعات مصروفة'],
    [/رصيد السلف/g, 'رصيد الدفعات']
  ];

  function fixArabicTerms(str) {
    if (!str || typeof str !== 'string') return str;
    let out = str;
    for (let i = 0; i < MP_LABEL_RULES.length; i++) out = out.replace(MP_LABEL_RULES[i][0], MP_LABEL_RULES[i][1]);
    return out;
  }

  function replaceDomTerms(root) {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      const p = node.parentNode;
      if (!p || p.nodeName === 'SCRIPT' || p.nodeName === 'STYLE' || p.nodeName === 'TEXTAREA') continue;
      const val = node.nodeValue;
      if (val && val.indexOf('سلف') !== -1) {
        const next = fixArabicTerms(val);
        if (next !== val) node.nodeValue = next;
      }
    }
  }

  function enhanceAdvanceField() {
    const inp = document.getElementById('invAdvanceDed');
    if (!inp) return;
    const cb = document.getElementById('invAdvCash');
    if (cb && cb.nextElementSibling) {
      cb.nextElementSibling.textContent = 'صُرفت نقداً من الصندوق الآن (ألغِ التحديد إذا كانت دفعة سابقة)';
    }
    if (!document.getElementById('invPayFullBtn')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'invPayFullBtn';
      btn.className = 'btn btn-outline';
      btn.style.cssText = 'margin-top:6px;padding:6px 10px;font-size:11.5px;font-weight:800;border-color:#0A4D34;color:#0A4D34;width:100%;';
      btn.textContent = '💵 دفع كامل صافي الفاتورة للرعوي';
      btn.onclick = () => {
        let gross = 0;
        document.querySelectorAll('#invLinesBody tr').forEach(tr => {
          const q = parseFloat(tr.querySelector('.ln-qty')?.value) || 0;
          const pr = toMinor(tr.querySelector('.ln-price')?.value || 0);
          if (q > 0 && pr > 0) gross += Math.round(q * pr);
        });
        const rate = parseFloat(document.getElementById('invCommRate')?.value) || 0;
        const comm = Math.round(gross * (rate / 100));
        const exp = toMinor(document.getElementById('invMarketExp')?.value || 0);
        const net = Math.max(0, gross - comm - exp);
        inp.value = net;
        if (cb) cb.checked = true;
        if (typeof recalcInvoice === 'function') recalcInvoice();
      };
      inp.parentNode.appendChild(btn);
    }
  }

  const _origNewInvTerm = window.openNewInvoice;
  window.openNewInvoice = function () {
    _origNewInvTerm();
    enhanceAdvanceField();
    const cb = document.getElementById('invAdvCash');
    if (cb) cb.checked = true;
    replaceDomTerms(document.getElementById('screen-new-invoice'));
  };

  const _origEditInvTerm = window.openEditInvoice;
  window.openEditInvoice = function (invoiceId) {
    _origEditInvTerm(invoiceId);
    enhanceAdvanceField();
    const cb = document.getElementById('invAdvCash');
    if (cb) {
      const chk = dbQuery(`
        SELECT 1 FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
        WHERE je.source_type='sales_invoice' AND je.source_id=? AND je.status='posted'
          AND jl.account_id=? AND jl.credit_minor > 0
          AND (jl.description LIKE 'سلفة الرعوي%' OR jl.description LIKE 'دفعة من الحساب%')
        LIMIT 1
      `, [invoiceId, accountsMap['1000'] || 0]);
      cb.checked = !!(chk.ok && chk.rows && chk.rows.length);
    }
    replaceDomTerms(document.getElementById('screen-new-invoice'));
  };

  const _origSaveInvTerm = window.saveInvoice;
  window.saveInvoice = function () {
    _origSaveInvTerm();
    if (typeof dbExec === 'function') {
      dbExec("UPDATE journal_lines SET description = REPLACE(description, 'سلفة الرعوي', 'دفعة من الحساب') WHERE description LIKE 'سلفة الرعوي%'");
      dbExec("UPDATE journal_lines SET description = REPLACE(description, 'سلفة رعوي', 'دفعة من الحساب') WHERE description LIKE 'سلفة رعوي%'");
    }
  };

  if (window.MoslehDB && typeof window.MoslehDB.printHtml === 'function') {
    const _origPrint = window.MoslehDB.printHtml.bind(window.MoslehDB);
    window.MoslehDB.printHtml = (html, job) => _origPrint(fixArabicTerms(html), fixArabicTerms(job));
  }

  setTimeout(() => {
    if (typeof dbExec === 'function') {
      dbExec("UPDATE accounting_accounts SET account_name = 'دفعات الرعاة من الحساب' WHERE account_code = '1200' AND account_name LIKE '%سلف%'");
    }
    replaceDomTerms(document.body);
    new MutationObserver(muts => {
      muts.forEach(m => m.addedNodes.forEach(n => {
        if (n.nodeType === 1) replaceDomTerms(n);
        else if (n.nodeType === 3 && n.nodeValue && n.nodeValue.indexOf('سلف') !== -1) n.nodeValue = fixArabicTerms(n.nodeValue);
      }));
    }).observe(document.body, { childList: true, subtree: true });
  }, 500);
})();
