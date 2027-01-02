(function () {
  'use strict';

  let currentReportId = 'dashboard';
  let dateFilter = 'today';
  let dateFrom = '';
  let dateTo = '';
  let reportSearch = '';
  let activeCategory = 'all';
  let selectedGrowerId = '';

  const hasNative = () => typeof window.MoslehDB !== 'undefined' && window.MoslehDB !== null;
  const getCfg = () => (window.MoslehSettings ? window.MoslehSettings.get() : { officeName: 'المصلح برو', currency: 'ر.ي' });
  const getCur = () => getCfg().currency || 'ر.ي';
  const accId = (code) => (typeof accountsMap !== 'undefined' && accountsMap[code]) ? accountsMap[code] : 0;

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
    if (filter === 'today') { dateFrom = today; dateTo = today; }
    else if (filter === 'week') {
      const d = new Date(); d.setDate(d.getDate() - 7);
      dateFrom = d.toISOString().split('T')[0]; dateTo = today;
    } else if (filter === 'month') { dateFrom = today.slice(0, 8) + '01'; dateTo = today; }
    else if (filter === 'year') { dateFrom = today.slice(0, 4) + '-01-01'; dateTo = today; }
    renderActiveReport();
  }

  function getAccBalanceUpTo(code, upToDate, normalSide) {
    const id = accId(code);
    if (!id) return 0;
    const expr = normalSide === 'credit' ? 'jl.credit_minor - jl.debit_minor' : 'jl.debit_minor - jl.credit_minor';
    const r = dbQuery(`
      SELECT COALESCE(SUM(${expr}),0) AS bal
      FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
      WHERE jl.account_id = ? AND je.status = 'posted' AND je.entry_date <= ?
    `, [id, upToDate]);
    return Number(r.rows?.[0]?.bal || 0);
  }

  function injectReportsStyles() {
    if (document.getElementById('mp-rep-styles')) return;
    const st = document.createElement('style');
    st.id = 'mp-rep-styles';
    st.textContent = `
      .mpr-screen{display:flex;flex-direction:column;height:100%;direction:rtl;background:#FBF9F5}
      .mpr-hdr{background:linear-gradient(135deg,#063523,#0A4D34);color:#fff;padding:12px 14px;border-bottom:2px solid #D4AF37;flex-shrink:0}
      .mpr-hdr-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .mpr-title{flex:1;min-width:0}
      .mpr-title h2{margin:0;font-size:15.5px;color:#F3E5AB;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .mpr-title small{font-size:10.5px;color:#CBE4D8;display:block;margin-top:2px}
      .mpr-hbtn{background:rgba(255,255,255,0.14);color:#fff;border:1px solid rgba(212,175,55,0.4);border-radius:9px;padding:5px 9px;font-size:11.5px;font-weight:700;display:inline-flex;align-items:center;gap:4px;cursor:pointer}
      .mpr-filter-sec{background:#fff;border-bottom:1px solid var(--border);padding:10px 14px;flex-shrink:0}
      .mpr-srch-box{display:flex;align-items:center;background:#F3F1EB;border:1px solid #D4AF37;border-radius:10px;padding:4px 10px;margin-bottom:8px}
      .mpr-srch-box input{border:none;background:none;flex:1;font-size:12.5px;padding:4px;color:var(--text);outline:none}
      .mpr-pills-row{display:flex;gap:6px;overflow-x:auto;padding-bottom:3px;-webkit-overflow-scrolling:touch}
      .mpr-pill{padding:5px 11px;border:1px solid var(--border);border-radius:20px;background:#fff;font-size:11.5px;font-weight:700;color:var(--text);cursor:pointer;white-space:nowrap}
      .mpr-pill.active{background:#0A4D34;color:#F3E5AB;border-color:#0A4D34}
      .mpr-dates-row{display:flex;align-items:center;gap:6px;margin-top:8px}
      .mpr-dates-row input[type="date"],.mpr-sel{flex:1;padding:6px 8px;border:1px solid var(--border);border-radius:8px;font-size:11.5px;font-weight:700;color:var(--text);background:#fff}
      .mpr-content{flex:1;overflow-y:auto;padding:12px 14px 28px;-webkit-overflow-scrolling:touch}
      .mpr-cat-title{font-size:13px;font-weight:800;color:#063523;margin:12px 0 7px;display:flex;align-items:center;gap:6px}
      .mpr-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px}
      .mpr-card{background:#fff;border:1px solid var(--border);border-radius:14px;padding:11px;display:flex;flex-direction:column;gap:4px;cursor:pointer;box-shadow:0 2px 6px rgba(10,77,52,0.04);position:relative}
      .mpr-card:active{background:#EEF6F2}
      .mpr-card-icon{width:32px;height:32px;border-radius:10px;background:#EEF6F2;display:flex;align-items:center;justify-content:center;font-size:16px}
      .mpr-card h3{margin:0;font-size:12px;font-weight:800;color:var(--text)}
      .mpr-card p{margin:0;font-size:10px;color:var(--muted);line-height:1.35}
      .mpr-badge{position:absolute;top:8px;left:8px;background:#FEF3C7;color:#B45309;font-size:9px;font-weight:800;padding:1px 5px;border-radius:6px}
      .mpr-card-arrow{font-size:10px;color:#D4AF37;margin-top:auto;padding-top:3px;font-weight:800}
      .mpr-hero-card{background:linear-gradient(135deg,#063523,#0A4D34);border:1.5px solid #D4AF37;border-radius:16px;padding:13px;color:#fff;margin-bottom:11px}
      .mpr-hero-label{font-size:11px;color:#CBE4D8;font-weight:700}
      .mpr-hero-val{font-size:20px;font-weight:900;color:#F3E5AB;direction:ltr;display:inline-block;margin:2px 0 5px}
      .mpr-hero-sub{display:flex;justify-content:space-between;font-size:11px;font-weight:700}
      .mpr-hero-bar{height:6px;background:rgba(255,255,255,0.2);border-radius:999px;overflow:hidden;margin-top:6px}
      .mpr-hero-fill{height:100%;border-radius:999px;background:#7CF5B8}
      .mpr-chart-card{background:#fff;border:1px solid var(--border);border-radius:14px;padding:11px;margin-bottom:11px;display:flex;align-items:center;gap:12px}
      .mpr-chart-box{position:relative;width:76px;height:76px;flex-shrink:0}
      .mpr-chart-text{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:11px;font-weight:800;color:#063523}
      .mpr-warn{background:#FEF2F2;border:1px solid #FCA5A5;color:#991B1B;border-radius:12px;padding:9px 11px;font-size:11px;line-height:1.5;margin-bottom:10px}
      .mpr-tx-item{background:#fff;border:1px solid var(--border);border-radius:12px;padding:9px 10px;margin-bottom:6px;display:flex;align-items:center;gap:9px;cursor:pointer}
      .mpr-tx-dir{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:800;flex-shrink:0}
      .mpr-tx-dir.in{background:#D1FAE5;color:#065F46}
      .mpr-tx-dir.out{background:#FEE2E2;color:#B3261E}
      .mpr-tx-mid{flex:1;min-width:0}
      .mpr-tx-title{font-size:12px;font-weight:800;color:var(--text)}
      .mpr-tx-meta{font-size:10px;color:var(--muted);margin-top:1px}
      .mpr-tx-left{text-align:left;flex-shrink:0}
      .mpr-tx-amt{font-size:13px;font-weight:800;direction:ltr;display:block}
      .mpr-tx-amt.in{color:#0E7A4D}.mpr-tx-amt.out{color:#B3261E}
      .mpr-tx-run{font-size:9.5px;background:#FBF5E4;color:#5A440A;padding:1px 5px;border-radius:6px;direction:ltr;display:inline-block;margin-top:2px}
      .mpr-tbl-wrap{background:#fff;border:1px solid var(--border);border-radius:13px;overflow-x:auto;margin-bottom:11px}
      .mpr-tbl{width:100%;border-collapse:collapse;font-size:11px;text-align:right;white-space:nowrap}
      .mpr-tbl th{background:#EEF6F2;padding:7px 8px;font-weight:800;color:#063523;border-bottom:1px solid #CFE3D9}
      .mpr-tbl td{padding:7px 8px;border-bottom:1px solid var(--border);color:var(--text)}
      .mpr-tbl tr.tot td{font-weight:800;background:#FBF9F5}
      .mpr-print-bar{position:sticky;bottom:0;background:#fff;border-top:1px solid var(--border);padding:9px 14px;display:flex;gap:8px;flex-shrink:0}
    `;
    document.head.appendChild(st);
  }

  function getReportData() {
    const s = dbQuery(`
      SELECT COALESCE(SUM(sl.gross_amount_minor),0) AS gross,
             COALESCE(SUM(sl.commission_amount_minor),0) AS comm,
             COALESCE(SUM(sl.market_expense_minor),0) AS exp,
             COALESCE(SUM(sl.grower_advance_deduction_minor),0) AS adv_ded,
             COALESCE(SUM(sl.net_grower_due_minor),0) AS net_g,
             COUNT(DISTINCT si.id) AS inv_cnt,
             COALESCE(SUM(CASE WHEN sl.payment_type='cash' THEN sl.gross_amount_minor ELSE 0 END),0) AS cash_g,
             COALESCE(SUM(CASE WHEN sl.payment_type='credit' THEN sl.gross_amount_minor ELSE 0 END),0) AS credit_g
      FROM sales_lines sl JOIN sales_invoices si ON si.id = sl.invoice_id
      WHERE si.status = 'posted' AND si.invoice_date BETWEEN ? AND ?
    `, [dateFrom, dateTo]).rows?.[0] || {};

    const receipts = Number(dbQuery(`SELECT COALESCE(SUM(amount_minor),0) AS a FROM receipts WHERE status='posted' AND receipt_date BETWEEN ? AND ?`, [dateFrom, dateTo]).rows?.[0]?.a || 0);
    const payments = Number(dbQuery(`SELECT COALESCE(SUM(amount_minor),0) AS a FROM payments WHERE status='posted' AND payment_date BETWEEN ? AND ?`, [dateFrom, dateTo]).rows?.[0]?.a || 0);
    const advances = Number(dbQuery(`SELECT COALESCE(SUM(amount_minor),0) AS a FROM grower_advances WHERE status='posted' AND advance_date BETWEEN ? AND ?`, [dateFrom, dateTo]).rows?.[0]?.a || 0);

    const cashId = accId('1000');
    const opCash = Number(dbQuery(`
      SELECT COALESCE(SUM(jl.debit_minor - jl.credit_minor),0) AS bal
      FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
      WHERE jl.account_id = ? AND je.status = 'posted' AND je.entry_date < ?
    `, [cashId, dateFrom]).rows?.[0]?.bal || 0);

    const cashFlowRows = dbQuery(`
      SELECT je.id AS entry_id, je.entry_date, je.description, je.source_type, je.source_id,
             jl.debit_minor, jl.credit_minor
      FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
      WHERE jl.account_id = ? AND je.status = 'posted' AND je.entry_date BETWEEN ? AND ?
      ORDER BY je.entry_date ASC, je.id ASC
    `, [cashId, dateFrom, dateTo]).rows || [];

    let cashIn = 0, cashOut = 0;
    cashFlowRows.forEach(r => { cashIn += Number(r.debit_minor || 0); cashOut += Number(r.credit_minor || 0); });

    // فحص تطابق السلف مع قيود الصندوق
    const advPostedCash = Number(dbQuery(`
      SELECT COALESCE(SUM(jl.credit_minor),0) AS a
      FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
      WHERE jl.account_id = ? AND je.status = 'posted' AND je.source_type IN ('advance','grower_advance')
    `, [cashId]).rows?.[0]?.a || 0);
    const advTotalTable = Number(dbQuery(`SELECT COALESCE(SUM(amount_minor),0) AS a FROM grower_advances WHERE status='posted'`).rows?.[0]?.a || 0);

    return {
      gross: Number(s.gross || 0), comm: Number(s.comm || 0), exp: Number(s.exp || 0),
      adv_ded: Number(s.adv_ded || 0), net_g: Number(s.net_g || 0), inv_cnt: Number(s.inv_cnt || 0),
      cash_sales: Number(s.cash_g || 0), credit_sales: Number(s.credit_g || 0),
      receipts, payments, advances, opCash, cashIn, cashOut,
      closingCash: opCash + cashIn - cashOut,
      cashFlowRows,
      advMismatch: Math.abs(advTotalTable - advPostedCash)
    };
  }

  function renderDashboard() {
    const items = [
      { id: 'daily_summary', cat: 'cash', icon: '📊', title: 'ملخص اليومية (إغلاق اليوم)', desc: 'المبيعات، النقد والآجل، والصلحة وحركة الصندوق', badge: 'شائع' },
      { id: 'cash_flow', cat: 'cash', icon: '💵', title: 'حركة الصندوق', desc: 'أول المدة، الوارد، الصادر، والرصيد التراكمي' },
      { id: 'grower_settlement', cat: 'dues', icon: '🤝', title: 'تصفية الرعوي الشاملة', desc: 'تفصيل كل فاتورة: المبيع - الصلحة - المصاريف - السلف', badge: 'مهم' },
      { id: 'grower_dues', cat: 'dues', icon: '👨‍🌾', title: 'مستحقات الرعاة (عليك)', desc: 'صافي مستحقات الرعاة المتبقية حتى التاريخ' },
      { id: 'sales_report', cat: 'sales', icon: '📈', title: 'تقرير المبيعات (المقوتين)', desc: 'إجمالي مشتريات كل مقوت وعدد فواتيره' },
      { id: 'commission_report', cat: 'sales', icon: '💰', title: 'تقرير إيراد الصلحة', desc: 'عمولات الصلحة (أرباحك الفعلية) لكل فاتورة' },
      { id: 'advances_report', cat: 'sales', icon: '💸', title: 'تقرير سلف الرعاة', desc: 'السلف الممنوحة والمستردة والمتبقية' },
      { id: 'trial_balance', cat: 'final', icon: '⚖️', title: 'ميزان المراجعة', desc: 'توازن أرصدة الحسابات (مدين ودائن)' },
      { id: 'journal_ledger', cat: 'final', icon: '📖', title: 'دفتر اليومية العام', desc: 'جميع القيود المحاسبية المرحلة في الفترة' },
      { id: 'income_sheet', cat: 'final', icon: '🏦', title: 'قائمة الدخل والمركز المالي', desc: 'صافي الأرباح والأرصدة التراكمية للميزانية' }
    ];

    let filtered = items;
    if (activeCategory !== 'all') filtered = filtered.filter(x => x.cat === activeCategory);
    if (reportSearch) filtered = filtered.filter(x => x.title.toLowerCase().includes(reportSearch) || x.desc.toLowerCase().includes(reportSearch));

    const cats = { cash: '1. الصندوق واليومية', dues: '2. الحسابات والذمم', sales: '3. المبيعات والأرباح', final: '4. التقارير الختامية' };
    let html = '';
    Object.keys(cats).forEach(k => {
      const list = filtered.filter(x => x.cat === k);
      if (!list.length) return;
      html += `<div class="mpr-cat-title">${cats[k]}</div><div class="mpr-grid">` + list.map(x => `
        <div class="mpr-card" onclick="openReportView('${x.id}')">
          ${x.badge ? `<span class="mpr-badge">${x.badge}</span>` : ''}
          <div class="mpr-card-icon">${x.icon}</div>
          <h3>${x.title}</h3>
          <p>${x.desc}</p>
          <span class="mpr-card-arrow">عرض التقرير ←</span>
        </div>`).join('') + `</div>`;
    });
    document.getElementById('mpr-body').innerHTML = html || '<div class="card empty">لا توجد تقارير مطابقة.</div>';
  }

  function renderDailySummaryReport() {
    const d = getReportData();
    const cur = getCur();
    const cashPct = d.gross > 0 ? Math.round((d.cash_sales / d.gross) * 100) : 0;
    const creditPct = d.gross > 0 ? 100 - cashPct : 0;
    const r = 24, c = 2 * Math.PI * r;
    const offset = c - (cashPct / 100) * c;

    document.getElementById('mpr-body').innerHTML = `
      ${d.advMismatch > 0 ? `<div class="mpr-warn">⚠️ تنبيه: يوجد فرق (${fmt(d.advMismatch)} ${cur}) بين جدول سلف الرعاة وما تم خصمه من الصندوق في القيود.</div>` : ''}
      <div class="mpr-hero-card">
        <span class="mpr-hero-label">إجمالي المبيعات</span>
        <span style="float:left;font-size:10.5px;color:#7CF5B8">${d.inv_cnt} فاتورة</span><br>
        <strong class="mpr-hero-val">${fmt(d.gross)} ${cur}</strong>
        <div class="mpr-hero-sub">
          <span>نقد: ${fmt(d.cash_sales)} (${cashPct}%)</span>
          <span>آجل: ${fmt(d.credit_sales)} (${creditPct}%)</span>
        </div>
        <div class="mpr-hero-bar"><div class="mpr-hero-fill" style="width:${cashPct}%"></div></div>
      </div>

      <div class="mpr-chart-card">
        <div class="mpr-chart-box">
          <svg width="76" height="76" viewBox="0 0 76 76">
            <circle cx="38" cy="38" r="${r}" fill="none" stroke="#D4AF37" stroke-width="11"></circle>
            <circle cx="38" cy="38" r="${r}" fill="none" stroke="#0E7A4D" stroke-width="11"
                    stroke-dasharray="${c}" stroke-dashoffset="${offset}" transform="rotate(-90 38 38)"></circle>
          </svg>
          <div class="mpr-chart-text"><strong>${cashPct}%</strong><small style="font-size:8px">نقد</small></div>
        </div>
        <div style="flex:1;font-size:11px;line-height:1.7">
          <strong style="font-size:12px;color:#063523;display:block">تحليل المبيعات والخصومات</strong>
          <div>• إيراد الصلحة (لك): <strong style="color:#0E7A4D">${fmt(d.comm)} ${cur}</strong></div>
          <div>• مصاريف سوق (على الرعاة): <strong>${fmt(d.exp)} ${cur}</strong></div>
          <div>• سلف مستردة من الفواتير: <strong>${fmt(d.adv_ded)} ${cur}</strong></div>
          <div>• صافي مستحق للرعاة: <strong>${fmt(d.net_g)} ${cur}</strong></div>
        </div>
      </div>

      <div class="mpr-grid">
        <div class="mpr-card"><span>📥 سندات القبض</span><strong style="color:#0E7A4D;font-size:13.5px">${fmt(d.receipts)} ${cur}</strong></div>
        <div class="mpr-card"><span>📤 سندات الصرف</span><strong style="color:#B3261E;font-size:13.5px">${fmt(d.payments)} ${cur}</strong></div>
        <div class="mpr-card"><span>💸 سلف الرعاة (منصرف)</span><strong style="color:#B45309;font-size:13.5px">${fmt(d.advances)} ${cur}</strong></div>
        <div class="mpr-card"><span>🏦 رصيد الصندوق الختامي</span><strong style="color:#063523;font-size:13.5px">${fmt(d.closingCash)} ${cur}</strong></div>
      </div>
    `;
  }

  function renderCashFlowReport() {
    const d = getReportData();
    const cur = getCur();
    let run = d.opCash;
    const enriched = d.cashFlowRows.map(r => {
      run += Number(r.debit_minor || 0) - Number(r.credit_minor || 0);
      return Object.assign({}, r, { _run: run });
    }).reverse();

    document.getElementById('mpr-body').innerHTML = `
      ${d.advMismatch > 0 ? `<div class="mpr-warn">⚠️ تنبيه: يوجد فرق (${fmt(d.advMismatch)} ${cur}) بين إجمالي سلف الرعاة والخصم الفعلي من الصندوق. راجع قيد إضافة السلفة.</div>` : ''}
      <div class="mpr-hero-card">
        <span class="mpr-hero-label">الرصيد الختامي للصندوق (حتى ${dateTo})</span><br>
        <strong class="mpr-hero-val">${fmt(d.closingCash)} ${cur}</strong>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;font-size:10.5px;text-align:center;margin-top:6px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.16)">
          <div>أول المدة<br><strong>${fmt(d.opCash)}</strong></div>
          <div style="color:#7CF5B8">الوارد (+)<br><strong>+${fmt(d.cashIn)}</strong></div>
          <div style="color:#FFD27D">الصادر (-)<br><strong>-${fmt(d.cashOut)}</strong></div>
        </div>
      </div>
      <div class="mpr-cat-title">📜 حركات الصندوق (${enriched.length})</div>
    ` + (!enriched.length ? '<div class="card empty">لا توجد حركات صندوق في هذه الفترة.</div>' : enriched.map(r => {
      const isIn = Number(r.debit_minor) > 0;
      const amt = isIn ? r.debit_minor : r.credit_minor;
      return `
        <div class="mpr-tx-item" onclick="if(typeof openVoucherDetails==='function') openVoucherDetails('${esc(r.source_type)}',${r.source_id || 0},${r.entry_id})">
          <div class="mpr-tx-dir ${isIn ? 'in' : 'out'}">${isIn ? '↑' : '↓'}</div>
          <div class="mpr-tx-mid">
            <div class="mpr-tx-title">${esc(r.description)}</div>
            <div class="mpr-tx-meta">${esc(r.entry_date)}</div>
          </div>
          <div class="mpr-tx-left">
            <span class="mpr-tx-amt ${isIn ? 'in' : 'out'}">${isIn ? '+' : '-'}${fmt(amt)}</span>
            <span class="mpr-tx-run">رصيد: ${fmt(r._run)} ${cur}</span>
          </div>
        </div>`;
    }).join(''));
  }

  function renderGrowerSettlementReport() {
    const cur = getCur();
    const growers = dbQuery(`SELECT id, full_name FROM parties WHERE party_type IN ('grower','both') AND is_active=1 ORDER BY full_name ASC`).rows || [];
    const selector = `
      <div style="margin-bottom:10px">
        <select class="mpr-sel" style="width:100%" onchange="window._mprPickGrower(this.value)">
          <option value="">— جميع الرعاة (ملخص إجمالي) —</option>
          ${growers.map(g => `<option value="${g.id}" ${String(g.id)===String(selectedGrowerId)?'selected':''}>${esc(g.full_name)}</option>`).join('')}
        </select>
      </div>`;

    if (!selectedGrowerId) {
      const rows = dbQuery(`
        SELECT p.id, p.full_name,
          COALESCE((SELECT SUM(sl.gross_amount_minor) FROM sales_lines sl JOIN sales_invoices si ON si.id=sl.invoice_id WHERE si.grower_id=p.id AND si.status='posted' AND si.invoice_date BETWEEN ? AND ?),0) AS gross,
          COALESCE((SELECT SUM(sl.commission_amount_minor) FROM sales_lines sl JOIN sales_invoices si ON si.id=sl.invoice_id WHERE si.grower_id=p.id AND si.status='posted' AND si.invoice_date BETWEEN ? AND ?),0) AS comm,
          COALESCE((SELECT SUM(sl.market_expense_minor) FROM sales_lines sl JOIN sales_invoices si ON si.id=sl.invoice_id WHERE si.grower_id=p.id AND si.status='posted' AND si.invoice_date BETWEEN ? AND ?),0) AS exp,
          COALESCE((SELECT SUM(sl.net_grower_due_minor) FROM sales_lines sl JOIN sales_invoices si ON si.id=sl.invoice_id WHERE si.grower_id=p.id AND si.status='posted' AND si.invoice_date BETWEEN ? AND ?),0) AS net_g,
          COALESCE((SELECT SUM(jl.credit_minor - jl.debit_minor) FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id WHERE jl.party_id=p.id AND jl.account_id=? AND je.status='posted' AND je.entry_date <= ?),0) AS bal
        FROM parties p WHERE p.party_type IN ('grower','both') AND p.is_active=1
      `, [dateFrom, dateTo, dateFrom, dateTo, dateFrom, dateTo, dateFrom, dateTo, accId('2000'), dateTo]).rows || [];
      const active = rows.filter(r => r.gross > 0 || r.bal !== 0);
      document.getElementById('mpr-body').innerHTML = selector + `
        <div class="mpr-tbl-wrap"><table class="mpr-tbl">
          <thead><tr><th>الرعوي</th><th>المبيع</th><th>الصلحة</th><th>م.السوق</th><th>الصافي</th><th>الرصيد</th></tr></thead>
          <tbody>
            ${!active.length ? '<tr><td colspan="6" style="text-align:center">لا توجد بيانات</td></tr>' : active.map(r => `
              <tr onclick="window._mprPickGrower('${r.id}')">
                <td><strong>${esc(r.full_name)}</strong></td>
                <td>${fmt(r.gross)}</td><td style="color:#B45309">${fmt(r.comm)}</td>
                <td style="color:#B3261E">${fmt(r.exp)}</td><td>${fmt(r.net_g)}</td>
                <td style="font-weight:800;color:${r.bal>=0?'#0E7A4D':'#B3261E'}">${fmt(r.bal)}</td>
              </tr>`).join('')}
          </tbody>
        </table></div>`;
      return;
    }

    const gid = Number(selectedGrowerId);
    const invs = dbQuery(`
      SELECT si.id, si.invoice_date, si.invoice_no,
             COALESCE(SUM(sl.gross_amount_minor),0) AS gross,
             COALESCE(SUM(sl.commission_amount_minor),0) AS comm,
             COALESCE(SUM(sl.market_expense_minor),0) AS exp,
             COALESCE(SUM(sl.grower_advance_deduction_minor),0) AS adv_ded,
             COALESCE(SUM(sl.net_grower_due_minor),0) AS net_g
      FROM sales_invoices si JOIN sales_lines sl ON sl.invoice_id=si.id
      WHERE si.grower_id=? AND si.status='posted' AND si.invoice_date BETWEEN ? AND ?
      GROUP BY si.id ORDER BY si.invoice_date ASC, si.id ASC
    `, [gid, dateFrom, dateTo]).rows || [];

    const pays = dbQuery(`
      SELECT payment_date AS dt, payment_no AS no, 'سند صرف' AS kind, amount_minor AS amt, notes FROM payments WHERE party_id=? AND status='posted' AND payment_date BETWEEN ? AND ?
      UNION ALL
      SELECT advance_date AS dt, advance_no AS no, 'سلفة نقدية' AS kind, amount_minor AS amt, '' AS notes FROM grower_advances WHERE grower_id=? AND status='posted' AND advance_date BETWEEN ? AND ?
      ORDER BY dt ASC
    `, [gid, dateFrom, dateTo, gid, dateFrom, dateTo]).rows || [];

    let tG = 0, tC = 0, tE = 0, tAd = 0, tN = 0, tPay = 0;
    invs.forEach(i => { tG += +i.gross; tC += +i.comm; tE += +i.exp; tAd += +i.adv_ded; tN += +i.net_g; });
    pays.forEach(p => { if (p.kind === 'سند صرف') tPay += +p.amt; });
    const dueBal = Number(dbQuery(`SELECT COALESCE(SUM(jl.credit_minor - jl.debit_minor),0) AS b FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id WHERE jl.party_id=? AND jl.account_id=? AND je.status='posted' AND je.entry_date <= ?`, [gid, accId('2000'), dateTo]).rows?.[0]?.b || 0);
    const advBal = Number(dbQuery(`SELECT COALESCE(SUM(jl.debit_minor - jl.credit_minor),0) AS b FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id WHERE jl.party_id=? AND jl.account_id=? AND je.status='posted' AND je.entry_date <= ?`, [gid, accId('1200'), dateTo]).rows?.[0]?.b || 0);

    document.getElementById('mpr-body').innerHTML = selector + `
      <div class="mpr-hero-card">
        <span class="mpr-hero-label">صافي الرصيد المتبقي للرعوي (حتى ${dateTo})</span><br>
        <strong class="mpr-hero-val">${fmt(dueBal)} ${cur}</strong>
        <div class="mpr-hero-sub">
          <span>سلف متبقية عليه: ${fmt(advBal)} ${cur}</span>
          <span>الصافي بعد السلف: ${fmt(dueBal - advBal)} ${cur}</span>
        </div>
      </div>

      <div class="mpr-cat-title">1. تفصيل الفواتير والخصومات (ريال بريال)</div>
      <div class="mpr-tbl-wrap"><table class="mpr-tbl">
        <thead><tr><th>التاريخ</th><th>الفاتورة</th><th>الإجمالي</th><th>(-) الصلحة</th><th>(-) م.السوق</th><th>(-) سلفة</th><th>(=) الصافي</th></tr></thead>
        <tbody>
          ${!invs.length ? '<tr><td colspan="7" style="text-align:center">لا توجد فواتير</td></tr>' : invs.map(i => `
            <tr>
              <td>${esc(i.invoice_date)}</td><td>${esc(i.invoice_no)}</td>
              <td>${fmt(i.gross)}</td><td style="color:#B45309">${fmt(i.comm)}</td>
              <td style="color:#B3261E">${fmt(i.exp)}</td><td>${fmt(i.adv_ded)}</td>
              <td style="color:#0E7A4D;font-weight:800">${fmt(i.net_g)}</td>
            </tr>`).join('')}
          <tr class="tot"><td colspan="2">الإجمالي</td><td>${fmt(tG)}</td><td>${fmt(tC)}</td><td>${fmt(tE)}</td><td>${fmt(tAd)}</td><td>${fmt(tN)}</td></tr>
        </tbody>
      </table></div>

      <div class="mpr-cat-title">2. السلف والمدفوعات النقدية</div>
      <div class="mpr-tbl-wrap"><table class="mpr-tbl">
        <thead><tr><th>التاريخ</th><th>النوع</th><th>الرقم / البيان</th><th>المبلغ</th></tr></thead>
        <tbody>
          ${!pays.length ? '<tr><td colspan="4" style="text-align:center">لا توجد سندات صرف أو سلف</td></tr>' : pays.map(p => `
            <tr><td>${esc(p.dt)}</td><td>${esc(p.kind)}</td><td>${esc(p.no)}${p.notes ? ' - ' + esc(p.notes) : ''}</td><td style="font-weight:700">${fmt(p.amt)}</td></tr>`).join('')}
          <tr class="tot"><td colspan="3">إجمالي سندات الصرف المدفوعة</td><td>${fmt(tPay)} ${cur}</td></tr>
        </tbody>
      </table></div>`;
  }
  window._mprPickGrower = (val) => { selectedGrowerId = val; renderGrowerSettlementReport(); };

  function renderGrowerDuesReport() {
    const cur = getCur();
    const rows = (dbQuery(`
      SELECT p.id, p.full_name, p.phone,
        COALESCE((SELECT SUM(jl.credit_minor - jl.debit_minor) FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id WHERE jl.party_id=p.id AND jl.account_id=? AND je.status='posted' AND je.entry_date <= ?),0) AS due
      FROM parties p WHERE p.party_type IN ('grower','both') AND p.is_active=1
    `, [accId('2000'), dateTo]).rows || []).filter(r => r.due !== 0);
    const tot = rows.reduce((a, r) => a + r.due, 0);
    document.getElementById('mpr-body').innerHTML = `
      <div class="mpr-hero-card" style="background:linear-gradient(135deg,#7A5C0E,#4D3B0A)">
        <span class="mpr-hero-label">إجمالي مستحقات الرعاة (عليك) حتى ${dateTo}</span><br>
        <strong class="mpr-hero-val" style="color:#fff">${fmt(tot)} ${cur}</strong>
      </div>
      <div class="mpr-tbl-wrap"><table class="mpr-tbl">
        <thead><tr><th>#</th><th>الرعوي</th><th>الهاتف</th><th>المستحق</th></tr></thead>
        <tbody>
          ${!rows.length ? '<tr><td colspan="4" style="text-align:center">لا توجد مستحقات</td></tr>' : rows.map((r, i) => `
            <tr onclick="selectedGrowerId='${r.id}';openReportView('grower_settlement')">
              <td>${i + 1}</td><td><strong>${esc(r.full_name)}</strong></td><td>${esc(r.phone || '-')}</td>
              <td style="font-weight:800;color:${r.due>=0?'#0E7A4D':'#B3261E'}">${fmt(r.due)} ${cur}</td>
            </tr>`).join('')}
          <tr class="tot"><td colspan="3">الإجمالي</td><td>${fmt(tot)} ${cur}</td></tr>
        </tbody>
      </table></div>`;
  }

  function renderSalesReport() {
    const cur = getCur();
    const d = getReportData();
    const rows = dbQuery(`
      SELECT p.full_name AS buyer_name, COUNT(DISTINCT si.id) AS inv_cnt,
             COALESCE(SUM(sl.gross_amount_minor),0) AS gross,
             COALESCE(SUM(CASE WHEN sl.payment_type='cash' THEN sl.gross_amount_minor ELSE 0 END),0) AS cash_g,
             COALESCE(SUM(CASE WHEN sl.payment_type='credit' THEN sl.gross_amount_minor ELSE 0 END),0) AS credit_g
      FROM sales_lines sl JOIN sales_invoices si ON si.id=sl.invoice_id JOIN parties p ON p.id=sl.buyer_id
      WHERE si.status='posted' AND si.invoice_date BETWEEN ? AND ?
      GROUP BY p.id ORDER BY gross DESC
    `, [dateFrom, dateTo]).rows || [];
    document.getElementById('mpr-body').innerHTML = `
      <div class="mpr-hero-card">
        <span class="mpr-hero-label">إجمالي مبيعات الفترة</span><br>
        <strong class="mpr-hero-val">${fmt(d.gross)} ${cur}</strong>
        <div class="mpr-hero-sub"><span>نقد: ${fmt(d.cash_sales)}</span><span>آجل: ${fmt(d.credit_sales)}</span></div>
      </div>
      <div class="mpr-tbl-wrap"><table class="mpr-tbl">
        <thead><tr><th>المقوت</th><th>الفواتير</th><th>نقد</th><th>آجل</th><th>الإجمالي</th></tr></thead>
        <tbody>
          ${!rows.length ? '<tr><td colspan="5" style="text-align:center">لا توجد مبيعات</td></tr>' : rows.map(r => `
            <tr><td><strong>${esc(r.buyer_name)}</strong></td><td>${r.inv_cnt}</td><td>${fmt(r.cash_g)}</td><td>${fmt(r.credit_g)}</td><td style="font-weight:800">${fmt(r.gross)}</td></tr>`).join('')}
        </tbody>
      </table></div>`;
  }

  function renderCommissionReport() {
    const cur = getCur();
    const d = getReportData();
    const rows = dbQuery(`
      SELECT si.invoice_date, si.invoice_no, p.full_name AS grower_name,
             COALESCE(SUM(sl.gross_amount_minor),0) AS gross,
             COALESCE(SUM(sl.commission_amount_minor),0) AS comm
      FROM sales_invoices si JOIN sales_lines sl ON sl.invoice_id=si.id JOIN parties p ON p.id=si.grower_id
      WHERE si.status='posted' AND si.invoice_date BETWEEN ? AND ?
      GROUP BY si.id ORDER BY si.invoice_date DESC
    `, [dateFrom, dateTo]).rows || [];
    document.getElementById('mpr-body').innerHTML = `
      <div class="mpr-hero-card">
        <span class="mpr-hero-label">إيراد الصلحة (أرباحك الفعلية في الفترة)</span><br>
        <strong class="mpr-hero-val">${fmt(d.comm)} ${cur}</strong>
      </div>
      <div class="mpr-tbl-wrap"><table class="mpr-tbl">
        <thead><tr><th>التاريخ</th><th>الفاتورة</th><th>الرعوي</th><th>المبيع</th><th>الصلحة</th></tr></thead>
        <tbody>
          ${!rows.length ? '<tr><td colspan="5" style="text-align:center">لا توجد عمولات</td></tr>' : rows.map(r => `
            <tr><td>${esc(r.invoice_date)}</td><td>${esc(r.invoice_no)}</td><td><strong>${esc(r.grower_name)}</strong></td><td>${fmt(r.gross)}</td><td style="color:#0E7A4D;font-weight:800">${fmt(r.comm)}</td></tr>`).join('')}
          <tr class="tot"><td colspan="4">الإجمالي</td><td>${fmt(d.comm)} ${cur}</td></tr>
        </tbody>
      </table></div>`;
  }

  function renderAdvancesReport() {
    const cur = getCur();
    const rows = (dbQuery(`
      SELECT p.full_name,
        COALESCE((SELECT SUM(amount_minor) FROM grower_advances WHERE grower_id=p.id AND status='posted' AND advance_date BETWEEN ? AND ?),0) AS given,
        COALESCE((SELECT SUM(sl.grower_advance_deduction_minor) FROM sales_lines sl JOIN sales_invoices si ON si.id=sl.invoice_id WHERE si.grower_id=p.id AND si.status='posted' AND si.invoice_date BETWEEN ? AND ?),0) AS rec,
        COALESCE((SELECT SUM(jl.debit_minor - jl.credit_minor) FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id WHERE jl.party_id=p.id AND jl.account_id=? AND je.status='posted' AND je.entry_date <= ?),0) AS rem
      FROM parties p WHERE p.party_type IN ('grower','both') AND p.is_active=1
    `, [dateFrom, dateTo, dateFrom, dateTo, accId('1200'), dateTo]).rows || []).filter(r => r.given > 0 || r.rec > 0 || r.rem !== 0);
    const totRem = rows.reduce((a, r) => a + r.rem, 0);
    document.getElementById('mpr-body').innerHTML = `
      <div class="mpr-hero-card" style="background:linear-gradient(135deg,#B45309,#78350F)">
        <span class="mpr-hero-label">إجمالي رصيد السلف المتبقي على الرعاة</span><br>
        <strong class="mpr-hero-val">${fmt(totRem)} ${cur}</strong>
      </div>
      <div class="mpr-tbl-wrap"><table class="mpr-tbl">
        <thead><tr><th>الرعوي</th><th>ممنوح (فترة)</th><th>مسترد (فترة)</th><th>المتبقي</th></tr></thead>
        <tbody>
          ${!rows.length ? '<tr><td colspan="4" style="text-align:center">لا توجد سلف</td></tr>' : rows.map(r => `
            <tr><td><strong>${esc(r.full_name)}</strong></td><td style="color:#B3261E">${fmt(r.given)}</td><td style="color:#0E7A4D">${fmt(r.rec)}</td><td style="font-weight:800">${fmt(r.rem)}</td></tr>`).join('')}
        </tbody>
      </table></div>`;
  }

  function renderTrialBalanceReport() {
    const cur = getCur();
    const rows = dbQuery(`
      SELECT aa.account_code, aa.account_name,
             COALESCE(SUM(jl.debit_minor),0) AS deb,
             COALESCE(SUM(jl.credit_minor),0) AS crd
      FROM accounting_accounts aa
      LEFT JOIN journal_lines jl ON jl.account_id = aa.id
      LEFT JOIN journal_entries je ON je.id = jl.journal_entry_id AND je.status = 'posted' AND je.entry_date <= ?
      GROUP BY aa.id ORDER BY aa.account_code ASC
    `, [dateTo]).rows || [];
    let totD = 0, totC = 0;
    rows.forEach(r => { totD += +r.deb; totC += +r.crd; });
    document.getElementById('mpr-body').innerHTML = `
      <div class="mpr-cat-title">⚖️ ميزان المراجعة حتى ${dateTo}</div>
      <div class="mpr-tbl-wrap"><table class="mpr-tbl">
        <thead><tr><th>الحساب</th><th>مدين</th><th>دائن</th></tr></thead>
        <tbody>
          ${rows.map(r => `<tr><td><small>${r.account_code}</small> • <strong>${esc(r.account_name)}</strong></td><td style="color:#B3261E">${fmt(r.deb)}</td><td style="color:#0E7A4D">${fmt(r.crd)}</td></tr>`).join('')}
          <tr class="tot"><td>الإجمالي ${totD===totC?'✅ متوازن':'⚠️ غير متوازن'}</td><td>${fmt(totD)} ${cur}</td><td>${fmt(totC)} ${cur}</td></tr>
        </tbody>
      </table></div>`;
  }

  function renderJournalLedgerReport() {
    const cur = getCur();
    const rows = dbQuery(`
      SELECT je.id, je.entry_no, je.entry_date, je.description, je.source_type, je.source_id,
             COALESCE(SUM(jl.debit_minor),0) AS amt
      FROM journal_entries je JOIN journal_lines jl ON jl.journal_entry_id = je.id
      WHERE je.status='posted' AND je.entry_date BETWEEN ? AND ?
      GROUP BY je.id ORDER BY je.entry_date DESC, je.id DESC
    `, [dateFrom, dateTo]).rows || [];
    document.getElementById('mpr-body').innerHTML = `
      <div class="mpr-cat-title">📖 دفتر اليومية العام (${rows.length})</div>
    ` + (!rows.length ? '<div class="card empty">لا توجد قيود في هذه الفترة.</div>' : rows.map(r => `
      <div class="mpr-tx-item" onclick="if(typeof openVoucherDetails==='function') openVoucherDetails('${esc(r.source_type)}',${r.source_id || 0},${r.id})">
        <div class="mpr-tx-dir in">📜</div>
        <div class="mpr-tx-mid"><div class="mpr-tx-title">${esc(r.description)}</div><div class="mpr-tx-meta">${esc(r.entry_no)} • ${esc(r.entry_date)}</div></div>
        <div class="mpr-tx-left"><span class="mpr-tx-amt in">${fmt(r.amt)} ${cur}</span></div>
      </div>`).join(''));
  }

  function renderIncomeSheetReport() {
    const cur = getCur();
    const d = getReportData();
    const cash = getAccBalanceUpTo('1000', dateTo, 'debit');
    const buyers = getAccBalanceUpTo('1100', dateTo, 'debit');
    const adv = getAccBalanceUpTo('1200', dateTo, 'debit');
    const growers = getAccBalanceUpTo('2000', dateTo, 'credit');
    const mktExp = getAccBalanceUpTo('2100', dateTo, 'credit');
    const equity = getAccBalanceUpTo('3100', dateTo, 'credit');
    const commTot = getAccBalanceUpTo('4000', dateTo, 'credit');
    const totAssets = cash + buyers + adv;
    const totLiabEq = growers + mktExp + equity + commTot;

    document.getElementById('mpr-body').innerHTML = `
      <div class="mpr-cat-title">📊 قائمة الدخل (للفترة: ${dateFrom} إلى ${dateTo})</div>
      <div class="mpr-tbl-wrap"><table class="mpr-tbl">
        <tbody>
          <tr><td>إيراد الصلحة (العمولات)</td><td style="color:#0E7A4D;font-weight:800">${fmt(d.comm)} ${cur}</td></tr>
          <tr class="tot"><td>صافي أرباح المصلح (لا يتحمل مصاريف السوق)</td><td style="color:#0E7A4D">${fmt(d.comm)} ${cur}</td></tr>
        </tbody>
      </table></div>

      <div class="mpr-cat-title">🏦 المركز المالي التراكمي (حتى ${dateTo})</div>
      <div class="mpr-tbl-wrap"><table class="mpr-tbl">
        <thead><tr><th>البند</th><th>الرصيد الفعلي</th></tr></thead>
        <tbody>
          <tr><td colspan="2" style="background:#F3F1EB"><strong>الأصول (لك):</strong></td></tr>
          <tr><td>النقدية في الصندوق (1000)</td><td>${fmt(cash)} ${cur}</td></tr>
          <tr><td>ذمم المقوتين (1100)</td><td>${fmt(buyers)} ${cur}</td></tr>
          <tr><td>سلف الرعاة (1200)</td><td>${fmt(adv)} ${cur}</td></tr>
          <tr class="tot"><td>إجمالي الأصول</td><td>${fmt(totAssets)} ${cur}</td></tr>
          <tr><td colspan="2" style="background:#F3F1EB"><strong>الالتزامات وحقوق الملكية (عليك):</strong></td></tr>
          <tr><td>مستحقات الرعاة (2000)</td><td>${fmt(growers)} ${cur}</td></tr>
          <tr><td>مصاريف السوق المستحقة (2100)</td><td>${fmt(mktExp)} ${cur}</td></tr>
          <tr><td>الأرباح المدورة (3100)</td><td>${fmt(equity)} ${cur}</td></tr>
          <tr><td>إيراد الصلحة التراكمي (4000)</td><td>${fmt(commTot)} ${cur}</td></tr>
          <tr class="tot"><td>إجمالي الالتزامات وحقوق الملكية</td><td>${fmt(totLiabEq)} ${cur}</td></tr>
        </tbody>
      </table></div>`;
  }

  function renderActiveReport() {
    if (!document.getElementById('mpr-body')) return;
    const isDash = currentReportId === 'dashboard';
    document.getElementById('mpr-date-pills').style.display = isDash ? 'none' : 'flex';
    document.getElementById('mpr-dates-box').style.display = isDash ? 'none' : 'flex';
    document.getElementById('mpr-srch-container').style.display = isDash ? 'flex' : 'none';
    document.getElementById('mpr-pills').style.display = isDash ? 'flex' : 'none';
    document.getElementById('mpr-print-bar').style.display = isDash ? 'none' : 'flex';
    const backBtn = document.getElementById('mpr-back');
    if (backBtn) backBtn.textContent = isDash ? '✕ إغلاق' : '→ رجوع';
    document.getElementById('mpr-from').value = dateFrom;
    document.getElementById('mpr-to').value = dateTo;

    const titles = {
      dashboard: 'مركز التقارير المالية', daily_summary: 'ملخص اليومية (إغلاق اليوم)',
      cash_flow: 'حركة الصندوق', grower_settlement: 'تصفية الرعوي الشاملة',
      grower_dues: 'مستحقات الرعاة (عليك)', sales_report: 'تقرير المبيعات',
      commission_report: 'تقرير إيراد الصلحة', advances_report: 'تقرير سلف الرعاة',
      trial_balance: 'ميزان المراجعة', journal_ledger: 'دفتر اليومية العام',
      income_sheet: 'قائمة الدخل والمركز المالي'
    };
    document.getElementById('mpr-title-txt').textContent = titles[currentReportId] || 'التقارير';

    if (currentReportId === 'dashboard') renderDashboard();
    else if (currentReportId === 'daily_summary') renderDailySummaryReport();
    else if (currentReportId === 'cash_flow') renderCashFlowReport();
    else if (currentReportId === 'grower_settlement') renderGrowerSettlementReport();
    else if (currentReportId === 'grower_dues') renderGrowerDuesReport();
    else if (currentReportId === 'sales_report') renderSalesReport();
    else if (currentReportId === 'commission_report') renderCommissionReport();
    else if (currentReportId === 'advances_report') renderAdvancesReport();
    else if (currentReportId === 'trial_balance') renderTrialBalanceReport();
    else if (currentReportId === 'journal_ledger') renderJournalLedgerReport();
    else if (currentReportId === 'income_sheet') renderIncomeSheetReport();
  }

  window.openReportView = function (id) { currentReportId = id; renderActiveReport(); };

  function exportPdfReport() {
    const title = document.getElementById('mpr-title-txt').textContent;
    const content = document.getElementById('mpr-body').innerHTML;
    const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><style>
      body{font-family:sans-serif;padding:16px;direction:rtl;color:#111}
      .hdr{border-bottom:2px solid #063523;padding-bottom:8px;margin-bottom:14px;display:flex;justify-content:space-between}
      table{width:100%;border-collapse:collapse;font-size:11px;margin-top:8px}
      th,td{border:1px solid #ccc;padding:6px;text-align:right}th{background:#063523;color:#fff}
      select,button{display:none!important}
    </style></head><body>
      <div class="hdr"><div><strong>${esc(getCfg().officeName)}</strong></div><div>الفترة: ${dateFrom} إلى ${dateTo}</div></div>
      <h3 style="text-align:center">${esc(title)}</h3>${content}
    </body></html>`;
    if (hasNative()) window.MoslehDB.printHtml(html, title);
    else { const w = window.open('', '_blank'); w.document.write(html); w.document.close(); w.print(); }
  }

  function shareReportText() {
    const title = document.getElementById('mpr-title-txt').textContent;
    const txt = `*${title} - ${getCfg().officeName}*\nالفترة: ${dateFrom} إلى ${dateTo}\n` + (document.getElementById('mpr-body').innerText || '').slice(0, 2500);
    if (typeof openMoslehShare === 'function') openMoslehShare({ docTitle: title, text: txt, jobName: 'REP_' + currentReportId });
    else if (hasNative()) { window.MoslehDB.copyText(txt); toast('تم نسخ التقرير'); }
  }

  window.openReportsScreen = function () {
    injectReportsStyles();
    initDates();
    let scr = document.getElementById('screen-reports');
    if (!scr) {
      scr = document.createElement('div');
      scr.id = 'screen-reports';
      scr.style.cssText = 'position:fixed;inset:0;z-index:99960;background:#FBF9F5;display:none;flex-direction:column;';
      document.body.appendChild(scr);
    }
    scr.style.display = 'flex';
    scr.innerHTML = `
      <div class="mpr-screen">
        <div class="mpr-hdr"><div class="mpr-hdr-top">
          <button type="button" class="mpr-hbtn" id="mpr-back">✕ إغلاق</button>
          <div class="mpr-title"><h2 id="mpr-title-txt">مركز التقارير المالية</h2><small>المصلح برو • التقارير والطباعة</small></div>
        </div></div>
        <div class="mpr-filter-sec">
          <div class="mpr-srch-box" id="mpr-srch-container"><span>🔍</span><input type="text" id="mpr-srch" placeholder="ابحث عن تقرير..."></div>
          <div class="mpr-pills-row" id="mpr-pills">
            <button type="button" class="mpr-pill active" data-cat="all">الكل</button>
            <button type="button" class="mpr-pill" data-cat="cash">اليومية والصندوق</button>
            <button type="button" class="mpr-pill" data-cat="dues">الحسابات والذمم</button>
            <button type="button" class="mpr-pill" data-cat="sales">المبيعات والأرباح</button>
            <button type="button" class="mpr-pill" data-cat="final">الختامية</button>
          </div>
          <div class="mpr-pills-row" id="mpr-date-pills" style="display:none">
            <button type="button" class="mpr-pill active" data-df="today">اليوم</button>
            <button type="button" class="mpr-pill" data-df="week">الأسبوع</button>
            <button type="button" class="mpr-pill" data-df="month">الشهر</button>
            <button type="button" class="mpr-pill" data-df="year">السنة</button>
          </div>
          <div class="mpr-dates-row" id="mpr-dates-box" style="display:none">
            <input type="date" id="mpr-from"><span>إلى</span><input type="date" id="mpr-to">
          </div>
        </div>
        <div class="mpr-content" id="mpr-body"></div>
        <div class="mpr-print-bar" id="mpr-print-bar" style="display:none">
          <button class="btn btn-primary" style="flex:1" id="mpr-print-action">🖨️ طباعة / PDF</button>
          <button class="btn btn-gold" style="width:52px" id="mpr-share-action">📤</button>
        </div>
      </div>`;
    document.getElementById('mpr-back').onclick = () => {
      if (currentReportId === 'dashboard') scr.style.display = 'none';
      else { currentReportId = 'dashboard'; renderActiveReport(); }
    };
    document.getElementById('mpr-srch').oninput = (e) => { reportSearch = e.target.value.trim().toLowerCase(); renderDashboard(); };
    document.getElementById('mpr-from').onchange = (e) => { dateFrom = e.target.value; renderActiveReport(); };
    document.getElementById('mpr-to').onchange = (e) => { dateTo = e.target.value; renderActiveReport(); };
    document.querySelectorAll('#mpr-pills .mpr-pill').forEach(b => b.onclick = () => {
      document.querySelectorAll('#mpr-pills .mpr-pill').forEach(x => x.classList.remove('active'));
      b.classList.add('active'); activeCategory = b.dataset.cat; renderDashboard();
    });
    document.querySelectorAll('#mpr-date-pills .mpr-pill').forEach(b => b.onclick = () => {
      document.querySelectorAll('#mpr-date-pills .mpr-pill').forEach(x => x.classList.remove('active'));
      b.classList.add('active'); setDateFilter(b.dataset.df);
    });
    document.getElementById('mpr-print-action').onclick = exportPdfReport;
    document.getElementById('mpr-share-action').onclick = shareReportText;
    currentReportId = 'dashboard';
    renderActiveReport();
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

  const _origMore = window.loadMoreScreen;
  window.loadMoreScreen = function () { if (_origMore) _origMore(); injectReportsBtn(); };
  const _origDash = window.loadDashboard;
  window.loadDashboard = function () { if (_origDash) _origDash(); injectReportsBtn(); };
  const _origBack = window.goHomeFromAndroidBack;
  window.goHomeFromAndroidBack = function () {
    const scr = document.getElementById('screen-reports');
    if (scr && scr.style.display === 'flex') {
      if (currentReportId === 'dashboard') scr.style.display = 'none';
      else { currentReportId = 'dashboard'; renderActiveReport(); }
      return;
    }
    if (_origBack) _origBack();
  };
  setTimeout(injectReportsBtn, 400);
})();
