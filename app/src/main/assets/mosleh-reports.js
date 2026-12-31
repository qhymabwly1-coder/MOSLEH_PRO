(function () {
  'use strict';

  let repType = 'daily_summary';
  let repMode = 'summary'; // 'summary' | 'detail'
  let repFrom = todayISO();
  let repTo = todayISO();
  let repPartyId = '';
  let lastReportHtml = '';
  let lastReportTitle = '';
  let lastReportText = '';

  const getCur = () => (window.MoslehSettings ? (window.MoslehSettings.get().currency || 'ر.ي') : 'ر.ي');

  function injectReportStyles() {
    if (document.getElementById('mp-rep-styles')) return;
    const css = `
      #mp-reports-modal {
        position: fixed; inset: 0; z-index: 99980; background: #FBF9F5;
        display: none; flex-direction: column; direction: rtl;
        font-family: system-ui, Tahoma, Arial, sans-serif;
      }
      #mp-reports-modal.open { display: flex; }
      .mpr-hdr {
        background: #063523; color: #fff; padding: 13px 14px;
        display: flex; align-items: center; justify-content: space-between;
        border-bottom: 2px solid #D4AF37; flex-shrink: 0;
      }
      .mpr-hdr h2 { margin: 0; font-size: 17px; color: #F3E5AB; }
      .mpr-btn {
        background: rgba(255,255,255,0.14); color: #fff; border: 1px solid rgba(212,175,55,0.45);
        border-radius: 9px; padding: 6px 11px; font-size: 13px; font-weight: 700; cursor: pointer;
      }
      .mpr-body { flex: 1; overflow-y: auto; padding: 12px 12px 32px; -webkit-overflow-scrolling: touch; }
      .mpr-bar {
        background: #fff; border: 1px solid #E5E0D5; border-radius: 14px;
        padding: 10px; margin-bottom: 12px; display: flex; flex-direction: column; gap: 8px;
      }
      .mpr-row { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
      .mpr-chip {
        padding: 5px 10px; border-radius: 999px; border: 1px solid #D8D2C5;
        background: #FBF9F5; font-size: 11.5px; font-weight: 700; color: #3D4F47; cursor: pointer;
      }
      .mpr-chip.active { background: #0A4D34; color: #F3E5AB; border-color: #0A4D34; }
      .mpr-sel, .mpr-dt {
        padding: 7px 9px; border: 1px solid #D8D2C5; border-radius: 9px;
        font-size: 12.5px; background: #fff; color: #1B2A24; flex: 1; min-width: 110px;
      }
      .mpr-grp-title { font-size: 12px; font-weight: 800; color: #0A4D34; margin: 10px 2px 6px; }
      .mpr-tbl-wrap {
        background: #fff; border: 1px solid #E5E0D5; border-radius: 12px;
        overflow-x: auto; margin-bottom: 12px;
      }
      .mpr-tbl { width: 100%; border-collapse: collapse; font-size: 12px; min-width: 320px; }
      .mpr-tbl th { background: #063523; color: #F3E5AB; padding: 8px 6px; text-align: center; white-space: nowrap; }
      .mpr-tbl td { padding: 7px 6px; border-top: 1px solid #EFECE3; text-align: center; }
      .mpr-tbl td.r { text-align: right; }
      .mpr-tbl tr.tot-row td { background: #EEF6F2; font-weight: 800; color: #063523; border-top: 1.5px solid #063523; }
      .mpr-kpi-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px; }
      .mpr-kpi { background: #fff; border: 1px solid #E5E0D5; border-radius: 12px; padding: 10px; text-align: center; }
      .mpr-kpi small { display: block; font-size: 11px; color: #5C6F66; }
      .mpr-kpi strong { font-size: 15px; color: #063523; direction: ltr; display: inline-block; margin-top: 3px; }
    `;
    const st = document.createElement('style');
    st.id = 'mp-rep-styles';
    st.textContent = css;
    document.head.appendChild(st);
  }

  function injectReportModal() {
    if (document.getElementById('mp-reports-modal')) return;
    const div = document.createElement('div');
    div.id = 'mp-reports-modal';
    div.innerHTML = `
      <div class="mpr-hdr">
        <button type="button" class="mpr-btn" id="mpr-close">✕ إغلاق</button>
        <h2>📊 التقارير المالية</h2>
        <div style="display:flex;gap:6px">
          <button type="button" class="mpr-btn" id="mpr-print">🖨️ PDF</button>
          <button type="button" class="mpr-btn" id="mpr-share">💬</button>
        </div>
      </div>
      <div class="mpr-body">
        <div class="mpr-bar">
          <select class="mpr-sel" id="mpr-type">
            <optgroup label="1. الحسابات والأرصدة">
              <option value="party_stmt">كشف حساب طرف (برصيد تراكمي)</option>
              <option value="buyers_bal">أرصدة المقوتين (ذمم لك)</option>
              <option value="growers_bal">مستحقات الرعاة (عليك)</option>
              <option value="grower_settle">تصفية الرعوي الشاملة</option>
            </optgroup>
            <optgroup label="2. الصندوق واليومية">
              <option value="daily_summary" selected>ملخص اليومية (إغلاق اليوم)</option>
              <option value="cash_flow">حركة الصندوق</option>
            </optgroup>
            <optgroup label="3. المبيعات وإيراد الصلحة">
              <option value="sales_rep">تقرير المبيعات</option>
              <option value="comm_rep">تقرير إيراد الصلحة (الأرباح)</option>
              <option value="adv_rep">تقرير سلف الرعاة</option>
            </optgroup>
            <optgroup label="4. التقارير الختامية">
              <option value="trial_bal">ميزان المراجعة</option>
              <option value="journal_rep">دفتر اليومية العام</option>
              <option value="income_rep">قائمة الدخل والمركز المالي</option>
            </optgroup>
          </select>

          <select class="mpr-sel" id="mpr-party" style="display:none"></select>

          <div class="mpr-row">
            <button type="button" class="mpr-chip active" data-rng="today">اليوم</button>
            <button type="button" class="mpr-chip" data-rng="week">الأسبوع</button>
            <button type="button" class="mpr-chip" data-rng="month">الشهر</button>
            <button type="button" class="mpr-chip" data-rng="year">السنة</button>
            <span style="flex:1"></span>
            <button type="button" class="mpr-chip active" id="mpr-mode-btn">إجمالي</button>
          </div>
          <div class="mpr-row">
            <input type="date" class="mpr-dt" id="mpr-from">
            <span style="font-size:12px">إلى</span>
            <input type="date" class="mpr-dt" id="mpr-to">
          </div>
        </div>
        <div id="mpr-output"></div>
      </div>
    `;
    document.body.appendChild(div);

    document.getElementById('mpr-close').onclick = () => div.classList.remove('open');
    document.getElementById('mpr-type').onchange = (e) => { repType = e.target.value; syncPartySelect(); runReport(); };
    document.getElementById('mpr-party').onchange = (e) => { repPartyId = e.target.value; runReport(); };
    document.getElementById('mpr-from').onchange = (e) => { repFrom = e.target.value; runReport(); };
    document.getElementById('mpr-to').onchange = (e) => { repTo = e.target.value; runReport(); };
    document.getElementById('mpr-mode-btn').onclick = (e) => {
      repMode = repMode === 'summary' ? 'detail' : 'summary';
      e.target.textContent = repMode === 'detail' ? 'مفصّل' : 'إجمالي';
      runReport();
    };
    div.querySelectorAll('[data-rng]').forEach(btn => {
      btn.onclick = () => {
        div.querySelectorAll('[data-rng]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        setRange(btn.dataset.rng);
        runReport();
      };
    });
    document.getElementById('mpr-print').onclick = () => {
      if (window.moslehPrintHtml && window.moslehBuildDocHtml) {
        const full = window.moslehBuildDocHtml({ docTitle: lastReportTitle, printHtml: lastReportHtml }, false);
        window.moslehPrintHtml(full, 'Mosleh_Report', false);
      }
    };
    document.getElementById('mpr-share').onclick = () => {
      if (window.openMoslehShare) {
        window.openMoslehShare({
          modalTitle: 'مشاركة التقرير', docTitle: lastReportTitle,
          text: lastReportText || lastReportTitle, printHtml: lastReportHtml, jobName: 'Mosleh_Report'
        });
      }
    };
  }

  function setRange(rng) {
    const now = new Date();
    const to = todayISO();
    let from = to;
    if (rng === 'week') { const d = new Date(now); d.setDate(d.getDate() - 6); from = d.toISOString().slice(0, 10); }
    else if (rng === 'month') { from = to.slice(0, 7) + '-01'; }
    else if (rng === 'year') { from = (currentFY ? currentFY.start_date : to.slice(0, 4) + '-01-01'); }
    repFrom = from; repTo = to;
    document.getElementById('mpr-from').value = from;
    document.getElementById('mpr-to').value = to;
  }

  function syncPartySelect() {
    const sel = document.getElementById('mpr-party');
    if (repType !== 'party_stmt' && repType !== 'grower_settle') { sel.style.display = 'none'; return; }
    if (typeof loadPartiesCache === 'function') loadPartiesCache();
    const list = (partiesCache || []).filter(p => repType === 'grower_settle' ? (p.party_type !== 'buyer') : true);
    sel.innerHTML = '<option value="">-- اختر الطرف --</option>' + list.map(p => `<option value="${p.id}">${esc(p.full_name)}</option>`).join('');
    if (repPartyId) sel.value = repPartyId;
    sel.style.display = 'block';
  }

  function runReport() {
    const out = document.getElementById('mpr-output');
    const cur = getCur();
    const fyId = currentFY ? currentFY.id : 0;
    const selEl = document.getElementById('mpr-type');
    lastReportTitle = selEl.options[selEl.selectedIndex].textContent + ` (${repFrom} إلى ${repTo})`;
    let html = '';
    let txt = `*${lastReportTitle}*\n`;

    if (repType === 'daily_summary') {
      const s = dbQuery(`SELECT COUNT(DISTINCT si.id) AS cnt, COALESCE(SUM(sl.gross_amount_minor),0) AS gross, COALESCE(SUM(CASE WHEN COALESCE(sl.payment_type,'credit')='cash' THEN sl.gross_amount_minor ELSE 0 END),0) AS cash, COALESCE(SUM(sl.commission_amount_minor),0) AS comm FROM sales_invoices si LEFT JOIN sales_lines sl ON sl.invoice_id=si.id WHERE si.status='posted' AND si.invoice_date BETWEEN ? AND ?`, [repFrom, repTo]).rows[0] || {};
      const rec = (dbQuery(`SELECT COALESCE(SUM(amount_minor),0) AS t FROM receipts WHERE status='posted' AND receipt_date BETWEEN ? AND ?`, [repFrom, repTo]).rows[0] || {}).t || 0;
      const pay = (dbQuery(`SELECT COALESCE(SUM(amount_minor),0) AS t FROM payments WHERE status='posted' AND payment_date BETWEEN ? AND ?`, [repFrom, repTo]).rows[0] || {}).t || 0;
      const adv = (dbQuery(`SELECT COALESCE(SUM(amount_minor),0) AS t FROM grower_advances WHERE advance_date BETWEEN ? AND ?`, [repFrom, repTo]).rows[0] || {}).t || 0;
      html = `<div class="mpr-kpi-grid">
        <div class="mpr-kpi"><small>عدد الفواتير</small><strong>${s.cnt || 0}</strong></div>
        <div class="mpr-kpi"><small>إجمالي المبيعات</small><strong>${fmt(s.gross)} ${cur}</strong></div>
        <div class="mpr-kpi"><small>مبيعات نقد</small><strong>${fmt(s.cash)} ${cur}</strong></div>
        <div class="mpr-kpi"><small>مبيعات آجل</small><strong>${fmt((s.gross || 0) - (s.cash || 0))} ${cur}</strong></div>
        <div class="mpr-kpi"><small>سندات القبض</small><strong>${fmt(rec)} ${cur}</strong></div>
        <div class="mpr-kpi"><small>سندات الصرف</small><strong>${fmt(pay)} ${cur}</strong></div>
        <div class="mpr-kpi"><small>سلف الرعاة</small><strong>${fmt(adv)} ${cur}</strong></div>
        <div class="mpr-kpi"><small>إيراد الصلحة</small><strong style="color:#B08D26">${fmt(s.comm)} ${cur}</strong></div>
      </div>`;
      txt += `الفواتير: ${s.cnt || 0}\nالمبيعات: ${fmt(s.gross)} ${cur} (نقد: ${fmt(s.cash)} | آجل: ${fmt((s.gross || 0) - (s.cash || 0))})\nالقبض: ${fmt(rec)} ${cur}\nالصرف: ${fmt(pay)} ${cur}\nالسلف: ${fmt(adv)} ${cur}\nالصلحة: ${fmt(s.comm)} ${cur}`;
    } else if (repType === 'buyers_bal' || repType === 'growers_bal') {
      const isB = repType === 'buyers_bal';
      const accId = isB ? (accountsMap['1100'] || 0) : (accountsMap['2000'] || 0);
      const expr = isB ? 'jl.debit_minor - jl.credit_minor' : 'jl.credit_minor - jl.debit_minor';
      const rows = dbQuery(`SELECT p.full_name, COALESCE(SUM(${expr}),0) AS bal FROM parties p JOIN journal_lines jl ON jl.party_id=p.id JOIN journal_entries je ON je.id=jl.journal_entry_id WHERE jl.account_id=? AND je.status='posted' GROUP BY p.id HAVING bal != 0 ORDER BY bal DESC`, [accId]).rows || [];
      let tot = 0;
      const trs = rows.map(r => { tot += +r.bal; txt += `- ${r.full_name}: ${fmt(r.bal)} ${cur}\n`; return `<tr><td class="r">${esc(r.full_name)}</td><td>${fmt(r.bal)}</td></tr>`; }).join('');
      html = `<div class="mpr-tbl-wrap"><table class="mpr-tbl"><thead><tr><th>الاسم</th><th>الرصيد (${cur})</th></tr></thead><tbody>${trs || '<tr><td colspan="2">لا توجد أرصدة</td></tr>'}<tr class="tot-row"><td>الإجمالي</td><td>${fmt(tot)}</td></tr></tbody></table></div>`;
      txt += `*الإجمالي: ${fmt(tot)} ${cur}*`;
    } else if (repType === 'party_stmt') {
      if (!repPartyId) { out.innerHTML = '<div class="empty">اختر الطرف من القائمة أعلاه لعرض كشف حسابه.</div>'; return; }
      const rows = dbQuery(`SELECT je.entry_date, je.description, jl.debit_minor, jl.credit_minor FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id WHERE jl.party_id=? AND je.status='posted' AND je.entry_date BETWEEN ? AND ? ORDER BY je.entry_date ASC, je.id ASC`, [repPartyId, repFrom, repTo]).rows || [];
      let dr = 0, cr = 0, run = 0;
      const trs = rows.map(r => { dr += +r.debit_minor; cr += +r.credit_minor; run += (+r.credit_minor - +r.debit_minor); return `<tr><td>${esc(r.entry_date)}</td><td class="r">${esc(r.description)}</td><td>${fmt(r.debit_minor)}</td><td>${fmt(r.credit_minor)}</td><td>${fmt(run)}</td></tr>`; }).join('');
      html = `<div class="mpr-kpi-grid"><div class="mpr-kpi"><small>إجمالي مدين (عليه)</small><strong>${fmt(dr)} ${cur}</strong></div><div class="mpr-kpi"><small>إجمالي دائن (له)</small><strong>${fmt(cr)} ${cur}</strong></div></div>` +
        (repMode === 'detail' ? `<div class="mpr-tbl-wrap"><table class="mpr-tbl"><thead><tr><th>التاريخ</th><th>البيان</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead><tbody>${trs || '<tr><td colspan="5">لا توجد حركات</td></tr>'}</tbody></table></div>` : `<div class="mpr-kpi"><small>الصافي (له − عليه)</small><strong>${fmt(cr - dr)} ${cur}</strong></div>`);
      txt += `مدين: ${fmt(dr)} ${cur}\nدائن: ${fmt(cr)} ${cur}\nالصافي: ${fmt(cr - dr)} ${cur}`;
    } else if (repType === 'grower_settle') {
      if (!repPartyId) { out.innerHTML = '<div class="empty">اختر الرعوي لعرض ورقة التصفية الشاملة.</div>'; return; }
      const s = dbQuery(`SELECT COALESCE(SUM(sl.gross_amount_minor),0) AS g, COALESCE(SUM(sl.commission_amount_minor),0) AS c, COALESCE(SUM(sl.market_expense_minor),0) AS e FROM sales_lines sl JOIN sales_invoices si ON si.id=sl.invoice_id WHERE si.grower_id=? AND si.status='posted' AND si.invoice_date BETWEEN ? AND ?`, [repPartyId, repFrom, repTo]).rows[0] || {};
      const adv = (dbQuery(`SELECT COALESCE(SUM(amount_minor),0) AS t FROM grower_advances WHERE grower_id=? AND advance_date BETWEEN ? AND ?`, [repPartyId, repFrom, repTo]).rows[0] || {}).t || 0;
      const pay = (dbQuery(`SELECT COALESCE(SUM(amount_minor),0) AS t FROM payments WHERE party_id=? AND status='posted' AND payment_date BETWEEN ? AND ?`, [repPartyId, repFrom, repTo]).rows[0] || {}).t || 0;
      const net = (+s.g || 0) - (+s.c || 0) - (+s.e || 0) - (+adv) - (+pay);
      html = `<div class="summary-box">
        <div class="summary-row"><span>إجمالي المبيعات</span><strong>${fmt(s.g)} ${cur}</strong></div>
        <div class="summary-row"><span>(−) الصلحة / العمولة</span><strong>${fmt(s.c)} ${cur}</strong></div>
        <div class="summary-row"><span>(−) مصاريف السوق</span><strong>${fmt(s.e)} ${cur}</strong></div>
        <div class="summary-row"><span>(−) السلف</span><strong>${fmt(adv)} ${cur}</strong></div>
        <div class="summary-row"><span>(−) سندات الصرف</span><strong>${fmt(pay)} ${cur}</strong></div>
        <div class="summary-row total"><span>الصافي المتبقي للرعوي</span><span>${fmt(net)} ${cur}</span></div>
      </div>`;
      txt += `المبيعات: ${fmt(s.g)}\nالصلحة: -${fmt(s.c)}\nالمصاريف: -${fmt(s.e)}\nالسلف: -${fmt(adv)}\nالصرف: -${fmt(pay)}\n*الصافي: ${fmt(net)} ${cur}*`;
    } else if (repType === 'cash_flow') {
      const cashId = accountsMap['1000'] || 0;
      const open = (dbQuery(`SELECT COALESCE(SUM(jl.debit_minor - jl.credit_minor),0) AS b FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id WHERE jl.account_id=? AND je.status='posted' AND je.entry_date < ?`, [cashId, repFrom]).rows[0] || {}).b || 0;
      const rows = dbQuery(`SELECT je.entry_date, je.description, jl.debit_minor, jl.credit_minor FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id WHERE jl.account_id=? AND je.status='posted' AND je.entry_date BETWEEN ? AND ? ORDER BY je.entry_date, je.id`, [cashId, repFrom, repTo]).rows || [];
      let inS = 0, outS = 0;
      const trs = rows.map(r => { inS += +r.debit_minor; outS += +r.credit_minor; return `<tr><td>${esc(r.entry_date)}</td><td class="r">${esc(r.description)}</td><td>${fmt(r.debit_minor)}</td><td>${fmt(r.credit_minor)}</td></tr>`; }).join('');
      const close = (+open) + inS - outS;
      html = `<div class="summary-box">
        <div class="summary-row"><span>رصيد أول المدة</span><strong>${fmt(open)} ${cur}</strong></div>
        <div class="summary-row"><span>(+) الوارد</span><strong style="color:#0E7A4D">${fmt(inS)} ${cur}</strong></div>
        <div class="summary-row"><span>(−) الصادر</span><strong style="color:#B3261E">${fmt(outS)} ${cur}</strong></div>
        <div class="summary-row total"><span>الرصيد الختامي</span><span>${fmt(close)} ${cur}</span></div>
      </div>` + (repMode === 'detail' ? `<div class="mpr-tbl-wrap"><table class="mpr-tbl"><thead><tr><th>التاريخ</th><th>البيان</th><th>وارد</th><th>صادر</th></tr></thead><tbody>${trs || '<tr><td colspan="4">لا توجد حركات</td></tr>'}</tbody></table></div>` : '');
      txt += `أول المدة: ${fmt(open)}\nوارد: ${fmt(inS)}\nصادر: ${fmt(outS)}\n*الختامي: ${fmt(close)} ${cur}*`;
    } else if (repType === 'sales_rep' || repType === 'comm_rep') {
      const rows = dbQuery(`SELECT si.invoice_date, si.invoice_no, p.full_name, COALESCE(SUM(sl.gross_amount_minor),0) AS g, COALESCE(SUM(sl.commission_amount_minor),0) AS c FROM sales_invoices si JOIN parties p ON p.id=si.grower_id LEFT JOIN sales_lines sl ON sl.invoice_id=si.id WHERE si.status='posted' AND si.invoice_date BETWEEN ? AND ? GROUP BY si.id ORDER BY si.invoice_date DESC`, [repFrom, repTo]).rows || [];
      let tg = 0, tc = 0;
      const trs = rows.map(r => { tg += +r.g; tc += +r.c; return `<tr><td>${esc(r.invoice_date)}</td><td class="r">${esc(r.full_name)}</td><td>${fmt(r.g)}</td><td>${fmt(r.c)}</td></tr>`; }).join('');
      html = `<div class="mpr-kpi-grid"><div class="mpr-kpi"><small>إجمالي المبيعات</small><strong>${fmt(tg)} ${cur}</strong></div><div class="mpr-kpi"><small>إيراد الصلحة</small><strong style="color:#B08D26">${fmt(tc)} ${cur}</strong></div></div>` +
        (repMode === 'detail' ? `<div class="mpr-tbl-wrap"><table class="mpr-tbl"><thead><tr><th>التاريخ</th><th>الرعوي</th><th>المبيعات</th><th>الصلحة</th></tr></thead><tbody>${trs || '<tr><td colspan="4">لا توجد فواتير</td></tr>'}</tbody></table></div>` : '');
      txt += `المبيعات: ${fmt(tg)} ${cur}\nإيراد الصلحة: ${fmt(tc)} ${cur}`;
    } else if (repType === 'adv_rep') {
      const rows = dbQuery(`SELECT a.advance_date, a.advance_no, p.full_name, a.amount_minor, a.status FROM grower_advances a JOIN parties p ON p.id=a.grower_id WHERE a.advance_date BETWEEN ? AND ? ORDER BY a.id DESC`, [repFrom, repTo]).rows || [];
      let tot = 0;
      const trs = rows.map(r => { tot += +r.amount_minor; return `<tr><td>${esc(r.advance_date)}</td><td class="r">${esc(r.full_name)}</td><td>${fmt(r.amount_minor)}</td></tr>`; }).join('');
      html = `<div class="mpr-tbl-wrap"><table class="mpr-tbl"><thead><tr><th>التاريخ</th><th>الرعوي</th><th>المبلغ</th></tr></thead><tbody>${trs || '<tr><td colspan="3">لا توجد سلف</td></tr>'}<tr class="tot-row"><td colspan="2">الإجمالي</td><td>${fmt(tot)}</td></tr></tbody></table></div>`;
      txt += `إجمالي السلف: ${fmt(tot)} ${cur}`;
    } else if (repType === 'trial_bal' || repType === 'income_rep') {
      const rows = dbQuery(`SELECT a.account_code, a.account_name, a.account_type, COALESCE(SUM(jl.debit_minor),0) AS dr, COALESCE(SUM(jl.credit_minor),0) AS cr FROM accounting_accounts a LEFT JOIN journal_lines jl ON jl.account_id=a.id LEFT JOIN journal_entries je ON je.id=jl.journal_entry_id AND je.status='posted' AND je.entry_date <= ? GROUP BY a.id ORDER BY a.account_code`, [repTo]).rows || [];
      let tdr = 0, tcr = 0;
      const trs = rows.filter(r => (+r.dr || +r.cr)).map(r => { tdr += +r.dr; tcr += +r.cr; return `<tr><td>${esc(r.account_code)}</td><td class="r">${esc(r.account_name)}</td><td>${fmt(r.dr)}</td><td>${fmt(r.cr)}</td></tr>`; }).join('');
      html = `<div class="mpr-tbl-wrap"><table class="mpr-tbl"><thead><tr><th>الرمز</th><th>الحساب</th><th>مدين</th><th>دائن</th></tr></thead><tbody>${trs}<tr class="tot-row"><td colspan="2">المجموع</td><td>${fmt(tdr)}</td><td>${fmt(tcr)}</td></tr></tbody></table></div>`;
      txt += `مجموع مدين: ${fmt(tdr)} | مجموع دائن: ${fmt(tcr)} ${cur}`;
    } else if (repType === 'journal_rep') {
      const rows = dbQuery(`SELECT je.entry_date, je.entry_no, je.description, COALESCE(SUM(jl.debit_minor),0) AS amt FROM journal_entries je JOIN journal_lines jl ON jl.journal_entry_id=je.id WHERE je.status='posted' AND je.entry_date BETWEEN ? AND ? GROUP BY je.id ORDER BY je.id DESC LIMIT 100`, [repFrom, repTo]).rows || [];
      const trs = rows.map(r => `<tr><td>${esc(r.entry_date)}</td><td>${esc(r.entry_no)}</td><td class="r">${esc(r.description)}</td><td>${fmt(r.amt)}</td></tr>`).join('');
      html = `<div class="mpr-tbl-wrap"><table class="mpr-tbl"><thead><tr><th>التاريخ</th><th>القيد</th><th>البيان</th><th>المبلغ</th></tr></thead><tbody>${trs || '<tr><td colspan="4">لا توجد قيود</td></tr>'}</tbody></table></div>`;
    }

    lastReportHtml = html;
    lastReportText = txt;
    out.innerHTML = html;
  }

  window.openMoslehReports = function () {
    injectReportStyles();
    injectReportModal();
    setRange('today');
    syncPartySelect();
    runReport();
    document.getElementById('mp-reports-modal').classList.add('open');
  };

  // --- إضافة زر «التقارير المالية» في شاشة الرئيسية وشاشة المزيد ---
  function injectEntryButtons() {
    const more = document.getElementById('screen-more');
    if (more && !document.getElementById('mpRepMoreCard')) {
      const card = document.createElement('div');
      card.className = 'card';
      card.id = 'mpRepMoreCard';
      card.innerHTML = `<div class="section-head" style="margin-top:0"><h2>📊 التقارير المالية والمحاسبية</h2></div>
        <p style="font-size:12px;color:var(--muted);margin:0 0 10px">كشوف الحساب، أرصدة المقوتين والرعاة، تصفية الرعوي، الصندوق، وميزان المراجعة.</p>
        <button class="btn btn-gold" onclick="openMoslehReports()">فتح منظومة التقارير</button>`;
      const head = more.querySelector('.section-head');
      if (head && head.nextSibling) more.insertBefore(card, head.nextSibling);
      else more.prepend(card);
    }
    const home = document.getElementById('screen-home');
    if (home && !document.getElementById('mpRepHomeBtn')) {
      const btn = document.createElement('button');
      btn.id = 'mpRepHomeBtn';
      btn.className = 'btn btn-outline';
      btn.style.marginTop = '12px';
      btn.innerHTML = '📊 عرض التقارير المالية الكاملة';
      btn.onclick = () => openMoslehReports();
      const grid = home.querySelector('.quick-grid');
      if (grid && grid.nextSibling) home.insertBefore(btn, grid.nextSibling);
    }
  }

  const origMore = window.loadMoreScreen;
  window.loadMoreScreen = function () { if (origMore) origMore(); injectEntryButtons(); };
  setTimeout(injectEntryButtons, 300);
})();
