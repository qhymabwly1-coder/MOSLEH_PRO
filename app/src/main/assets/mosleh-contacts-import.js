(function () {
  'use strict';

  const RENDER_CHUNK = 100;
  let targetType = 'grower'; // 'grower' | 'buyer'
  let allContacts = [];
  let filteredContacts = [];
  let selectedIds = new Set();
  let renderLimit = RENDER_CHUNK;

  let previewItems = [];
  let previewFilter = 'all'; // 'all' | 'new' | 'warn_name' | 'dup_phone'
  let previewLimit = RENDER_CHUNK;

  let existingPhones = new Map();
  let existingNames = new Map();
  let existingContacts = new Map();

  let currentStep = 'select'; // 'perm' | 'loading' | 'select' | 'preview' | 'importing' | 'done'
  let isImporting = false;
  let searchTimer = null;

  const hasNative = () => typeof window.MoslehDB !== 'undefined' && window.MoslehDB !== null;
  const escHtml = s => String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const normAr = s => String(s || '').trim().toLowerCase()
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[\u064B-\u065F]/g, '');
  const normPhone = p => {
    let d = String(p || '').replace(/[^0-9]/g, '');
    if (d.startsWith('00')) d = d.slice(2);
    if (d.startsWith('0') && d.length === 10) d = '967' + d.slice(1);
    else if (d.length === 9 && d.startsWith('7')) d = '967' + d;
    return d;
  };
  const typeLabel = t => (t === 'buyer' ? 'مقوتين' : 'رعاة');
  const typeSingle = t => (t === 'buyer' ? 'مقوت' : 'رعوي');

  function injectStyles() {
    if (document.getElementById('mp-ci-styles')) return;
    const css = `
      .mp-ci-trigger {
        width: 100%; margin-bottom: 10px; padding: 11px 14px;
        border-radius: 12px; border: 1.5px solid #0A4D34;
        background: #EEF6F2; color: #063523; font-size: 13.5px;
        font-weight: 800; cursor: pointer; display: flex;
        align-items: center; justify-content: center; gap: 8px;
      }
      .mp-ci-trigger:active { background: #D1FAE5; transform: scale(0.99); }

      #mp-ci-modal {
        position: fixed; inset: 0; z-index: 2147482000;
        background: #FBF9F5; display: none; flex-direction: column;
        direction: rtl; font-family: system-ui, Tahoma, Arial, sans-serif;
      }
      #mp-ci-modal.open { display: flex; }
      .mpci-hdr {
        background: #063523; color: #fff; padding: 13px 14px;
        display: flex; align-items: center; justify-content: space-between;
        border-bottom: 2px solid #D4AF37; flex-shrink: 0;
      }
      .mpci-hdr h2 { margin: 0; font-size: 16px; color: #F3E5AB; }
      .mpci-hbtn {
        background: rgba(255,255,255,0.14); color: #fff;
        border: 1px solid rgba(212,175,55,0.45); border-radius: 9px;
        padding: 6px 12px; font-size: 13px; font-weight: 700; cursor: pointer;
      }
      .mpci-top {
        padding: 10px 12px; background: #fff; border-bottom: 1px solid #E5E0D5;
        display: flex; flex-direction: column; gap: 8px; flex-shrink: 0;
      }
      .mpci-search {
        width: 100%; padding: 10px 12px; border: 1.5px solid #D8D2C5;
        border-radius: 11px; font-size: 14px; background: #FBF9F5;
      }
      .mpci-search:focus { outline: none; border-color: #0A4D34; }
      .mpci-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
      .mpci-chip {
        padding: 6px 11px; border-radius: 999px; border: 1px solid #D8D2C5;
        background: #fff; font-size: 12px; font-weight: 700; color: #1B2A24; cursor: pointer;
      }
      .mpci-chip.active { background: #0A4D34; color: #F3E5AB; border-color: #0A4D34; }
      .mpci-count {
        margin-right: auto; font-size: 12px; font-weight: 800; color: #0A4D34;
        background: #EEF6F2; padding: 4px 10px; border-radius: 999px;
      }
      .mpci-body {
        flex: 1; overflow-y: auto; padding: 10px 12px 24px;
        -webkit-overflow-scrolling: touch;
      }
      .mpci-row {
        background: #fff; border: 1px solid #E5E0D5; border-radius: 12px;
        padding: 10px 12px; margin-bottom: 7px; display: flex;
        align-items: center; gap: 10px; cursor: pointer;
      }
      .mpci-row input[type="checkbox"] {
        width: 20px; height: 20px; accent-color: #0A4D34; flex-shrink: 0;
      }
      .mpci-info { flex: 1; min-width: 0; }
      .mpci-name { font-size: 14px; font-weight: 700; color: #1B2A24; word-break: break-word; }
      .mpci-phone { font-size: 12px; color: #5C6F66; margin-top: 2px; direction: ltr; text-align: right; }
      .mpci-alt { font-size: 10.5px; color: #8A7A4B; margin-top: 2px; direction: ltr; text-align: right; }

      .mpci-prev-row {
        background: #fff; border: 1px solid #E5E0D5; border-radius: 12px;
        padding: 10px; margin-bottom: 8px;
      }
      .mpci-prev-top { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
      .mpci-prev-inputs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
      .mpci-prev-inputs input {
        width: 100%; padding: 7px 8px; border: 1px solid #D8D2C5;
        border-radius: 8px; font-size: 12.5px; background: #FBF9F5;
      }
      .mpci-badge {
        display: inline-block; padding: 2px 8px; border-radius: 999px;
        font-size: 10.5px; font-weight: 800;
      }
      .mpci-b-new { background: #D1FAE5; color: #065F46; }
      .mpci-b-warn { background: #FEF3C7; color: #92400E; }
      .mpci-b-dup { background: #FEE2E2; color: #991B1B; }
      .mpci-del {
        margin-right: auto; background: #FDECEA; color: #B3261E;
        border: none; width: 26px; height: 26px; border-radius: 8px;
        font-weight: 800; cursor: pointer;
      }

      .mpci-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
      .mpci-stat {
        text-align: center; padding: 6px; border-radius: 10px;
        font-size: 11px; font-weight: 700;
      }
      .mpci-stat strong { display: block; font-size: 15px; }

      .mpci-ftr {
        padding: 10px 12px; background: #fff; border-top: 1px solid #E5E0D5;
        display: flex; gap: 8px; flex-shrink: 0;
      }
      .mpci-center {
        display: flex; flex-direction: column; align-items: center;
        justify-content: center; text-align: center; padding: 40px 20px; gap: 12px;
      }
      .mpci-prog-wrap {
        width: 100%; max-width: 300px; height: 12px; background: #E5E0D5;
        border-radius: 999px; overflow: hidden;
      }
      .mpci-prog-bar {
        height: 100%; width: 0%; background: linear-gradient(90deg, #0A4D34, #D4AF37);
        transition: width 0.2s;
      }
      .mpci-more {
        width: 100%; padding: 10px; border-radius: 10px; border: 1px dashed #0A4D34;
        background: #EEF6F2; color: #063523; font-weight: 700; cursor: pointer; margin-top: 6px;
      }
    `;
    const st = document.createElement('style');
    st.id = 'mp-ci-styles';
    st.textContent = css;
    document.head.appendChild(st);
  }

  function injectModal() {
    if (document.getElementById('mp-ci-modal')) return;
    const div = document.createElement('div');
    div.id = 'mp-ci-modal';
    div.innerHTML = `
      <div class="mpci-hdr">
        <button type="button" class="mpci-hbtn" id="mpci-close">✕ إغلاق</button>
        <h2 id="mpci-title">استيراد جهات الاتصال</h2>
        <span style="width:52px"></span>
      </div>
      <div class="mpci-top" id="mpci-top" style="display:none"></div>
      <div class="mpci-body" id="mpci-body"></div>
      <div class="mpci-ftr" id="mpci-ftr" style="display:none"></div>
    `;
    document.body.appendChild(div);
    document.getElementById('mpci-close').onclick = closeImportModal;
  }

  function closeImportModal() {
    if (isImporting) {
      if (!confirm('عملية الاستيراد قيد التنفيذ. سيتم حفظ الدفعات المكتملة فقط. هل تريد الإغلاق؟')) return;
    }
    document.getElementById('mp-ci-modal')?.classList.remove('open');
  }

  function openBulkImport(type) {
    if (!hasNative() || typeof window.MoslehDB.hasContactsPermission !== 'function') {
      if (typeof toast === 'function') toast('هذه الميزة متاحة داخل تطبيق أندرويد فقط');
      return;
    }
    targetType = (type === 'buyer') ? 'buyer' : 'grower';
    injectStyles();
    injectModal();
    document.getElementById('mpci-title').textContent = 'استيراد إلى: ' + typeLabel(targetType);
    document.getElementById('mp-ci-modal').classList.add('open');

    if (window.MoslehDB.hasContactsPermission()) {
      startLoadingContacts();
    } else {
      renderPermissionStep(false);
      window.MoslehDB.requestContactsPermission();
    }
  }

  function renderPermissionStep(denied) {
    currentStep = 'perm';
    document.getElementById('mpci-top').style.display = 'none';
    document.getElementById('mpci-ftr').style.display = 'none';
    document.getElementById('mpci-body').innerHTML = `
      <div class="mpci-center">
        <div style="font-size:48px">📇</div>
        <h3 style="margin:0;color:#063523">${denied ? 'تم رفض صلاحية جهات الاتصال' : 'مطلوب إذن قراءة جهات الاتصال'}</h3>
        <p style="font-size:13px;color:#5C6F66;line-height:1.7;margin:0">
          يحتاج التطبيق لإذن قراءة جهات الاتصال لاستيراد الأسماء محلياً إلى جهازك فقط.<br>
          <strong>لن يتم تعديل أو حذف أو رفع أي جهة اتصال إلى الإنترنت.</strong>
        </p>
        <button class="btn btn-primary" style="max-width:260px" onclick="window.MoslehDB.requestContactsPermission()">
          ${denied ? 'إعادة طلب الصلاحية' : 'منح الصلاحية الآن'}
        </button>
        ${denied ? `<button class="btn btn-outline" style="max-width:260px" onclick="window.MoslehDB.openAppSettings()">فتح إعدادات التطبيق</button>` : ''}
      </div>
    `;
  }

  function startLoadingContacts() {
    currentStep = 'loading';
    allContacts = [];
    filteredContacts = [];
    selectedIds = new Set();
    renderLimit = RENDER_CHUNK;
    document.getElementById('mpci-top').style.display = 'none';
    document.getElementById('mpci-ftr').style.display = 'none';
    document.getElementById('mpci-body').innerHTML = `
      <div class="mpci-center">
        <div style="font-size:40px">⏳</div>
        <div style="font-weight:700;color:#063523" id="mpci-load-txt">جاري قراءة جهات الاتصال...</div>
        <div class="mpci-prog-wrap"><div class="mpci-prog-bar" id="mpci-load-bar"></div></div>
      </div>
    `;
    window.MoslehDB.loadDeviceContactsBatch();
  }

  window.onContactsPermissionResult = function (status) {
    const modal = document.getElementById('mp-ci-modal');
    if (!modal || !modal.classList.contains('open')) return;
    if (status === 'granted') startLoadingContacts();
    else renderPermissionStep(true);
  };

  window.onContactsBatch = function (jsonStr, loaded, total, isDone) {
    try {
      const chunk = JSON.parse(jsonStr || '[]');
      for (let i = 0; i < chunk.length; i++) {
        chunk[i]._n = normAr(chunk[i].name);
        chunk[i]._p = normPhone(chunk[i].phone);
        allContacts.push(chunk[i]);
      }
      const txt = document.getElementById('mpci-load-txt');
      const bar = document.getElementById('mpci-load-bar');
      if (txt) txt.textContent = total > 0 ? `جاري القراءة: ${loaded} / ${total}` : 'لا توجد جهات اتصال';
      if (bar && total > 0) bar.style.width = Math.round((loaded / total) * 100) + '%';
      if (isDone) {
        filteredContacts = allContacts.slice();
        renderSelectStep();
      }
    } catch (e) {
      if (typeof toast === 'function') toast('خطأ في قراءة الدفعة');
    }
  };

  window.onContactsBatchError = function (status, msg) {
    document.getElementById('mpci-body').innerHTML = `
      <div class="mpci-center">
        <div style="font-size:40px">⚠️</div>
        <p style="color:#B3261E;font-weight:700">${escHtml(msg || 'تعذر قراءة جهات الاتصال')}</p>
        <button class="btn btn-outline" style="max-width:220px" onclick="window._mpciRetryLoad()">إعادة المحاولة</button>
      </div>
    `;
  };
  window._mpciRetryLoad = startLoadingContacts;

  function renderSelectStep() {
    currentStep = 'select';
    const top = document.getElementById('mpci-top');
    const ftr = document.getElementById('mpci-ftr');
    top.style.display = 'flex';
    ftr.style.display = 'flex';

    top.innerHTML = `
      <input type="text" class="mpci-search" id="mpci-q" placeholder="بحث بالاسم أو رقم الهاتف (${allContacts.length} جهة اتصال)...">
      <div class="mpci-actions">
        <button type="button" class="mpci-chip" id="mpci-sel-all">تحديد الكل</button>
        <button type="button" class="mpci-chip" id="mpci-sel-none">إلغاء التحديد</button>
        <span class="mpci-count" id="mpci-sel-cnt">المحدد: 0</span>
      </div>
    `;
    ftr.innerHTML = `
      <button type="button" class="btn btn-primary" id="mpci-go-prev" disabled>استيراد المحددين (0)</button>
    `;

    document.getElementById('mpci-q').oninput = (e) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        const q = normAr(e.target.value);
        const qp = e.target.value.replace(/[^0-9]/g, '');
        if (!q && !qp) filteredContacts = allContacts.slice();
        else filteredContacts = allContacts.filter(c => (q && c._n.includes(q)) || (qp && (c.phone.includes(qp) || c._p.includes(qp))));
        renderLimit = RENDER_CHUNK;
        renderSelectList();
      }, 150);
    };

    document.getElementById('mpci-sel-all').onclick = () => {
      filteredContacts.forEach(c => selectedIds.add(c.id));
      updateSelectCount();
      renderSelectList();
    };
    document.getElementById('mpci-sel-none').onclick = () => {
      filteredContacts.forEach(c => selectedIds.delete(c.id));
      updateSelectCount();
      renderSelectList();
    };
    document.getElementById('mpci-go-prev').onclick = buildPreview;

    updateSelectCount();
    renderSelectList();
  }

  function updateSelectCount() {
    const n = selectedIds.size;
    const cnt = document.getElementById('mpci-sel-cnt');
    const btn = document.getElementById('mpci-go-prev');
    if (cnt) cnt.textContent = 'المحدد: ' + n;
    if (btn) {
      btn.textContent = `معاينة واستيراد المحددين (${n})`;
      btn.disabled = (n === 0);
      btn.style.opacity = (n === 0) ? '0.5' : '1';
    }
  }

  function renderSelectList() {
    const body = document.getElementById('mpci-body');
    if (!filteredContacts.length) {
      body.innerHTML = '<div class="empty">لا توجد جهات اتصال مطابقة.</div>';
      return;
    }
    const slice = filteredContacts.slice(0, renderLimit);
    let html = slice.map(c => {
      const chk = selectedIds.has(c.id) ? 'checked' : '';
      return `
        <div class="mpci-row" data-cid="${escHtml(c.id)}">
          <input type="checkbox" ${chk}>
          <div class="mpci-info">
            <div class="mpci-name">${escHtml(c.name)}</div>
            <div class="mpci-phone">${c.phone ? escHtml(c.phone) : 'بدون رقم هاتف'}</div>
            ${c.alt ? `<div class="mpci-alt">بديل: ${escHtml(c.alt)}</div>` : ''}
          </div>
        </div>
      `;
    }).join('');
    if (filteredContacts.length > renderLimit) {
      html += `<button type="button" class="mpci-more" id="mpci-load-more">عرض المزيد (${filteredContacts.length - renderLimit} متبقي)</button>`;
    }
    body.innerHTML = html;

    body.querySelectorAll('.mpci-row').forEach(row => {
      row.onclick = (e) => {
        const cid = row.dataset.cid;
        const cb = row.querySelector('input[type="checkbox"]');
        if (e.target !== cb) cb.checked = !cb.checked;
        if (cb.checked) selectedIds.add(cid); else selectedIds.delete(cid);
        updateSelectCount();
      };
    });
    const more = document.getElementById('mpci-load-more');
    if (more) more.onclick = () => { renderLimit += RENDER_CHUNK; renderSelectList(); };
  }

  function loadExistingMaps() {
    existingPhones.clear();
    existingNames.clear();
    existingContacts.clear();
    const res = dbQuery('SELECT full_name, phone, normalized_phone, contact_id, party_type FROM parties WHERE is_active = 1');
    if (res.ok && res.rows) {
      res.rows.forEach(r => {
        const np = r.normalized_phone || normPhone(r.phone);
        if (np) existingPhones.set(np, r);
        const nn = normAr(r.full_name);
        if (nn) existingNames.set(nn, r);
        if (r.contact_id) existingContacts.set(r.contact_id + '|' + r.party_type, r);
      });
    }
  }

  function classifyItem(item) {
    const np = normPhone(item.phone);
    const nn = normAr(item.name);
    if (np && existingPhones.has(np)) {
      const ex = existingPhones.get(np);
      item.status = 'dup_phone';
      item.note = 'الرقم مسجل باسم: ' + ex.full_name;
    } else if (item.id && existingContacts.has(item.id + '|' + targetType)) {
      item.status = 'dup_phone';
      item.note = 'تم استيراد جهة الاتصال هذه مسبقاً';
    } else if (nn && existingNames.has(nn)) {
      const ex = existingNames.get(nn);
      item.status = 'warn_name';
      item.note = 'الاسم مسجل برقم مختلف: ' + (ex.phone || 'بدون رقم');
    } else {
      item.status = 'new';
      item.note = '';
    }
  }

  function buildPreview() {
    loadExistingMaps();
    previewItems = [];
    allContacts.forEach(c => {
      if (!selectedIds.has(c.id)) return;
      const item = { id: c.id, name: c.name, phone: c.phone, alt: c.alt, include: true, status: 'new', note: '' };
      classifyItem(item);
      if (item.status === 'dup_phone' || item.status === 'warn_name') item.include = false;
      previewItems.push(item);
    });
    previewFilter = 'all';
    previewLimit = RENDER_CHUNK;
    renderPreviewStep();
  }

  function renderPreviewStep() {
    currentStep = 'preview';
    const top = document.getElementById('mpci-top');
    const ftr = document.getElementById('mpci-ftr');
    top.style.display = 'flex';
    ftr.style.display = 'flex';

    let cNew = 0, cWarn = 0, cDup = 0, cInc = 0;
    previewItems.forEach(it => {
      if (it.status === 'new') cNew++;
      else if (it.status === 'warn_name') cWarn++;
      else cDup++;
      if (it.include && it.status !== 'dup_phone') cInc++;
    });

    top.innerHTML = `
      <div class="mpci-stats">
        <div class="mpci-stat mpci-b-new"><strong>${cNew}</strong>جديد</div>
        <div class="mpci-stat mpci-b-warn"><strong>${cWarn}</strong>تنبيه اسم</div>
        <div class="mpci-stat mpci-b-dup"><strong>${cDup}</strong>مكرر</div>
      </div>
      <div class="mpci-actions">
        <button class="mpci-chip ${previewFilter==='all'?'active':''}" data-pf="all">الكل (${previewItems.length})</button>
        <button class="mpci-chip ${previewFilter==='new'?'active':''}" data-pf="new">جديد (${cNew})</button>
        <button class="mpci-chip ${previewFilter==='warn_name'?'active':''}" data-pf="warn_name">تنبيه (${cWarn})</button>
        <button class="mpci-chip ${previewFilter==='dup_phone'?'active':''}" data-pf="dup_phone">مكرر (${cDup})</button>
      </div>
    `;
    top.querySelectorAll('[data-pf]').forEach(b => {
      b.onclick = () => { previewFilter = b.dataset.pf; previewLimit = RENDER_CHUNK; renderPreviewStep(); };
    });

    ftr.innerHTML = `
      <button type="button" class="btn btn-outline" style="width:auto;padding:12px 18px" id="mpci-back-sel">رجوع</button>
      <button type="button" class="btn btn-primary" id="mpci-confirm" ${cInc===0?'disabled style="opacity:0.5"':''}>تأكيد الاستيراد (${cInc})</button>
    `;
    document.getElementById('mpci-back-sel').onclick = renderSelectStep;
    document.getElementById('mpci-confirm').onclick = startBulkImport;

    const list = previewFilter === 'all' ? previewItems : previewItems.filter(it => it.status === previewFilter);
    const body = document.getElementById('mpci-body');
    if (!list.length) {
      body.innerHTML = '<div class="empty">لا توجد سجلات في هذا التصنيف.</div>';
      return;
    }

    const slice = list.slice(0, previewLimit);
    let html = slice.map(it => {
      const idx = previewItems.indexOf(it);
      const bCls = it.status === 'new' ? 'mpci-b-new' : (it.status === 'warn_name' ? 'mpci-b-warn' : 'mpci-b-dup');
      const bTxt = it.status === 'new' ? 'جديد' : (it.status === 'warn_name' ? 'تنبيه: اسم مكرر' : 'مكرر (سيُتخطى)');
      return `
        <div class="mpci-prev-row">
          <div class="mpci-prev-top">
            <input type="checkbox" class="mpci-pchk" data-idx="${idx}" ${it.include && it.status!=='dup_phone'?'checked':''} ${it.status==='dup_phone'?'disabled':''}>
            <span class="mpci-badge ${bCls}">${bTxt}</span>
            <button type="button" class="mpci-del" data-del="${idx}" title="استبعاد">✕</button>
          </div>
          <div class="mpci-prev-inputs">
            <input type="text" class="mpci-pname" data-idx="${idx}" value="${escHtml(it.name)}" placeholder="الاسم">
            <input type="tel" class="mpci-pphone" data-idx="${idx}" value="${escHtml(it.phone)}" placeholder="الهاتف" dir="ltr">
          </div>
          ${it.note ? `<div style="font-size:11px;color:#5C6F66;margin-top:5px">${escHtml(it.note)}</div>` : ''}
        </div>
      `;
    }).join('');
    if (list.length > previewLimit) {
      html += `<button type="button" class="mpci-more" id="mpci-pmore">عرض المزيد (${list.length - previewLimit} متبقي)</button>`;
    }
    body.innerHTML = html;

    body.querySelectorAll('.mpci-pchk').forEach(cb => {
      cb.onchange = () => { previewItems[cb.dataset.idx].include = cb.checked; renderPreviewStep(); };
    });
    body.querySelectorAll('.mpci-del').forEach(btn => {
      btn.onclick = () => { previewItems.splice(Number(btn.dataset.del), 1); renderPreviewStep(); };
    });
    body.querySelectorAll('.mpci-pname').forEach(inp => {
      inp.onchange = () => {
        const it = previewItems[inp.dataset.idx];
        it.name = inp.value.trim();
        classifyItem(it);
        renderPreviewStep();
      };
    });
    body.querySelectorAll('.mpci-pphone').forEach(inp => {
      inp.onchange = () => {
        const it = previewItems[inp.dataset.idx];
        it.phone = inp.value.trim();
        classifyItem(it);
        if (it.status === 'new') it.include = true;
        renderPreviewStep();
      };
    });
    const pmore = document.getElementById('mpci-pmore');
    if (pmore) pmore.onclick = () => { previewLimit += RENDER_CHUNK; renderPreviewStep(); };
  }

  function startBulkImport() {
    const toImport = previewItems
      .filter(it => it.include && it.status !== 'dup_phone' && it.name.trim())
      .map(it => ({ id: it.id, name: it.name.trim(), phone: it.phone.trim(), alt: it.alt || '' }));
    if (!toImport.length) return;

    isImporting = true;
    currentStep = 'importing';
    document.getElementById('mpci-top').style.display = 'none';
    document.getElementById('mpci-ftr').style.display = 'none';
    document.getElementById('mpci-body').innerHTML = `
      <div class="mpci-center">
        <div style="font-size:44px">⚙️</div>
        <h3 style="margin:0;color:#063523">جاري استيراد ${typeLabel(targetType)}...</h3>
        <div style="font-size:13px;color:#5C6F66" id="mpci-imp-txt">0 / ${toImport.length}</div>
        <div class="mpci-prog-wrap"><div class="mpci-prog-bar" id="mpci-imp-bar"></div></div>
        <p style="font-size:11.5px;color:#8A7A4B">يُرجى عدم إغلاق التطبيق حتى اكتمال العملية</p>
      </div>
    `;
    window.MoslehDB.bulkImportParties(JSON.stringify(toImport), targetType);
  }

  window.onBulkImportProgress = function (processed, total, inserted, skipped, isDone, err) {
    const txt = document.getElementById('mpci-imp-txt');
    const bar = document.getElementById('mpci-imp-bar');
    if (txt && total > 0) txt.textContent = `${processed} / ${total} (تم: ${inserted} | تخطي: ${skipped})`;
    if (bar && total > 0) bar.style.width = Math.round((processed / total) * 100) + '%';

    if (isDone) {
      isImporting = false;
      currentStep = 'done';
      if (typeof loadPartiesCache === 'function') loadPartiesCache();
      if (typeof loadParties === 'function') loadParties(true);

      const ftr = document.getElementById('mpci-ftr');
      ftr.style.display = 'flex';
      ftr.innerHTML = `<button type="button" class="btn btn-primary" onclick="document.getElementById('mp-ci-modal').classList.remove('open')">إغلاق والعودة للحسابات</button>`;

      document.getElementById('mpci-body').innerHTML = err
        ? `<div class="mpci-center"><div style="font-size:44px">⚠️</div><h3 style="color:#B3261E">حدث خطأ</h3><p>${escHtml(err)}</p></div>`
        : `<div class="mpci-center">
            <div style="font-size:50px">✅</div>
            <h3 style="margin:0;color:#063523">اكتمل الاستيراد بنجاح</h3>
            <div class="mpci-stats" style="width:100%;max-width:280px;grid-template-columns:1fr 1fr">
              <div class="mpci-stat mpci-b-new"><strong>${inserted}</strong>تمت إضافته</div>
              <div class="mpci-stat mpci-b-dup"><strong>${skipped}</strong>تم تخطيه (مكرر)</div>
            </div>
            <p style="font-size:12px;color:#5C6F66">تمت إضافة سجلات ${typeLabel(targetType)} فقط دون إنشاء أي حركات مالية.</p>
          </div>`;
    }
  };

  function handleTriggerClick() {
    const f = typeof partyFilter !== 'undefined' ? partyFilter : 'all';
    if (f === 'grower') return openBulkImport('grower');
    if (f === 'buyer') return openBulkImport('buyer');
    openModal('اختر نوع الاستيراد', `
      <p style="font-size:13px;color:var(--muted);margin-top:0">اختر القائمة التي تريد استيراد جهات الاتصال إليها (دون خلط بين النوعين):</p>
      <div class="row-2">
        <button class="btn btn-primary" onclick="closeModal();window.openMoslehBulkImport('grower')">استيراد كـ رعاة</button>
        <button class="btn btn-gold" onclick="closeModal();window.openMoslehBulkImport('buyer')">استيراد كـ مقوتين</button>
      </div>
    `);
  }

  function injectTriggerButton() {
    const scr = document.getElementById('screen-parties');
    if (!scr || document.getElementById('mp-ci-trigger-btn')) return;
    injectStyles();
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'mp-ci-trigger-btn';
    btn.className = 'mp-ci-trigger';
    btn.textContent = '📇 استيراد من جهات الاتصال';
    btn.onclick = handleTriggerClick;
    const pills = scr.querySelector('.pills');
    if (pills && pills.nextSibling) scr.insertBefore(btn, pills.nextSibling);
    else scr.prepend(btn);
  }

  window.openMoslehBulkImport = openBulkImport;

  const origLoadParties = window.loadParties;
  window.loadParties = function (reset) {
    injectTriggerButton();
    if (origLoadParties) origLoadParties(reset);
  };

  const origBack = window.goHomeFromAndroidBack;
  window.goHomeFromAndroidBack = function () {
    const m = document.getElementById('mp-ci-modal');
    if (m && m.classList.contains('open')) {
      if (currentStep === 'preview') return renderSelectStep();
      return closeImportModal();
    }
    if (origBack) origBack();
  };

  setTimeout(injectTriggerButton, 250);
})();
