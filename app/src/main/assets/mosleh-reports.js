(function () {
  'use strict';

  let currentReportId = 'dashboard'; // dashboard | daily_summary | cash_flow | grower_dues | grower_settlement | sales_report | commission_report | advances_report | trial_balance | journal_ledger | income_sheet
  let dateFilter = 'today'; // today | week | month | year | custom
  let dateFrom = '';
  let dateTo = '';
  let isDetailed = false;
  let reportSearch = '';
  let activeCategory = 'all'; // all | cash | dues | sales | final

  const AR_MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  const hasNative = () => typeof window.MoslehDB !== 'undefined' && window.MoslehDB !== null;
  const getCfg = () => (window.MoslehSettings ? window.MoslehSettings.get() : { officeName: 'المصلح برو', currency: 'ر.ي', shareApp: 'whatsapp' });
  const getCur = () => getCfg().currency || 'ر.ي';

  function initDates() {
    if (!dateFrom || !dateTo) {
      const today = todayISO();
      dateFrom = today;
      dateTo = today;
    }
  }

  function setDateFilter(filter) {
    dateFilter = filter;
    const today = todayISO();
    if (filter === 'today') {
      dateFrom = today;
      dateTo = today;
    } else if (filter === 'week') {
      const d = new Date();
      d.setDate(d.getDate() - 7);
      dateFrom = d.toISOString().split('T')[0];
      dateTo = today;
    } else if (filter === 'month') {
      dateFrom = today.slice(0, 8) + '01';
      dateTo = today;
    } else if (filter === 'year') {
      dateFrom = today.slice(0, 4) + '-01-01';
      dateTo = today;
    }
    renderActiveReport();
  }

  function injectReportsStyles() {
    if (document.getElementById('mp-rep-styles')) return;
    const st = document.createElement('style');
    st.id = 'mp-rep-styles';
    st.textContent = `
      .mpr-screen { display: flex; flex-direction: column; height: 100%; direction: rtl; background: #FBF9F5 }
      .mpr-hdr { background: linear-gradient(135deg, #063523, #0A4D34); color: #fff; padding: 12px 14px; border-bottom: 2px solid #D4AF37; flex-shrink: 0 }
      .mpr-hdr-top { display: flex; align-items: center; justify-content: space-between; gap: 8px }
      .mpr-title { flex: 1; min-width: 0 }
      .mpr-title h2 { margin: 0; font-size: 16px; color: #F3E5AB; white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
      .mpr-title small { font-size: 11px; color: #CBE4D8; display: block; margin-top: 2px }
      .mpr-hbtn { background: rgba(255, 255, 255, 0.14); color: #fff; border: 1px solid rgba(212, 175, 55, 0.35); border-radius: 9px; padding: 5px 9px; font-size: 12px; font-weight: 700; display: inline-flex; align-items: center; gap: 4px; cursor: pointer }
      .mpr-hbtn:active { background: rgba(255, 255, 255, 0.25) }

      .mpr-filter-sec { background: #fff; border-bottom: 1px solid var(--border); padding: 10px 14px; flex-shrink: 0 }
      .mpr-srch-box { display: flex; align-items: center; background: #F3F1EB; border: 1px solid #D4AF37; border-radius: 10px; padding: 4px 10px; margin-bottom: 8px }
      .mpr-srch-box input { border: none; background: none; flex: 1; font-size: 12.5px; padding: 4px; color: var(--text); outline: none }
      
      .mpr-pills-row { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; -webkit-overflow-scrolling: touch }
      .mpr-pill { padding: 6px 12px; border: 1px solid var(--border); border-radius: 20px; background: #fff; font-size: 11.5px; font-weight: 700; color: var(--text); cursor: pointer; white-space: nowrap }
      .mpr-pill.active { background: #0A4D34; color: #F3E5AB; border-color: #0A4D34 }

      .mpr-dates-row { display: flex; align-items: center; gap: 6px; margin-top: 8px }
      .mpr-dates-row input[type="date"] { flex: 1; padding: 5px 8px; border: 1px solid var(--border); border-radius: 8px; font-size: 11.5px; font-weight: 700; color: var(--text); background: #fff }
      .mpr-toggle { display: inline-flex; background: #EFECE3; border-radius: 8px; padding: 2px; font-size: 11px; font-weight: 700 }
      .mpr-toggle button { border: none; background: none; padding: 4px 8px; border-radius: 6px; font-size: 11px; font-weight: 700; cursor: pointer }
      .mpr-toggle button.active { background: #fff; color: #063523; box-shadow: 0 1px 3px rgba(0,0,0,0.1) }

      .mpr-content { flex: 1; overflow-y: auto; padding: 12px 14px 28px; -webkit-overflow-scrolling: touch }

      /* Category Cards & Grid */
      .mpr-cat-title { font-size: 13.5px; font-weight: 800; color: #063523; margin: 14px 0 8px; display: flex; align-items: center; gap: 6px }
      .mpr-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px }
      .mpr-card { background: #fff; border: 1px solid var(--border); border-radius: 14px; padding: 12px; display: flex; flex-direction: column; gap: 5px; cursor: pointer; box-shadow: 0 2px 6px rgba(10,77,52,0.04); position: relative; overflow: hidden }
      .mpr-card:active { background: #EEF6F2 }
      .mpr-card-top { display: flex; justify-content: space-between; align-items: center }
      .mpr-card-icon { width: 34px; height: 34px; border-radius: 10px; background: #EEF6F2; color: #063523; display: flex; align-items: center; justify-content: center; font-size: 17px }
      .mpr-card h3 { margin: 0; font-size: 12.5px; font-weight: 800; color: var(--text) }
      .mpr-card p { margin: 0; font-size: 10.5px; color: var(--muted); line-height: 1.4 }
      .mpr-badge { position: absolute; top: 8px; left: 8px; background: #FEF3C7; color: #B45309; font-size: 9px; font-weight: 800; padding: 1px 5px; border-radius: 6px }
      .mpr-card-arrow { font-size: 10px; color: #D4AF37; margin-top: auto; padding-top: 4px; font-weight: bold }

      /* Visual Hero Cards */
      .mpr-hero-card { background: linear-gradient(135deg, #063523, #0A4D34); border: 1.5px solid #D4AF37; border-radius: 16px; padding: 14px; color: #fff; margin-bottom: 12px; box-shadow: 0 4px 12px rgba(6,53,35,0.15) }
      .mpr-hero-label { font-size: 11px; color: #CBE4D8; font-weight: 700 }
      .mpr-hero-val { font-size: 21px; font-weight: 900; color: #F3E5AB; direction: ltr; display: inline-block; margin: 3px 0 6px }
      .mpr-hero-sub { display: flex; justify-content: space-between; font-size: 11.5px; font-weight: 700 }
      .mpr-hero-bar { height: 6px; background: rgba(255,255,255,0.18); border-radius: 999px; overflow: hidden; margin-top: 7px }
      .mpr-hero-fill { height: 100%; border-radius: 999px; background: #7CF5B8 }

      /* Donut Chart */
      .mpr-chart-card { background: #fff; border: 1px solid var(--border); border-radius: 14px; padding: 12px; margin-bottom: 12px; display: flex; align-items: center; gap: 14px }
      .mpr-chart-box { position: relative; width: 80px; height: 80px; flex-shrink: 0 }
      .mpr-chart-text { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; font-size: 11px; font-weight: 800; color: #063523 }

      /* Ledger List */
      .mpr-tx-item { background: #fff; border: 1px solid var(--border); border-radius: 12px; padding: 10px; margin-bottom: 6px; display: flex; align-items: center; gap: 10px; cursor: pointer }
      .mpr-tx-dir { width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: bold; flex-shrink: 0 }
      .mpr-tx-dir.in { background: #D1FAE5; color: #065F46 }
      .mpr-tx-dir.out { background: #FEE2E2; color: #B3261E }
      .mpr-tx-mid { flex: 1; min-width: 0 }
      .mpr-tx-title { font-size: 12.5px; font-weight: 800; color: var(--text) }
      .mpr-tx-meta { font-size: 10.5px; color: var(--muted); margin-top: 2px }
      .mpr-tx-left { text-align: left; flex-shrink: 0 }
      .mpr-tx-amt { font-size: 13.5px; font-weight: 800; direction: ltr; display: block }
      .mpr-tx-amt.in { color: #0E7A4D }
      .mpr-tx-amt.out { color: #B3261E }
      .mpr-tx-run { font-size: 9.5px; background: #FBF5E4; color: #5A440A; padding: 1px 5px; border-radius: 6px; direction: ltr; display: inline-block; margin-top: 3px }

      /* Table Styles */
      .mpr-tbl-wrap { background: #fff; border: 1px solid var(--border); border-radius: 14px; overflow-x: auto; margin-bottom: 12px }
      .mpr-tbl { width: 100%; border-collapse: collapse; font-size: 11.5px; text-align: right }
      .mpr-tbl th { background: #EEF6F2; padding: 8px 10px; font-weight: 800; color: #063523; border-bottom: 1px solid #CFE3D9 }
      .mpr-tbl td { padding: 8px 10px; border-bottom: 1px solid var(--border); color: var(--text) }
      .mpr-tbl tr:last-child td { font-weight: 800; background: #FBF9F5 }

      /* Bottom Print Bar */
      .mpr-print-bar { position: sticky; bottom: 0; background: #fff; border-top: 1px solid var(--border); padding: 10px 14px; display: flex; gap: 8px; flex-shrink: 0 }
    `;
    document.head.appendChild(st);
  }

  // --- شاشة التقارير الرئيسية ---
  window.openReportsScreen = function () {
    injectReportsStyles();
    initDates();

    const scr = document.getElementById('screen-reports');
    if (!scr) return;

    scr.innerHTML = `
      <div class="mpr-screen">
        <div class="mpr-hdr">
          <div class="mpr-hdr-top">
            <button type="button" class="mpr-hbtn" id="mpr-back" style="display:none">→ رجوع</button>
            <div class="mpr-title"><h2 id="mpr-title-txt">مركز التقارير المالية</h2><small id="mpr-subtitle">المصلح برو • التقارير والطباعة</small></div>
            <div style="display:flex;gap:6px" id="mpr-hdr-actions">
              <button type="button" class="mpr-hbtn" id="mpr-btn-pdf">📄 PDF</button>
              <button type="button" class="mpr-hbtn" id="mpr-btn-excel">📊 Excel</button>
            </div>
          </div>
        </div>

        <div class="mpr-filter-sec" id="mpr-filters">
          <div class="mpr-srch-box" id="mpr-srch-container">
            <span>🔍</span>
            <input type="text" id="mpr-srch" placeholder="ابحث عن تقرير أو كشف...">
          </div>
          <div class="mpr-pills-row" id="mpr-pills">
            <button type="button" class="mpr-pill active" data-cat="all">الكل</button>
            <button type="button" class="mpr-pill" data-cat="cash">اليومية والصندوق</button>
            <button type="button" class="mpr-pill" data-cat="dues">الحسابات والذمم</button>
            <button type="button" class="mpr-pill" data-cat="sales">المبيعات والأرباح</button>
            <button type="button" class="mpr-pill" data-cat="final">التقارير الختامية</button>
          </div>
          <div class="mpr-pills-row" id="mpr-date-pills" style="margin-top:6px;display:none">
            <button type="button" class="mpr-pill active" data-df="today">اليوم</button>
            <button type="button" class="mpr-pill" data-df="week">الأسبوع</button>
            <button type="button" class="mpr-pill" data-df="month">الشهر</button>
            <button type="button" class="mpr-pill" data-df="year">السنة</button>
            <button type="button" class="mpr-pill" data-df="custom">مخصص</button>
          </div>
          <div class="mpr-dates-row" id="mpr-dates-box" style="display:none">
            <input type="date" id="mpr-from">
            <span>إلى</span>
            <input type="date" id="mpr-to">
            <div class="mpr-toggle">
              <button type="button" class="active" id="mpr-tgl-sum">إجمالي</button>
              <button type="button" id="mpr-tgl-det">تفصيلي</button>
            </div>
          </div>
        </div>

        <div class="mpr-content" id="mpr-body"></div>

        <div class="mpr-print-bar" id="mpr-print-bar" style="display:none">
          <button class="btn btn-primary" style="flex:1" id="mpr-print-action">🖨️ طباعة التقرير</button>
          <button class="btn btn-gold" style="width:50px" id="mpr-share-action">📤</button>
        </div>
      </div>
    `;

    document.getElementById('mpr-back').onclick = () => { currentReportId = 'dashboard'; renderActiveReport(); };
    document.getElementById('mpr-srch').oninput = (e) => { reportSearch = e.target.value.trim().toLowerCase(); renderActiveReport(); };
    document.getElementById('mpr-from').onchange = (e) => { dateFrom = e.target.value; renderActiveReport(); };
    document.getElementById('mpr-to').onchange = (e) => { dateTo = e.target.value; renderActiveReport(); };
    document.getElementById('mpr-tgl-sum').onclick = () => { isDetailed = false; document.getElementById('mpr-tgl-sum').classList.add('active'); document.getElementById('mpr-tgl-det').classList.remove('active'); renderActiveReport(); };
    document.getElementById('mpr-tgl-det').onclick = () => { isDetailed = true; document.getElementById('mpr-tgl-det').classList.add('active'); document.getElementById('mpr-tgl-sum').classList.remove('active'); renderActiveReport(); };

    document.querySelectorAll('#mpr-pills .mpr-pill').forEach(btn => {
      btn.onclick = () => {
        document.querySelectorAll('#mpr-pills .mpr-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        activeCategory = btn.dataset.cat;
        renderActiveReport();
      };
    });

    document.querySelectorAll('#mpr-date-pills .mpr-pill').forEach(btn => {
      btn.onclick = () => {
        document.querySelectorAll('#mpr-date-pills .mpr-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        setDateFilter(btn.dataset.df);
      };
    });

    document.getElementById('mpr-btn-pdf').onclick = exportPdfReport;
    document.getElementById('mpr-btn-excel').onclick = exportExcelReport;
    document.getElementById('mpr-print-action').onclick = exportPdfReport;
    document.getElementById('mpr-share-action').onclick = shareReportText;

    currentReportId = 'dashboard';
    renderActiveReport();
  };

  // --- جلب بيانات التقارير من قاعدة البيانات ---
  function getReportData() {
    const fyId = currentFY ? currentFY.id : 0;
    const cur = getCur();

    // 1. ملخص المبيعات
    const sRes = dbQuery(`
      SELECT COALESCE(SUM(gross_amount_minor),0) AS gross,
             COALESCE(SUM(commission_amount_minor),0) AS comm,
             COALESCE(SUM(market_expense_minor),0) AS exp,
             COALESCE(SUM(grower_advance_deduction_minor),0) AS adv,
             COALESCE(SUM(net_grower_due_minor),0) AS net_g,
             COUNT(DISTINCT invoice_id) AS inv_cnt
      FROM sales_lines sl JOIN sales_invoices si ON si.id = sl.invoice_id
      WHERE si.status = 'posted' AND si.fiscal_year_id = ? AND si.invoice_date BETWEEN ? AND ?
    `, [fyId, dateFrom, dateTo]);
    const s = sRes.rows?.[0] || { gross: 0, comm: 0, exp: 0, adv: 0, net_g: 0, inv_cnt: 0 };

    // مبيعات نقد vs آجل
    const cRes = dbQuery(`
      SELECT COALESCE(SUM(CASE WHEN sl.payment_type='cash' THEN sl.gross_amount_minor ELSE 0 END),0) AS cash_g,
             COALESCE(SUM(CASE WHEN sl.payment_type='credit' THEN sl.gross_amount_minor ELSE 0 END),0) AS credit_g
      FROM sales_lines sl JOIN sales_invoices si ON si.id = sl.invoice_id
      WHERE si.status = 'posted' AND si.fiscal_year_id = ? AND si.invoice_date BETWEEN ? AND ?
    `, [fyId, dateFrom, dateTo]);
    const cSales = cRes.rows?.[0] || { cash_g: 0, credit_g: 0 };

    // سندات القبض والصرف والسلف
    const rRes = dbQuery(`SELECT COALESCE(SUM(amount_minor),0) AS amt FROM receipts WHERE status='posted' AND fiscal_year_id=? AND receipt_date BETWEEN ? AND ?`, [fyId, dateFrom, dateTo]);
    const pRes = dbQuery(`SELECT COALESCE(SUM(amount_minor),0) AS amt FROM payments WHERE status='posted' AND fiscal_year_id=? AND payment_date BETWEEN ? AND ?`, [fyId, dateFrom, dateTo]);
    const aRes = dbQuery(`SELECT COALESCE(SUM(amount_minor),0) AS amt FROM grower_advances WHERE status='posted' AND fiscal_year_id=? AND advance_date BETWEEN ? AND ?`, [fyId, dateFrom, dateTo]);

    const totReceipts = rRes.rows?.[0]?.amt || 0;
    const totPayments = pRes.rows?.[0]?.amt || 0;
    const totAdvances = aRes.rows?.[0]?.amt || 0;

    // رصيد أول المدة للصندوق
    const opRes = dbQuery(`
      SELECT COALESCE(SUM(jl.debit_minor - jl.credit_minor),0) AS bal
      FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
      WHERE jl.account_id = ? AND je.status = 'posted' AND je.fiscal_year_id = ? AND je.entry_date < ?
    `, [accountsMap['1000'] || 0, fyId, dateFrom]);
    const opCash = opRes.rows?.[0]?.bal || 0;

    // حركة الصندوق الحالية
    const cashFlowRows = dbQuery(`
      SELECT je.entry_date, je.description, je.source_type, je.source_id, jl.debit_minor, jl.credit_minor
      FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
      WHERE jl.account_id = ? AND je.status = 'posted' AND je.fiscal_year_id = ? AND je.entry_date BETWEEN ? AND ?
      ORDER BY je.entry_date ASC, je.id ASC
    `, [accountsMap['1000'] || 0, fyId, dateFrom, dateTo]).rows || [];

    return {
      gross: s.gross, comm: s.comm, exp: s.exp, adv: s.adv, net_g: s.net_g, inv_cnt: s.inv_cnt,
      cash_sales: cSales.cash_g, credit_sales: cSales.credit_g,
      receipts: totReceipts, payments: totPayments, advances: totAdvances,
      opCash, cashFlowRows
    };
  }

  function renderActiveReport() {
    const scr = document.getElementById('screen-reports');
    if (!scr) return;

    const backBtn = document.getElementById('mpr-back');
    const hdrActions = document.getElementById('mpr-hdr-actions');
    const filtersSec = document.getElementById('mpr-filters');
    const datePills = document.getElementById('mpr-date-pills');
    const datesBox = document.getElementById('mpr-dates-box');
    const srchBox = document.getElementById('mpr-srch-container');
    const pBar = document.getElementById('mpr-print-bar');
    const titleTxt = document.getElementById('mpr-title-txt');

    if (currentReportId === 'dashboard') {
      backBtn.style.display = 'none';
      hdrActions.style.display = 'flex';
      datePills.style.display = 'none';
      datesBox.style.display = 'none';
      srchBox.style.display = 'flex';
      pBar.style.display = 'none';
      titleTxt.textContent = 'مركز التقارير المالية';
      renderDashboard();
    } else {
      backBtn.style.display = 'inline-flex';
      hdrActions.style.display = 'none';
      datePills.style.display = 'flex';
      datesBox.style.display = 'flex';
      srchBox.style.display = 'none';
      pBar.style.display = 'flex';
      document.getElementById('mpr-from').value = dateFrom;
      document.getElementById('mpr-to').value = dateTo;

      if (currentReportId === 'daily_summary') { titleTxt.textContent = 'ملخص اليومية (إغلاق اليوم)'; renderDailySummaryReport(); }
      else if (currentReportId === 'cash_flow') { titleTxt.textContent = 'حركة الصندوق التفصيلية'; renderCashFlowReport(); }
      else if (currentReportId === 'grower_dues') { titleTxt.textContent = 'مستحقات الرعاة (عليك)'; renderGrowerDuesReport(); }
      else if (currentReportId === 'grower_settlement') { titleTxt.textContent = 'تصفية الرعوي الشاملة'; renderGrowerSettlementReport(); }
      else if (currentReportId === 'sales_report') { titleTxt.textContent = 'تقرير المبيعات'; renderSalesReport(); }
      else if (currentReportId === 'commission_report') { titleTxt.textContent = 'تقرير إيراد الصلحة (الأرباح)'; renderCommissionReport(); }
      else if (currentReportId === 'advances_report') { titleTxt.textContent = 'تقرير سلف الرعاة'; renderAdvancesReport(); }
      else if (currentReportId === 'trial_balance') { titleTxt.textContent = 'ميزان المراجعة'; renderTrialBalanceReport(); }
      else if (currentReportId === 'journal_ledger') { titleTxt.textContent = 'دفتر اليومية العام'; renderJournalLedgerReport(); }
      else if (currentReportId === 'income_sheet') { titleTxt.textContent = 'قائمة الدخل والمركز المالي'; renderIncomeSheetReport(); }
    }
  }

  // --- 1. لوحة تحكم مركز التقارير ---
  function renderDashboard() {
    const body = document.getElementById('mpr-body');
    const items = [
      { id: 'daily_summary', cat: 'cash', icon: '📊', title: 'ملخص اليومية (إغلاق اليوم)', desc: 'مبيعات، فواتير وحركة اليوم مع نسب النقد والآجل', badge: 'شائع' },
      { id: 'cash_flow', cat: 'cash', icon: '💵', title: 'حركة الصندوق', desc: 'رصيد أول المدة، الوارد والصادر والرصيد الختامي' },
      { id: 'grower_dues', cat: 'dues', icon: '👨‍🌾', title: 'مستحقات الرعاة (عليك)', desc: 'صافي مستحقات وأرصدة الرعاة والمزارعين' },
      { id: 'grower_settlement', cat: 'dues', icon: '🤝', title: 'تصفية الرعوي الشاملة', desc: 'كشوفات التصفية وسندات الإقفال والمخالصة' },
      { id: 'sales_report', cat: 'sales', icon: '📈', title: 'تقرير المبيعات', desc: 'تفاصيل كميات ومبالغ مبيعات المقوتين والرعاة' },
      { id: 'commission_report', cat: 'sales', icon: '💰', title: 'تقرير إيراد الصلحة (الأرباح)', desc: 'عمولات الصلحة وصافي الأرباح من الفواتير' },
      { id: 'advances_report', cat: 'sales', icon: '💸', title: 'تقرير سلف الرعاة', desc: 'حركات السلف والمسترد والمتبقي لكل رعوي' },
      { id: 'trial_balance', cat: 'final', icon: '⚖️', title: 'ميزان المراجعة', desc: 'توازن أرصدة القيود والحسابات (مدين ودائن)' },
      { id: 'journal_ledger', cat: 'final', icon: '📖', title: 'دفتر اليومية العام', desc: 'سجل القيود اليومية والحركات المحاسبية المتسلسلة' },
      { id: 'income_sheet', cat: 'final', icon: '🏦', title: 'قائمة الدخل والمركز المالي', desc: 'الأرباح والخسائر والميزانية العمومية للصلحة' }
    ];

    let filtered = items;
    if (activeCategory !== 'all') filtered = filtered.filter(x => x.cat === activeCategory);
    if (reportSearch) filtered = filtered.filter(x => x.title.toLowerCase().includes(reportSearch) || x.desc.toLowerCase().includes(reportSearch));

    const cats = {
      cash: '1. الصندوق واليومية',
      dues: '2. الحسابات والذمم',
      sales: '3. المبيعات والأرباح',
      final: '4. التقارير الختامية'
    };

    let html = '';
    const grouped = {};
    filtered.forEach(x => { if (!grouped[x.cat]) grouped[x.cat] = []; grouped[x.cat].push(x); });

    Object.keys(cats).forEach(catKey => {
      const list = grouped[catKey] || [];
      if (!list.length) return;
      html += `<div class="mpr-cat-title">${cats[catKey]}</div><div class="mpr-grid">`;
      list.forEach(x => {
        html += `
          <div class="mpr-card" onclick="openReportView('${x.id}')">
            ${x.badge ? `<span class="mpr-badge">${x.badge}</span>` : ''}
            <div class="mpr-card-top">
              <div class="mpr-card-icon">${x.icon}</div>
            </div>
            <h3>${x.title}</h3>
            <p>${x.desc}</p>
            <span class="mpr-card-arrow">عرض التقرير ←</span>
          </div>
        `;
      });
      html += `</div>`;
    });

    if (!html) html = '<div class="card empty">لا توجد تقارير مطابقة للبحث.</div>';
    body.innerHTML = html;
  }

  window.openReportView = function (id) {
    currentReportId = id;
    renderActiveReport();
  };

  // --- 2. تقرير ملخص اليومية (إغلاق اليوم) ---
  function renderDailySummaryReport() {
    const data = getReportData();
    const cur = getCur();
    const body = document.getElementById('mpr-body');

    const totalInflow = data.receipts + data.cash_sales;
    const totalOutflow = data.payments + data.advances;
    const netCash = data.opCash + totalInflow - totalOutflow;

    const cashPct = data.gross > 0 ? Math.round((data.cash_sales / data.gross) * 100) : 50;
    const creditPct = 100 - cashPct;

    // رسم بياني SVG دائري
    const r = 25, c = 2 * Math.PI * r;
    const cashOffset = c - (cashPct / 100) * c;

    body.innerHTML = `
      <div class="mpr-hero-card">
        <span class="mpr-hero-label">إجمالي المبيعات</span><span style="float:left;font-size:11px;color:#7CF5B8">📈 إغلاق اليوم</span><br>
        <strong class="mpr-hero-val">${fmt(data.gross)} ${cur}</strong>
        <div class="mpr-hero-sub">
          <span>نقد: ${fmt(data.cash_sales)} (${cashPct}%)</span>
          <span>آجل: ${fmt(data.credit_sales)} (${creditPct}%)</span>
        </div>
        <div class="mpr-hero-bar"><div class="mpr-hero-fill" style="width:${cashPct}%"></div></div>
      </div>

      <div class="mpr-chart-card">
        <div class="mpr-chart-box">
          <svg width="80" height="80" viewBox="0 0 80 80">
            <circle cx="40" cy="40" r="${r}" fill="none" stroke="#D4AF37" stroke-width="12"></circle>
            <circle cx="40" cy="40" r="${r}" fill="none" stroke="#0E7A4D" stroke-width="12"
                    stroke-dasharray="${c}" stroke-dashoffset="${cashOffset}" transform="rotate(-90 40 40)"></circle>
          </svg>
          <div class="mpr-chart-text"><strong style="color:#063523">${cashPct}%</strong><small style="font-size:8px">نقد</small></div>
        </div>
        <div style="flex:1">
          <strong style="font-size:12.5px;color:#063523">تحليل المبيعات (نقد مقابل آجل)</strong>
          <div style="font-size:11px;margin-top:5px;color:var(--text)">
            <span style="display:inline-block;width:8px;height:8px;background:#0E7A4D;border-radius:50%;margin-left:4px"></span> مبيعات نقد: ${fmt(data.cash_sales)} ${cur} (${cashPct}%)<br>
            <span style="display:inline-block;width:8px;height:8px;background:#D4AF37;border-radius:50%;margin-left:4px"></span> مبيعات آجل: ${fmt(data.credit_sales)} ${cur} (${creditPct}%)
          </div>
        </div>
      </div>

      <div class="mpr-grid">
        <div class="mpr-card" style="padding:10px">
          <div style="font-size:16px">💰</div>
          <span style="font-size:10px;color:var(--muted)">إيراد الصلحة (العمولة)</span>
          <strong style="font-size:14px;color:#D4AF37">${fmt(data.comm)} ${cur}</strong>
        </div>
        <div class="mpr-card" style="padding:10px">
          <div style="font-size:16px">📄</div>
          <span style="font-size:10px;color:var(--muted)">عدد الفواتير</span>
          <strong style="font-size:14px;color:#063523">${data.inv_cnt} فاتورة</strong>
        </div>
        <div class="mpr-card" style="padding:10px">
          <div style="font-size:16px">📥</div>
          <span style="font-size:10px;color:var(--muted)">سندات القبض</span>
          <strong style="font-size:14px;color:#0E7A4D">${fmt(data.receipts)} ${cur}</strong>
        </div>
        <div class="mpr-card" style="padding:10px">
          <div style="font-size:16px">📤</div>
          <span style="font-size:10px;color:var(--muted)">سندات الصرف</span>
          <strong style="font-size:14px;color:#B3261E">${fmt(data.payments)} ${cur}</strong>
        </div>
        <div class="mpr-card" style="padding:10px">
          <div style="font-size:16px">💸</div>
          <span style="font-size:10px;color:var(--muted)">سلف الرعاة</span>
          <strong style="font-size:14px;color:#D4AF37">${fmt(data.advances)} ${cur}</strong>
        </div>
        <div class="mpr-card" style="padding:10px">
          <div style="font-size:16px">🏦</div>
          <span style="font-size:10px;color:var(--muted)">صافي حركة الصندوق</span>
          <strong style="font-size:14px;color:#0E7A4D">${fmt(totalInflow - totalOutflow)} ${cur}</strong>
        </div>
      </div>

      <div class="card" style="background:#EEF6F2;border:1px solid #CFE3D9;padding:10px 12px;font-size:12px">
        <strong>💡 ملخص اليومية:</strong>
        تم بيع ما قيمته ${fmt(data.gross)} ${cur}، منها ${fmt(data.cash_sales)} نقداً و${fmt(data.credit_sales)} آجلاً. بلغ إيراد الصلحة ${fmt(data.comm)} ${cur}، وصافي الصندوق الختامي ${fmt(netCash)} ${cur}.
      </div>
    `;
  }

  // --- 3. تقرير حركة الصندوق ---
  function renderCashFlowReport() {
    const data = getReportData();
    const cur = getCur();
    const body = document.getElementById('mpr-body');

    let totalIn = 0, totalOut = 0;
    data.cashFlowRows.forEach(r => { totalIn += +r.debit_minor; totalOut += +r.credit_minor; });
    const closing = data.opCash + totalIn - totalOut;

    body.innerHTML = `
      <div class="mpr-hero-card">
        <span class="mpr-hero-label">الرصيد الختامي للصندوق</span>
        <strong class="mpr-hero-val" style="display:block">${fmt(closing)} ${cur}</strong>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;font-size:10.5px;text-align:center;margin-top:6px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.15)">
          <div>أول المدة<br><strong>${fmt(data.opCash)}</strong></div>
          <div style="color:#7CF5B8">الوارد (+)<br><strong>+${fmt(totalIn)}</strong></div>
          <div style="color:#FFD27D">الصادر (-)<br><strong>-${fmt(totalOut)}</strong></div>
        </div>
      </div>

      <div class="mpr-cat-title">📜 أحدث حركات الصندوق</div>
    ` + (data.cashFlowRows.length === 0
      ? '<div class="card empty">لا توجد حركات صندوق في هذه الفترة.</div>'
      : data.cashFlowRows.map((r, i) => {
          const isIn = r.debit_minor > 0;
          const amt = isIn ? r.debit_minor : r.credit_minor;
          const runBal = data.opCash + data.cashFlowRows.slice(0, i + 1).reduce((acc, x) => acc + (+x.debit_minor) - (+x.credit_minor), 0);
          return `
            <div class="mpr-tx-item" onclick="if(typeof openVoucherDetails==='function') openVoucherDetails('${esc(r.source_type)}',${r.source_id},null)">
              <div class="mpr-tx-dir ${isIn ? 'in' : 'out'}">${isIn ? '↑' : '↓'}</div>
              <div class="mpr-tx-mid">
                <div class="mpr-tx-title">${esc(r.description)}</div>
                <div class="mpr-tx-meta">${esc(r.entry_date)}</div>
              </div>
              <div class="mpr-tx-left">
                <span class="mpr-tx-amt ${isIn ? 'in' : 'out'}">${isIn ? '+' : '-'}${fmt(amt)}</span>
                <span class="mpr-tx-run">رصيد: ${fmt(runBal)} ${cur}</span>
              </div>
            </div>
          `;
        }).reverse().join(''));
  }

  // --- 4. تقرير مستحقات الرعاة (عليك) ---
  function renderGrowerDuesReport() {
    const cur = getCur();
    const body = document.getElementById('mpr-body');
    const res = dbQuery(`
      SELECT p.id, p.full_name, p.phone,
        COALESCE((SELECT SUM(jl.credit_minor - jl.debit_minor) FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id WHERE jl.party_id=p.id AND jl.account_id=? AND je.status='posted' AND je.entry_date <= ?),0) AS due
      FROM parties p WHERE p.party_type IN ('grower','both') AND p.is_active=1
    `, [accountsMap['2000'] || 0, dateTo]);

    const rows = (res.rows || []).filter(r => r.due > 0);
    const tot = rows.reduce((acc, r) => acc + r.due, 0);

    body.innerHTML = `
      <div class="mpr-hero-card" style="background:linear-gradient(135deg,#7A5C0E,#4D3B0A)">
        <span class="mpr-hero-label">إجمالي مستحقات الرعاة (عليك)</span>
        <strong class="mpr-hero-val" style="display:block;color:#FFF">${fmt(tot)} ${cur}</strong>
        <span style="font-size:11px">عدد الرعاة الدائنين: ${rows.length}</span>
      </div>

      <div class="mpr-tbl-wrap">
        <table class="mpr-tbl">
          <thead>
            <tr><th>رقم</th><th>الرعوي</th><th>الهاتف</th><th>المبلغ المستحق</th></tr>
          </thead>
          <tbody>
            ${rows.length === 0
              ? '<tr><td colspan="4" style="text-align:center">لا توجد مستحقات للرعاة في هذه الفترة</td></tr>'
              : rows.map((r, i) => `
                  <tr>
                    <td>${i + 1}</td>
                    <td><strong>${esc(r.full_name)}</strong></td>
                    <td>${esc(r.phone || 'بدون')}</td>
                    <td style="color:#0E7A4D;font-weight:700">${fmt(r.due)} ${cur}</td>
                  </tr>
                `).join('')}
            <tr>
              <td colspan="3"><strong>الإجمالي</strong></td>
              <td><strong style="color:#0E7A4D">${fmt(tot)} ${cur}</strong></td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
  }

  // --- 5. تقرير تصفية الرعوي الشاملة ---
  function renderGrowerSettlementReport() {
    const cur = getCur();
    const body = document.getElementById('mpr-body');
    const res = dbQuery(`
      SELECT p.id, p.full_name,
             COALESCE((SELECT SUM(jl.credit_minor - jl.debit_minor) FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id WHERE jl.party_id=p.id AND jl.account_id=? AND je.status='posted'),0) AS bal,
             COALESCE((SELECT SUM(sl.gross_amount_minor) FROM sales_lines sl JOIN sales_invoices si ON si.id=sl.invoice_id WHERE si.grower_id=p.id AND si.status='posted'),0) AS sales,
             COALESCE((SELECT SUM(amount_minor) FROM grower_advances WHERE grower_id=p.id AND status='posted'),0) AS adv
      FROM parties p WHERE p.party_type IN ('grower','both') AND p.is_active=1
    `, [accountsMap['2000'] || 0]);

    const rows = (res.rows || []).filter(r => r.bal !== 0 || r.sales > 0);

    body.innerHTML = `
      <div class="mpr-cat-title">📊 كشف التصفية الشاملة للرعاة</div>
      <div class="mpr-tbl-wrap">
        <table class="mpr-tbl">
          <thead>
            <tr><th>الرعوي</th><th>إجمالي المبيعات</th><th>السلف الممنوحة</th><th>الرصيد الحالي</th></tr>
          </thead>
          <tbody>
            ${rows.length === 0
              ? '<tr><td colspan="4" style="text-align:center">لا توجد حركات للرعاة</td></tr>'
              : rows.map(r => `
                  <tr onclick="if(typeof openPartyStatement==='function') openPartyStatement(${r.id})">
                    <td><strong>${esc(r.full_name)}</strong></td>
                    <td>${fmt(r.sales)}</td>
                    <td>${fmt(r.adv)}</td>
                    <td style="font-weight:700;color:${r.bal > 0 ? '#0E7A4D' : '#B3261E'}">${r.bal > 0 ? 'له' : 'عليه'} ${fmt(Math.abs(r.bal))}</td>
                  </tr>
                `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // --- 6. تقرير المبيعات ---
  function renderSalesReport() {
    const cur = getCur();
    const body = document.getElementById('mpr-body');
    const data = getReportData();

    const res = dbQuery(`
      SELECT p.full_name AS buyer_name,
             COUNT(DISTINCT si.id) AS inv_cnt,
             COALESCE(SUM(sl.quantity),0) AS qty,
             COALESCE(SUM(sl.gross_amount_minor),0) AS gross,
             COALESCE(SUM(sl.commission_amount_minor),0) AS comm,
             COALESCE(SUM(sl.market_expense_minor),0) AS exp
      FROM sales_lines sl
      JOIN sales_invoices si ON si.id = sl.invoice_id
      JOIN parties p ON p.id = sl.buyer_id
      WHERE si.status = 'posted' AND si.invoice_date BETWEEN ? AND ?
      GROUP BY p.id ORDER BY gross DESC
    `, [dateFrom, dateTo]);

    const rows = res.rows || [];

    body.innerHTML = `
      <div class="mpr-hero-card">
        <span class="mpr-hero-label">إجمالي مبيعات الفترة</span>
        <strong class="mpr-hero-val" style="display:block">${fmt(data.gross)} ${cur}</strong>
        <span style="font-size:11px">إجمالي الفواتير: ${data.inv_cnt} • إيراد الصلحة: ${fmt(data.comm)} ${cur}</span>
      </div>

      <div class="mpr-tbl-wrap">
        <table class="mpr-tbl">
          <thead>
            <tr><th>المقوت (المشتري)</th><th>الفواتير</th><th>الكمية</th><th>إجمالي الشراء</th><th>الصلحة</th></tr>
          </thead>
          <tbody>
            ${rows.length === 0
              ? '<tr><td colspan="5" style="text-align:center">لا توجد مبيعات في هذه الفترة</td></tr>'
              : rows.map(r => `
                  <tr>
                    <td><strong>${esc(r.buyer_name)}</strong></td>
                    <td>${r.inv_cnt}</td>
                    <td>${r.qty}</td>
                    <td><strong>${fmt(r.gross)}</strong></td>
                    <td style="color:#D4AF37">${fmt(r.comm)}</td>
                  </tr>
                `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // --- 7. تقرير إيراد الصلحة (الأرباح) ---
  function renderCommissionReport() {
    const cur = getCur();
    const body = document.getElementById('mpr-body');
    const data = getReportData();

    const res = dbQuery(`
      SELECT si.invoice_date, si.invoice_no, p.full_name AS grower_name,
             COALESCE(SUM(sl.gross_amount_minor),0) AS gross,
             COALESCE(SUM(sl.commission_amount_minor),0) AS comm
      FROM sales_invoices si
      JOIN sales_lines sl ON sl.invoice_id = si.id
      JOIN parties p ON p.id = si.grower_id
      WHERE si.status = 'posted' AND si.invoice_date BETWEEN ? AND ?
      GROUP BY si.id ORDER BY si.invoice_date DESC
    `, [dateFrom, dateTo]);

    const rows = res.rows || [];

    body.innerHTML = `
      <div class="mpr-hero-card" style="background:linear-gradient(135deg,#063523,#0A4D34)">
        <span class="mpr-hero-label">صافي إيراد الصلحة (الأرباح)</span>
        <strong class="mpr-hero-val" style="display:block;color:#F3E5AB">${fmt(data.comm)} ${cur}</strong>
        <span style="font-size:11px">من إجمالي مبيعات: ${fmt(data.gross)} ${cur}</span>
      </div>

      <div class="mpr-tbl-wrap">
        <table class="mpr-tbl">
          <thead>
            <tr><th>التاريخ</th><th>الفاتورة</th><th>الرعوي</th><th>المبيعات</th><th>الصلحة المستحقة</th></tr>
          </thead>
          <tbody>
            ${rows.length === 0
              ? '<tr><td colspan="5" style="text-align:center">لا توجد عمولات صلح في هذه الفترة</td></tr>'
              : rows.map(r => `
                  <tr>
                    <td>${esc(r.invoice_date)}</td>
                    <td>${esc(r.invoice_no)}</td>
                    <td><strong>${esc(r.grower_name)}</strong></td>
                    <td>${fmt(r.gross)}</td>
                    <td style="color:#0E7A4D;font-weight:700">${fmt(r.comm)} ${cur}</td>
                  </tr>
                `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // --- 8. تقرير سلف الرعاة ---
  function renderAdvancesReport() {
    const cur = getCur();
    const body = document.getElementById('mpr-body');
    const data = getReportData();

    const res = dbQuery(`
      SELECT p.full_name,
             COALESCE((SELECT SUM(amount_minor) FROM grower_advances WHERE grower_id=p.id AND status='posted' AND advance_date BETWEEN ? AND ?),0) AS given,
             COALESCE((SELECT SUM(sl.grower_advance_deduction_minor) FROM sales_lines sl JOIN sales_invoices si ON si.id=sl.invoice_id WHERE si.grower_id=p.id AND si.status='posted' AND si.invoice_date BETWEEN ? AND ?),0) AS recovered
      FROM parties p WHERE p.party_type IN ('grower','both') AND p.is_active=1
    `, [dateFrom, dateTo, dateFrom, dateTo]);

    const rows = (res.rows || []).filter(r => r.given > 0 || r.recovered > 0);

    body.innerHTML = `
      <div class="mpr-hero-card" style="background:linear-gradient(135deg,#B45309,#78350F)">
        <span class="mpr-hero-label">إجمالي السلف الممنوحة في الفترة</span>
        <strong class="mpr-hero-val" style="display:block">${fmt(data.advances)} ${cur}</strong>
        <span style="font-size:11px">تم استرداد منها: ${fmt(rows.reduce((acc, r) => acc + r.recovered, 0))} ${cur}</span>
      </div>

      <div class="mpr-tbl-wrap">
        <table class="mpr-tbl">
          <thead>
            <tr><th>الرعوي</th><th>سلف ممنوحة (+)</th><th>مسترد عبر الفواتير (-)</th><th>الصافي</th></tr>
          </thead>
          <tbody>
            ${rows.length === 0
              ? '<tr><td colspan="4" style="text-align:center">لا توجد حركات سلف في هذه الفترة</td></tr>'
              : rows.map(r => `
                  <tr>
                    <td><strong>${esc(r.full_name)}</strong></td>
                    <td style="color:#B3261E">${fmt(r.given)}</td>
                    <td style="color:#0E7A4D">${fmt(r.recovered)}</td>
                    <td style="font-weight:700">${fmt(r.given - r.recovered)} ${cur}</td>
                  </tr>
                `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // --- 9. ميزان المراجعة المحاسبي ---
  function renderTrialBalanceReport() {
    const cur = getCur();
    const body = document.getElementById('mpr-body');
    const fyId = currentFY ? currentFY.id : 0;

    const res = dbQuery(`
      SELECT aa.account_code, aa.account_name,
             COALESCE(SUM(jl.debit_minor),0) AS deb,
             COALESCE(SUM(jl.credit_minor),0) AS crd
      FROM accounting_accounts aa
      LEFT JOIN journal_lines jl ON jl.account_id = aa.id
      LEFT JOIN journal_entries je ON je.id = jl.journal_entry_id AND je.status = 'posted' AND je.fiscal_year_id = ?
      GROUP BY aa.id ORDER BY aa.account_code ASC
    `, [fyId]);

    const rows = res.rows || [];
    let totD = 0, totC = 0;
    rows.forEach(r => { totD += r.deb; totC += r.crd; });

    body.innerHTML = `
      <div class="mpr-cat-title">⚖️ ميزان المراجعة المتوازن لسنة ${currentFY ? currentFY.year_label : ''}</div>
      <div class="mpr-tbl-wrap">
        <table class="mpr-tbl">
          <thead>
            <tr><th>الحساب</th><th>مدين (منه)</th><th>دائن (له)</th></tr>
          </thead>
          <tbody>
            ${rows.map(r => `
              <tr>
                <td><small style="color:var(--muted)">${r.account_code}</small> • <strong>${esc(r.account_name)}</strong></td>
                <td style="color:#B3261E">${fmt(r.deb)}</td>
                <td style="color:#0E7A4D">${fmt(r.crd)}</td>
              </tr>
            `).join('')}
            <tr>
              <td><strong>الإجمالي المتوازن</strong></td>
              <td><strong style="color:#B3261E">${fmt(totD)} ${cur}</strong></td>
              <td><strong style="color:#0E7A4D">${fmt(totC)} ${cur}</strong></td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
  }

  // --- 10. دفتر اليومية العام ---
  function renderJournalLedgerReport() {
    const cur = getCur();
    const body = document.getElementById('mpr-body');
    const fyId = currentFY ? currentFY.id : 0;

    const res = dbQuery(`
      SELECT je.id, je.entry_no, je.entry_date, je.description,
             COALESCE(SUM(jl.debit_minor),0) AS amt
      FROM journal_entries je
      JOIN journal_lines jl ON jl.journal_entry_id = je.id
      WHERE je.status='posted' AND je.fiscal_year_id=? AND je.entry_date BETWEEN ? AND ?
      GROUP BY je.id ORDER BY je.entry_date DESC, je.id DESC
    `, [fyId, dateFrom, dateTo]);

    const rows = res.rows || [];

    body.innerHTML = `
      <div class="mpr-cat-title">📖 قيود اليومية العامة في الفترة</div>
    ` + (rows.length === 0
      ? '<div class="card empty">لا توجد قيود يومية في هذه الفترة.</div>'
      : rows.map(r => `
          <div class="mpr-tx-item" onclick="if(typeof openVoucherDetails==='function') openVoucherDetails(null,null,${r.id})">
            <div class="mpr-tx-dir in">📜</div>
            <div class="mpr-tx-mid">
              <div class="mpr-tx-title">${esc(r.description)}</div>
              <div class="mpr-tx-meta">قيد: ${esc(r.entry_no)} • ${esc(r.entry_date)}</div>
            </div>
            <div class="mpr-tx-left">
              <span class="mpr-tx-amt in">${fmt(r.amt)} ${cur}</span>
            </div>
          </div>
        `).join(''));
  }

  // --- 11. قائمة الدخل والمركز المالي ---
  function renderIncomeSheetReport() {
    const cur = getCur();
    const body = document.getElementById('mpr-body');
    const data = getReportData();

    const netProfit = data.comm - data.exp;

    body.innerHTML = `
      <div class="mpr-cat-title">📊 قائمة الدخل (الأرباح والخسائر)</div>
      <div class="mpr-tbl-wrap" style="margin-bottom:16px">
        <table class="mpr-tbl">
          <tbody>
            <tr><td><strong>(+) إجمالي إيراد الصلحة (العمولات)</strong></td><td style="color:#0E7A4D;font-weight:700">+${fmt(data.comm)} ${cur}</td></tr>
            <tr><td>(-) مصاريف السوق والصلحة</td><td style="color:#B3261E">-${fmt(data.exp)} ${cur}</td></tr>
            <tr style="background:#EEF6F2;font-weight:800">
              <td><strong>(=) صافي أرباح الصلحة في الفترة</strong></td>
              <td style="color:#0E7A4D;font-size:13px">${fmt(netProfit)} ${cur}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="mpr-cat-title">🏦 المركز المالي التقديري (الميزانية)</div>
      <div class="mpr-tbl-wrap">
        <table class="mpr-tbl">
          <thead>
            <tr><th>بند المركز المالي</th><th>القيمة</th></tr>
          </thead>
          <tbody>
            <tr><td colspan="2" style="background:#F3F1EB"><strong>الأصول (الموجودات):</strong></td></tr>
            <tr><td>النقدية في الصندوق</td><td>${fmt(data.opCash + data.receipts + data.cash_sales - data.payments - data.advances)} ${cur}</td></tr>
            <tr><td>ذمم المقوتين (المدينون)</td><td>${fmt(data.credit_sales)} ${cur}</td></tr>
            <tr><td>سلف الرعاة المستحقة</td><td>${fmt(data.advances)} ${cur}</td></tr>
            <tr><td colspan="2" style="background:#F3F1EB"><strong>الالتزامات وحقوق الملكية:</strong></td></tr>
            <tr><td>مستحقات الرعاة (عليك)</td><td>${fmt(data.net_g)} ${cur}</td></tr>
            <tr style="background:#EEF6F2;font-weight:800">
              <td><strong>حقوق الملكية (الأرباح المدورة)</strong></td>
              <td style="color:#0E7A4D">${fmt(netProfit)} ${cur}</td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
  }

  // --- الطباعة والتصدير والمشاركة ---
  function buildPrintHtml(title, content) {
    const cfg = getCfg();
    return `
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: 'Tajawal', sans-serif; color: #111; padding: 20px; direction: rtl; }
          .hdr { border-bottom: 2px solid #063523; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: center; }
          .hdr h1 { margin: 0; font-size: 20px; color: #063523; }
          .hdr p { margin: 4px 0 0; font-size: 11px; color: #555; }
          .rep-title { text-align: center; font-size: 16px; font-weight: bold; margin: 15px 0; color: #0A4D34; background: #EEF6F2; padding: 8px; border-radius: 6px; }
          .meta-box { background: #FBF9F5; border: 1px solid #CFE3D9; border-radius: 8px; padding: 10px; margin-bottom: 15px; font-size: 11.5px; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
          table { width: 100%; border-collapse: collapse; margin-top: 15px; font-size: 11px; }
          th { background: #063523; color: #fff; padding: 8px; text-align: right; border: 1px solid #063523; }
          td { padding: 8px; border: 1px solid #ddd; text-align: right; }
          tr:nth-child(even) td { background: #F9F9F9; }
          .tot td { font-weight: bold; background: #EEF6F2 !important; border-top: 2px solid #063523; }
          .footer { margin-top: 40px; display: flex; justify-content: space-between; font-size: 11px; border-top: 1px solid #ddd; padding-top: 15px; }
          @media print { body { padding: 0; } }
        </style>
      </head>
      <body>
        <div class="hdr">
          <div>
            <h1>${esc(cfg.officeName)}</h1>
            <p>نظام وساطة وحسابات زراعية • المصلح برو</p>
          </div>
          <div style="text-align:left">
            <p>التاريخ: ${todayISO()}</p>
            <p>الفترة: من ${dateFrom} إلى ${dateTo}</p>
          </div>
        </div>
        <div class="rep-title">${esc(title)}</div>
        ${content}
        <div class="footer">
          <div>توقيع المحاسب: .............................</div>
          <div>توقيع المدير: .............................</div>
          <div>تاريخ الطباعة: ${new Date().toLocaleString('ar-YE')}</div>
        </div>
      </body>
      </html>
    `;
  }

  function exportPdfReport() {
    const title = document.getElementById('mpr-title-txt').textContent;
    const content = document.getElementById('mpr-body').innerHTML;
    const html = buildPrintHtml(title, content);
    if (hasNative()) {
      window.MoslehDB.printHtml(html, title);
    } else {
      const win = window.open('', '_blank');
      win.document.write(html);
      win.document.close();
      win.print();
    }
  }

  function exportExcelReport() {
    if (!hasNative() || typeof window.MoslehDB.shareCsvFile !== 'function') return toast('متاح في نسخة أندرويد فقط');
    const title = document.getElementById('mpr-title-txt').textContent;
    const data = getReportData();
    const lines = [`كشف: ${title}`, `الفترة: من ${dateFrom} إلى ${dateTo}`, ''];

    if (currentReportId === 'daily_summary') {
      lines.push('البند,القيمة');
      lines.push(`إجمالي المبيعات,${data.gross}`);
      lines.push(`مبيعات نقد,${data.cash_sales}`);
      lines.push(`مبيعات آجل,${data.credit_sales}`);
      lines.push(`إيراد الصلحة,${data.comm}`);
      lines.push(`عدد الفواتير,${data.inv_cnt}`);
      lines.push(`سندات القبض,${data.receipts}`);
      lines.push(`سندات الصرف,${data.payments}`);
      lines.push(`سلف الرعاة,${data.advances}`);
    } else if (currentReportId === 'cash_flow') {
      lines.push('التاريخ,البيان,الوارد (+),الصادر (-),الرصيد التراكمي');
      let run = data.opCash;
      lines.push(`${dateFrom},رصيد أول المدة,,,"${run}"`);
      data.cashFlowRows.forEach(r => {
        run += (+r.debit_minor) - (+r.credit_minor);
        lines.push(`"${r.entry_date}","${String(r.description).replace(/"/g, '""')}",${r.debit_minor || ''},${r.credit_minor || ''},"${run}"`);
      });
    } else {
      lines.push('تم التصدير من المصلح برو');
    }

    window.MoslehDB.shareCsvFile(lines.join('\n'), `${currentReportId}_${todayISO()}.csv`);
  }

  function shareReportText() {
    const title = document.getElementById('mpr-title-txt').textContent;
    const data = getReportData();
    const cur = getCur();
    let txt = `*تقرير: ${title} - ${getCfg().officeName}*\n`;
    txt += `الفترة: من ${dateFrom} إلى ${dateTo}\n`;
    txt += `-------------------------\n`;

    if (currentReportId === 'daily_summary') {
      txt += `• إجمالي المبيعات: ${fmt(data.gross)} ${cur}\n`;
      txt += `• مبيعات نقد: ${fmt(data.cash_sales)} ${cur}\n`;
      txt += `• مبيعات آجل: ${fmt(data.credit_sales)} ${cur}\n`;
      txt += `• إيراد الصلحة: ${fmt(data.comm)} ${cur}\n`;
      txt += `• عدد الفواتير: ${data.inv_cnt} فاتورة\n`;
      txt += `• سندات القبض: ${fmt(data.receipts)} ${cur}\n`;
      txt += `• سندات الصرف: ${fmt(data.payments)} ${cur}\n`;
      txt += `• سلف الرعاة: ${fmt(data.advances)} ${cur}\n`;
    } else {
      txt += `تصدير البيانات المجمعة من تطبيق المصلح برو.`;
    }

    if (typeof openMoslehShare === 'function') {
      openMoslehShare({ docTitle: title, text: txt, jobName: 'REP_' + currentReportId });
    } else {
      toast('تم نسخ النص للمشاركة');
    }
  }
  const _origOpenRep = window.openReportsScreen;
  window.openReportsScreen = function () {
    let scr = document.getElementById('screen-reports');
    if (!scr) {
      scr = document.createElement('div');
      scr.id = 'screen-reports';
      scr.style.cssText = 'position:fixed;inset:0;z-index:99960;background:#FBF9F5;display:none;flex-direction:column;';
      document.body.appendChild(scr);
    }
    scr.style.display = 'flex';
    _origOpenRep();
    const backBtn = document.getElementById('mpr-back');
    if (backBtn) {
      backBtn.style.display = 'inline-flex';
      backBtn.textContent = '✕ إغلاق';
      backBtn.onclick = () => {
        if (currentReportId === 'dashboard') scr.style.display = 'none';
        else { currentReportId = 'dashboard'; renderActiveReport(); }
      };
    }
  };

  const _origRenderRep = renderActiveReport;
  renderActiveReport = function () {
    _origRenderRep();
    const backBtn = document.getElementById('mpr-back');
    if (backBtn) {
      backBtn.style.display = 'inline-flex';
      backBtn.textContent = currentReportId === 'dashboard' ? '✕ إغلاق' : '→ رجوع';
    }
  };

  function injectReportsBtn() {
    ['screen-home', 'screen-more'].forEach(id => {
      const parent = document.getElementById(id);
      if (!parent || parent.querySelector('.mpr-entry-btn')) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-gold mpr-entry-btn';
      btn.style.cssText = 'width:100%;margin:10px 0;display:flex;align-items:center;justify-content:center;gap:8px;font-weight:800;';
      btn.innerHTML = '📊 مركز التقارير المالية';
      btn.onclick = window.openReportsScreen;
      const ref = id === 'screen-home' ? parent.querySelector('#recentActivity') : null;
      if (ref && ref.parentNode) ref.parentNode.insertBefore(btn, ref);
      else parent.prepend(btn);
    });
  }

  const _origLoadMore = window.loadMoreScreen;
  window.loadMoreScreen = function () { if (_origLoadMore) _origLoadMore(); injectReportsBtn(); };
  const _origLoadDashRep = window.loadDashboard;
  window.loadDashboard = function () { if (_origLoadDashRep) _origLoadDashRep(); injectReportsBtn(); };
  const _origBackRep = window.goHomeFromAndroidBack;
  window.goHomeFromAndroidBack = function () {
    const scr = document.getElementById('screen-reports');
    if (scr && scr.style.display === 'flex') {
      if (currentReportId === 'dashboard') scr.style.display = 'none';
      else { currentReportId = 'dashboard'; renderActiveReport(); }
      return;
    }
    if (_origBackRep) _origBackRep();
  };
  setTimeout(injectReportsBtn, 400);
})();
