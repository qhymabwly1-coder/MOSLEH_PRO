(function () {
  'use strict';

  let invViewMode = 'grower'; // 'grower' | 'buyer'
  let activeDropdown = null;
  let activeInput = null;

  // --- تطبيع الحروف العربية للبحث الذكي ---
  function normAr(s) {
    return String(s || '').trim().toLowerCase()
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[\u064B-\u065F]/g, '');
  }

  // --- حقن التنسيقات ---
  function injectMarketStyles() {
    if (document.getElementById('mp-market-styles')) return;
    const css = `
      .mp-pay-toggle {
        margin-top: 4px; width: 100%; padding: 4px 6px;
        border-radius: 7px; font-size: 11px; font-weight: 800;
        cursor: pointer; border: 1px solid transparent; transition: all 0.15s;
      }
      .mp-pay-toggle.credit {
        background: #FEF3C7; color: #92400E; border-color: #F59E0B;
      }
      .mp-pay-toggle.cash {
        background: #D1FAE5; color: #065F46; border-color: #10B981;
      }
      .mp-badge-pay {
        display: inline-block; padding: 2px 6px; border-radius: 6px;
        font-size: 10px; font-weight: 800; white-space: nowrap;
      }
      .mp-badge-pay.credit { background: #FEF3C7; color: #92400E; }
      .mp-badge-pay.cash { background: #D1FAE5; color: #065F46; }

      .mp-split-line {
        font-size: 11.5px; color: var(--muted); display: flex;
        justify-content: space-between; margin: -2px 0 6px 0;
        padding: 4px 8px; background: rgba(10,77,52,0.06); border-radius: 8px;
      }

      /* البحث الذكي */
      .mp-ss-wrap { position: relative; width: 100%; }
      .mp-ss-input {
        width: 100%; padding: 10px 12px; border: 1.5px solid var(--border);
        border-radius: 12px; background: #fff; font-size: 14px; color: var(--text);
        text-align: right;
      }
      .mp-ss-input:focus { outline: none; border-color: var(--emerald); }
      .mp-ss-input.compact {
        padding: 7px 6px; font-size: 12px; border-width: 1px;
        border-radius: 8px; background: #FBF9F5;
      }
      #mp-ss-dropdown {
        position: fixed; z-index: 99995; background: #fff;
        border: 1.5px solid var(--emerald); border-radius: 12px;
        box-shadow: 0 10px 26px rgba(6,53,35,0.22);
        max-height: 210px; overflow-y: auto; display: none;
        direction: rtl; -webkit-overflow-scrolling: touch;
      }
      .mp-ss-item {
        padding: 10px 12px; font-size: 13.5px; font-weight: 600;
        color: var(--text); border-bottom: 1px solid #f0ece3; cursor: pointer;
      }
      .mp-ss-item:last-child { border-bottom: none; }
      .mp-ss-item:active { background: #EEF6F2; }
      .mp-ss-add {
        padding: 10px 12px; font-size: 13px; font-weight: 800;
        color: var(--emerald-dark); background: #FBF5E4;
        cursor: pointer; border-top: 1px solid var(--gold);
      }
      .mp-ss-add:active { background: #F3E5AB; }
      .mp-ss-empty {
        padding: 10px 12px; font-size: 12px; color: var(--muted); text-align: center;
      }
    `;
    const style = document.createElement('style');
    style.id = 'mp-market-styles';
    style.textContent = css;
    document.head.appendChild(style);
  }

  function ensureDropdown() {
    if (!activeDropdown) {
      activeDropdown = document.createElement('div');
      activeDropdown.id = 'mp-ss-dropdown';
      document.body.appendChild(activeDropdown);
      document.addEventListener('click', (e) => {
        if (activeDropdown.style.display === 'none') return;
        if (e.target === activeInput || activeDropdown.contains(e.target)) return;
        closeDropdown();
      });
      window.addEventListener('scroll', closeDropdown, true);
    }
    return activeDropdown;
  }

  function closeDropdown() {
    if (activeDropdown) activeDropdown.style.display = 'none';
    activeInput = null;
  }

  function positionDropdown(input) {
    const dd = ensureDropdown();
    const rect = input.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 10;
    const width = Math.max(rect.width, 190);
    let left = rect.left;
    if (left + width > window.innerWidth - 8) left = window.innerWidth - width - 8;
    if (left < 8) left = 8;

    dd.style.width = width + 'px';
    dd.style.left = left + 'px';
    if (spaceBelow < 150 && rect.top > 180) {
      dd.style.top = 'auto';
      dd.style.bottom = (window.innerHeight - rect.top + 4) + 'px';
    } else {
      dd.style.bottom = 'auto';
      dd.style.top = (rect.bottom + 4) + 'px';
    }
    dd.style.display = 'block';
  }

  function getFilteredParties(partyType, query) {
    const q = normAr(query);
    return (partiesCache || []).filter(p => {
      const okType = partyType === 'buyer'
        ? (p.party_type === 'buyer' || p.party_type === 'both')
        : (p.party_type === 'grower' || p.party_type === 'both');
      if (!okType) return false;
      if (!q) return true;
      return normAr(p.full_name).includes(q);
    });
  }

  function initSmartSelect(selectEl, partyType, placeholder, isCompact) {
    if (!selectEl) return;
    // إزالة أي غلاف سابق لنفس القائمة
    if (selectEl.nextElementSibling && selectEl.nextElementSibling.classList.contains('mp-ss-wrap')) {
      selectEl.nextElementSibling.remove();
    }
    selectEl.style.display = 'none';

    const wrap = document.createElement('div');
    wrap.className = 'mp-ss-wrap';
    const input = document.createElement('input');
    input.type = 'text';
    input.autocomplete = 'off';
    input.className = 'mp-ss-input' + (isCompact ? ' compact' : '');
    input.placeholder = placeholder || 'ابحث بالاسم...';

    const selectedOpt = selectEl.options[selectEl.selectedIndex];
    if (selectedOpt && selectedOpt.value) {
      input.value = selectedOpt.textContent;
    }

    function renderList() {
      activeInput = input;
      const dd = ensureDropdown();
      const rawQ = input.value.trim();
      const matches = getFilteredParties(partyType, rawQ);
      const exact = rawQ && matches.some(m => normAr(m.full_name) === normAr(rawQ));
      const label = partyType === 'buyer' ? 'مقوت' : 'رعوي';

      let html = matches.slice(0, 25).map(m =>
        `<div class="mp-ss-item" data-id="${m.id}" data-name="${esc(m.full_name)}">${esc(m.full_name)}</div>`
      ).join('');

      if (!html && !rawQ) {
        html = `<div class="mp-ss-empty">لا يوجد ${label} مسجل بعد</div>`;
      }
      if (rawQ.length >= 2 && !exact) {
        html += `<div class="mp-ss-add" data-add="${esc(rawQ)}">+ إضافة "${esc(rawQ)}" كـ ${label} جديد</div>`;
      }
      dd.innerHTML = html;

      dd.querySelectorAll('.mp-ss-item').forEach(item => {
        item.addEventListener('click', () => {
          const id = item.dataset.id;
          const name = item.dataset.name;
          ensureOption(selectEl, id, name);
          selectEl.value = id;
          input.value = name;
          closeDropdown();
        });
      });

      const addBtn = dd.querySelector('.mp-ss-add');
      if (addBtn) {
        addBtn.addEventListener('click', () => {
          const newName = addBtn.dataset.add.trim();
          const typeVal = partyType === 'buyer' ? 'buyer' : 'grower';
          const res = dbExec('INSERT INTO parties (party_type, full_name, phone) VALUES (?,?,?)', [typeVal, newName, '']);
          if (!res.ok) return toast('تعذر الإضافة: ' + res.error);
          loadPartiesCache();
          const newId = String(res.lastInsertRowId);
          ensureOption(selectEl, newId, newName);
          selectEl.value = newId;
          input.value = newName;
          closeDropdown();
          toast('تمت إضافة ' + newName);
        });
      }

      positionDropdown(input);
    }

    input.addEventListener('focus', renderList);
    input.addEventListener('input', () => {
      selectEl.value = '';
      renderList();
    });

    wrap.appendChild(input);
    selectEl.parentNode.insertBefore(wrap, selectEl.nextSibling);
  }

  function ensureOption(selectEl, value, text) {
    for (let i = 0; i < selectEl.options.length; i++) {
      if (String(selectEl.options[i].value) === String(value)) return;
    }
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = text;
    selectEl.appendChild(opt);
  }

  function prependEmptyOption(selectEl, label) {
    if (!selectEl) return;
    if (!selectEl.options.length || selectEl.options[0].value !== '') {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = label || '-- اختر --';
      selectEl.insertBefore(opt, selectEl.firstChild);
    }
    selectEl.value = '';
  }

  // --- تبديل نقد / آجل ---
  window.mpTogglePay = function (btn) {
    const isCash = btn.dataset.pay === 'cash';
    btn.dataset.pay = isCash ? 'credit' : 'cash';
    btn.classList.toggle('cash', !isCash);
    btn.classList.toggle('credit', isCash);
    btn.textContent = isCash ? 'آجل' : 'نقد';
    if (typeof recalcInvoice === 'function') recalcInvoice();
  };

  // --- ربط فاتورة البيع الجديدة ---
  const origOpenNewInvoice = window.openNewInvoice;
  window.openNewInvoice = function () {
    origOpenNewInvoice();
    const gSel = document.getElementById('invGrower');
    prependEmptyOption(gSel, '-- اختر الرعوي --');
    initSmartSelect(gSel, 'grower', 'ابحث عن الرعوي...', false);
  };

  window.addInvoiceLine = function () {
    const buyers = (partiesCache || []).filter(p => p.party_type === 'buyer' || p.party_type === 'both');
    const buyerOpts = '<option value="">-- اختر --</option>' +
      buyers.map(b => `<option value="${b.id}">${esc(b.full_name)}</option>`).join('');
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>
        <select class="ln-buyer">${buyerOpts}</select>
        <button type="button" class="mp-pay-toggle credit" data-pay="credit" onclick="mpTogglePay(this)">آجل</button>
      </td>
      <td><input type="number" step="0.5" class="ln-qty" value="1" oninput="recalcInvoice()"></td>
      <td><input type="number" class="ln-price" value="0" oninput="recalcInvoice()"></td>
      <td class="ln-total-cell ln-total">0</td>
      <td><button type="button" class="inv-del" onclick="removeInvoiceLine(this)">✕</button></td>
    `;
    document.getElementById('invLinesBody').appendChild(tr);
    initSmartSelect(tr.querySelector('.ln-buyer'), 'buyer', 'اسم المقوت...', true);
    recalcInvoice();
  };

  const origRecalc = window.recalcInvoice;
  window.recalcInvoice = function () {
    origRecalc();
    let cashSum = 0, creditSum = 0;
    document.querySelectorAll('#invLinesBody tr').forEach(tr => {
      const qty = parseFloat(tr.querySelector('.ln-qty').value) || 0;
      const price = parseFloat(tr.querySelector('.ln-price').value) || 0;
      const tot = Math.round(qty * price);
      const pay = tr.querySelector('.mp-pay-toggle')?.dataset.pay || 'credit';
      if (pay === 'cash') cashSum += tot; else creditSum += tot;
    });
    const grossEl = document.getElementById('sumGross');
    if (grossEl) {
      const row = grossEl.closest('.summary-row');
      let split = document.getElementById('mpSplitLine');
      if (!split && row) {
        split = document.createElement('div');
        split.id = 'mpSplitLine';
        split.className = 'mp-split-line';
        row.parentNode.insertBefore(split, row.nextSibling);
      }
      if (split) {
        split.innerHTML = `<span>نقد (للصندوق): <strong style="color:#065F46">${fmt(cashSum)}</strong></span>` +
                          `<span>آجل (للحساب): <strong style="color:#92400E">${fmt(creditSum)}</strong></span>`;
      }
    }
  };

  // --- حفظ الفاتورة مع دعم النقد والآجل ---
  window.saveInvoice = function () {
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

    if (!growerId || lines.length === 0) return toast('اختر الرعوي وأضف سطر بيع صحيح لمقوت');
    const comm = Math.round(gross * (rate / 100));
    if (comm + marketExp + advDed > gross) return toast('مجموع الخصومات يتجاوز إجمالي المبيعات');
    const netGrower = gross - comm - marketExp - advDed;

    const invNo = genSeqNo('INV', 'sales_invoices', 'invoice_no');
    const entryNo = genSeqNo('JE', 'journal_entries', 'entry_no');
    const fyId = currentFY ? currentFY.id : null;

    const stmts = [{
      sql: `INSERT INTO sales_invoices (invoice_no, invoice_date, grower_id, status, notes, posted_at, fiscal_year_id)
            VALUES (?,?,?,'posted',?,datetime('now'),?)`,
      params: [invNo, date, growerId, notes, fyId]
    }];

    let remComm = comm, remExp = marketExp, remAdv = advDed;
    lines.forEach(l => {
      let avail = l.lineGross;
      const lc = Math.min(avail, remComm); avail -= lc; remComm -= lc;
      const le = Math.min(avail, remExp);  avail -= le; remExp -= le;
      const la = Math.min(avail, remAdv);  avail -= la; remAdv -= la;
      stmts.push({
        sql: `INSERT INTO sales_lines (invoice_id, line_no, buyer_id, item_description, quantity, unit_name, unit_price_minor, gross_amount_minor, commission_rate, commission_amount_minor, market_expense_minor, grower_advance_deduction_minor, net_grower_due_minor, payment_type)
              VALUES (?,?,?,'',?,?,?,?,?,?,?,?,?,?)`,
        params: ['$REF_0', l.lineNo, l.buyerId, String(l.qty), defaultUnit, l.price, l.lineGross, rate, lc, le, la, avail, l.payType]
      });
    });

    const jeRef = '$REF_' + (1 + lines.length);
    stmts.push({
      sql: `INSERT INTO journal_entries (entry_no, entry_date, source_type, source_id, description, status, fiscal_year_id)
            VALUES (?,?,'sales_invoice',?,?,'posted',?)`,
      params: [entryNo, date, '$REF_0', 'فاتورة بيع ' + invNo, fyId]
    });

    lines.forEach(l => {
      if (l.payType === 'cash') {
        stmts.push({
          sql: `INSERT INTO journal_lines (journal_entry_id, account_id, party_id, description, debit_minor, credit_minor) VALUES (?,?,NULL,?,?,0)`,
          params: [jeRef, accountsMap['1000'], 'مبيعات نقد ' + invNo + ' - ' + l.buyerName, l.lineGross]
        });
      } else {
        stmts.push({
          sql: `INSERT INTO journal_lines (journal_entry_id, account_id, party_id, description, debit_minor, credit_minor) VALUES (?,?,?,?,?,0)`,
          params: [jeRef, accountsMap['1100'], l.buyerId, 'مشتريات ' + invNo, l.lineGross]
        });
      }
    });

    if (netGrower > 0) stmts.push({ sql: `INSERT INTO journal_lines (journal_entry_id, account_id, party_id, description, debit_minor, credit_minor) VALUES (?,?,?,?,0,?)`, params: [jeRef, accountsMap['2000'], growerId, 'صافي مستحقات ' + invNo, netGrower] });
    if (comm > 0) stmts.push({ sql: `INSERT INTO journal_lines (journal_entry_id, account_id, party_id, description, debit_minor, credit_minor) VALUES (?,?,NULL,?,0,?)`, params: [jeRef, accountsMap['4000'], 'إيراد صلحة ' + invNo, comm] });
    if (marketExp > 0) stmts.push({ sql: `INSERT INTO journal_lines (journal_entry_id, account_id, party_id, description, debit_minor, credit_minor) VALUES (?,?,NULL,?,0,?)`, params: [jeRef, accountsMap['2100'], 'مصاريف سوق ' + invNo, marketExp] });
    if (advDed > 0) stmts.push({ sql: `INSERT INTO journal_lines (journal_entry_id, account_id, party_id, description, debit_minor, credit_minor) VALUES (?,?,?,?,0,?)`, params: [jeRef, accountsMap['1200'], growerId, 'استرداد سلفة ' + invNo, advDed] });

    const res = dbTx(stmts);
    if (!res.ok) return toast('فشل الحفظ: ' + res.error);
    toast('تم حفظ وترحيل الفاتورة ' + invNo);
    switchTab('home');
  };

  // --- تفاصيل فاتورة الرعوي مع شارة نقد / آجل ---
  window.openInvoiceDetails = function (invoiceId) {
    const hRes = dbQuery(`
      SELECT si.invoice_no, si.invoice_date, si.status, si.notes, p.full_name AS grower_name, p.phone AS grower_phone
      FROM sales_invoices si JOIN parties p ON p.id = si.grower_id WHERE si.id = ? LIMIT 1
    `, [invoiceId]);
    if (!hRes.ok || !hRes.rows.length) return toast('تعذر فتح الفاتورة');
    const h = hRes.rows[0];

    const lRes = dbQuery(`
      SELECT sl.quantity, sl.unit_price_minor, sl.gross_amount_minor, sl.commission_amount_minor,
             sl.market_expense_minor, sl.grower_advance_deduction_minor, sl.net_grower_due_minor,
             COALESCE(sl.payment_type, 'credit') AS payment_type, p.full_name AS buyer_name
      FROM sales_lines sl JOIN parties p ON p.id = sl.buyer_id
      WHERE sl.invoice_id = ? ORDER BY sl.line_no ASC
    `, [invoiceId]);
    const lines = lRes.ok ? lRes.rows : [];

    let gross = 0, comm = 0, exp = 0, adv = 0, net = 0, cashTot = 0, creditTot = 0;
    lines.forEach(l => {
      const g = Number(l.gross_amount_minor || 0);
      gross += g;
      if (l.payment_type === 'cash') cashTot += g; else creditTot += g;
      comm += Number(l.commission_amount_minor || 0);
      exp += Number(l.market_expense_minor || 0);
      adv += Number(l.grower_advance_deduction_minor || 0);
      net += Number(l.net_grower_due_minor || 0);
    });

    const linesText = lines.map(l =>
      `- ${l.buyer_name} (${l.payment_type === 'cash' ? 'نقد' : 'آجل'}): ${l.quantity} × ${fmt(l.unit_price_minor)} = ${fmt(l.gross_amount_minor)} ر.ي`
    ).join('\n');

    const shareText = [
      `*فاتورة بيع - المصلح برو*` + (h.status !== 'posted' ? ' (ملغاة)' : ''),
      `رقم الفاتورة: ${h.invoice_no}`,
      `التاريخ: ${h.invoice_date}`,
      `الرعوي: ${h.grower_name}`,
      `----------------`,
      linesText,
      `----------------`,
      `الإجمالي: ${fmt(gross)} ر.ي`,
      comm > 0 ? `الصلحة: ${fmt(comm)} ر.ي` : '',
      exp > 0 ? `مصاريف السوق: ${fmt(exp)} ر.ي` : '',
      adv > 0 ? `خصم السلفة: ${fmt(adv)} ر.ي` : '',
      `*صافي حق الرعوي: ${fmt(net)} ر.ي*`,
      h.notes ? `ملاحظات: ${h.notes}` : ''
    ].filter(Boolean).join('\n');

    currentShare = { phone: h.grower_phone || '', text: shareText, invId: invoiceId, invNo: h.invoice_no };

    const rowsHtml = lines.map(l => {
      const isCash = l.payment_type === 'cash';
      return `
        <tr>
          <td style="text-align:right;padding:6px 5px;font-size:12px">
            ${esc(l.buyer_name)} <span class="mp-badge-pay ${isCash ? 'cash' : 'credit'}">${isCash ? 'نقد' : 'آجل'}</span>
          </td>
          <td style="font-size:12px">${esc(l.quantity)}</td>
          <td style="font-size:12px;direction:ltr">${fmt(l.unit_price_minor)}</td>
          <td class="ln-total-cell">${fmt(l.gross_amount_minor)}</td>
        </tr>
      `;
    }).join('');

    const cancelBtn = h.status === 'posted'
      ? `<button class="btn btn-outline" style="margin-top:10px;border-color:var(--danger);color:var(--danger)" onclick="confirmReverseInvoice()">إلغاء الفاتورة (قيد عكسي)</button>`
      : `<div class="badge closed" style="display:block;text-align:center;margin-top:10px;padding:8px">تم إلغاء هذه الفاتورة بقيد عكسي</div>`;

    openModal('تفاصيل الفاتورة ' + h.invoice_no, `
      <div class="card" style="padding:10px 12px;font-size:13px;line-height:1.7">
        <div><strong>الرعوي:</strong> ${esc(h.grower_name)}</div>
        <div><strong>التاريخ:</strong> ${esc(h.invoice_date)}</div>
        ${h.grower_phone ? `<div><strong>الهاتف:</strong> <span dir="ltr">${esc(h.grower_phone)}</span></div>` : ''}
      </div>
      <div class="inv-table-wrap">
        <table class="inv-table">
          <thead><tr><th style="width:44%">المقوت</th><th style="width:15%">الكمية</th><th style="width:19%">السعر</th><th style="width:22%">الإجمالي</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      <div class="summary-box">
        <div class="summary-row"><span>إجمالي المبيعات</span><strong>${fmt(gross)} ر.ي</strong></div>
        <div class="mp-split-line"><span>نقد: <strong>${fmt(cashTot)}</strong></span><span>آجل: <strong>${fmt(creditTot)}</strong></span></div>
        <div class="summary-row"><span>الصلحة</span><strong>${fmt(comm)} ر.ي</strong></div>
        <div class="summary-row"><span>مصاريف السوق</span><strong>${fmt(exp)} ر.ي</strong></div>
        <div class="summary-row"><span>خصم السلفة</span><strong>${fmt(adv)} ر.ي</strong></div>
        <div class="summary-row total"><span>صافي حق الرعوي</span><span>${fmt(net)} ر.ي</span></div>
      </div>
      <div class="row-3">
        <button class="btn btn-wa" onclick="doShare('wa')">واتساب</button>
        <button class="btn btn-sms" onclick="doShare('sms')">رسالة نصية</button>
        <button class="btn btn-copy" onclick="doShare('copy')">نسخ</button>
      </div>
      ${cancelBtn}
    `);
  };

  // --- فواتير المقوتين اليومية التجميعية ---
  function injectInvoiceModePills() {
    const scr = document.getElementById('screen-invoices');
    if (!scr || document.getElementById('mpInvModePills')) return;
    const pills = document.createElement('div');
    pills.id = 'mpInvModePills';
    pills.className = 'pills';
    pills.innerHTML = `
      <button class="pill active" id="mp-pill-inv-grower" onclick="mpSetInvMode('grower')">فواتير الرعاة</button>
      <button class="pill" id="mp-pill-inv-buyer" onclick="mpSetInvMode('buyer')">فواتير المقوتين (يومي)</button>
    `;
    const head = scr.querySelector('.section-head');
    if (head && head.nextSibling) scr.insertBefore(pills, head.nextSibling);
    else scr.prepend(pills);
  }

  window.mpSetInvMode = function (mode) {
    invViewMode = mode;
    document.getElementById('mp-pill-inv-grower')?.classList.toggle('active', mode === 'grower');
    document.getElementById('mp-pill-inv-buyer')?.classList.toggle('active', mode === 'buyer');
    const search = document.getElementById('invoiceSearch');
    if (search) {
      search.placeholder = mode === 'buyer'
        ? 'بحث باسم المقوت أو التاريخ (YYYY-MM-DD)...'
        : 'بحث برقم الفاتورة أو اسم الرعوي...';
    }
    loadInvoices(true);
  };

  const origLoadInvoices = window.loadInvoices;
  window.loadInvoices = function (reset) {
    injectInvoiceModePills();
    if (invViewMode === 'grower') return origLoadInvoices(reset);

    const q = '%' + (document.getElementById('invoiceSearch').value || '').trim() + '%';
    const fyId = currentFY ? currentFY.id : 0;
    const res = dbQuery(`
      SELECT si.invoice_date, sl.buyer_id, p.full_name AS buyer_name,
             COUNT(sl.id) AS line_count,
             COALESCE(SUM(sl.gross_amount_minor), 0) AS total_gross,
             COALESCE(SUM(CASE WHEN COALESCE(sl.payment_type,'credit') = 'cash' THEN sl.gross_amount_minor ELSE 0 END), 0) AS total_cash
      FROM sales_lines sl
      JOIN sales_invoices si ON si.id = sl.invoice_id
      JOIN parties p ON p.id = sl.buyer_id
      WHERE si.fiscal_year_id = ? AND si.status = 'posted'
        AND (p.full_name LIKE ? OR si.invoice_date LIKE ?)
      GROUP BY sl.buyer_id, si.invoice_date
      ORDER BY si.invoice_date DESC, p.full_name ASC
      LIMIT 60
    `, [fyId, q, q]);

    const box = document.getElementById('invoicesList');
    document.getElementById('invoicesMoreBtn').style.display = 'none';
    if (!res.ok || !res.rows.length) {
      box.innerHTML = '<div class="card empty">لا توجد مشتريات مقوتين مسجلة بعد.</div>';
      return;
    }
    box.innerHTML = res.rows.map(r => {
      const credit = Number(r.total_gross) - Number(r.total_cash);
      return `
        <div class="list-item" onclick="openBuyerDailyInvoice(${r.buyer_id}, '${esc(r.invoice_date)}')">
          <div>
            <div class="title">${esc(r.buyer_name)} <span class="badge">${r.line_count} عمليات</span></div>
            <div class="sub">${esc(r.invoice_date)} — نقد: ${fmt(r.total_cash)} | آجل: ${fmt(credit)}</div>
          </div>
          <div class="amt neutral">${fmt(r.total_gross)} ر.ي</div>
        </div>
      `;
    }).join('');
  };

  window.openBuyerDailyInvoice = function (buyerId, date) {
    const pRes = dbQuery('SELECT full_name, phone FROM parties WHERE id = ? LIMIT 1', [buyerId]);
    if (!pRes.ok || !pRes.rows.length) return toast('تعذر فتح فاتورة المقوت');
    const buyer = pRes.rows[0];

    const lRes = dbQuery(`
      SELECT si.invoice_no, g.full_name AS grower_name, sl.quantity, sl.unit_price_minor,
             sl.gross_amount_minor, COALESCE(sl.payment_type, 'credit') AS payment_type
      FROM sales_lines sl
      JOIN sales_invoices si ON si.id = sl.invoice_id
      JOIN parties g ON g.id = si.grower_id
      WHERE sl.buyer_id = ? AND si.invoice_date = ? AND si.status = 'posted'
      ORDER BY si.id ASC, sl.line_no ASC
    `, [buyerId, date]);
    const lines = lRes.ok ? lRes.rows : [];
    if (!lines.length) return toast('لا توجد مشتريات لهذا اليوم');

    let gross = 0, cashTot = 0, creditTot = 0;
    lines.forEach(l => {
      const g = Number(l.gross_amount_minor || 0);
      gross += g;
      if (l.payment_type === 'cash') cashTot += g; else creditTot += g;
    });

    const linesText = lines.map(l =>
      `- من ${l.grower_name} (${l.payment_type === 'cash' ? 'نقد' : 'آجل'}): ${l.quantity} × ${fmt(l.unit_price_minor)} = ${fmt(l.gross_amount_minor)} ر.ي`
    ).join('\n');

    const shareText = [
      `*فاتورة مشتريات يومية - المصلح برو*`,
      `المقوت: ${buyer.full_name}`,
      `التاريخ: ${date}`,
      `----------------`,
      linesText,
      `----------------`,
      `إجمالي المشتريات: ${fmt(gross)} ر.ي`,
      cashTot > 0 ? `المدفوع نقداً: ${fmt(cashTot)} ر.ي` : '',
      `*الصافي الآجل (على الحساب): ${fmt(creditTot)} ر.ي*`
    ].filter(Boolean).join('\n');

    currentShare = { phone: buyer.phone || '', text: shareText, invId: 0, invNo: 'BUY-' + date };

    const rowsHtml = lines.map(l => {
      const isCash = l.payment_type === 'cash';
      return `
        <tr>
          <td style="text-align:right;padding:6px 5px;font-size:12px">
            ${esc(l.grower_name)} <span class="mp-badge-pay ${isCash ? 'cash' : 'credit'}">${isCash ? 'نقد' : 'آجل'}</span>
          </td>
          <td style="font-size:12px">${esc(l.quantity)}</td>
          <td style="font-size:12px;direction:ltr">${fmt(l.unit_price_minor)}</td>
          <td class="ln-total-cell">${fmt(l.gross_amount_minor)}</td>
        </tr>
      `;
    }).join('');

    openModal('فاتورة المقوت اليومية', `
      <div class="card" style="padding:10px 12px;font-size:13px;line-height:1.7">
        <div><strong>المقوت:</strong> ${esc(buyer.full_name)}</div>
        <div><strong>التاريخ:</strong> ${esc(date)}</div>
        <div><strong>عدد العمليات:</strong> ${lines.length}</div>
        ${buyer.phone ? `<div><strong>الهاتف:</strong> <span dir="ltr">${esc(buyer.phone)}</span></div>` : ''}
      </div>
      <div class="inv-table-wrap">
        <table class="inv-table">
          <thead><tr><th style="width:44%">الرعوي</th><th style="width:15%">الكمية</th><th style="width:19%">السعر</th><th style="width:22%">الإجمالي</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      <div class="summary-box">
        <div class="summary-row"><span>إجمالي المشتريات</span><strong>${fmt(gross)} ر.ي</strong></div>
        <div class="summary-row"><span>المدفوع نقداً</span><strong style="color:#065F46">${fmt(cashTot)} ر.ي</strong></div>
        <div class="summary-row total"><span>الصافي الآجل (على الحساب)</span><span>${fmt(creditTot)} ر.ي</span></div>
      </div>
      <div class="row-3">
        <button class="btn btn-wa" onclick="doShare('wa')">واتساب</button>
        <button class="btn btn-sms" onclick="doShare('sms')">رسالة نصية</button>
        <button class="btn btn-copy" onclick="doShare('copy')">نسخ</button>
      </div>
    `);
  };

  // --- ربط البحث الذكي ببقية الشاشات ---
  const origOpenVoucher = window.openVoucher;
  window.openVoucher = function (type) {
    origOpenVoucher(type);
    const sel = document.getElementById('vParty');
    if (sel) {
      prependEmptyOption(sel, '-- اختر --');
      initSmartSelect(sel, type === 'receipt' ? 'buyer' : 'grower', type === 'receipt' ? 'ابحث عن المقوت...' : 'ابحث عن الرعوي...', false);
    }
  };

  const origOpenAdvance = window.openAdvance;
  window.openAdvance = function () {
    origOpenAdvance();
    const sel = document.getElementById('advParty');
    if (sel) {
      prependEmptyOption(sel, '-- اختر الرعوي --');
      initSmartSelect(sel, 'grower', 'ابحث عن الرعوي...', false);
    }
  };

  const origToggleOb = window.toggleObParty;
  window.toggleObParty = function () {
    origToggleOb();
    const type = document.getElementById('obType')?.value;
    const sel = document.getElementById('obParty');
    if (sel && type && type !== 'cash') {
      prependEmptyOption(sel, '-- اختر --');
      initSmartSelect(sel, type === 'buyer' ? 'buyer' : 'grower', 'ابحث بالاسم...', false);
    }
  };

  injectMarketStyles();
})();
