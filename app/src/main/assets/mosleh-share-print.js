(function () {
  'use strict';

  let currentPayload = null;
  const hasNative = () => typeof window.MoslehDB !== 'undefined' && window.MoslehDB !== null;
  const getCfg = () => (window.MoslehSettings ? window.MoslehSettings.get() : {
    officeName: 'المصلح برو', officeLogo: '', officePhone: '', officeAddress: '',
    invoiceFooter: '', currency: 'ر.ي', shareApp: 'whatsapp', paperSize: '80mm',
    msgIncludeOffice: true, msgIncludeBalance: true
  });

  function showMsg(msg) {
    if (typeof toast === 'function') toast(msg);
  }

  function injectShareStyles() {
    if (document.getElementById('mp-share-styles')) return;
    const css = `
      .mp-share-ico-btn {
        width: 32px; height: 32px; border-radius: 50%; flex-shrink: 0;
        background: #EEF6F2; color: #0A4D34; border: 1px solid #CFE3D9;
        display: inline-flex; align-items: center; justify-content: center;
        cursor: pointer; padding: 0; font-size: 14px;
      }
      .mp-share-ico-btn:active { background: #D1FAE5; transform: scale(0.92); }
      .mp-share-ico-btn svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 2; }
      .mp-item-right { display: flex; align-items: center; gap: 8px; }

      #mp-share-overlay {
        position: fixed; inset: 0; z-index: 2147483000;
        background: rgba(6, 53, 35, 0.62); display: none;
        align-items: center; justify-content: center; padding: 18px;
        direction: rtl; backdrop-filter: blur(2px);
      }
      #mp-share-overlay.open { display: flex; }
      .mp-share-box {
        width: 100%; max-width: 360px; background: #FBF9F5;
        border: 1.5px solid #D4AF37; border-radius: 22px;
        padding: 18px 16px 20px; box-shadow: 0 18px 40px rgba(0,0,0,0.35);
      }
      .mp-share-head {
        display: flex; align-items: center; justify-content: space-between;
        margin-bottom: 16px;
      }
      .mp-share-head h3 { margin: 0; font-size: 16px; font-weight: 800; color: #063523; }
      .mp-share-close {
        width: 30px; height: 30px; border-radius: 50%; border: none;
        background: #EFECE3; color: #063523; font-size: 15px; font-weight: 700; cursor: pointer;
      }
      .mp-share-grid {
        display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px 10px;
      }
      .mp-share-opt {
        background: none; border: none; display: flex; flex-direction: column;
        align-items: center; gap: 7px; cursor: pointer; padding: 4px 0;
      }
      .mp-share-opt:active { transform: scale(0.93); }
      .mp-share-circle {
        width: 54px; height: 54px; border-radius: 50%;
        display: flex; align-items: center; justify-content: center;
        font-size: 22px; box-shadow: 0 4px 10px rgba(0,0,0,0.08);
      }
      .mp-share-opt span { font-size: 11.5px; font-weight: 700; color: #1B2A24; text-align: center; }
      .mp-c-wa { background: #E3F9EC; color: #16A34A; border: 1px solid #BBF7D0; }
      .mp-c-sms { background: #E0F2FE; color: #0284C7; border: 1px solid #BAE6FD; }
      .mp-c-th { background: #F1F5F9; color: #334155; border: 1px solid #CBD5E1; }
      .mp-c-img { background: #F3E8FF; color: #9333EA; border: 1px solid #E9D5FF; }
      .mp-c-pdf { background: #FEE2E2; color: #DC2626; border: 1px solid #FECACA; }
      .mp-c-cp { background: #FEF3C7; color: #B45309; border: 1px solid #FDE68A; }

      .mp-share-preview {
        margin-top: 14px; padding: 9px 11px; background: #fff;
        border: 1px solid #E5E0D5; border-radius: 10px;
        font-size: 11.5px; color: #5C6F66; white-space: pre-wrap;
        max-height: 90px; overflow-y: auto; line-height: 1.5;
      }
    `;
    const st = document.createElement('style');
    st.id = 'mp-share-styles';
    st.textContent = css;
    document.head.appendChild(st);
  }

  function injectShareModal() {
    if (document.getElementById('mp-share-overlay')) return;
    const div = document.createElement('div');
    div.id = 'mp-share-overlay';
    div.innerHTML = `
      <div class="mp-share-box">
        <div class="mp-share-head">
          <h3 id="mp-share-title">إرسال سند العملية</h3>
          <button type="button" class="mp-share-close" id="mp-share-close">✕</button>
        </div>
        <div class="mp-share-grid">
          <button type="button" class="mp-share-opt" data-act="wa">
            <div class="mp-share-circle mp-c-wa">💬</div><span>واتساب</span>
          </button>
          <button type="button" class="mp-share-opt" data-act="sms">
            <div class="mp-share-circle mp-c-sms">✉️</div><span>رسالة SMS</span>
          </button>
          <button type="button" class="mp-share-opt" data-act="thermal">
            <div class="mp-share-circle mp-c-th">🖨️</div><span>طباعة حرارية</span>
          </button>
          <button type="button" class="mp-share-opt" data-act="image">
            <div class="mp-share-circle mp-c-img">🖼️</div><span>مشاركة كصورة</span>
          </button>
          <button type="button" class="mp-share-opt" data-act="pdf">
            <div class="mp-share-circle mp-c-pdf">📄</div><span>إرسال PDF</span>
          </button>
          <button type="button" class="mp-share-opt" data-act="copy">
            <div class="mp-share-circle mp-c-cp">📋</div><span>نسخ النص</span>
          </button>
        </div>
        <div class="mp-share-preview" id="mp-share-preview"></div>
      </div>
    `;
    div.addEventListener('click', (e) => { if (e.target === div) closeShareModal(); });
    document.body.appendChild(div);
    document.getElementById('mp-share-close').addEventListener('click', closeShareModal);
    div.querySelectorAll('.mp-share-opt').forEach(btn => {
      btn.addEventListener('click', () => executeShareAction(btn.dataset.act));
    });
  }

  function closeShareModal() {
    document.getElementById('mp-share-overlay')?.classList.remove('open');
  }

  function getWaPackage(cfg) {
    return cfg.shareApp === 'whatsapp_business' ? 'com.whatsapp.w4b' : 'com.whatsapp';
  }

  // --- جلب رصيد الطرف الحالي ---
  function getPartyBalanceText(partyId) {
    if (!partyId || typeof dbQuery !== 'function') return '';
    const pRes = dbQuery('SELECT party_type FROM parties WHERE id = ? LIMIT 1', [partyId]);
    if (!pRes.ok || !pRes.rows.length) return '';
    const pt = pRes.rows[0].party_type;
    const cfg = getCfg();
    const cur = cfg.currency || 'ر.ي';
    const bRes = dbQuery(`
      SELECT
        COALESCE(SUM(CASE WHEN jl.account_id = ? THEN jl.debit_minor - jl.credit_minor ELSE 0 END), 0) AS buyer_bal,
        COALESCE(SUM(CASE WHEN jl.account_id = ? THEN jl.credit_minor - jl.debit_minor ELSE 0 END), 0) AS grower_bal
      FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
      WHERE jl.party_id = ? AND je.status = 'posted'
    `, [accountsMap['1100'] || 0, accountsMap['2000'] || 0, partyId]);
    if (!bRes.ok || !bRes.rows.length) return '';
    const bb = Number(bRes.rows[0].buyer_bal || 0);
    const gb = Number(bRes.rows[0].grower_bal || 0);
    if (pt === 'buyer') return `عليه ${fmt(bb)} ${cur}`;
    if (pt === 'grower') return `له ${fmt(gb)} ${cur}`;
    return `له ${fmt(gb)} | عليه ${fmt(bb)} ${cur}`;
  }

  function formatFromTemplate(tplKey, data) {
    const cfg = getCfg();
    let txt = cfg[tplKey] || '';
    if (!txt) {
      txt = `${data.البيان || 'عملية'}\nالاسم: ${data.الاسم}\nالمبلغ: ${data.المبلغ}\nالتاريخ: ${data.التاريخ}`;
    } else {
      Object.keys(data).forEach(k => { txt = txt.split('{' + k + '}').join(data[k] || ''); });
    }
    if (!cfg.msgIncludeBalance) {
      txt = txt.replace(/رصيدكم الحالي.*$/gm, '').replace(/الرصيد المتبقي.*$/gm, '').trim();
    }
    if (cfg.msgIncludeOffice && cfg.officeName) {
      txt = `*${cfg.officeName}*\n` + txt;
    }
    return txt;
  }

  // --- فتح نافذة المشاركة ---
  window.openMoslehShare = function (payload) {
    injectShareStyles();
    injectShareModal();
    currentPayload = payload;
    document.getElementById('mp-share-title').textContent = payload.modalTitle || 'إرسال سند العملية';
    document.getElementById('mp-share-preview').textContent = payload.text || '';
    document.getElementById('mp-share-overlay').classList.add('open');
  };

  // --- بناء HTML للطباعة (عادي PDF أو حراري) ---
  function buildPrintHtml(payload, isThermal) {
    const cfg = getCfg();
    const width = isThermal ? (cfg.paperSize === '58mm' ? '54mm' : '74mm') : '100%';
    const logoHtml = cfg.officeLogo ? `<img src="${cfg.officeLogo}" style="width:52px;height:52px;object-fit:contain;border-radius:10px;margin-bottom:6px">` : '';
    const bodyHtml = payload.printHtml || `<div style="white-space:pre-wrap;line-height:1.8;font-size:${isThermal ? '12px' : '14px'}">${esc(payload.text)}</div>`;
    return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">
      <style>
        @page { margin: ${isThermal ? '3mm' : '12mm'}; }
        body { font-family: Tahoma, Arial, sans-serif; direction: rtl; color: #111; margin: 0 auto; width: ${width}; }
        .hdr { text-align: center; border-bottom: 2px solid #063523; padding-bottom: 10px; margin-bottom: 12px; }
        .hdr h2 { margin: 0; font-size: ${isThermal ? '15px' : '20px'}; color: #063523; }
        .hdr p { margin: 3px 0 0; font-size: ${isThermal ? '10px' : '12px'}; color: #555; }
        .ttl { text-align: center; font-weight: 800; font-size: ${isThermal ? '13px' : '16px'}; background: #EEF6F2; padding: 6px; border-radius: 6px; margin-bottom: 12px; color: #063523; }
        table { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: ${isThermal ? '10.5px' : '12.5px'}; }
        th { background: #063523; color: #F3E5AB; padding: 6px 4px; border: 1px solid #063523; }
        td { padding: 6px 4px; border: 1px solid #ccc; text-align: center; }
        .sum { border: 1px solid #063523; border-radius: 6px; padding: 8px 10px; margin-top: 10px; background: #FBF9F5; }
        .sum-r { display: flex; justify-content: space-between; margin: 4px 0; font-size: ${isThermal ? '11.5px' : '13.5px'}; }
        .sum-r.tot { border-top: 1px dashed #063523; padding-top: 6px; font-weight: 800; font-size: ${isThermal ? '13px' : '15px'}; color: #063523; }
        .ftr { margin-top: 16px; padding-top: 8px; border-top: 1px dashed #aaa; text-align: center; font-size: ${isThermal ? '9.5px' : '11px'}; color: #555; }
      </style></head><body>
      <div class="hdr">
        ${logoHtml}
        <h2>${esc(cfg.officeName || 'المصلح برو')}</h2>
        ${cfg.officePhone ? `<p>هاتف: ${esc(cfg.officePhone)}</p>` : ''}
        ${cfg.officeAddress ? `<p>${esc(cfg.officeAddress)}</p>` : ''}
      </div>
      <div class="ttl">${esc(payload.docTitle || 'سند عملية')}</div>
      ${bodyHtml}
      ${cfg.invoiceFooter ? `<div class="ftr">${esc(cfg.invoiceFooter)}</div>` : ''}
      </body></html>`;
  }

  window.moslehPrintHtml = function (html, jobName, isThermal) {
    if (!hasNative() || typeof window.MoslehDB.printHtml !== 'function') {
      return showMsg('الطباعة متاحة داخل تطبيق أندرويد فقط');
    }
    window.MoslehDB.printHtml(html, jobName || 'MoslehPro');
  };

  window.moslehBuildDocHtml = buildPrintHtml;

  // --- رسم بطاقة السند كصورة PNG ---
  function renderCardImage(payload, cb) {
    const cfg = getCfg();
    const lines = String(payload.text || '').split('\n');
    const W = 720;
    const lineH = 38;
    const H = Math.max(380, 210 + lines.length * lineH + (cfg.invoiceFooter ? 60 : 20));
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');

    // خلفية
    ctx.fillStyle = '#FBF9F5';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, W - 24, H - 24);

    // ترويسة
    ctx.fillStyle = '#063523';
    ctx.fillRect(15, 15, W - 30, 115);
    ctx.fillStyle = '#F3E5AB';
    ctx.font = 'bold 34px Tahoma, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(cfg.officeName || 'المصلح برو', W / 2, 68);
    ctx.fillStyle = '#CBE4D8';
    ctx.font = '20px Tahoma, Arial, sans-serif';
    ctx.fillText(payload.docTitle || 'سند عملية', W / 2, 108);

    // النص
    ctx.fillStyle = '#1B2A24';
    ctx.textAlign = 'right';
    let y = 175;
    lines.forEach(raw => {
      const clean = raw.replace(/\*/g, '');
      ctx.font = raw.includes('*') ? 'bold 24px Tahoma, Arial, sans-serif' : '22px Tahoma, Arial, sans-serif';
      ctx.fillStyle = raw.includes('*') ? '#063523' : '#1B2A24';
      ctx.fillText(clean, W - 46, y, W - 92);
      y += lineH;
    });

    if (cfg.invoiceFooter) {
      ctx.strokeStyle = '#E5E0D5';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(46, H - 68); ctx.lineTo(W - 46, H - 68); ctx.stroke();
      ctx.fillStyle = '#5C6F66';
      ctx.font = '18px Tahoma, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(cfg.invoiceFooter, W / 2, H - 36, W - 90);
    }
    cb(canvas.toDataURL('image/png'));
  }

  function executeShareAction(act) {
    if (!currentPayload) return;
    const cfg = getCfg();
    const p = currentPayload;
    closeShareModal();

    if (act === 'copy') {
      if (hasNative()) window.MoslehDB.copyText(p.text || '');
      else if (navigator.clipboard) navigator.clipboard.writeText(p.text || '');
      return showMsg('تم نسخ النص');
    }
    if (!hasNative()) return showMsg('هذه الميزة متاحة داخل تطبيق أندرويد فقط');

    if (act === 'wa') {
      if (typeof window.MoslehDB.shareWhatsAppApp === 'function') {
        window.MoslehDB.shareWhatsAppApp(p.phone || '', p.text || '', getWaPackage(cfg));
      } else {
        window.MoslehDB.shareWhatsApp(p.phone || '', p.text || '');
      }
    } else if (act === 'sms') {
      window.MoslehDB.sendSms(p.phone || '', p.text || '');
    } else if (act === 'pdf') {
      window.MoslehDB.printHtml(buildPrintHtml(p, false), p.jobName || 'Mosleh_PDF');
    } else if (act === 'thermal') {
      window.MoslehDB.printHtml(buildPrintHtml(p, true), p.jobName || 'Mosleh_Receipt');
    } else if (act === 'image') {
      renderCardImage(p, (dataUrl) => {
        window.MoslehDB.shareImage(dataUrl, (p.jobName || 'mosleh') + '.png', '');
      });
    }
  }

  // --- تجهيز بيانات المشاركة من نوع العملية ---
  const shareSvg = '<svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>';

  window.shareSourceRecord = function (ev, sourceType, sourceId) {
    if (ev) ev.stopPropagation();
    const cfg = getCfg();
    const cur = cfg.currency || 'ر.ي';

    if (sourceType === 'sales_invoice') {
      const hRes = dbQuery(`SELECT si.invoice_no, si.invoice_date, si.grower_id, p.full_name, p.phone FROM sales_invoices si JOIN parties p ON p.id=si.grower_id WHERE si.id=?`, [sourceId]);
      if (!hRes.ok || !hRes.rows.length) return;
      const h = hRes.rows[0];
      const lRes = dbQuery(`SELECT sl.quantity, sl.unit_price_minor, sl.gross_amount_minor, sl.commission_amount_minor, sl.market_expense_minor, sl.grower_advance_deduction_minor, sl.net_grower_due_minor, COALESCE(sl.payment_type,'credit') AS pt, p.full_name AS bname FROM sales_lines sl JOIN parties p ON p.id=sl.buyer_id WHERE sl.invoice_id=? ORDER BY sl.line_no`, [sourceId]);
      const lines = lRes.ok ? lRes.rows : [];
      let gross = 0, comm = 0, exp = 0, adv = 0, net = 0;
      lines.forEach(l => { gross += +l.gross_amount_minor; comm += +l.commission_amount_minor; exp += +l.market_expense_minor; adv += +l.grower_advance_deduction_minor; net += +l.net_grower_due_minor; });
      const bal = getPartyBalanceText(h.grower_id);
      const linesTxt = lines.map(l => `- ${l.bname} (${l.pt === 'cash' ? 'نقد' : 'آجل'}): ${l.quantity} × ${fmt(l.unit_price_minor)} = ${fmt(l.gross_amount_minor)} ${cur}`).join('\n');
      const text = formatFromTemplate('tplInvoice', {
        الاسم: h.full_name, التاريخ: h.invoice_date, المبلغ: fmt(gross) + ' ' + cur,
        الرصيد: bal, البيان: h.invoice_no
      }) + `\n----------------\n${linesTxt}\n----------------\n*صافي حق الرعوي: ${fmt(net)} ${cur}*`;
      const rowsHtml = lines.map(l => `<tr><td style="text-align:right">${esc(l.bname)} (${l.pt === 'cash' ? 'نقد' : 'آجل'})</td><td>${esc(l.quantity)}</td><td>${fmt(l.unit_price_minor)}</td><td>${fmt(l.gross_amount_minor)}</td></tr>`).join('');
      const printHtml = `<div><strong>الرعوي:</strong> ${esc(h.full_name)} | <strong>التاريخ:</strong> ${esc(h.invoice_date)}</div>
        <table><thead><tr><th>المقوت</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead><tbody>${rowsHtml}</tbody></table>
        <div class="sum">
          <div class="sum-r"><span>الإجمالي</span><strong>${fmt(gross)} ${cur}</strong></div>
          <div class="sum-r"><span>الصلحة</span><strong>${fmt(comm)} ${cur}</strong></div>
          ${exp > 0 ? `<div class="sum-r"><span>مصاريف السوق</span><strong>${fmt(exp)} ${cur}</strong></div>` : ''}
          ${adv > 0 ? `<div class="sum-r"><span>خصم السلفة</span><strong>${fmt(adv)} ${cur}</strong></div>` : ''}
          <div class="sum-r tot"><span>صافي حق الرعوي</span><span>${fmt(net)} ${cur}</span></div>
        </div>`;
      return openMoslehShare({ phone: h.phone, text, docTitle: 'فاتورة بيع ' + h.invoice_no, jobName: h.invoice_no, printHtml });
    }

    if (sourceType === 'receipt' || sourceType === 'payment' || sourceType === 'advance') {
      const tbl = sourceType === 'receipt' ? 'receipts' : (sourceType === 'payment' ? 'payments' : 'grower_advances');
      const noCol = sourceType === 'receipt' ? 'receipt_no' : (sourceType === 'payment' ? 'payment_no' : 'advance_no');
      const dtCol = sourceType === 'receipt' ? 'receipt_date' : (sourceType === 'payment' ? 'payment_date' : 'advance_date');
      const pCol = sourceType === 'advance' ? 'grower_id' : 'party_id';
      const noteCol = sourceType === 'advance' ? "'' AS notes" : 't.notes';
      const rRes = dbQuery(`SELECT t.${noCol} AS no, t.${dtCol} AS dt, t.amount_minor AS amt, t.${pCol} AS pid, ${noteCol}, p.full_name, p.phone FROM ${tbl} t JOIN parties p ON p.id=t.${pCol} WHERE t.id=?`, [sourceId]);
      if (!rRes.ok || !rRes.rows.length) return;
      const r = rRes.rows[0];
      const title = sourceType === 'receipt' ? 'سند قبض' : (sourceType === 'payment' ? 'سند صرف' : 'سلفة رعوي');
      const tplKey = sourceType === 'receipt' ? 'tplReceipt' : 'tplPayment';
      const bal = getPartyBalanceText(r.pid);
      const text = formatFromTemplate(tplKey, {
        الاسم: r.full_name, المبلغ: fmt(r.amt) + ' ' + cur, التاريخ: r.dt,
        البيان: r.no + (r.notes ? ' - ' + r.notes : ''), الرصيد: bal
      });
      const printHtml = `<div class="sum">
        <div class="sum-r"><span>الرقم:</span><strong>${esc(r.no)}</strong></div>
        <div class="sum-r"><span>التاريخ:</span><strong>${esc(r.dt)}</strong></div>
        <div class="sum-r"><span>الطرف:</span><strong>${esc(r.full_name)}</strong></div>
        <div class="sum-r tot"><span>المبلغ:</span><span>${fmt(r.amt)} ${cur}</span></div>
        ${r.notes ? `<div class="sum-r"><span>البيان:</span><span>${esc(r.notes)}</span></div>` : ''}
        ${cfg.msgIncludeBalance && bal ? `<div class="sum-r"><span>الرصيد الحالي:</span><strong>${esc(bal)}</strong></div>` : ''}
      </div>`;
      return openMoslehShare({ phone: r.phone, text, docTitle: title + ' ' + r.no, jobName: r.no, printHtml });
    }
  };

  window.shareBuyerDaily = function (ev, buyerId, date) {
    if (ev) ev.stopPropagation();
    const cfg = getCfg();
    const cur = cfg.currency || 'ر.ي';
    const pRes = dbQuery('SELECT full_name, phone FROM parties WHERE id=?', [buyerId]);
    if (!pRes.ok || !pRes.rows.length) return;
    const b = pRes.rows[0];
    const lRes = dbQuery(`SELECT g.full_name AS gname, sl.quantity, sl.unit_price_minor, sl.gross_amount_minor, COALESCE(sl.payment_type,'credit') AS pt FROM sales_lines sl JOIN sales_invoices si ON si.id=sl.invoice_id JOIN parties g ON g.id=si.grower_id WHERE sl.buyer_id=? AND si.invoice_date=? AND si.status='posted'`, [buyerId, date]);
    const lines = lRes.ok ? lRes.rows : [];
    let gross = 0, cash = 0;
    lines.forEach(l => { gross += +l.gross_amount_minor; if (l.pt === 'cash') cash += +l.gross_amount_minor; });
    const credit = gross - cash;
    const linesTxt = lines.map(l => `- من ${l.gname} (${l.pt === 'cash' ? 'نقد' : 'آجل'}): ${l.quantity} × ${fmt(l.unit_price_minor)} = ${fmt(l.gross_amount_minor)} ${cur}`).join('\n');
    const text = `${cfg.msgIncludeOffice ? '*' + cfg.officeName + '*\n' : ''}*فاتورة مشتريات يومية*\nالمقوت: ${b.full_name}\nالتاريخ: ${date}\n----------------\n${linesTxt}\n----------------\nالإجمالي: ${fmt(gross)} ${cur}\nالنقد: ${fmt(cash)} ${cur}\n*الصافي الآجل: ${fmt(credit)} ${cur}*`;
    const rowsHtml = lines.map(l => `<tr><td style="text-align:right">${esc(l.gname)} (${l.pt === 'cash' ? 'نقد' : 'آجل'})</td><td>${esc(l.quantity)}</td><td>${fmt(l.unit_price_minor)}</td><td>${fmt(l.gross_amount_minor)}</td></tr>`).join('');
    const printHtml = `<div><strong>المقوت:</strong> ${esc(b.full_name)} | <strong>التاريخ:</strong> ${esc(date)}</div>
      <table><thead><tr><th>الرعوي</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      <div class="sum">
        <div class="sum-r"><span>إجمالي المشتريات</span><strong>${fmt(gross)} ${cur}</strong></div>
        <div class="sum-r"><span>المدفوع نقداً</span><strong>${fmt(cash)} ${cur}</strong></div>
        <div class="sum-r tot"><span>الصافي الآجل</span><span>${fmt(credit)} ${cur}</span></div>
      </div>`;
    openMoslehShare({ phone: b.phone, text, docTitle: 'فاتورة المقوت اليومية - ' + date, jobName: 'BUY_' + date, printHtml });
  };

  // --- حقن أزرار المشاركة في القوائم ---
  const origLoadDash = window.loadDashboard;
  window.loadDashboard = function () {
    origLoadDash();
    const fyId = currentFY ? currentFY.id : 0;
    const recRes = dbQuery(`SELECT id, source_type, source_id FROM journal_entries WHERE status='posted' AND fiscal_year_id=? ORDER BY id DESC LIMIT 6`, [fyId]);
    if (!recRes.ok) return;
    const items = document.querySelectorAll('#recentActivity .list-item');
    items.forEach((el, idx) => {
      const r = recRes.rows[idx];
      if (!r || el.querySelector('.mp-share-ico-btn')) return;
      if (!['sales_invoice', 'receipt', 'payment', 'advance'].includes(r.source_type)) return;
      const amt = el.querySelector('.amt');
      if (!amt) return;
      const wrap = document.createElement('div');
      wrap.className = 'mp-item-right';
      amt.parentNode.insertBefore(wrap, amt);
      wrap.appendChild(amt);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mp-share-ico-btn';
      btn.innerHTML = shareSvg;
      btn.onclick = (ev) => shareSourceRecord(ev, r.source_type, r.source_id);
      wrap.appendChild(btn);
    });
  };

  const origDoShare = window.doShare;
  window.doShare = function (mode) {
    if (window.currentShare && window.currentShare.invId > 0) {
      return shareSourceRecord(null, 'sales_invoice', window.currentShare.invId);
    }
    if (window.currentShare && window.currentShare.text) {
      return openMoslehShare({
        phone: window.currentShare.phone, text: window.currentShare.text,
        docTitle: 'تفاصيل الفاتورة ' + (window.currentShare.invNo || ''),
        jobName: window.currentShare.invNo || 'Mosleh'
      });
    }
    if (origDoShare) origDoShare(mode);
  };

  // --- ربط النسخ الاحتياطي والاستعادة ومجلد الحفظ داخل شاشة الإعدادات ---
  function wireBackupButtons() {
    const bBtn = document.getElementById('mp-btn-backup');
    const rBtn = document.getElementById('mp-btn-restore');
    if (!bBtn || bBtn.dataset.mpWired) return;
    bBtn.dataset.mpWired = '1';

    // إضافة زر اختيار مجلد الحفظ قبل زر النسخ
    const fBtn = document.createElement('button');
    fBtn.type = 'button';
    fBtn.id = 'mp-btn-folder';
    fBtn.className = 'mp-btn mp-btn-outline mp-btn-full';
    fBtn.textContent = '📁 اختيار مجلد الحفظ الدائم';
    bBtn.parentNode.insertBefore(fBtn, bBtn);

    const fLbl = document.createElement('div');
    fLbl.id = 'mp-folder-name';
    fLbl.className = 'mp-row-desc';
    fLbl.style.cssText = 'text-align:center;margin:4px 0 8px;';
    bBtn.parentNode.insertBefore(fLbl, bBtn);

    function refreshFolder() {
      if (hasNative() && typeof window.MoslehDB.getBackupFolderName === 'function') {
        const name = window.MoslehDB.getBackupFolderName();
        fLbl.textContent = name ? ('المجلد المحفوظ: ' + name) : 'لم يُختر مجلد بعد (سيُطلب مكان الحفظ يدوياً)';
      }
    }
    refreshFolder();
    document.getElementById('mp-fab-settings')?.addEventListener('click', refreshFolder);

    fBtn.addEventListener('click', () => {
      if (!hasNative()) return showMsg('متاح داخل تطبيق أندرويد فقط');
      window.MoslehDB.pickBackupFolder();
    });
    const newB = bBtn.cloneNode(true);
    bBtn.parentNode.replaceChild(newB, bBtn);
    newB.addEventListener('click', () => {
      if (!hasNative()) return showMsg('متاح داخل تطبيق أندرويد فقط');
      window.MoslehDB.backupDatabase();
    });
    const newR = rBtn.cloneNode(true);
    rBtn.parentNode.replaceChild(newR, rBtn);
    newR.addEventListener('click', () => {
      if (!hasNative()) return showMsg('متاح داخل تطبيق أندرويد فقط');
      if (confirm('تحذير: سيتم استبدال البيانات الحالية بالنسخة المختارة (مع أخذ نسخة أمان أولاً). هل تريد المتابعة؟')) {
        window.MoslehDB.restoreDatabase();
      }
    });
  }

  window.onBackupResult = function (status, message) {
    if (status === 'folder_ok') {
      const lbl = document.getElementById('mp-folder-name');
      if (lbl) lbl.textContent = 'المجلد المحفوظ: ' + message;
      showMsg('تم حفظ مجلد النسخ الاحتياطي');
    } else if (status === 'backup_ok' || status === 'auto_ok') {
      const now = todayISO();
      const el = document.getElementById('mp-last-backup');
      if (el) el.textContent = now;
      if (status === 'backup_ok') showMsg('تم حفظ النسخة الاحتياطية بنجاح');
    } else if (status === 'restore_ok') {
      showMsg('تمت الاستعادة بنجاح — جاري التحديث');
      setTimeout(() => location.reload(), 900);
    } else if (status === 'error') {
      showMsg(message || 'حدث خطأ في النسخ الاحتياطي');
    }
  };

  window.onShareResult = function (status, message) {
    if (status === 'error') showMsg(message || 'تعذرت المشاركة');
  };

  // --- ضبط زر الرجوع في الهاتف ---
  const origBack = window.goHomeFromAndroidBack;
  window.goHomeFromAndroidBack = function () {
    const sh = document.getElementById('mp-share-overlay');
    if (sh && sh.classList.contains('open')) return closeShareModal();
    const rep = document.getElementById('mp-reports-modal');
    if (rep && rep.classList.contains('open')) { rep.classList.remove('open'); return; }
    const set = document.getElementById('mp-settings-modal');
    if (set && set.classList.contains('mp-open')) { set.classList.remove('mp-open'); return; }
    if (origBack) origBack();
  };

  function boot() {
    injectShareStyles();
    injectShareModal();
    wireBackupButtons();
    if (typeof loadDashboard === 'function') loadDashboard();
    const cfg = getCfg();
    if (cfg.autoBackup && hasNative() && typeof window.MoslehDB.autoBackupIfNeeded === 'function') {
      setTimeout(() => window.MoslehDB.autoBackupIfNeeded(), 3000);
    }
  }

  setTimeout(boot, 200);
})();
