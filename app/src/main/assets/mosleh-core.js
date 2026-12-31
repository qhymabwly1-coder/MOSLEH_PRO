(function () {
  'use strict';

  const STORAGE_KEY = 'mosleh_pro_settings_v1';

  const DEFAULT_SETTINGS = {
    // 1. الأمان والخصوصية
    biometricEnabled: false,
    pinEnabled: false,
    pinCode: '',
    autoLock: '30', // 'off', '0', '30', '60'
    privacyDefault: false,
    protectSensitive: true,

    // 2. بيانات المكتب / المؤسسة
    officeName: 'المصلح برو',
    officeLogo: '',
    officePhone: '',
    officeWhatsapp: '',
    officeAddress: '',
    invoiceFooter: 'يرجى مراجعة الحساب خلال 24 ساعة - شكراً لتعاملكم',

    // 3. الإعدادات المحاسبية والسنة المالية
    currency: 'ر.ي',
    currencyPos: 'after', // 'before', 'after'
    defaultCommission: '5',
    showDecimals: false,
    prefixSales: 'INV-',
    startSales: '1001',
    prefixReceipt: 'RCV-',
    startReceipt: '1001',
    prefixPayment: 'PAY-',
    startPayment: '1001',
    prefixAdvance: 'ADV-',
    startAdvance: '1001',

    // 4. النسخ الاحتياطي
    autoBackup: true,
    lastBackupDate: 'لم يتم بعد',

    // 5. قوالب الرسائل والمشاركة
    shareApp: 'whatsapp', // 'whatsapp', 'whatsapp_business', 'sms'
    msgIncludeOffice: true,
    msgIncludeBalance: true,
    tplReceipt: 'حياكم الله {الاسم}، تم استلام مبلغ {المبلغ} بتاريخ {التاريخ}. البيان: {البيان}. رصيدكم الحالي: {الرصيد}.',
    tplPayment: 'حياكم الله {الاسم}، تم صرف مبلغ/سلفة {المبلغ} بتاريخ {التاريخ}. البيان: {البيان}. رصيدكم الحالي: {الرصيد}.',
    tplStatement: 'السلام عليكم {الاسم}، نرفق لكم تذكيراً برصيدكم الحالي حتى تاريخ {التاريخ} ومقداره: {الرصيد}.',
    tplInvoice: 'فاتورة مبيعات - {الاسم}\nالتاريخ: {التاريخ}\nالإجمالي: {المبلغ}\nالرصيد المتبقي: {الرصيد}',

    // 6. العرض والطباعة
    theme: 'light', // 'light', 'dark'
    fontSize: 'medium', // 'small', 'medium', 'large'
    digits: 'en', // 'en', 'ar'
    paperSize: '80mm', // '58mm', '80mm', 'a4'
    soundEnabled: true,
    vibrateEnabled: true
  };

  let settings = loadSettings();
  let isLocked = false;
  let pausedAt = 0;
  let pinBuffer = '';
  let pinMode = 'unlock'; // 'unlock' | 'setup1' | 'setup2' | 'verify_old' | 'sensitive'
  let pinTemp = '';
  let sensitiveCallback = null;
  let maskTimer = null;

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return Object.assign({}, DEFAULT_SETTINGS);
      return Object.assign({}, DEFAULT_SETTINGS, JSON.parse(raw));
    } catch (e) {
      return Object.assign({}, DEFAULT_SETTINGS);
    }
  }

  function saveSettings(showMsg = true) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      applyVisualSettings();
      if (showMsg) showToast('تم حفظ الإعدادات بنجاح');
    } catch (e) {
      showToast('تعذر حفظ الإعدادات (قد تكون المساحة ممتلئة)', true);
    }
  }

  function hasNative() {
    return typeof window.MoslehDB !== 'undefined' && window.MoslehDB !== null;
  }

  function isBioSupported() {
    try {
      return hasNative() && typeof window.MoslehDB.isBiometricAvailable === 'function' && window.MoslehDB.isBiometricAvailable();
    } catch (e) {
      return false;
    }
  }

  function vibrate(ms = 25) {
    if (settings.vibrateEnabled && navigator.vibrate) {
      try { navigator.vibrate(ms); } catch (e) {}
    }
  }

  function showToast(msg, isError = false) {
    const el = document.getElementById('mp-toast');
    if (!el) return;
    el.textContent = msg;
    el.style.background = isError ? '#b91c1c' : '#063523';
    el.style.borderColor = isError ? '#fca5a5' : '#d4af37';
    el.classList.add('mp-show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('mp-show'), 2600);
  }

  // --- الاكتشاف الذكي للمبالغ لتشويشها ---
  function escapeRegex(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function scanAndMaskAmounts() {
    const customCur = (settings.currency || 'ر.ي').trim();
    const curPattern = customCur ? escapeRegex(customCur) + '|' : '';
    const currencyRe = new RegExp('(' + curPattern + 'ر\\.ي|ريال|ر\\.س|دولار|\\$|YER|SAR|USD)', 'i');
    const digitRe = /[0-9٠-٩]/;
    const skipTags = { SCRIPT: 1, STYLE: 1, INPUT: 1, TEXTAREA: 1, SELECT: 1, SVG: 1, PATH: 1, HEAD: 1, META: 1, LINK: 1 };

    const all = document.body.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      const el = all[i];
      if (skipTags[el.tagName]) continue;
      if (el.id === 'mp-root' || el.closest('#mp-root')) continue;
      if (el.children.length > 2) continue;

      const txt = (el.textContent || '').trim();
      if (!txt || txt.length > 48) continue;

      if (currencyRe.test(txt) && digitRe.test(txt)) {
        el.classList.add('mp-auto-amount');
      }
    }
  }

  function scheduleMaskScan() {
    clearTimeout(maskTimer);
    maskTimer = setTimeout(scanAndMaskAmounts, 180);
  }

  function startDomObserver() {
    if (typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver((mutations) => {
      for (let i = 0; i < mutations.length; i++) {
        const t = mutations[i].target;
        if (t && t.nodeType === 1 && (t.id === 'mp-root' || t.closest('#mp-root'))) continue;
        scheduleMaskScan();
        break;
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  function updatePrivacyButton() {
    const privBtn = document.getElementById('mp-fab-privacy');
    if (privBtn) {
      const active = document.body.classList.contains('mp-privacy-active');
      privBtn.textContent = active ? '🙈' : '👁️';
    }
  }

  function applyVisualSettings() {
    const modal = document.getElementById('mp-settings-modal');
    if (modal) {
      modal.classList.toggle('mp-dark', settings.theme === 'dark');
    }
    document.body.dataset.mpTheme = settings.theme;
    document.body.dataset.mpFont = settings.fontSize;
    document.body.dataset.mpDigits = settings.digits;
    updatePrivacyButton();
  }

  // --- حقن التصميم (CSS) ---
  function injectStyles() {
    const css = `
      .mp-hidden { display: none !important; }
      .mp-privacy-active [data-amount],
      .mp-privacy-active .amount,
      .mp-privacy-active .balance,
      .mp-privacy-active .mp-auto-amount {
        filter: blur(7px) !important;
        -webkit-filter: blur(7px) !important;
        user-select: none !important;
        -webkit-user-select: none !important;
        transition: filter 0.2s ease;
      }

      /* شاشة القفل */
      #mp-lock-screen {
        position: fixed; inset: 0; z-index: 2147483640;
        background: linear-gradient(160deg, #031d13 0%, #063523 55%, #0c5236 100%);
        color: #fff; display: none; flex-direction: column;
        align-items: center; justify-content: center;
        font-family: system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif;
        padding: 24px; box-sizing: border-box; direction: rtl;
      }
      #mp-lock-screen.mp-open { display: flex; }
      .mp-lock-badge {
        width: 74px; height: 74px; border-radius: 22px;
        background: rgba(212, 175, 55, 0.14); border: 2px solid #d4af37;
        display: flex; align-items: center; justify-content: center;
        font-size: 34px; margin-bottom: 14px; box-shadow: 0 8px 24px rgba(0,0,0,0.35);
      }
      .mp-lock-title { font-size: 22px; font-weight: 800; color: #f5e6b3; margin: 0 0 6px; }
      .mp-lock-sub { font-size: 13px; color: rgba(255,255,255,0.8); margin: 0 0 22px; text-align: center; min-height: 18px; }
      .mp-dots { display: flex; gap: 14px; margin-bottom: 28px; direction: ltr; }
      .mp-dot {
        width: 15px; height: 15px; border-radius: 50%;
        border: 2px solid #d4af37; background: transparent; transition: all 0.15s;
      }
      .mp-dot.mp-filled { background: #d4af37; transform: scale(1.15); }
      .mp-dot.mp-err { border-color: #f87171; background: #f87171; }
      .mp-keypad {
        display: grid; grid-template-columns: repeat(3, 68px); gap: 14px;
        direction: ltr; /* ترتيب الأرقام من اليسار لليمين */
      }
      .mp-key {
        width: 68px; height: 68px; border-radius: 50%;
        background: rgba(255,255,255,0.09); border: 1px solid rgba(212,175,55,0.35);
        color: #fff; font-size: 24px; font-weight: 600;
        display: flex; align-items: center; justify-content: center;
        cursor: pointer; user-select: none; -webkit-tap-highlight-color: transparent;
        transition: background 0.12s, transform 0.08s;
      }
      .mp-key:active { background: rgba(212,175,55,0.35); transform: scale(0.94); }
      .mp-key.mp-key-fn { font-size: 22px; background: rgba(0,0,0,0.2); border-color: rgba(255,255,255,0.2); }
      .mp-lock-bio-btn {
        margin-top: 20px; padding: 11px 26px; border-radius: 999px;
        background: linear-gradient(135deg, #d4af37, #b58d1b); color: #052619;
        border: none; font-size: 15px; font-weight: 700; cursor: pointer;
        box-shadow: 0 4px 14px rgba(0,0,0,0.3);
      }
      .mp-lock-cancel {
        margin-top: 14px; background: transparent; border: none;
        color: rgba(255,255,255,0.75); font-size: 14px; cursor: pointer; text-decoration: underline;
      }

      /* الأزرار العلوية السريعة أسفل شارة السنة */
      #mp-fab-wrap {
        position: fixed; top: 64px; left: 16px; z-index: 9990;
        display: flex; flex-direction: row; align-items: center; gap: 8px;
        direction: ltr;
      }
      .mp-fab {
        width: 34px; height: 34px; border-radius: 50%;
        background: rgba(6, 53, 35, 0.88); color: #f5e6b3;
        border: 1.5px solid rgba(212, 175, 55, 0.85);
        font-size: 16px; line-height: 1;
        display: flex; align-items: center; justify-content: center;
        box-shadow: 0 2px 8px rgba(0,0,0,0.22); cursor: pointer;
        -webkit-tap-highlight-color: transparent;
        backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px);
        padding: 0;
      }
      .mp-fab:active { transform: scale(0.91); background: rgba(212, 175, 55, 0.28); }

      /* شاشة الإعدادات */
      #mp-settings-modal {
        --bg: #f1f5f3; --card: #ffffff; --text: #16241f; --muted: #5b6d66;
        --border: #dce5e1; --input: #f8fbfa; --accent: #063523; --gold: #c9a227;
        position: fixed; inset: 0; z-index: 99999;
        background: var(--bg); color: var(--text);
        display: none; flex-direction: column; direction: rtl;
        font-family: system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif;
      }
      #mp-settings-modal.mp-open { display: flex; }
      #mp-settings-modal.mp-dark {
        --bg: #0c1713; --card: #13241e; --text: #eef5f2; --muted: #9eb3aa;
        --border: #233d33; --input: #0e1c17; --accent: #0a4d33; --gold: #d4af37;
      }
      .mp-header {
        background: #063523; color: #fff; padding: 14px 16px;
        display: flex; align-items: center; justify-content: space-between;
        border-bottom: 2px solid #d4af37; flex-shrink: 0;
      }
      .mp-header h2 { margin: 0; font-size: 18px; font-weight: 700; color: #f5e6b3; }
      .mp-hbtn {
        background: rgba(255,255,255,0.12); color: #fff; border: 1px solid rgba(212,175,55,0.4);
        border-radius: 10px; padding: 6px 12px; font-size: 14px; font-weight: 600; cursor: pointer;
      }
      .mp-body {
        flex: 1; overflow-y: auto; padding: 14px; padding-bottom: 40px;
        -webkit-overflow-scrolling: touch;
      }
      .mp-card {
        background: var(--card); border: 1px solid var(--border);
        border-radius: 14px; margin-bottom: 14px; overflow: hidden;
        box-shadow: 0 2px 6px rgba(0,0,0,0.03);
      }
      .mp-card-head {
        padding: 13px 15px; display: flex; align-items: center; justify-content: space-between;
        cursor: pointer; font-weight: 700; font-size: 15px; color: var(--accent);
        background: rgba(212,175,55,0.07); border-bottom: 1px solid var(--border);
      }
      #mp-settings-modal.mp-dark .mp-card-head { color: #f5e6b3; }
      .mp-card-body { padding: 12px 15px; }
      .mp-card.mp-collapsed .mp-card-body { display: none; }
      .mp-card.mp-collapsed .mp-card-head { border-bottom: none; }
      .mp-chevron { font-size: 12px; transition: transform 0.2s; color: var(--gold); }
      .mp-card.mp-collapsed .mp-chevron { transform: rotate(90deg); }

      .mp-row {
        display: flex; align-items: center; justify-content: space-between;
        padding: 10px 0; border-bottom: 1px solid var(--border); gap: 12px;
      }
      .mp-row:last-child { border-bottom: none; }
      .mp-row-info { flex: 1; }
      .mp-row-title { font-size: 14px; font-weight: 600; color: var(--text); }
      .mp-row-desc { font-size: 11.5px; color: var(--muted); margin-top: 2px; }

      .mp-field { margin: 10px 0; }
      .mp-field label { display: block; font-size: 12.5px; font-weight: 600; color: var(--muted); margin-bottom: 5px; }
      .mp-input, .mp-select, .mp-textarea {
        width: 100%; box-sizing: border-box; padding: 9px 11px;
        border: 1px solid var(--border); border-radius: 10px;
        background: var(--input); color: var(--text); font-size: 14px; font-family: inherit;
      }
      .mp-textarea { min-height: 68px; resize: vertical; line-height: 1.5; }
      .mp-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }

      /* مفتاح التشغيل */
      .mp-switch { position: relative; display: inline-block; width: 46px; height: 26px; flex-shrink: 0; }
      .mp-switch input { opacity: 0; width: 0; height: 0; }
      .mp-slider {
        position: absolute; cursor: pointer; inset: 0;
        background: #cbd5e1; border-radius: 999px; transition: 0.2s;
      }
      .mp-slider:before {
        position: absolute; content: ""; height: 20px; width: 20px;
        left: 3px; bottom: 3px; background: #fff; border-radius: 50%; transition: 0.2s;
      }
      .mp-switch input:checked + .mp-slider { background: #0a5c3c; }
      .mp-switch input:checked + .mp-slider:before { transform: translateX(20px); background: #f5e6b3; }

      /* أزرار الإجراءات */
      .mp-btn {
        padding: 9px 14px; border-radius: 10px; border: 1px solid var(--gold);
        background: #063523; color: #f5e6b3; font-size: 13px; font-weight: 600;
        cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      }
      .mp-btn-outline { background: transparent; color: var(--text); border-color: var(--border); }
      .mp-btn-danger { background: #991b1b; color: #fff; border-color: #ef4444; }
      .mp-btn-full { width: 100%; margin-top: 8px; }

      .mp-logo-preview {
        width: 56px; height: 56px; border-radius: 12px; object-fit: cover;
        border: 1px solid var(--gold); background: var(--input);
      }
      .mp-tags { font-size: 11px; color: var(--gold); background: rgba(212,175,55,0.1); padding: 6px 10px; border-radius: 8px; margin-bottom: 8px; }
      .mp-stat-box {
        background: var(--input); border: 1px solid var(--border); border-radius: 10px;
        padding: 10px; text-align: center;
      }
      .mp-stat-val { font-size: 15px; font-weight: 800; color: var(--gold); }
      .mp-stat-lbl { font-size: 11px; color: var(--muted); margin-top: 2px; }
      .mp-about-box { text-align: center; padding: 14px 8px; color: var(--muted); font-size: 13px; }
      .mp-about-box strong { display: block; font-size: 17px; color: var(--gold); margin-bottom: 4px; }

      /* إشعار سريع */
      #mp-toast {
        position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%) translateY(80px);
        z-index: 2147483647; background: #063523; color: #fff;
        border: 1px solid #d4af37; padding: 10px 18px; border-radius: 999px;
        font-size: 13px; font-weight: 600; opacity: 0; transition: all 0.25s;
        pointer-events: none; white-space: nowrap; max-width: 90%; overflow: hidden; text-overflow: ellipsis;
      }
      #mp-toast.mp-show { transform: translateX(-50%) translateY(0); opacity: 1; }
    `;
    const style = document.createElement('style');
    style.id = 'mp-core-styles';
    style.textContent = css;
    document.head.appendChild(style);
  }

  // --- حقن الواجهة (HTML) ---
  function injectUI() {
    const html = `
      <!-- شاشة القفل -->
      <div id="mp-lock-screen">
        <div class="mp-lock-badge">🔒</div>
        <h3 class="mp-lock-title" id="mp-lock-title">المصلح برو</h3>
        <p class="mp-lock-sub" id="mp-lock-sub">أدخل رمز الدخول للمتابعة</p>
        <div class="mp-dots" id="mp-dots">
          <div class="mp-dot"></div><div class="mp-dot"></div><div class="mp-dot"></div><div class="mp-dot"></div>
        </div>
        <div class="mp-keypad" id="mp-keypad">
          <button type="button" class="mp-key" data-k="1">1</button>
          <button type="button" class="mp-key" data-k="2">2</button>
          <button type="button" class="mp-key" data-k="3">3</button>
          <button type="button" class="mp-key" data-k="4">4</button>
          <button type="button" class="mp-key" data-k="5">5</button>
          <button type="button" class="mp-key" data-k="6">6</button>
          <button type="button" class="mp-key" data-k="7">7</button>
          <button type="button" class="mp-key" data-k="8">8</button>
          <button type="button" class="mp-key" data-k="9">9</button>
          <button type="button" class="mp-key mp-key-fn" id="mp-key-bio" data-k="bio">☝️</button>
          <button type="button" class="mp-key" data-k="0">0</button>
          <button type="button" class="mp-key mp-key-fn" data-k="del">⌫</button>
        </div>
        <button type="button" class="mp-lock-bio-btn mp-hidden" id="mp-lock-bio-only">☝️ فتح بالبصمة</button>
        <button type="button" class="mp-lock-cancel mp-hidden" id="mp-lock-cancel">إلغاء</button>
      </div>

      <!-- أزرار علوية سريعة -->
      <div id="mp-fab-wrap">
        <button type="button" class="mp-fab" id="mp-fab-settings" title="الإعدادات">⚙️</button>
        <button type="button" class="mp-fab" id="mp-fab-privacy" title="إخفاء/إظهار الأرصدة">👁️</button>
      </div>

      <!-- شاشة الإعدادات المنظمة -->
      <div id="mp-settings-modal">
        <div class="mp-header">
          <button type="button" class="mp-hbtn" id="mp-close-settings">✕ إغلاق</button>
          <h2>⚙️ إعدادات النظام</h2>
          <button type="button" class="mp-hbtn" id="mp-save-all">حفظ ✓</button>
        </div>

        <div class="mp-body">
          <!-- 1. الأمان والخصوصية -->
          <div class="mp-card">
            <div class="mp-card-head"><span>🔐 1. الأمان والخصوصية</span><span class="mp-chevron">▼</span></div>
            <div class="mp-card-body">
              <div class="mp-row">
                <div class="mp-row-info">
                  <div class="mp-row-title">قفل التطبيق بالبصمة</div>
                  <div class="mp-row-desc" id="mp-bio-status">استخدام بصمة الجهاز لفتح التطبيق</div>
                </div>
                <label class="mp-switch"><input type="checkbox" id="s-biometricEnabled"><span class="mp-slider"></span></label>
              </div>
              <div class="mp-row">
                <div class="mp-row-info">
                  <div class="mp-row-title">رمز الدخول الاحتياطي (PIN)</div>
                  <div class="mp-row-desc" id="mp-pin-status">غير مفعل</div>
                </div>
                <button type="button" class="mp-btn mp-btn-outline" id="mp-btn-set-pin">تعيين / تغيير</button>
              </div>
              <div class="mp-row">
                <div class="mp-row-info">
                  <div class="mp-row-title">تفعيل رمز الدخول</div>
                  <div class="mp-row-desc">للفتح عند تعذر البصمة</div>
                </div>
                <label class="mp-switch"><input type="checkbox" id="s-pinEnabled"><span class="mp-slider"></span></label>
              </div>
              <div class="mp-field">
                <label>القفل التلقائي عند الخروج من التطبيق</label>
                <select class="mp-select" id="s-autoLock">
                  <option value="0">فوراً عند الخروج</option>
                  <option value="30">بعد 30 ثانية</option>
                  <option value="60">بعد دقيقة واحدة</option>
                  <option value="off">إيقاف القفل التلقائي</option>
                </select>
              </div>
              <div class="mp-row">
                <div class="mp-row-info">
                  <div class="mp-row-title">وضع الخصوصية عند الفتح</div>
                  <div class="mp-row-desc">إخفاء الأرصدة تلقائياً حتى تضغط زر العين</div>
                </div>
                <label class="mp-switch"><input type="checkbox" id="s-privacyDefault"><span class="mp-slider"></span></label>
              </div>
              <div class="mp-row">
                <div class="mp-row-info">
                  <div class="mp-row-title">حماية العمليات الحساسة</div>
                  <div class="mp-row-desc">طلب البصمة أو الرمز عند الحذف أو التصفير</div>
                </div>
                <label class="mp-switch"><input type="checkbox" id="s-protectSensitive"><span class="mp-slider"></span></label>
              </div>
            </div>
          </div>

          <!-- 2. بيانات المكتب / المؤسسة -->
          <div class="mp-card mp-collapsed">
            <div class="mp-card-head"><span>🏢 2. بيانات المكتب / المؤسسة</span><span class="mp-chevron">▼</span></div>
            <div class="mp-card-body">
              <div class="mp-row">
                <img id="mp-logo-img" class="mp-logo-preview" alt="الشعار" />
                <div style="flex:1">
                  <input type="file" id="mp-logo-file" accept="image/*" class="mp-hidden" />
                  <button type="button" class="mp-btn mp-btn-outline" id="mp-btn-logo">اختيار شعار (Logo)</button>
                  <div class="mp-row-desc">يظهر في ترويسة الفواتير وكشوف الحساب</div>
                </div>
              </div>
              <div class="mp-field"><label>اسم المكتب / المحل</label><input type="text" class="mp-input" id="s-officeName"></div>
              <div class="mp-grid-2">
                <div class="mp-field"><label>رقم الجوال</label><input type="tel" class="mp-input" id="s-officePhone" dir="ltr"></div>
                <div class="mp-field"><label>رقم الواتساب</label><input type="tel" class="mp-input" id="s-officeWhatsapp" dir="ltr"></div>
              </div>
              <div class="mp-field"><label>العنوان / السوق</label><input type="text" class="mp-input" id="s-officeAddress"></div>
              <div class="mp-field"><label>تذييل الفواتير والسندات</label><textarea class="mp-textarea" id="s-invoiceFooter"></textarea></div>
            </div>
          </div>

          <!-- 3. الإعدادات المحاسبية والسنة المالية -->
          <div class="mp-card mp-collapsed">
            <div class="mp-card-head"><span>📊 3. الإعدادات المحاسبية والسنة المالية</span><span class="mp-chevron">▼</span></div>
            <div class="mp-card-body">
              <div class="mp-grid-2">
                <div class="mp-field"><label>العملة الافتراضية</label><input type="text" class="mp-input" id="s-currency"></div>
                <div class="mp-field">
                  <label>موضع رمز العملة</label>
                  <select class="mp-select" id="s-currencyPos">
                    <option value="after">بعد المبلغ (1000 ر.ي)</option>
                    <option value="before">قبل المبلغ (ر.ي 1000)</option>
                  </select>
                </div>
              </div>
              <div class="mp-field"><label>نسبة العمولة / السعي الافتراضية (%)</label><input type="number" step="0.1" class="mp-input" id="s-defaultCommission" dir="ltr"></div>
              <div class="mp-row">
                <div class="mp-row-info">
                  <div class="mp-row-title">إظهار الكسور العشرية</div>
                  <div class="mp-row-desc">عند الإيقاف تُقرب المبالغ لأقرب رقم صحيح</div>
                </div>
                <label class="mp-switch"><input type="checkbox" id="s-showDecimals"><span class="mp-slider"></span></label>
              </div>
              <div class="mp-grid-2">
                <div class="mp-field"><label>بادئة فواتير البيع</label><input type="text" class="mp-input" id="s-prefixSales" dir="ltr"></div>
                <div class="mp-field"><label>بداية الترقيم</label><input type="number" class="mp-input" id="s-startSales" dir="ltr"></div>
                <div class="mp-field"><label>بادئة سندات القبض</label><input type="text" class="mp-input" id="s-prefixReceipt" dir="ltr"></div>
                <div class="mp-field"><label>بداية الترقيم</label><input type="number" class="mp-input" id="s-startReceipt" dir="ltr"></div>
                <div class="mp-field"><label>بادئة سندات الصرف</label><input type="text" class="mp-input" id="s-prefixPayment" dir="ltr"></div>
                <div class="mp-field"><label>بداية الترقيم</label><input type="number" class="mp-input" id="s-startPayment" dir="ltr"></div>
                <div class="mp-field"><label>بادئة سلف المزارعين</label><input type="text" class="mp-input" id="s-prefixAdvance" dir="ltr"></div>
                <div class="mp-field"><label>بداية الترقيم</label><input type="number" class="mp-input" id="s-startAdvance" dir="ltr"></div>
              </div>
              <div class="mp-row-desc" style="margin-top:8px;">السنة المالية الحالية تُدار تلقائياً من قاعدة البيانات ويمكن إضافة شاشة إغلاق السنة والترحيل في المرحلة القادمة.</div>
            </div>
          </div>

          <!-- 4. النسخ الاحتياطي وإدارة قاعدة البيانات -->
          <div class="mp-card mp-collapsed">
            <div class="mp-card-head"><span>💾 4. النسخ الاحتياطي وقاعدة البيانات</span><span class="mp-chevron">▼</span></div>
            <div class="mp-card-body">
              <div class="mp-grid-2" style="margin-bottom:10px;">
                <div class="mp-stat-box"><div class="mp-stat-val" id="mp-db-size">—</div><div class="mp-stat-lbl">حجم قاعدة البيانات</div></div>
                <div class="mp-stat-box"><div class="mp-stat-val" id="mp-last-backup">—</div><div class="mp-stat-lbl">آخر نسخة احتياطية</div></div>
              </div>
              <div class="mp-row">
                <div class="mp-row-info">
                  <div class="mp-row-title">تذكير النسخ الاحتياطي التلقائي</div>
                  <div class="mp-row-desc">تنبيه دوري لحفظ نسخة من بياناتك</div>
                </div>
                <label class="mp-switch"><input type="checkbox" id="s-autoBackup"><span class="mp-slider"></span></label>
              </div>
              <button type="button" class="mp-btn mp-btn-full" id="mp-btn-backup">📤 تصدير نسخة احتياطية الآن</button>
              <button type="button" class="mp-btn mp-btn-outline mp-btn-full" id="mp-btn-restore">📥 استعادة نسخة احتياطية</button>
            </div>
          </div>

          <!-- 5. قوالب الرسائل والمشاركة -->
          <div class="mp-card mp-collapsed">
            <div class="mp-card-head"><span>💬 5. قوالب الرسائل والمشاركة</span><span class="mp-chevron">▼</span></div>
            <div class="mp-card-body">
              <div class="mp-tags">المتغيرات المتاحة: {الاسم} {المبلغ} {الرصيد} {التاريخ} {البيان}</div>
              <div class="mp-field">
                <label>تطبيق المشاركة الافتراضي</label>
                <select class="mp-select" id="s-shareApp">
                  <option value="whatsapp">واتساب العادي</option>
                  <option value="whatsapp_business">واتساب الأعمال</option>
                  <option value="sms">رسالة نصية (SMS)</option>
                </select>
              </div>
              <div class="mp-row">
                <div class="mp-row-title">تضمين اسم المكتب في الرسالة</div>
                <label class="mp-switch"><input type="checkbox" id="s-msgIncludeOffice"><span class="mp-slider"></span></label>
              </div>
              <div class="mp-row">
                <div class="mp-row-title">تضمين الرصيد المتبقي</div>
                <label class="mp-switch"><input type="checkbox" id="s-msgIncludeBalance"><span class="mp-slider"></span></label>
              </div>
              <div class="mp-field"><label>قالب سند القبض</label><textarea class="mp-textarea" id="s-tplReceipt"></textarea></div>
              <div class="mp-field"><label>قالب سند الصرف / السلفة</label><textarea class="mp-textarea" id="s-tplPayment"></textarea></div>
              <div class="mp-field"><label>قالب كشف الحساب / التذكير</label><textarea class="mp-textarea" id="s-tplStatement"></textarea></div>
              <div class="mp-field"><label>قالب ملخص الفاتورة</label><textarea class="mp-textarea" id="s-tplInvoice"></textarea></div>
            </div>
          </div>

          <!-- 6. العرض والطباعة وتجربة الاستخدام -->
          <div class="mp-card mp-collapsed">
            <div class="mp-card-head"><span>🎨 6. العرض والطباعة وتجربة الاستخدام</span><span class="mp-chevron">▼</span></div>
            <div class="mp-card-body">
              <div class="mp-grid-2">
                <div class="mp-field">
                  <label>المظهر (الثيم)</label>
                  <select class="mp-select" id="s-theme">
                    <option value="light">الوضع النهاري</option>
                    <option value="dark">الوضع الليلي</option>
                  </select>
                </div>
                <div class="mp-field">
                  <label>حجم الخط</label>
                  <select class="mp-select" id="s-fontSize">
                    <option value="small">صغير</option>
                    <option value="medium">متوسط</option>
                    <option value="large">كبير</option>
                  </select>
                </div>
                <div class="mp-field">
                  <label>عرض الأرقام</label>
                  <select class="mp-select" id="s-digits">
                    <option value="en">إنجليزية (123)</option>
                    <option value="ar">عربية (١٢٣)</option>
                  </select>
                </div>
                <div class="mp-field">
                  <label>مقاس ورق الطباعة</label>
                  <select class="mp-select" id="s-paperSize">
                    <option value="58mm">حراري 58mm</option>
                    <option value="80mm">حراري 80mm</option>
                    <option value="a4">ورق A4</option>
                  </select>
                </div>
              </div>
              <div class="mp-row">
                <div class="mp-row-title">التنبيهات الصوتية عند الحفظ</div>
                <label class="mp-switch"><input type="checkbox" id="s-soundEnabled"><span class="mp-slider"></span></label>
              </div>
              <div class="mp-row">
                <div class="mp-row-title">الاهتزاز عند اللمس والحفظ</div>
                <label class="mp-switch"><input type="checkbox" id="s-vibrateEnabled"><span class="mp-slider"></span></label>
              </div>
            </div>
          </div>

          <!-- 7. النظام والصيانة -->
          <div class="mp-card mp-collapsed">
            <div class="mp-card-head"><span>🛠️ 7. النظام والصيانة</span><span class="mp-chevron">▼</span></div>
            <div class="mp-card-body">
              <button type="button" class="mp-btn mp-btn-full" id="mp-btn-optimize">⚡ فحص وتحسين قاعدة البيانات</button>
              <button type="button" class="mp-btn mp-btn-outline mp-btn-full" id="mp-btn-reset-settings">🔄 إعادة ضبط الإعدادات الافتراضية</button>
              <button type="button" class="mp-btn mp-btn-danger mp-btn-full" id="mp-btn-danger">⚠️ منطقة الخطر (تصفير البيانات التجريبية)</button>
              <div class="mp-about-box">
                <strong>المصلح برو</strong>
                <span>نظام محاسبي متكامل يعمل دون إنترنت</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div id="mp-toast"></div>
    `;
    const container = document.createElement('div');
    container.id = 'mp-root';
    container.innerHTML = html;
    document.body.appendChild(container);
  }

  // --- منطق شاشة القفل ---
  function updateDots(isError = false) {
    const dots = document.querySelectorAll('#mp-dots .mp-dot');
    dots.forEach((d, i) => {
      d.classList.toggle('mp-filled', i < pinBuffer.length);
      d.classList.toggle('mp-err', isError);
    });
  }

  function showLock(mode = 'unlock', title = 'المصلح برو', sub = 'أدخل رمز الدخول') {
    pinMode = mode;
    pinBuffer = '';
    if (mode === 'unlock') isLocked = true;

    const screen = document.getElementById('mp-lock-screen');
    document.getElementById('mp-lock-title').textContent = title;
    document.getElementById('mp-lock-sub').textContent = sub;

    const showKeypad = (mode !== 'unlock' && mode !== 'sensitive') || (settings.pinEnabled && settings.pinCode.length === 4);
    const canBio = (mode === 'unlock' || mode === 'sensitive') && settings.biometricEnabled && isBioSupported();

    document.getElementById('mp-dots').classList.toggle('mp-hidden', !showKeypad);
    document.getElementById('mp-keypad').classList.toggle('mp-hidden', !showKeypad);
    document.getElementById('mp-key-bio').style.visibility = canBio ? 'visible' : 'hidden';
    document.getElementById('mp-lock-bio-only').classList.toggle('mp-hidden', showKeypad || !canBio);
    document.getElementById('mp-lock-cancel').classList.toggle('mp-hidden', mode === 'unlock');

    updateDots();
    screen.classList.add('mp-open');

    if (canBio) {
      setTimeout(() => triggerBiometric(), 250);
    }
  }

  function hideLock() {
    document.getElementById('mp-lock-screen').classList.remove('mp-open');
    if (pinMode === 'unlock') isLocked = false;
    pinBuffer = '';
  }

  function triggerBiometric() {
    if (!isBioSupported()) return;
    const sub = pinMode === 'sensitive' ? 'أكّد هويتك لإتمام العملية' : 'ضع إصبعك لفتح المصلح برو';
    window.MoslehDB.authenticateBiometric('المصلح برو', sub, 'استخدام الرمز');
  }

  function handlePinKey(k) {
    vibrate(15);
    if (k === 'bio') { triggerBiometric(); return; }
    if (k === 'del') { pinBuffer = pinBuffer.slice(0, -1); updateDots(); return; }
    if (pinBuffer.length >= 4) return;
    pinBuffer += k;
    updateDots();

    if (pinBuffer.length === 4) {
      setTimeout(processPin, 140);
    }
  }

  function processPin() {
    if (pinMode === 'unlock') {
      if (pinBuffer === settings.pinCode) {
        hideLock();
      } else {
        vibrate(120);
        updateDots(true);
        document.getElementById('mp-lock-sub').textContent = 'الرمز غير صحيح، حاول مرة أخرى';
        setTimeout(() => { pinBuffer = ''; updateDots(); }, 500);
      }
    } else if (pinMode === 'sensitive') {
      if (pinBuffer === settings.pinCode) {
        const cb = sensitiveCallback;
        sensitiveCallback = null;
        hideLock();
        if (typeof cb === 'function') cb();
      } else {
        vibrate(120);
        updateDots(true);
        document.getElementById('mp-lock-sub').textContent = 'الرمز غير صحيح';
        setTimeout(() => { pinBuffer = ''; updateDots(); }, 500);
      }
    } else if (pinMode === 'verify_old') {
      if (pinBuffer === settings.pinCode) {
        showLock('setup1', 'رمز دخول جديد', 'أدخل الرمز الجديد (4 أرقام)');
      } else {
        vibrate(120);
        updateDots(true);
        document.getElementById('mp-lock-sub').textContent = 'الرمز الحالي غير صحيح';
        setTimeout(() => { pinBuffer = ''; updateDots(); }, 500);
      }
    } else if (pinMode === 'setup1') {
      pinTemp = pinBuffer;
      showLock('setup2', 'تأكيد الرمز', 'أعد إدخال الرمز الجديد للتأكيد');
    } else if (pinMode === 'setup2') {
      if (pinBuffer === pinTemp) {
        settings.pinCode = pinTemp;
        settings.pinEnabled = true;
        saveSettings(false);
        populateForm();
        hideLock();
        showToast('تم تعيين رمز الدخول بنجاح');
      } else {
        vibrate(120);
        updateDots(true);
        document.getElementById('mp-lock-sub').textContent = 'الرمزان غير متطابقين، أعد المحاولة';
        setTimeout(() => { showLock('setup1', 'رمز دخول جديد', 'أدخل الرمز الجديد (4 أرقام)'); }, 650);
      }
    }
  }

  function requireAuth(callback) {
    if (!settings.protectSensitive || (!settings.biometricEnabled && !settings.pinEnabled)) {
      callback();
      return;
    }
    sensitiveCallback = callback;
    showLock('sensitive', 'تأكيد الهوية', 'أدخل الرمز أو البصمة للمتابعة');
  }

  // --- ربط أحداث أندرويد (Callbacks) ---
  window.onBiometricResult = function (status, message) {
    if (status === 'success') {
      if (pinMode === 'unlock') {
        hideLock();
      } else if (pinMode === 'sensitive') {
        const cb = sensitiveCallback;
        sensitiveCallback = null;
        hideLock();
        if (typeof cb === 'function') cb();
      }
    } else if (status === 'failed') {
      document.getElementById('mp-lock-sub').textContent = 'البصمة غير مطابقة، حاول مجدداً';
    }
  };

  window.onAppPaused = function () {
    if (!settings.biometricEnabled && !settings.pinEnabled) return;
    if (settings.autoLock === 'off') return;
    pausedAt = Date.now();
    if (settings.autoLock === '0') {
      showLock('unlock', settings.officeName || 'المصلح برو', 'تم قفل التطبيق تلقائياً');
    }
  };

  window.onAppResumed = function () {
    if (isLocked || (!settings.biometricEnabled && !settings.pinEnabled)) return;
    if (settings.autoLock === 'off' || !pausedAt) return;
    const elapsedSec = (Date.now() - pausedAt) / 1000;
    const limit = parseInt(settings.autoLock, 10) || 0;
    if (elapsedSec >= limit) {
      showLock('unlock', settings.officeName || 'المصلح برو', 'أدخل الرمز أو البصمة للمتابعة');
    }
    pausedAt = 0;
  };

  // --- منطق شاشة الإعدادات ---
  function populateForm() {
    Object.keys(DEFAULT_SETTINGS).forEach(key => {
      const el = document.getElementById('s-' + key);
      if (!el) return;
      if (el.type === 'checkbox') el.checked = !!settings[key];
      else el.value = settings[key] != null ? settings[key] : '';
    });

    const bioOk = isBioSupported();
    const bioEl = document.getElementById('s-biometricEnabled');
    bioEl.disabled = !bioOk;
    document.getElementById('mp-bio-status').textContent = bioOk
      ? 'مدعومة في جهازك — استخدام البصمة لفتح التطبيق'
      : 'غير متاحة على هذا الجهاز (استخدم رمز الدخول)';

    document.getElementById('mp-pin-status').textContent =
      settings.pinCode.length === 4 ? (settings.pinEnabled ? 'مفعل (4 أرقام)' : 'محفوظ لكنه متوقف') : 'غير معيّن بعد';

    const logoImg = document.getElementById('mp-logo-img');
    logoImg.src = settings.officeLogo || 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56"><rect width="56" height="56" fill="%23063523"/><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" fill="%23d4af37" font-size="24">🏢</text></svg>';

    document.getElementById('mp-last-backup').textContent = settings.lastBackupDate;
    refreshDbInfo();
  }

  function readForm() {
    Object.keys(DEFAULT_SETTINGS).forEach(key => {
      const el = document.getElementById('s-' + key);
      if (!el) return;
      if (el.type === 'checkbox') settings[key] = el.checked;
      else settings[key] = el.value;
    });
  }

  function refreshDbInfo() {
    const sizeEl = document.getElementById('mp-db-size');
    if (!hasNative() || typeof window.MoslehDB.getDbInfo !== 'function') {
      sizeEl.textContent = 'غير متصل';
      return;
    }
    try {
      const info = JSON.parse(window.MoslehDB.getDbInfo());
      if (info.ok) {
        const kb = (info.sizeBytes || 0) / 1024;
        sizeEl.textContent = kb > 1024 ? (kb / 1024).toFixed(2) + ' MB' : kb.toFixed(1) + ' KB';
      }
    } catch (e) {
      sizeEl.textContent = '—';
    }
  }

  function bindEvents() {
    // طي وفتح البطاقات
    document.querySelectorAll('.mp-card-head').forEach(head => {
      head.addEventListener('click', () => head.parentElement.classList.toggle('mp-collapsed'));
    });

    // الأزرار السريعة
    document.getElementById('mp-fab-settings').addEventListener('click', () => {
      populateForm();
      document.getElementById('mp-settings-modal').classList.add('mp-open');
    });
    document.getElementById('mp-fab-privacy').addEventListener('click', () => {
      scanAndMaskAmounts();
      document.body.classList.toggle('mp-privacy-active');
      updatePrivacyButton();
      vibrate(15);
    });

    // إغلاق وحفظ الإعدادات
    document.getElementById('mp-close-settings').addEventListener('click', () => {
      readForm();
      saveSettings(false);
      document.getElementById('mp-settings-modal').classList.remove('mp-open');
    });
    document.getElementById('mp-save-all').addEventListener('click', () => {
      readForm();
      saveSettings(true);
      scanAndMaskAmounts();
      vibrate(25);
    });

    // لوحة مفاتيح القفل
    document.querySelectorAll('#mp-keypad .mp-key').forEach(btn => {
      btn.addEventListener('click', () => handlePinKey(btn.dataset.k));
    });
    document.getElementById('mp-lock-bio-only').addEventListener('click', triggerBiometric);
    document.getElementById('mp-lock-cancel').addEventListener('click', () => {
      sensitiveCallback = null;
      hideLock();
    });

    // تعيين / تغيير رمز PIN
    document.getElementById('mp-btn-set-pin').addEventListener('click', () => {
      if (settings.pinCode.length === 4) {
        showLock('verify_old', 'تغيير الرمز', 'أدخل رمز الدخول الحالي أولاً');
      } else {
        showLock('setup1', 'تعيين رمز دخول', 'أدخل رمزاً جديداً من 4 أرقام');
      }
    });

    // منع تفعيل PIN بدون تعيينه
    document.getElementById('s-pinEnabled').addEventListener('change', (e) => {
      if (e.target.checked && settings.pinCode.length !== 4) {
        e.target.checked = false;
        showLock('setup1', 'تعيين رمز دخول', 'أدخل رمزاً جديداً من 4 أرقام');
      }
    });

    // حفظ فوري عند تغيير المظهر أو الخصوصية الافتراضية
    document.getElementById('s-theme').addEventListener('change', (e) => {
      settings.theme = e.target.value;
      applyVisualSettings();
    });
    document.getElementById('s-privacyDefault').addEventListener('change', (e) => {
      settings.privacyDefault = e.target.checked;
      document.body.classList.toggle('mp-privacy-active', settings.privacyDefault);
      scanAndMaskAmounts();
      updatePrivacyButton();
    });

    // رفع الشعار مع تصغير الحجم تلقائياً
    document.getElementById('mp-btn-logo').addEventListener('click', () => {
      document.getElementById('mp-logo-file').click();
    });
    document.getElementById('mp-logo-file').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function (ev) {
        const img = new Image();
        img.onload = function () {
          const canvas = document.createElement('canvas');
          const max = 220;
          let w = img.width, h = img.height;
          if (w > h && w > max) { h *= max / w; w = max; }
          else if (h > max) { w *= max / h; h = max; }
          canvas.width = w; canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          settings.officeLogo = canvas.toDataURL('image/png', 0.85);
          document.getElementById('mp-logo-img').src = settings.officeLogo;
          saveSettings(true);
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });

    // فحص وتحسين قاعدة البيانات
    document.getElementById('mp-btn-optimize').addEventListener('click', () => {
      if (!hasNative()) { showToast('متاح داخل تطبيق أندرويد فقط', true); return; }
      try {
        window.MoslehDB.query('PRAGMA quick_check', '[]');
        window.MoslehDB.execute('VACUUM', '[]');
        refreshDbInfo();
        showToast('تم فحص وتحسين قاعدة البيانات بنجاح');
      } catch (e) {
        showToast('حدث خطأ أثناء الفحص', true);
      }
    });

    // النسخ الاحتياطي والاستعادة (تمهيد للربط بملف .db)
    document.getElementById('mp-btn-backup').addEventListener('click', () => {
      showToast('سنربط تصدير ملف قاعدة البيانات (.db) في الخطوة القادمة');
    });
    document.getElementById('mp-btn-restore').addEventListener('click', () => {
      showToast('سنربط استعادة ملف قاعدة البيانات (.db) في الخطوة القادمة');
    });

    // إعادة ضبط الإعدادات
    document.getElementById('mp-btn-reset-settings').addEventListener('click', () => {
      requireAuth(() => {
        if (confirm('هل تريد إعادة ضبط جميع الإعدادات للوضع الافتراضي؟ (لن تتأثر الحسابات)')) {
          settings = Object.assign({}, DEFAULT_SETTINGS);
          saveSettings(false);
          populateForm();
          showToast('تمت إعادة ضبط الإعدادات');
        }
      });
    });

    // منطقة الخطر
    document.getElementById('mp-btn-danger').addEventListener('click', () => {
      requireAuth(() => {
        const word = prompt('تحذير: للتأكيد اكتب كلمة "تصفير" بالضبط:');
        if (word === 'تصفير') {
          showToast('ميزة تصفير الجداول معزولة للأمان، سنفعّلها بعد مراجعة الجداول');
        }
      });
    });
  }

  // --- واجهة برمجية لبقية التطبيق ---
  window.MoslehSettings = {
    get: () => Object.assign({}, settings),
    open: () => { populateForm(); document.getElementById('mp-settings-modal').classList.add('mp-open'); },
    lock: () => showLock('unlock', settings.officeName || 'المصلح برو', 'أدخل الرمز أو البصمة للمتابعة'),
    requireAuth: requireAuth,
    formatTemplate: (tplKey, data) => {
      let text = settings[tplKey] || '';
      Object.keys(data || {}).forEach(k => { text = text.split('{' + k + '}').join(data[k]); });
      if (settings.msgIncludeOffice && settings.officeName) text = settings.officeName + '\n' + text;
      return text;
    }
  };
  window.openMoslehSettings = window.MoslehSettings.open;

  function init() {
    injectStyles();
    injectUI();
    bindEvents();
    document.body.classList.toggle('mp-privacy-active', !!settings.privacyDefault);
    applyVisualSettings();
    scanAndMaskAmounts();
    setTimeout(scanAndMaskAmounts, 600);
    startDomObserver();

    if (settings.biometricEnabled || (settings.pinEnabled && settings.pinCode.length === 4)) {
      showLock('unlock', settings.officeName || 'المصلح برو', 'أدخل الرمز أو البصمة للمتابعة');
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
