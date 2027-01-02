(function () {
  'use strict';

  let sortBy = 'recent'; // recent | amount | name | id
  let sortDir = 'desc';  // desc | asc
  let hideZero = false;
  let multiMode = false;
  let selectedParties = new Set();
  let lastPartiesRows = [];

  let activeParty = null;
  let stmtSearch = '';
  let stmtDateFrom = '';
  let stmtDateTo = '';
  let stmtRowsCache = [];
  let stmtSummaryCache = { dr: 0, cr: 0, net: 0 };

  const AR_MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  const hasNative = () => typeof window.MoslehDB !== 'undefined' && window.MoslehDB !== null;
  const getCfg = () => (window.MoslehSettings ? window.MoslehSettings.get() : { officeName: 'المصلح برو', currency: 'ر.ي', shareApp: 'whatsapp' });
  const getCur = () => getCfg().currency || 'ر.ي';
  const getWaPkg = () => getCfg().shareApp === 'whatsapp_business' ? 'com.whatsapp.w4b' : 'com.whatsapp';

  function injectStyles() {
    if (document.getElementById('mp-acc-styles')) return;
    const st = document.createElement('style');
    st.id = 'mp-acc-styles';
    st.textContent = `
      .mpa-sum-card{background:linear-gradient(135deg,#063523,#0A4D34);border:1.5px solid #D4AF37;border-radius:16px;padding:12px;color:#fff;margin-bottom:10px;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center}
      .mpa-sum-card small{display:block;font-size:10.5px;color:#CBE4D8}
      .mpa-sum-card strong{font-size:14px;direction:ltr;display:inline-block;margin-top:2px}
      .mpa-toolbar{display:flex;gap:6px;align-items:center;margin-bottom:8px;flex-wrap:wrap}
      .mpa-sort-sel{flex:1;min-width:130px;padding:7px 9px;border:1px solid var(--border);border-radius:10px;background:#fff;font-size:12px;font-weight:700;color:var(--text)}
      .mpa-tbtn{padding:7px 10px;border:1px solid var(--border);border-radius:10px;background:#fff;font-size:11.5px;font-weight:700;color:var(--text);cursor:pointer;white-space:nowrap}
      .mpa-tbtn.on{background:#0A4D34;color:#F3E5AB;border-color:#0A4D34}
      .mpa-multi-bar{background:#FBF5E4;border:1px solid #D4AF37;border-radius:12px;padding:8px 10px;margin-bottom:8px;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:700}

      .mpa-card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:11px 12px;margin-bottom:8px;display:flex;align-items:center;gap:10px;box-shadow:0 2px 6px rgba(10,77,52,0.04);cursor:pointer}
      .mpa-arrow{width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:800;flex-shrink:0}
      .mpa-arrow.dr{background:#FEE2E2;color:#B3261E}
      .mpa-arrow.cr{background:#D1FAE5;color:#065F46}
      .mpa-arrow.zr{background:#EFECE3;color:#5C6F66}
      .mpa-mid{flex:1;min-width:0}
      .mpa-name-row{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
      .mpa-seq{background:#EFECE3;color:#5C6F66;font-size:10px;font-weight:800;padding:1px 6px;border-radius:6px}
      .mpa-name{font-size:14px;font-weight:800;color:var(--text);word-break:break-word}
      .mpa-shield{font-size:12px;color:#D4AF37}
      .mpa-comm{display:flex;gap:6px;margin-top:6px}
      .mpa-cbtn{width:26px;height:26px;border-radius:8px;border:none;display:inline-flex;align-items:center;justify-content:center;font-size:12px;cursor:pointer}
      .mpa-c-call{background:#E0F2FE;color:#0284C7}
      .mpa-c-wa{background:#DCFCE7;color:#16A34A}
      .mpa-c-sms{background:#FEF3C7;color:#B45309}
      .mpa-left{text-align:left;flex-shrink:0}
      .mpa-bal{font-size:14px;font-weight:800;direction:ltr;display:block}
      .mpa-bal.dr{color:#B3261E}.mpa-bal.cr{color:#0E7A4D}.mpa-bal.zr{color:#5C6F66}
      .mpa-meta{font-size:10px;color:var(--muted);display:block;margin-top:1px}
      .mpa-edit-ico{background:none;border:none;color:#0A4D34;font-size:14px;cursor:pointer;padding:2px 4px;margin-top:2px}

      /* Fullscreen Statement Modal */
      #mp-acc-modal{position:fixed;inset:0;z-index:99970;background:var(--ivory);display:none;flex-direction:column;direction:rtl}
      #mp-acc-modal.open{display:flex}
      .mps-hdr{background:linear-gradient(135deg,#063523,#0A4D34);color:#fff;padding:12px 12px 14px;border-bottom:2px solid #D4AF37;flex-shrink:0}
      .mps-hdr-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .mps-hbtn{background:rgba(255,255,255,0.14);color:#fff;border:1px solid rgba(212,175,55,0.4);border-radius:9px;width:34px;height:34px;font-size:16px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
      .mps-title{flex:1;min-width:0}
      .mps-title h2{margin:0;font-size:16px;color:#F3E5AB;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .mps-title small{font-size:11px;color:#CBE4D8;display:flex;align-items:center;gap:6px;margin-top:2px}
      .mps-limit-pill{background:rgba(212,175,55,0.22);border:1px solid #D4AF37;color:#F3E5AB;padding:1px 7px;border-radius:999px;font-size:10px;font-weight:700}
      .mps-filter-bar{margin-top:8px;display:none;gap:6px;flex-wrap:wrap}
      .mps-filter-bar.open{display:flex}
      .mps-filter-bar input{flex:1;min-width:110px;padding:6px 8px;border-radius:8px;border:1px solid rgba(255,255,255,0.3);font-size:12px}

      .mps-body{flex:1;overflow-y:auto;padding:12px 12px 28px;-webkit-overflow-scrolling:touch}
      .mps-credit-wrap{margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.16);grid-column:1/-1;text-align:right}
      .mps-credit-bar{height:7px;background:rgba(255,255,255,0.2);border-radius:999px;overflow:hidden;margin-top:4px}
      .mps-credit-fill{height:100%;border-radius:999px;transition:width 0.25s}
      .mps-quick{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px}
      .mps-q-cr{background:#0E7A4D;color:#fff;border:none;border-radius:12px;padding:11px;font-size:13px;font-weight:800;cursor:pointer}
      .mps-q-dr{background:linear-gradient(135deg,#D4AF37,#B08D26);color:#1A1405;border:none;border-radius:12px;padding:11px;font-size:13px;font-weight:800;cursor:pointer}

      .mps-month-hdr{display:flex;align-items:center;justify-content:space-between;background:#EEF6F2;border:1px solid #CFE3D9;border-radius:10px;padding:6px 10px;margin:12px 0 6px;font-size:11.5px;font-weight:800;color:#063523}
      .mps-month-sub{font-size:10px;color:#5C6F66;font-weight:700;direction:ltr}
      .mps-tx{background:#fff;border:1px solid var(--border);border-radius:12px;padding:10px;margin-bottom:7px;display:flex;align-items:center;gap:9px;cursor:pointer}
      .mps-tx-mid{flex:1;min-width:0}
      .mps-tx-amt{font-size:14px;font-weight:800;direction:ltr;display:inline-block}
      .mps-tx-desc{font-size:12px;color:var(--text);margin-top:2px;word-break:break-word}
      .mps-tx-dt{font-size:10.5px;color:var(--muted);margin-top:2px;direction:ltr;text-align:right}
      .mps-tx-left{display:flex;flex-direction:column;align-items:flex-end;gap:5px;flex-shrink:0}
      .mps-run-pill{background:#FBF5E4;border:1px solid #E5D49B;color:#5A440A;font-size:10px;font-weight:800;padding:2px 7px;border-radius:8px;direction:ltr;white-space:nowrap}

      #mps-menu{position:fixed;top:52px;left:12px;z-index:99990;width:230px;background:#fff;border:1.5px solid #D4AF37;border-radius:14px;box-shadow:0 12px 30px rgba(0,0,0,0.28);display:none;overflow:hidden;direction:rtl}
      #mps-menu.open{display:block}
      .mps-mi{width:100%;background:none;border:none;padding:10px 14px;display:flex;align-items:center;gap:10px;font-size:13px;font-weight:700;color:#1B2A24;cursor:pointer;text-align:right}
      .mps-mi:active{background:#EEF6F2}
      .mps-msep{height:1px;background:#E5E0D5;margin:3px 0}
    `;
    document.head.appendChild(st);
  }

  function ensureListControls() {
    const scr = document.getElementById('screen-parties');
    if (!scr || document.getElementById('mpa-sum-card')) return;
    injectStyles();
    const listEl = document.getElementById('partiesList');

    const sum = document.createElement('div');
    sum.id = 'mpa-sum-card';
    sum.className = 'mpa-sum-card';
    listEl.parentNode.insertBefore(sum, listEl);

    const tb = document.createElement('div');
    tb.className = 'mpa-toolbar';
    tb.innerHTML = `
      <select class="mpa-sort-sel" id="mpa-sort-sel">
        <option value="recent">أحدث العمليات</option>
        <option value="amount">حسب المبلغ</option>
        <option value="name">أبجدياً (أ - ي)</option>
        <option value="id">حسب الرقم</option>
      </select>
      <button type="button" class="mpa-tbtn" id="mpa-sort-dir">⬇️</button>
      <button type="button" class="mpa-tbtn" id="mpa-hide-zero">إخفاء المصفرة</button>
      <button type="button" class="mpa-tbtn" id="mpa-multi-btn">☑️</button>
      <button type="button" class="mpa-tbtn" id="mpa-stats-btn">📊</button>
    `;
    listEl.parentNode.insertBefore(tb, listEl);

    const mb = document.createElement('div');
    mb.id = 'mpa-multi-bar';
    mb.className = 'mpa-multi-bar';
    mb.style.display = 'none';
    mb.innerHTML = `<span id="mpa-multi-cnt">المحدد: 0</span>
      <div style="display:flex;gap:6px">
        <button type="button" class="mpa-tbtn on" id="mpa-multi-copy">نسخ كشف المحددين</button>
        <button type="button" class="mpa-tbtn" id="mpa-multi-cancel">إلغاء</button>
      </div>`;
    listEl.parentNode.insertBefore(mb, listEl);

    document.getElementById('mpa-sort-sel').onchange = (e) => { sortBy = e.target.value; loadParties(true); };
    document.getElementById('mpa-sort-dir').onclick = (e) => { sortDir = sortDir === 'desc' ? 'asc' : 'desc'; e.target.textContent = sortDir === 'desc' ? '⬇️' : '⬆️'; loadParties(true); };
    document.getElementById('mpa-hide-zero').onclick = (e) => { hideZero = !hideZero; e.target.classList.toggle('on', hideZero); loadParties(true); };
    document.getElementById('mpa-multi-btn').onclick = (e) => {
      multiMode = !multiMode;
      selectedParties.clear();
      e.target.classList.toggle('on', multiMode);
      mb.style.display = multiMode ? 'flex' : 'none';
      loadParties(true);
    };
    document.getElementById('mpa-multi-cancel').onclick = () => { document.getElementById('mpa-multi-btn').click(); };
    document.getElementById('mpa-multi-copy').onclick = () => {
      const cur = getCur();
      const lines = lastPartiesRows.filter(p => selectedParties.has(p.id)).map(p => `- ${p.full_name}: ${p._net > 0 ? 'له' : 'عليه'} ${fmt(Math.abs(p._net))} ${cur}`);
      if (!lines.length) return toast('حدد حساباً واحداً على الأقل');
      const txt = `*ملخص أرصدة - ${getCfg().officeName}*\n` + lines.join('\n');
      if (hasNative()) window.MoslehDB.copyText(txt);
      toast('تم نسخ ملخص المحددين');
    };
    document.getElementById('mpa-stats-btn').onclick = openCategoryStats;
  }

  function openCategoryStats() {
    const cur = getCur();
    let maxDr = null, maxCr = null, cntDr = 0, cntCr = 0, cntZr = 0;
    lastPartiesRows.forEach(p => {
      if (p._net < 0) { cntDr++; if (!maxDr || p._net < maxDr._net) maxDr = p; }
      else if (p._net > 0) { cntCr++; if (!maxCr || p._net > maxCr._net) maxCr = p; }
      else cntZr++;
    });
    openModal('إحصائيات الفئة', `
      <div class="summary-box" style="margin-top:0">
        <div class="summary-row"><span>إجمالي الحسابات</span><strong>${lastPartiesRows.length}</strong></div>
        <div class="summary-row"><span>عليهم (مدينون لك)</span><strong style="color:#B3261E">${cntDr}</strong></div>
        <div class="summary-row"><span>لهم (دائنون عليك)</span><strong style="color:#0E7A4D">${cntCr}</strong></div>
        <div class="summary-row"><span>حسابات مصفرة</span><strong>${cntZr}</strong></div>
        ${maxDr ? `<div class="summary-row"><span>أعلى مدين لك</span><strong>${esc(maxDr.full_name)} (${fmt(Math.abs(maxDr._net))} ${cur})</strong></div>` : ''}
        ${maxCr ? `<div class="summary-row"><span>أعلى دائن عليك</span><strong>${esc(maxCr.full_name)} (${fmt(maxCr._net)} ${cur})</strong></div>` : ''}
      </div>
    `);
  }

  // --- شاشة قائمة الحسابات ---
  window.loadParties = function () {
    ensureListControls();
    const q = '%' + (document.getElementById('partySearch')?.value || '').trim() + '%';
    let typeClause = '';
    if (partyFilter === 'grower') typeClause = "AND p.party_type IN ('grower','both')";
    if (partyFilter === 'buyer') typeClause = "AND p.party_type IN ('buyer','both')";

    const res = dbQuery(`
      SELECT p.id, p.full_name, p.phone, p.party_type, COALESCE(p.credit_limit_minor,0) AS credit_limit,
        COALESCE((SELECT SUM(CASE WHEN jl.account_id=? THEN jl.debit_minor - jl.credit_minor ELSE 0 END) FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id WHERE jl.party_id=p.id AND je.status='posted'),0) AS buyer_bal,
        COALESCE((SELECT SUM(CASE WHEN jl.account_id=? THEN jl.credit_minor - jl.debit_minor ELSE 0 END) FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id WHERE jl.party_id=p.id AND je.status='posted'),0) AS grower_bal,
        COALESCE((SELECT COUNT(DISTINCT je.id) FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id WHERE jl.party_id=p.id AND je.status='posted'),0) AS tx_cnt,
        COALESCE((SELECT MAX(je.id) FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id WHERE jl.party_id=p.id AND je.status='posted'),0) AS last_je
      FROM parties p
      WHERE p.is_active=1 AND (p.full_name LIKE ? OR p.phone LIKE ?) ${typeClause}
    `, [accountsMap['1100'] || 0, accountsMap['2000'] || 0, q, q]);

    let rows = (res.ok ? res.rows : []).map(p => {
      // net > 0 = له (دائن), net < 0 = عليه (مدين)
      p._net = Number(p.grower_bal || 0) - Number(p.buyer_bal || 0);
      return p;
    });

    let totForYou = 0, totOnYou = 0;
    rows.forEach(p => { if (p._net < 0) totForYou += Math.abs(p._net); else totOnYou += p._net; });
    lastPartiesRows = rows.slice();

    const cur = getCur();
    const h2 = document.querySelector('#screen-parties .section-head h2');
    if (h2) h2.textContent = `الحسابات (${rows.length})`;
    const sumEl = document.getElementById('mpa-sum-card');
    if (sumEl) {
      const netAll = totForYou - totOnYou;
      sumEl.innerHTML = `
        <div><small>إجمالي لك</small><strong style="color:#7CF5B8">${fmt(totForYou)} ${cur}</strong></div>
        <div><small>إجمالي عليك</small><strong style="color:#FFD27D">${fmt(totOnYou)} ${cur}</strong></div>
        <div><small>الصافي</small><strong>${fmt(netAll)} ${cur}</strong></div>
      `;
    }

    if (hideZero) rows = rows.filter(p => p._net !== 0);
    const mult = sortDir === 'desc' ? -1 : 1;
    rows.sort((a, b) => {
      if (sortBy === 'recent') return (a.last_je - b.last_je) * mult || (a.id - b.id) * mult;
      if (sortBy === 'amount') return (Math.abs(a._net) - Math.abs(b._net)) * mult;
      if (sortBy === 'name') return a.full_name.localeCompare(b.full_name, 'ar') * mult;
      return (a.id - b.id) * mult;
    });

    const box = document.getElementById('partiesList');
    const moreBtn = document.getElementById('partiesMoreBtn');
    if (moreBtn) moreBtn.style.display = 'none';
    if (!rows.length) {
      box.innerHTML = '<div class="card empty">لا توجد حسابات مطابقة.</div>';
      return;
    }

    box.innerHTML = rows.map((p, i) => {
      const cls = p._net < 0 ? 'dr' : (p._net > 0 ? 'cr' : 'zr');
      const arr = p._net < 0 ? '↓' : (p._net > 0 ? '↑' : '•');
      const stTxt = p._net < 0 ? 'عليه (مدين)' : (p._net > 0 ? 'له (دائن)' : 'مصفر');
      const ph = esc(p.phone || '');
      const chk = selectedParties.has(p.id) ? 'checked' : '';
      return `
        <div class="mpa-card" data-pid="${p.id}">
          ${multiMode ? `<input type="checkbox" class="mpa-mchk" data-pid="${p.id}" ${chk} style="width:18px;height:18px;accent-color:#0A4D34">` : `<div class="mpa-arrow ${cls}">${arr}</div>`}
          <div class="mpa-mid">
            <div class="mpa-name-row">
              <span class="mpa-seq">${i + 1}</span>
              <span class="mpa-name">${esc(p.full_name)}</span>
              ${p.credit_limit > 0 ? `<span class="mpa-shield" title="سقف الدين">🛡️</span>` : ''}
            </div>
            <div class="mpa-comm">
              <button type="button" class="mpa-cbtn mpa-c-call" onclick="event.stopPropagation();mpQuickCall('${ph}')">📞</button>
              <button type="button" class="mpa-cbtn mpa-c-wa" onclick="event.stopPropagation();mpQuickWa('${ph}','${esc(p.full_name)}',${p._net})">💬</button>
              <button type="button" class="mpa-cbtn mpa-c-sms" onclick="event.stopPropagation();mpQuickSms('${ph}','${esc(p.full_name)}',${p._net})">✉️</button>
            </div>
          </div>
          <div class="mpa-left">
            <span class="mpa-bal ${cls}">${fmt(Math.abs(p._net))}</span>
            <span class="mpa-meta">${stTxt}</span>
            <span class="mpa-meta">${p.tx_cnt} عملية</span>
            <button type="button" class="mpa-edit-ico" onclick="event.stopPropagation();openEditPartyModal(${p.id})">✏️</button>
          </div>
        </div>
      `;
    }).join('');

    box.querySelectorAll('.mpa-card').forEach(card => {
      card.onclick = (e) => {
        const pid = Number(card.dataset.pid);
        if (multiMode) {
          const cb = card.querySelector('.mpa-mchk');
          if (e.target !== cb) cb.checked = !cb.checked;
          if (cb.checked) selectedParties.add(pid); else selectedParties.delete(pid);
          document.getElementById('mpa-multi-cnt').textContent = 'المحدد: ' + selectedParties.size;
          return;
        }
        const p = rows.find(x => x.id === pid);
        if (p) openPartyStatement(p.id, p.full_name);
      };
    });
  };

  function buildReminderText(name, net) {
    const cfg = getCfg();
    const cur = getCur();
    const side = net < 0 ? 'عليكم' : 'لكم';
    return `${cfg.officeName ? '*' + cfg.officeName + '*\n' : ''}السلام عليكم ${name}،\nنحيطكم علماً بأن رصيد حسابكم الحالي ${side}: *${fmt(Math.abs(net))} ${cur}*.\nالتاريخ: ${todayISO()}`;
  }
  window.mpQuickCall = (ph) => { if (!ph) return toast('لا يوجد رقم هاتف'); if (hasNative()) window.MoslehDB.dialPhone(ph); };
  window.mpQuickWa = (ph, name, net) => { if (!hasNative()) return toast('متاح داخل التطبيق'); const t = buildReminderText(name, net); if (window.MoslehDB.shareWhatsAppApp) window.MoslehDB.shareWhatsAppApp(ph, t, getWaPkg()); else window.MoslehDB.shareWhatsApp(ph, t); };
  window.mpQuickSms = (ph, name, net) => { if (!hasNative()) return toast('متاح داخل التطبيق'); window.MoslehDB.sendSms(ph, buildReminderText(name, net)); };

  // --- تعديل الحساب ---
  window.openEditPartyModal = function (partyId) {
    const r = dbQuery('SELECT id, full_name, phone, alt_phones, party_type, COALESCE(credit_limit_minor,0) AS credit_limit FROM parties WHERE id=? LIMIT 1', [partyId]).rows?.[0];
    if (!r) return toast('تعذر قراءة الحساب');
    openModal('تعديل الحساب', `
      <div class="form-group"><label>الاسم الكامل *</label><input type="text" class="input" id="epName" value="${esc(r.full_name)}"></div>
      <div class="form-group"><label>نوع الطرف</label>
        <select id="epType">
          <option value="grower" ${r.party_type==='grower'?'selected':''}>رعوي</option>
          <option value="buyer" ${r.party_type==='buyer'?'selected':''}>مقوت</option>
          <option value="both" ${r.party_type==='both'?'selected':''}>رعوي ومقوت</option>
        </select>
      </div>
      <div class="form-group"><label>رقم الهاتف</label><input type="tel" class="input" id="epPhone" value="${esc(r.phone || '')}"></div>
      <div class="form-group"><label>أرقام بديلة</label><input type="text" class="input" id="epAlt" value="${esc(r.alt_phones || '')}"></div>
      <div class="form-group"><label>سقف الدين / حد الائتمان (${getCur()})</label><input type="number" class="input" id="epLimit" value="${r.credit_limit || 0}"></div>
      <button class="btn btn-primary" onclick="saveEditedParty(${r.id})">حفظ التعديلات</button>
    `);
  };
  window.saveEditedParty = function (id) {
    const name = document.getElementById('epName').value.trim();
    const type = document.getElementById('epType').value;
    const phone = document.getElementById('epPhone').value.trim();
    const alt = document.getElementById('epAlt').value.trim();
    const limit = toMinor(document.getElementById('epLimit').value);
    if (!name) return toast('أدخل الاسم');
    const norm = phone.replace(/[^0-9]/g, '');
    const res = dbExec('UPDATE parties SET full_name=?, party_type=?, phone=?, alt_phones=?, credit_limit_minor=?, normalized_phone=? WHERE id=?', [name, type, phone, alt, limit, norm, id]);
    if (!res.ok) return toast('فشل الحفظ: ' + res.error);
    closeModal();
    toast('تم تحديث الحساب');
    if (typeof loadPartiesCache === 'function') loadPartiesCache();
    loadParties(true);
    if (activeParty && activeParty.id === id) renderStatement();
  };

  // --- شاشة تفاصيل الحساب (كشف الحساب) ---
  function ensureStatementModal() {
    if (document.getElementById('mp-acc-modal')) return;
    injectStyles();
    const div = document.createElement('div');
    div.id = 'mp-acc-modal';
    div.innerHTML = `
      <div class="mps-hdr">
        <div class="mps-hdr-top">
          <button type="button" class="mps-hbtn" id="mps-back">→</button>
          <div class="mps-title"><h2 id="mps-name">---</h2><small id="mps-sub"></small></div>
          <button type="button" class="mps-hbtn" id="mps-srch-btn">🔍</button>
          <button type="button" class="mps-hbtn" id="mps-cal-btn">📅</button>
          <button type="button" class="mps-hbtn" id="mps-menu-btn">⋮</button>
        </div>
        <div class="mps-filter-bar" id="mps-srch-bar"><input type="text" id="mps-srch-inp" placeholder="بحث في البيان أو المبلغ..."></div>
        <div class="mps-filter-bar" id="mps-cal-bar">
          <input type="date" id="mps-dt-from"><input type="date" id="mps-dt-to">
          <button type="button" class="mpa-tbtn" id="mps-dt-clr">مسح</button>
        </div>
      </div>
      <div class="mps-body" id="mps-body"></div>
      <div id="mps-menu">
        <button class="mps-mi" data-a="edit">✏️ تعديل الحساب</button>
        <button class="mps-mi" data-a="remind">💬 إرسال رسالة مطالبة</button>
        <button class="mps-mi" data-a="pdf">📄 إرسال كشف PDF</button>
        <button class="mps-mi" data-a="excel">📊 إرسال كشف Excel</button>
        <button class="mps-mi" data-a="import">⬇️ استيراد ذكي</button>
        <div class="mps-msep"></div>
        <button class="mps-mi" data-a="settle">🧹 تصفية الحساب</button>
        <button class="mps-mi" data-a="newpage">📖 بدء صفحة جديدة</button>
        <button class="mps-mi" data-a="undo">↩️ التراجع عن التصفية</button>
        <button class="mps-mi" data-a="accrual">📝 إضافة قيد استحقاق</button>
        <button class="mps-mi" data-a="refresh">🔄 تحديث البيانات</button>
      </div>
    `;
    document.body.appendChild(div);
    document.getElementById('mps-back').onclick = closeStatementModal;
    document.getElementById('mps-srch-btn').onclick = () => document.getElementById('mps-srch-bar').classList.toggle('open');
    document.getElementById('mps-cal-btn').onclick = () => document.getElementById('mps-cal-bar').classList.toggle('open');
    document.getElementById('mps-srch-inp').oninput = (e) => { stmtSearch = e.target.value.trim().toLowerCase(); renderStatement(); };
    document.getElementById('mps-dt-from').onchange = (e) => { stmtDateFrom = e.target.value; renderStatement(); };
    document.getElementById('mps-dt-to').onchange = (e) => { stmtDateTo = e.target.value; renderStatement(); };
    document.getElementById('mps-dt-clr').onclick = () => { stmtDateFrom = ''; stmtDateTo = ''; document.getElementById('mps-dt-from').value = ''; document.getElementById('mps-dt-to').value = ''; renderStatement(); };

    const menu = document.getElementById('mps-menu');
    document.getElementById('mps-menu-btn').onclick = (e) => { e.stopPropagation(); menu.classList.toggle('open'); };
    div.addEventListener('click', () => menu.classList.remove('open'));
    menu.querySelectorAll('.mps-mi').forEach(btn => {
      btn.onclick = (e) => { e.stopPropagation(); menu.classList.remove('open'); handleMenuAction(btn.dataset.a); };
    });
  }

  function closeStatementModal() {
    document.getElementById('mps-menu')?.classList.remove('open');
    document.getElementById('mp-acc-modal')?.classList.remove('open');
    activeParty = null;
  }

  window.openPartyStatement = function (partyId) {
    ensureStatementModal();
    activeParty = { id: Number(partyId) };
    stmtSearch = ''; stmtDateFrom = ''; stmtDateTo = '';
    document.getElementById('mps-srch-inp').value = '';
    document.getElementById('mps-dt-from').value = '';
    document.getElementById('mps-dt-to').value = '';
    document.getElementById('mps-srch-bar').classList.remove('open');
    document.getElementById('mps-cal-bar').classList.remove('open');
    renderStatement();
    document.getElementById('mp-acc-modal').classList.add('open');
  };

  window.mpRefreshActiveAccount = function () {
    if (activeParty && document.getElementById('mp-acc-modal')?.classList.contains('open')) renderStatement();
  };

  function preselectAndOpen(fnName, arg, selId, partyId) {
    if (typeof window[fnName] !== 'function') return;
    window[fnName](arg);
    setTimeout(() => {
      const sel = document.getElementById(selId);
      if (!sel) return;
      sel.value = String(partyId);
      const inp = sel.nextElementSibling?.querySelector('input');
      const opt = sel.options[sel.selectedIndex];
      if (inp && opt) inp.value = opt.textContent;
    }, 60);
  }

  function renderStatement() {
    if (!activeParty) return;
    const p = dbQuery('SELECT id, full_name, phone, party_type, COALESCE(credit_limit_minor,0) AS credit_limit, COALESCE(archived_before_entry_id,0) AS arch_id FROM parties WHERE id=? LIMIT 1', [activeParty.id]).rows?.[0];
    if (!p) return closeStatementModal();
    activeParty = p;
    const cur = getCur();
    const tLabel = p.party_type === 'grower' ? 'رعوي' : (p.party_type === 'buyer' ? 'مقوت' : 'رعوي ومقوت');
    document.getElementById('mps-name').textContent = p.full_name;
    document.getElementById('mps-sub').innerHTML = `<span>${tLabel}</span>` + (p.credit_limit > 0 ? `<span class="mps-limit-pill">سقف: ${fmt(p.credit_limit)} 🛡️</span>` : '');

    // رصيد مرحّل قبل الصفحة الجديدة
    let archNet = 0;
    if (p.arch_id > 0) {
      const aRes = dbQuery(`SELECT COALESCE(SUM(jl.credit_minor - jl.debit_minor),0) AS n FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id WHERE jl.party_id=? AND je.status='posted' AND je.id <= ?`, [p.id, p.arch_id]);
      archNet = Number(aRes.rows?.[0]?.n || 0);
    }

    const rows = dbQuery(`
      SELECT je.id AS entry_id, je.entry_no, je.entry_date, je.description, je.source_type, je.source_id,
             jl.debit_minor, jl.credit_minor
      FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id
      WHERE jl.party_id=? AND je.status='posted' AND je.id > ?
      ORDER BY je.entry_date ASC, je.id ASC
    `, [p.id, p.arch_id]).rows || [];

    let run = archNet, totDr = archNet < 0 ? Math.abs(archNet) : 0, totCr = archNet > 0 ? archNet : 0;
    const enriched = rows.map(r => {
      totDr += Number(r.debit_minor || 0);
      totCr += Number(r.credit_minor || 0);
      run += Number(r.credit_minor || 0) - Number(r.debit_minor || 0);
      return Object.assign({}, r, { _run: run });
    });
    stmtSummaryCache = { dr: totDr, cr: totCr, net: run };

    let filtered = enriched.slice().reverse();
    if (stmtSearch) filtered = filtered.filter(r => (r.description || '').toLowerCase().includes(stmtSearch) || String(r.debit_minor).includes(stmtSearch) || String(r.credit_minor).includes(stmtSearch));
    if (stmtDateFrom) filtered = filtered.filter(r => r.entry_date >= stmtDateFrom);
    if (stmtDateTo) filtered = filtered.filter(r => r.entry_date <= stmtDateTo);
    stmtRowsCache = filtered;

    // شريط الائتمان
    let creditHtml = '';
    if (p.credit_limit > 0) {
      const used = run < 0 ? Math.abs(run) : 0;
      const pct = Math.min(100, Math.round((used / p.credit_limit) * 100));
      const color = pct >= 90 ? '#EF4444' : (pct >= 70 ? '#F59E0B' : '#36D399');
      creditHtml = `<div class="mps-credit-wrap">
        <div style="display:flex;justify-content:space-between;font-size:10.5px;color:#CBE4D8"><span>استهلاك الائتمان</span><strong>${pct}%</strong></div>
        <div class="mps-credit-bar"><div class="mps-credit-fill" style="width:${pct}%;background:${color}"></div></div>
      </div>`;
    }

    const balLabel = run < 0 ? 'الرصيد عليه (مدين)' : (run > 0 ? 'الرصيد له (دائن)' : 'الرصيد');
    const balColor = run < 0 ? '#FFD27D' : (run > 0 ? '#7CF5B8' : '#fff');

    let html = `
      <div class="mpa-sum-card">
        <div><small>إجمالي له (دائن)</small><strong style="color:#7CF5B8">${fmt(totCr)}</strong></div>
        <div><small>إجمالي عليه (مدين)</small><strong style="color:#FFD27D">${fmt(totDr)}</strong></div>
        <div><small>${balLabel}</small><strong style="color:${balColor}">${fmt(Math.abs(run))}</strong></div>
        ${creditHtml}
      </div>
      <div class="mps-quick">
        <button type="button" class="mps-q-cr" id="mps-add-cr">+ إضافة له (دائن)</button>
        <button type="button" class="mps-q-dr" id="mps-add-dr">+ إضافة عليه (مدين)</button>
      </div>
    `;

    if (p.arch_id > 0) {
      html += `<div class="card" style="padding:8px 12px;font-size:12px;display:flex;justify-content:space-between;background:#EEF6F2">
        <span>📖 رصيد مرحّل (صفحة جديدة)</span><strong>${archNet < 0 ? 'عليه' : 'له'} ${fmt(Math.abs(archNet))} ${cur}</strong>
      </div>`;
    }

    if (!filtered.length) {
      html += '<div class="empty">لا توجد حركات مالية مطابقة.</div>';
    } else {
      const groups = new Map();
      filtered.forEach(r => {
        const ym = (r.entry_date || '').slice(0, 7) || 'غير محدد';
        if (!groups.has(ym)) groups.set(ym, []);
        groups.get(ym).push(r);
      });
      groups.forEach((items, ym) => {
        const [yr, mo] = ym.split('-');
        const mName = (mo && AR_MONTHS[Number(mo) - 1]) ? `${AR_MONTHS[Number(mo) - 1]} ${yr}` : ym;
        let mDr = 0, mCr = 0;
        items.forEach(x => { mDr += +x.debit_minor; mCr += +x.credit_minor; });
        html += `<div class="mps-month-hdr"><span>📅 ${mName}</span><span class="mps-month-sub">له: ${fmt(mCr)} | عليه: ${fmt(mDr)}</span></div>`;
        items.forEach(r => {
          const isDr = r.debit_minor > 0;
          const amt = isDr ? r.debit_minor : r.credit_minor;
          const runTxt = r._run < 0 ? `عليه: ${fmt(Math.abs(r._run))}` : `له: ${fmt(r._run)}`;
          const canShare = ['sales_invoice','receipt','payment','advance'].includes(r.source_type);
          html += `
            <div class="mps-tx" onclick="if(typeof openVoucherDetails==='function') openVoucherDetails('${esc(r.source_type)}',${r.source_id || 0},${r.entry_id})">
              <div class="mpa-arrow ${isDr ? 'dr' : 'cr'}">${isDr ? '↓' : '↑'}</div>
              <div class="mps-tx-mid">
                <div class="mps-tx-amt" style="color:${isDr ? '#B3261E' : '#0E7A4D'}">${fmt(amt)} ${cur}</div>
                <div class="mps-tx-desc">${esc(r.description || r.entry_no)}</div>
                <div class="mps-tx-dt">${esc(r.entry_date)}</div>
              </div>
              <div class="mps-tx-left">
                <span class="mps-run-pill">${runTxt}</span>
                ${canShare ? `<button type="button" class="mp-share-ico-btn" onclick="if(typeof shareSourceRecord==='function') shareSourceRecord(event,'${esc(r.source_type)}',${r.source_id})">📤</button>` : ''}
              </div>
            </div>
          `;
        });
      });
    }

    const body = document.getElementById('mps-body');
    body.innerHTML = html;

    document.getElementById('mps-add-cr').onclick = () => {
      closeStatementModal();
      if (p.party_type === 'buyer') preselectAndOpen('openVoucher', 'receipt', 'vParty', p.id);
      else preselectAndOpen('openNewInvoice', undefined, 'invGrower', p.id);
    };
    document.getElementById('mps-add-dr').onclick = () => {
      if (p.party_type === 'buyer') { if (typeof openAccrualModal === 'function') openAccrualModal(p.id); }
      else { closeStatementModal(); preselectAndOpen('openVoucher', 'payment', 'vParty', p.id); }
    };
  }

  // --- قائمة الثلاث نقاط (10 خيارات) ---
  function handleMenuAction(act) {
    if (!activeParty) return;
    const p = activeParty;
    const cur = getCur();
    const s = stmtSummaryCache;

    if (act === 'edit') return openEditPartyModal(p.id);
    if (act === 'refresh') { renderStatement(); return toast('تم تحديث البيانات'); }
    if (act === 'accrual') return typeof openAccrualModal === 'function' && openAccrualModal(p.id);
    if (act === 'import') {
      if (hasNative() && typeof window.MoslehDB.pickContact === 'function') {
        openEditPartyModal(p.id);
        toast('اختر جهة الاتصال لتحديث بيانات هذا الحساب');
      }
      return;
    }
    if (act === 'remind') {
      const txt = buildReminderText(p.full_name, s.net);
      if (typeof openMoslehShare === 'function') openMoslehShare({ phone: p.phone, text: txt, docTitle: 'رسالة مطالبة - ' + p.full_name, jobName: 'REM_' + p.id });
      return;
    }
    if (act === 'pdf') {
      const trs = stmtRowsCache.map(r => `<tr><td>${esc(r.entry_date)}</td><td style="text-align:right">${esc(r.description)}</td><td>${fmt(r.debit_minor)}</td><td>${fmt(r.credit_minor)}</td><td>${fmt(r._run)}</td></tr>`).join('');
      const printHtml = `<div><strong>الاسم:</strong> ${esc(p.full_name)} | <strong>التاريخ:</strong> ${todayISO()}</div>
        <table><thead><tr><th>التاريخ</th><th>البيان</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead><tbody>${trs}</tbody></table>
        <div class="sum"><div class="sum-r"><span>له</span><strong>${fmt(s.cr)} ${cur}</strong></div><div class="sum-r"><span>عليه</span><strong>${fmt(s.dr)} ${cur}</strong></div><div class="sum-r tot"><span>الصافي</span><span>${fmt(s.net)} ${cur}</span></div></div>`;
      if (window.moslehPrintHtml && window.moslehBuildDocHtml) {
        window.moslehPrintHtml(window.moslehBuildDocHtml({ docTitle: 'كشف حساب: ' + p.full_name, printHtml }, false), 'STMT_' + p.id, false);
      }
      return;
    }
    if (act === 'excel') {
      if (!hasNative() || typeof window.MoslehDB.shareCsvFile !== 'function') return toast('متاح داخل تطبيق أندرويد فقط');
      const lines = ['التاريخ,البيان,مدين,دائن,الرصيد'];
      stmtRowsCache.forEach(r => lines.push(`"${r.entry_date}","${String(r.description || '').replace(/"/g, '""')}",${r.debit_minor},${r.credit_minor},${r._run}`));
      lines.push(`"الإجمالي","",${s.dr},${s.cr},${s.net}`);
      window.MoslehDB.shareCsvFile(lines.join('\n'), `statement_${p.id}_${todayISO()}.csv`);
      return;
    }
    if (act === 'settle') {
      if (s.net === 0) return toast('الحساب مصفّر بالفعل');
      if (!confirm(`تصفية وتصفير رصيد ${p.full_name} (${fmt(Math.abs(s.net))} ${cur}) عبر الصندوق؟`)) return;
      const amt = Math.abs(s.net);
      const isBuyerSide = s.net < 0; // عليه -> قبض للصندوق
      const partyAcc = p.party_type === 'grower' ? accountsMap['2000'] : accountsMap['1100'];
      const jeNo = genSeqNo('STL', 'journal_entries', 'entry_no');
      const fyId = currentFY ? currentFY.id : null;
      const desc = 'تصفية حساب ' + p.full_name;
      const stmts = [
        { sql: `INSERT INTO journal_entries (entry_no,entry_date,source_type,source_id,description,status,fiscal_year_id) VALUES (?,?,'settlement',?,?,'posted',?)`, params: [jeNo, todayISO(), p.id, desc, fyId] },
        isBuyerSide
          ? { sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,NULL,?,?,0)`, params: ['$REF_0', accountsMap['1000'], desc, amt] }
          : { sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,?,?,?,0)`, params: ['$REF_0', partyAcc, p.id, desc, amt] },
        isBuyerSide
          ? { sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,?,?,0,?)`, params: ['$REF_0', partyAcc, p.id, desc, amt] }
          : { sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,NULL,?,0,?)`, params: ['$REF_0', accountsMap['1000'], desc, amt] },
        { sql: `INSERT INTO party_settlements (party_id,settlement_type,settlement_date,amount_minor,journal_entry_id,notes) VALUES (?,'settle',?,?,?,?)`, params: [p.id, todayISO(), amt, '$REF_0', desc] }
      ];
      const res = dbTx(stmts);
      if (!res.ok) return toast('فشلت التصفية: ' + res.error);
      toast('تمت تصفية الحساب');
      loadDashboard(); loadParties(true); renderStatement();
      return;
    }
    if (act === 'newpage') {
      const maxId = Number(dbQuery(`SELECT COALESCE(MAX(je.id),0) AS m FROM journal_lines jl JOIN journal_entries je ON je.id=jl.journal_entry_id WHERE jl.party_id=? AND je.status='posted'`, [p.id]).rows?.[0]?.m || 0);
      if (!maxId || maxId <= p.arch_id) return toast('لا توجد حركات جديدة لأرشفتها');
      if (!confirm('بدء صفحة جديدة؟ ستُخفى الحركات السابقة ويظهر الرصيد الحالي كـ «رصيد مرحّل» دون حذف أي بيانات.')) return;
      const res = dbTx([
        { sql: `INSERT INTO party_settlements (party_id,settlement_type,settlement_date,amount_minor,journal_entry_id,notes) VALUES (?,'newpage',?,?,?,?)`, params: [p.id, todayISO(), s.net, p.arch_id, 'بدء صفحة جديدة'] },
        { sql: `UPDATE parties SET archived_before_entry_id=? WHERE id=?`, params: [maxId, p.id] }
      ]);
      if (!res.ok) return toast('تعذر التنفيذ');
      toast('تم بدء صفحة جديدة');
      renderStatement();
      return;
    }
    if (act === 'undo') {
      const last = dbQuery(`SELECT * FROM party_settlements WHERE party_id=? AND is_undone=0 ORDER BY id DESC LIMIT 1`, [p.id]).rows?.[0];
      if (!last) return toast('لا توجد تصفية أو صفحة جديدة للتراجع عنها');
      if (!confirm(`التراجع عن آخر عملية (${last.settlement_type === 'settle' ? 'تصفية حساب' : 'بدء صفحة جديدة'})؟`)) return;
      if (last.settlement_type === 'newpage') {
        const prevArch = Number(last.journal_entry_id || 0);
        dbTx([
          { sql: `UPDATE parties SET archived_before_entry_id=? WHERE id=?`, params: [prevArch, p.id] },
          { sql: `UPDATE party_settlements SET is_undone=1 WHERE id=?`, params: [last.id] }
        ]);
      } else {
        const lines = dbQuery(`SELECT account_id,party_id,description,debit_minor,credit_minor FROM journal_lines WHERE journal_entry_id=?`, [last.journal_entry_id]).rows || [];
        const revNo = genSeqNo('JE', 'journal_entries', 'entry_no');
        const stmts = [
          { sql: `UPDATE journal_entries SET status='reversed' WHERE id=?`, params: [last.journal_entry_id] },
          { sql: `UPDATE party_settlements SET is_undone=1 WHERE id=?`, params: [last.id] },
          { sql: `INSERT INTO journal_entries (entry_no,entry_date,source_type,source_id,description,status,fiscal_year_id) VALUES (?,?,'reversal',?,'تراجع عن تصفية','posted',?)`, params: [revNo, todayISO(), last.id, currentFY ? currentFY.id : null] }
        ];
        lines.forEach(l => stmts.push({ sql: `INSERT INTO journal_lines (journal_entry_id,account_id,party_id,description,debit_minor,credit_minor) VALUES (?,?,?,?,?,?)`, params: ['$REF_2', l.account_id, l.party_id, 'عكس: ' + (l.description || ''), l.credit_minor, l.debit_minor] }));
        dbTx(stmts);
      }
      toast('تم التراجع بنجاح');
      loadDashboard(); loadParties(true); renderStatement();
    }
  }

  const origBack = window.goHomeFromAndroidBack;
  window.goHomeFromAndroidBack = function () {
    const m = document.getElementById('mp-acc-modal');
    if (m && m.classList.contains('open')) {
      const menu = document.getElementById('mps-menu');
      if (menu && menu.classList.contains('open')) { menu.classList.remove('open'); return; }
      return closeStatementModal();
    }
    if (origBack) origBack();
  };

  setTimeout(() => { if (activeTab === 'parties') loadParties(true); }, 250);
  // --- إظهار نافذة التفاصيل والتعديل فوق كشف الحساب والتقارير ---
  function bringModalToFront() {
    const body = document.getElementById('modalBody');
    if (!body) return;
    let el = body;
    while (el && el !== document.body) {
      if (getComputedStyle(el).position === 'fixed') el.style.zIndex = '99995';
      el = el.parentElement;
    }
    const toastEl = document.getElementById('toast');
    if (toastEl) toastEl.style.zIndex = '99999';
  }

  const _origOpenModal = window.openModal;
  if (typeof _origOpenModal === 'function') {
    window.openModal = function () {
      const res = _origOpenModal.apply(this, arguments);
      bringModalToFront();
      setTimeout(bringModalToFront, 20);
      return res;
    };
  }

  const _origEditInv = window.openEditInvoice;
  if (typeof _origEditInv === 'function') {
    window.openEditInvoice = function () {
      closeStatementModal();
      const rep = document.getElementById('screen-reports');
      if (rep) rep.style.display = 'none';
      return _origEditInv.apply(this, arguments);
    };
  }

  const _origVoucherDet = window.openVoucherDetails;
  if (typeof _origVoucherDet === 'function') {
    window.openVoucherDetails = function (st, sid, eid) {
      const res = _origVoucherDet(st === 'grower_advance' ? 'advance' : st, sid, eid);
      bringModalToFront();
      return res;
    };
  }
  // --- إظهار تفصيل الفاتورة (ريال بريال) داخل كشف حساب الرعوي ---
  function enrichGrowerStatement() {
    if (!activeParty || activeParty.party_type === 'buyer') return;
    const body = document.getElementById('mps-body');
    if (!body) return;

    const quick = body.querySelector('.mps-quick');
    if (quick && !body.querySelector('#mps-grower-settle-btn') && typeof window.openReportsScreen === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'mps-grower-settle-btn';
      btn.className = 'btn btn-outline';
      btn.style.cssText = 'width:100%;margin-bottom:10px;padding:8px;font-size:12px;font-weight:800;border-color:#D4AF37;color:#063523;background:#FBF5E4;';
      btn.textContent = '🤝 عرض وطباعة التصفية الشاملة للرعوي (ريال بريال)';
      btn.onclick = () => {
        const gid = String(activeParty.id);
        closeStatementModal();
        window.openReportsScreen();
        if (typeof window.openReportView === 'function') window.openReportView('grower_settlement');
        if (typeof window._mprPickGrower === 'function') window._mprPickGrower(gid);
      };
      quick.parentNode.insertBefore(btn, quick.nextSibling);
    }

    body.querySelectorAll('.mps-tx').forEach(card => {
      if (card.dataset.mpEnriched) return;
      const oc = card.getAttribute('onclick') || '';
      const m = oc.match(/'sales_invoice'\s*,\s*(\d+)/);
      if (!m) return;
      card.dataset.mpEnriched = '1';
      const invId = Number(m[1]);
      if (!invId) return;

      const r = dbQuery(`
        SELECT COALESCE(SUM(gross_amount_minor),0) AS g,
               COALESCE(SUM(commission_amount_minor),0) AS c,
               COALESCE(SUM(market_expense_minor),0) AS e,
               COALESCE(SUM(grower_advance_deduction_minor),0) AS a,
               COALESCE(SUM(net_grower_due_minor),0) AS n,
               (SELECT notes FROM sales_invoices WHERE id=?) AS notes
        FROM sales_lines WHERE invoice_id=?
      `, [invId, invId]).rows?.[0];
      if (!r || !Number(r.g)) return;

      const mid = card.querySelector('.mps-tx-mid');
      if (!mid) return;
      const parts = [`المبيع: <b>${fmt(r.g)}</b>`];
      if (Number(r.c) > 0) parts.push(`الصلحة: <b style="color:#B45309">-${fmt(r.c)}</b>`);
      if (Number(r.e) > 0) parts.push(`م.السوق: <b style="color:#B3261E">-${fmt(r.e)}</b>`);
      if (Number(r.a) > 0) parts.push(`دفعة: <b style="color:#0284C7">-${fmt(r.a)}</b>`);
      parts.push(`الصافي: <b style="color:#0E7A4D">${fmt(r.n)}</b>`);

      const strip = document.createElement('div');
      strip.style.cssText = 'margin-top:5px;padding:4px 6px;background:#FBF9F5;border:1px dashed #D8D2C5;border-radius:7px;font-size:9.8px;line-height:1.55;color:#3B4C44;';
      strip.innerHTML = parts.join(' <span style="color:#CCC">|</span> ') + (r.notes ? `<div style="color:#0A4D34;margin-top:2px">البيان: ${esc(r.notes)}</div>` : '');
      mid.appendChild(strip);
    });
  }

  const _origRenderStmt = renderStatement;
  renderStatement = function () {
    _origRenderStmt();
    enrichGrowerStatement();
  };
})();
