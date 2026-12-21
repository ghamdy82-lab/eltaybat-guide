(() => {
  // ================= تفعيل PWA (العمل أوفلاين + زرار تثبيت التطبيق) =================
  function setupPWA() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch((err) => {
          console.warn('تعذّر تسجيل Service Worker:', err);
        });
      });
    }

    const installBtn = document.getElementById('pwa-install-btn');
    const installBtnMobile = document.getElementById('pwa-install-btn-mobile');
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;

    if (isStandalone) return;

    let deferredPrompt = null;

    function showInstallButtons() {
      if (installBtn) {
        installBtn.classList.remove('hidden');
        installBtn.classList.add('inline-flex');
      }
      if (installBtnMobile) {
        installBtnMobile.classList.remove('hidden');
        installBtnMobile.classList.add('flex');
      }
      if (window.lucide) window.lucide.createIcons();
    }

    function hideInstallButtons() {
      if (installBtn) {
        installBtn.classList.add('hidden');
        installBtn.classList.remove('inline-flex');
      }
      if (installBtnMobile) {
        installBtnMobile.classList.add('hidden');
        installBtnMobile.classList.remove('flex');
      }
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      showInstallButtons();
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      hideInstallButtons();
    });

    // دعم الآيفون (iOS Safari) بإظهار إرشاد سهل للتثبيت
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (isIOS && !isStandalone) {
      showInstallButtons();
    }

    function showIosTipBanner() {
      let existing = document.getElementById('tayyib-ios-install-tip');
      if (existing) existing.remove();
      const tip = document.createElement('div');
      tip.id = 'tayyib-ios-install-tip';
      tip.className = 'fixed bottom-20 left-4 right-4 sm:left-auto sm:right-6 sm:w-80 z-[60] bg-emerald-950 text-white p-4 rounded-2xl shadow-2xl border border-emerald-700 text-xs leading-relaxed';
      const isEnIos = window.TAYBAT_LANG === 'en';
      tip.innerHTML = isEnIos ? `
        <div class="flex items-start justify-between gap-2 mb-1.5">
          <strong class="text-amber-300 text-sm">📲 Install App on iPhone</strong>
          <button type="button" id="close-ios-tip" class="text-emerald-200 hover:text-white font-bold px-1">✕</button>
        </div>
        <p>Tap the <strong>Share (⬆️)</strong> button at the bottom of Safari, then select <strong>"Add to Home Screen"</strong> to install it like a native app!</p>
      ` : `
        <div class="flex items-start justify-between gap-2 mb-1.5">
          <strong class="text-amber-300 text-sm">📲 تثبيت التطبيق على الآيفون</strong>
          <button type="button" id="close-ios-tip" class="text-emerald-200 hover:text-white font-bold px-1">✕</button>
        </div>
        <p>اضغط على زر <strong>المشاركة (⬆️)</strong> أسفل الشاشة في Safari، ثم اختار <strong>«إضافة إلى الشاشة الرئيسية» (Add to Home Screen)</strong> وهينزل عندك كأنه تطبيق!</p>
      `;
      document.body.appendChild(tip);
      document.getElementById('close-ios-tip').addEventListener('click', () => tip.remove());
      setTimeout(() => { if (tip.parentNode) tip.remove(); }, 9000);
    }

    async function handleInstallClick() {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        try {
          await deferredPrompt.userChoice;
        } catch (_) {}
        deferredPrompt = null;
        hideInstallButtons();
      } else if (isIOS) {
        showIosTipBanner();
      }
    }

    if (installBtn) installBtn.addEventListener('click', handleInstallClick);
    if (installBtnMobile) installBtnMobile.addEventListener('click', handleInstallClick);
  }

  // ================= تشغيل المساعد الذكي (طيّب v8 — عربي + إنجليزي) =================
  function initTayyib() {
    setupPWA();

    if (window.lucide) {
      window.lucide.createIcons();
    }

    const TAYYIB_AI_URL = ''; // شغال محلي 100% بدون توكنز أو حدود استخدام
    const KB = Array.isArray(window.TAYBAT_KB) ? window.TAYBAT_KB : [];
    const KB_EN = Array.isArray(window.TAYBAT_KB_EN) ? window.TAYBAT_KB_EN : [];

    function getUiLang() {
      return window.TAYBAT_LANG === 'en' ? 'en' : 'ar';
    }

    function detectQueryLang(rawText) {
      const hasArabic = /[\u0600-\u06FF]/.test(rawText || '');
      const hasLatin = /[a-zA-Z]/.test(rawText || '');
      if (hasArabic && !hasLatin) return 'ar';
      if (hasLatin && !hasArabic) return 'en';
      return getUiLang();
    }

    const chatFab = document.getElementById('taybat-chat-toggle');
    const chatWindow = document.getElementById('taybat-chat-window');
    const chatClose = document.getElementById('taybat-chat-close');
    const chatClear = document.getElementById('taybat-chat-clear');
    const chatForm = document.getElementById('taybat-chat-form');
    const chatInput = document.getElementById('taybat-chat-input');
    const chatMessages = document.getElementById('taybat-chat-messages');
    const voiceBtn = document.getElementById('taybat-mic-btn');
    const ttsToggle = document.getElementById('taybat-voice-toggle');

    if (!chatFab || !chatWindow || !chatForm || !chatInput || !chatMessages) {
      console.warn('طيّب: عنصر ناقص في نافذة الشات');
      return;
    }

    // 1) الذاكرة الخفيفة (يوم آه / يوم لأ + رقم الأسبوع) + سجل المحادثة
    const STATE_KEY = 'tayyib_user_state_v1';
    const HISTORY_KEY = 'tayyib_chat_history_v1';
    const MAX_HISTORY_ITEMS = 50;

    let userState = { dayType: 'protein', week: 1 };
    try {
      const saved = JSON.parse(localStorage.getItem(STATE_KEY) || '{}');
      if (saved.dayType === 'protein' || saved.dayType === 'rest') userState.dayType = saved.dayType;
      if ([1, 2, 3, 4].includes(Number(saved.week))) userState.week = Number(saved.week);
    } catch (_) {}

    function saveUserState() {
      try { localStorage.setItem(STATE_KEY, JSON.stringify(userState)); } catch (_) {}
    }

    function loadHistory() {
      try {
        const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
        return Array.isArray(raw) ? raw : [];
      } catch (_) {
        return [];
      }
    }

    let chatHistory = loadHistory();

    function persistHistory() {
      try {
        if (chatHistory.length > MAX_HISTORY_ITEMS) {
          chatHistory = chatHistory.slice(-MAX_HISTORY_ITEMS);
        }
        localStorage.setItem(HISTORY_KEY, JSON.stringify(chatHistory));
      } catch (_) {}
    }

    // شريط إشعار لحظي خفيف فوق الرسائل
    let modeToastEl = null;
    let modeToastTimer = null;
    function showModeToast(msg) {
      if (!modeToastEl) return;
      modeToastEl.textContent = msg;
      modeToastEl.classList.remove('hidden');
      clearTimeout(modeToastTimer);
      modeToastTimer = setTimeout(() => modeToastEl.classList.add('hidden'), 2400);
    }

    function injectMemoryBar() {
      if (document.getElementById('tayyib-day-bar') || !chatMessages.parentNode) return;
      const bar = document.createElement('div');
      bar.id = 'tayyib-day-bar';
      bar.className = 'px-3 py-1.5 bg-emerald-50/90 border-b border-emerald-100 flex items-center justify-between gap-2 text-[11px] shrink-0';
      bar.innerHTML = `
        <div class="flex items-center gap-1" role="group" aria-label="اختر نوع يومك">
          <button type="button" id="tayyib-mode-protein" class="px-2 py-0.5 rounded-full font-bold transition-colors cursor-pointer">
            🥩 يوم آه
          </button>
          <button type="button" id="tayyib-mode-rest" class="px-2 py-0.5 rounded-full font-bold transition-colors cursor-pointer">
            🌿 يوم لأ
          </button>
        </div>
        <select id="tayyib-week-select" class="bg-white border border-emerald-200 text-emerald-950 font-bold rounded-full px-2 py-0.5 text-[11px] outline-none cursor-pointer" title="اختر أسبوعك في خطة البداية">
          <option value="1">الأسبوع 1</option>
          <option value="2">الأسبوع 2</option>
          <option value="3">الأسبوع 3</option>
          <option value="4">الأسبوع 4</option>
        </select>
      `;

      modeToastEl = document.createElement('div');
      modeToastEl.className = 'hidden bg-emerald-800 text-amber-100 text-[11px] font-bold px-3 py-1 text-center shrink-0 transition-all';

      chatMessages.parentNode.insertBefore(bar, chatMessages);
      chatMessages.parentNode.insertBefore(modeToastEl, chatMessages);

      const btnProtein = document.getElementById('tayyib-mode-protein');
      const btnRest = document.getElementById('tayyib-mode-rest');
      const weekSelect = document.getElementById('tayyib-week-select');

      function renderBarState() {
        const isEn = getUiLang() === 'en';
        const isProtein = userState.dayType === 'protein';
        btnProtein.textContent = isEn ? '🥩 Protein Day' : '🥩 يوم آه';
        btnRest.textContent = isEn ? '🌿 Rest Day' : '🌿 يوم لأ';
        Array.from(weekSelect.options).forEach((opt, i) => {
          opt.textContent = isEn ? `Week ${i + 1}` : `الأسبوع ${i + 1}`;
        });
        btnProtein.className = isProtein
          ? 'px-2.5 py-0.5 rounded-full font-extrabold bg-emerald-900 text-white shadow-sm transition-colors cursor-pointer'
          : 'px-2 py-0.5 rounded-full font-bold bg-white text-stone-600 border border-stone-200 hover:bg-emerald-100 transition-colors cursor-pointer';
        btnRest.className = !isProtein
          ? 'px-2.5 py-0.5 rounded-full font-extrabold bg-emerald-900 text-white shadow-sm transition-colors cursor-pointer'
          : 'px-2 py-0.5 rounded-full font-bold bg-white text-stone-600 border border-stone-200 hover:bg-emerald-100 transition-colors cursor-pointer';
        weekSelect.value = String(userState.week);
      }

      btnProtein.addEventListener('click', () => {
        userState.dayType = 'protein';
        saveUserState();
        renderBarState();
        showModeToast(getUiLang() === 'en'
          ? 'Switched to Protein Day — suggesting protein meals 🥩'
          : 'تم اختيار «يوم آه» — هقترحلك وجبات بروتين 🥩');
      });

      btnRest.addEventListener('click', () => {
        userState.dayType = 'rest';
        saveUserState();
        renderBarState();
        showModeToast(getUiLang() === 'en'
          ? 'Switched to Rest Day — suggesting meat-free meals 🌿'
          : 'تم اختيار «يوم لأ» — هقترحلك وجبات راحة بدون لحوم 🌿');
      });

      weekSelect.addEventListener('change', () => {
        userState.week = Number(weekSelect.value) || 1;
        saveUserState();
        showModeToast(getUiLang() === 'en'
          ? `Saved stage: Week ${userState.week} of the 4-week plan 📅`
          : `تم حفظ مرحلتك: الأسبوع ${userState.week} من خطة التدرّج 📅`);
      });

      window.addEventListener('taybat-lang-change', () => {
        renderBarState();
        setTtsUi();
        if (!chatHistory.length) {
          chatMessages.querySelectorAll('.tayyib-msg-item').forEach((el) => el.remove());
          if (!chatWindow.classList.contains('hidden')) {
            showWelcomeIfEmpty();
          }
        }
      });

      renderBarState();
    }

    const quickBar = document.getElementById('tayyib-quick-bar');
    if (quickBar) {
      // تمرير أفقي ناعم بعجلة الماوس على اللاب والكمبيوتر
      quickBar.addEventListener('wheel', (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          quickBar.scrollLeft -= e.deltaY;
        }
      }, { passive: false });
    }

    let voiceStatus = document.getElementById('taybat-voice-status');
    if (!voiceStatus && chatForm.parentNode) {
      voiceStatus = document.createElement('div');
      voiceStatus.id = 'taybat-voice-status';
      voiceStatus.className = 'hidden bg-emerald-900 text-amber-200 text-xs font-bold px-3.5 py-1.5 text-center animate-pulse shrink-0';
      const anchorNode = quickBar && quickBar.parentNode === chatForm.parentNode ? quickBar : chatForm;
      chatForm.parentNode.insertBefore(voiceStatus, anchorNode);
    }

    injectMemoryBar();

    // 2) تنقية النصوص العربية + الصوت + النسخ النظيف
    let autoTtsEnabled = false;
    let isCurrentlySpeaking = false;

    function normalizeArabic(str) {
      return (str || '')
        .toLowerCase()
        .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
        .replace(/[أإآ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .replace(/ؤ/g, 'و')
        .replace(/ئ/g, 'ي')
        .replace(/[^\u0621-\u064Aa-z0-9\s%+]/g, ' ')
        .replace(/(.)\1{2,}/g, '$1$1')
        .replace(/\s+/g, ' ')
        .trim();
    }

    const FILLER_WORDS = new Set([
      'هو', 'هي', 'هل', 'ممكن', 'ينفع', 'تنفع', 'مسموح', 'مسموحه', 'ممنوع', 'ممنوعه',
      'مرفوض', 'مرفوضه', 'اخبار', 'حكم', 'في', 'علي', 'من', 'عن', 'لو', 'سمحت', 'فضلك',
      'قولي', 'قوليلي', 'عايز', 'عاوز', 'عايزه', 'عاوزه', 'اعرف', 'بخصوص', 'بالنسبه',
      'طب', 'يعني', 'كده', 'اقدر', 'اشرب', 'اخد', 'اتناول', 'معانا', 'وللا', 'ولا', 'لا',
      'النظام', 'الطيبات', 'نظام', 'لوحدي', 'عادي', 'تمام', 'صح', 'غلط'
    ]);

    function stripFillerWords(normText) {
      const words = normText.split(' ').filter(Boolean);
      const kept = words.filter((w) => !FILLER_WORDS.has(w));
      return kept.join(' ').trim() || normText;
    }

    function escapeHtml(text) {
      return (text || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    function formatAiText(raw) {
      if (!raw) return '';
      // لو الرد فيه HTML آمن بسيط (<strong> / <br>) نسيبه، ولو Markdown نحوله
      if (/<(strong|br|b)\b/i.test(raw)) {
        return raw.replace(/<(?!\/?(?:strong|b|br)\b)[^>]*>/gi, '');
      }
      return escapeHtml(raw)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\n/g, '<br>');
    }

    function stripHtml(html) {
      return (html || '')
        .replace(/<br\s*\/?>/gi, ' . ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim();
    }

    function htmlToShareText(html) {
      return (html || '')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    }

    async function copyTextToClipboard(text) {
      if (navigator.clipboard && window.isSecureContext) {
        try {
          await navigator.clipboard.writeText(text);
          return true;
        } catch (_) {}
      }
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch (_) {
        return false;
      }
    }

    function speakArabic(text, forceSpeak = false) {
      if (!('speechSynthesis' in window)) return;
      if (!forceSpeak && !autoTtsEnabled) return;
      try {
        window.speechSynthesis.cancel();
        const plain = stripHtml(text);
        if (!plain) return;
        const utter = new SpeechSynthesisUtterance(plain);
        utter.lang = /[\u0600-\u06FF]/.test(plain) ? 'ar-EG' : 'en-US';
        utter.rate = 1.02;
        utter.pitch = 1.04;
        utter.onstart = () => { isCurrentlySpeaking = true; };
        utter.onend = () => { isCurrentlySpeaking = false; };
        utter.onerror = () => { isCurrentlySpeaking = false; };
        window.speechSynthesis.speak(utter);
      } catch (_) {}
    }

    function setTtsUi() {
      if (!ttsToggle) return;
      const isEn = getUiLang() === 'en';
      ttsToggle.setAttribute('aria-pressed', String(autoTtsEnabled));
      ttsToggle.title = isEn
        ? (autoTtsEnabled ? 'Mute auto voice reading' : 'Enable auto voice reading')
        : (autoTtsEnabled ? 'إيقاف القراءة التلقائية' : 'تفعيل القراءة التلقائية للردود');
      ttsToggle.innerHTML = autoTtsEnabled
        ? '<i data-lucide="volume-2" class="w-4 h-4"></i>'
        : '<i data-lucide="volume-x" class="w-4 h-4"></i>';
      if (window.lucide) window.lucide.createIcons();
    }

    if (ttsToggle) {
      ttsToggle.addEventListener('click', () => {
        autoTtsEnabled = !autoTtsEnabled;
        if (!autoTtsEnabled && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
        setTtsUi();
      });
    }

    // 3) تمرير ذكي يوقف عند «أول الإجابة» مش آخرها
    function scrollToStartOfTurn(userEl, firstBotEl, instant = false) {
      const targetEl = userEl && userEl.offsetHeight <= 90 ? userEl : (firstBotEl || userEl);
      if (!targetEl) return;
      requestAnimationFrame(() => {
        const containerRect = chatMessages.getBoundingClientRect();
        const targetRect = targetEl.getBoundingClientRect();
        const targetTop = chatMessages.scrollTop + (targetRect.top - containerRect.top) - 10;
        chatMessages.scrollTo({
          top: Math.max(0, targetTop),
          behavior: instant ? 'auto' : 'smooth'
        });
      });
    }

    // 4) محرك التفاعل الإنساني والتدرّج (بضوابط دقيقة لا تتداخل مع الأسئلة الطبية)
    const STRUGGLE_TRIGGERS = [
      'مش عارف ابطل', 'مش عارفه ابطل', 'مقدرش ابطل', 'مش قادر ابطل', 'مش قادره ابطل',
      'صعب ابطل', 'صعب عليا ابطل', 'ابطل ازاي', 'ابطله ازاي', 'ابطلها ازاي', 'تبطيل',
      'اتعودت علي', 'متعود علي', 'متعوده علي', 'مدمن', 'مدمنه', 'مشتاق ل', 'مشتاقه ل',
      'زهقت من', 'تعبان من النظام', 'تعبانه من النظام', 'مخنوق من', 'مخنوقه من',
      'استغني عن', 'بالتدريج', 'اعمل ايه عشان ابطل', 'حاسس بصعوبه', 'حاسه بصعوبه',
      'مليش غير', 'مقدرش استغني', 'مش قادر استغني', 'مش قادره استغني'
    ];

    const STRUGGLE_GUIDES = [
      {
        id: 'coach_dairy',
        keywords: ['لبن', 'حليب', 'زبادي', 'رايب', 'لبنه', 'جبنه بيضاء', 'قريش', 'بلبن'],
        status: 'coach',
        badge: '💚 ولا يهمك.. واحدة واحدة مع اللبن!',
        title: 'خطة تدرّج ذكية لتبطيل اللبن والزبادي من غير حرمان:',
        details: 'حقك جداً والله! اللبن بالذات عادة يومية ونفسية مش بس أكل، وعشان كده التدرّج مخلّي منعه في <strong>الأسبوع التاني</strong> مش أول يوم:<br><br>• <strong>الخطوة 1 (أول 3–4 أيام):</strong> لو لسه بادئ، سيب اللبن دلوقتي وركّز على العيش بس لحد ما تتعود. ولو بتشربه مع قهوة أو نسكافيه قلّل كميته للنص بس.<br>• <strong>الخطوة 2 (بديل المشروب الدافي):</strong> في نفس ميعاد كوباية اللبن، اعمل <strong>كاكاو بالماء</strong> أو <strong>مغات</strong> أو <strong>قهوة تركي سادة</strong> — المهم الكوباية الدافية تفضل في إيدك!<br>• <strong>الخطوة 3 (بديل الطعم الدسم):</strong> كل ما تشتاق للجبنة البيضاء أو الزبادي، سيّح <strong>جبنة شيدر أو جودا أو مثلثات طبيعية</strong> على توست ردة محمص (أو قشطة بلدي وعسل). خلال أيام بسيطة اشتياقك للبن هيقل جداً!',
        followUps: ['جبنة صفراء', 'خطة 4 أسابيع', 'فطار', 'أعشاب ومغات']
      },
      {
        id: 'coach_bread',
        keywords: ['عيش', 'خبز', 'فينو', 'بلدي', 'مكرونه', 'بيتزا', 'معجنات', 'دقيق'],
        status: 'coach',
        badge: '💚 التدرّج مع العيش والمخبوزات',
        title: 'إزاي تبطّل العيش البلدي والمكرونة من غير ما تجوع؟',
        details: 'طبيعي جداً في الأول نحس إن الأكل «ملوش طعم من غير عيش»! امشي بالتدرّج ده:<br><br>• <strong>الخطوة 1 (خلي البديل جاهز):</strong> هات <strong>توست قمح كامل بالردة</strong> وحمّصه في التوستر أو الطاسة بحتة زبدة بلدي؛ القرمشة والريحة هتخليك تنسى العيش البلدي.<br>• <strong>الخطوة 2 (اشبع في الغداء):</strong> زوّد حصتك من <strong>الأرز المصري</strong> و<strong>البطاطس</strong> (مهروسة أو محمرة أو في الإير فراير) عشان متجوعش وتجري على الفينو.<br>• <strong>الخطوة 3 (مفيش حرمان مفاجئ):</strong> ابدأ بتغيير وجبة الفطار أول يومين، وبعدها الغداء، وخلال أسبوع هتلاقي بطنك ارتاحت جداً من الانتفاخ!',
        followUps: ['توست بالردة', 'أرز', 'بطاطس', 'خريطة البدائل']
      },
      {
        id: 'coach_tea_soda',
        keywords: ['شاي', 'نسكافيه', 'قهوه بلبن', '3 في 1', 'بيبسي', 'صودا', 'غازيه', 'كولا'],
        status: 'coach',
        badge: '💚 تدرّج سهل للشاي والنسكافيه والصودا',
        title: 'تبطّل الشاي الأحمر أو النسكافيه من غير صداع!',
        details: 'تبطيل الكافيين فجأة ممكن يعمل صداع وزعل، فخلّينا أذكى منه:<br><br>• <strong>الخطوة 1 (تخفيف 3 أيام):</strong> لو بتشرب 3 كوبايات شاي أو نسكافيه في اليوم، نزّلهم لكوباية واحدة بس أول 3 أيام.<br>• <strong>الخطوة 2 (البديل اللي يضبط الدماغ):</strong> انقل لـ <strong>قهوة تركي سادة</strong> (أو إسبريسو/أمريكانو سادة) أو <strong>شاي أخضر</strong> على فترات.<br>• <strong>الخطوة 3 (بعد الأكل):</strong> كوباية <strong>ينسون أو نعناع دافي</strong> بتعمل نفس مفعول كوباية الشاي بعد الغداء وبتريّح القولون. ولو مدمن بيبسي بدّله بـ <strong>عصير قصب أو رمان مصفّى ساقع</strong>!',
        followUps: ['قهوة وكاكاو', 'أعشاب ومغات', 'شاي أخضر']
      },
      {
        id: 'coach_poultry',
        keywords: ['فراخ', 'دجاج', 'بيض', 'بانيه', 'بط', 'دواجن'],
        status: 'coach',
        badge: '💚 تدرّج سهل مع الفراخ والبيض',
        title: 'إزاي تستغنى عن الفراخ والبيض بسهولة؟',
        details: 'أغلب البيوت المصرية معتمدة على الفراخ والبيض يومياً، فعشان كده منعهم متأجل لـ <strong>الأسبوع التالت</strong> في خطة التدرّج:<br><br>• <strong>الخطوة 1 (فطار مشبع بدل البيض):</strong> جرّب توست بالردة + <strong>جبنة شيدر سايحة وزيتون</strong>، أو <strong>بطاطس مسلوقة بزبدة بلدي</strong> — بتشبّع أكتر بكتير!<br>• <strong>الخطوة 2 (توزيع ذكي للأسبوع):</strong> افتكر إنك أصلاً عندك 4 أيام «يوم لأ» بدون بروتين حيواني، فمحتاج بس 3 وجبات في الأسبوع.<br>• <strong>الخطوة 3 (التنويع الاقتصادي):</strong> نوّع الـ 3 مرات بين <strong>سمك بحري مشوي (سردين/ماكريل أو تونة)، حمام، كبدة بسمن بلدي، ولحمة ضاني أو كندوز مسلوقة كويس</strong>.',
        followUps: ['يوم آه ويوم لأ', 'أكلات اقتصادية', 'تونة', 'فطار']
      },
      {
        id: 'coach_sweets',
        keywords: ['حلويات', 'كنافه', 'بسبوسه', 'كيك', 'شوكولاته', 'سكر', 'مسكر', 'جاتوه', 'بسكويت'],
        status: 'coach',
        badge: '💚 خبر يفرحك في الحلويات!',
        title: 'مش مضطر تحرم نفسك من الحلو في الطيبات!',
        details: 'الجميل إن النظام سايبلك بدائل حلوة كتير فمش هتحس بحرمان:<br><br>• <strong>الحلو اليومي السريع:</strong> <strong>3–6 تمرات</strong>، أو توست بالردة مع <strong>قشطة بلدي وعسل نحل</strong>، أو <strong>حلاوة طحينية غامقة</strong> باعتدال.<br>• <strong>وقت اشتياق الشوكولاتة:</strong> ملعقة <strong>نوتيلا</strong> على توست محمص أو قطعة صغيرة شوكولاتة عادية (على فترات).<br>• <strong>وقت اشتياق الشرقي:</strong> قطعة <strong>بسبوسة جاهزة</strong> (بدون حليب وبيض) على فترات متباعدة.<br>⚠️ <strong>تنبيه طبي:</strong> لو عندك سكري، راجع طبيبك الأول في كمية التمر والعسل والحلويات.',
        followUps: ['بسبوسة وشوكولاتة', 'عسل وسكر', 'سناكس']
      },
      {
        id: 'coach_beans_veggies',
        keywords: ['فول', 'طعميه', 'سلطه', 'ملوخيه', 'خيار', 'طماطم', 'بقوليات', 'خضار'],
        status: 'coach',
        badge: '💚 تدرّج الفول والسلطة والورقيات',
        title: 'إزاي تتعود من غير فول وسلطة خضراء؟',
        details: 'دول آخر حاجة بتتمنع في <strong>الأسبوع الرابع</strong> عشان متضغطش على نفسك من الأول:<br><br>• <strong>بدل الفول والطعمية الصبح:</strong> بطاطس مهروسة بزبدة بلدي أو زيت زيتون + توست بالردة وزيتون.<br>• <strong>بدل الملوخية والسلطة في الغداء:</strong> شوربة عظام دافية بخل قصب مع الأرز، وعلى فترات <strong>قلقاس أو كوسة أو بامية</strong> مطبوخين بدون بصل أو سلق.',
        followUps: ['كوسة وقلقاس', 'شوربة عظام', 'خطة 4 أسابيع']
      }
    ];

    function hasStruggleIntent(cleanText) {
      return STRUGGLE_TRIGGERS.some((t) => cleanText.includes(t));
    }

    function buildStruggleResponse(searchReady, kbMatches) {
      const foodMatches = kbMatches.filter((m) => m.type === 'food');
      if (foodMatches.length === 1 && foodMatches[0].status === 'allowed') {
        const item = foodMatches[0];
        return [{
          status: 'allowed',
          badge: '😄 خبر حلو أوي ليك!',
          title: `ومين قالك تبطّل «${item.title}»؟ دي معانا!`,
          details: `اطمّن تماماً يا صديقي، الصنف ده <strong>مسموح في نظام الطيبات</strong> ومش محتاج تبطّله خالص!<br><br>${item.details}`,
          followUps: item.followUps || ['نظام يوم كامل', 'خريطة البدائل']
        }];
      }

      const matchedGuides = [];
      for (const guide of STRUGGLE_GUIDES) {
        if (guide.keywords.some((kw) => searchReady.includes(normalizeArabic(kw)))) {
          matchedGuides.push(guide);
        }
      }
      if (matchedGuides.length > 0) {
        return matchedGuides.slice(0, 2);
      }

      if (foodMatches.length > 0) {
        const item = foodMatches[0];
        return [{
          status: 'coach',
          badge: '💚 خدها بالتدريج ولا تضغط على نفسك',
          title: `بخصوص «${item.title}».. نعمل إيه؟`,
          details: `متزعلش نفسك خالص، التغيير بياخد أيام عشان الجسم والعادة يهدوا. ${item.details}<br><br>💡 <strong>نصيحة التدرّج:</strong> امشي على <strong>خطة الـ 4 أسابيع</strong> (أنت حالياً على الأسبوع ${userState.week})، وجهّز البديل المسموح قدامك قبل ما تجوع عشان متضعفش!`,
          followUps: ['خطة 4 أسابيع', 'خريطة البدائل', 'أتغدى إيه؟']
        }];
      }

      return [{
        status: 'coach',
        badge: '💚 أنا معاك.. خطوة بخطوة!',
        title: 'طبيعي جداً تحس بصعوبة في الأول — خدها بالتدريج!',
        details: `مفيش حد بيقلب أكله 100% في يوم وليلة من غير ما يتعب! عشان كده أريح طريقة هي <strong>خطة الـ 4 أسابيع</strong> (أنت دلوقتي مختار <strong>الأسبوع ${userState.week}</strong>):<br><br>• <strong>الأسبوع 1:</strong> بدّل العيش والمكرونة بس بـ (توست ردة، أرز، بطاطس).<br>• <strong>الأسبوع 2:</strong> بدّل اللبن والجبنة البيضاء بالأجبان الصفراء.<br>• <strong>الأسبوع 3:</strong> بدّل الفراخ والبيض بـ «يوم آه ويوم لأ».<br>• <strong>الأسبوع 4:</strong> امنع البقوليات والورقيات وثبّت الصيام.<br><br>قولي إيه أكتر أكلة أو مشروب صعب تبطّله دلوقتي وهعملك ليه خطة تدرّج مخصوصة! 🌿`,
        followUps: ['مش عارف أبطل اللبن', 'صعب أبطل العيش', 'مدمن شاي ونسكافيه', 'خريطة البدائل']
      }];
    }

    // 5) تخصيص الردود الديناميكية (جدول يومي متنوع بـ 5 خطط لكل وضع + جدول يوم صيام + الغداء والأسبوع)
    const DAILY_PLANS = {
      protein: [
        {
          name: 'كلاسيك الضاني والشوربة',
          morning: 'كوب ماء دافئ لو حابب (والمية طول اليوم عند العطش فقط).',
          breakfast: '2 توست قمح كامل بالردة محمّص + جبنة شيدر أو جودا طبيعية (بدون زيوت مهدرجة) + زيتون.',
          morningDrink: 'فنجان قهوة تركي سادة (أو كاكاو بالماء بدون حليب).',
          lunch: 'أرز أبيض بالسمنة البلدي + لحم ضاني مشوي أو مسلوق + شوربة عليها ملعقة خل قصب طبيعي (بدون بصل وثوم).',
          snack: '3–6 تمرات + كوب ينسون أو نعناع دافئ بعد الغداء بساعتين (لو جعت بس).',
          dinner: 'توست بالردة + زيت زيتون وزعتر (أو زبدة وعسل نحل)، والتوقف عند 80% شبع.'
        },
        {
          name: 'يوم السمك البحري المشوي',
          morning: 'كوب ماء دافئ إن رغبت (وبدون إجبار على شرب ماء كثير).',
          breakfast: 'بطاطس مسلوقة أو مهروسة بزبدة بلدي وملح + زيتون.',
          morningDrink: 'فنجان قهوة تركي سادة أو كاكاو بالماء.',
          lunch: 'سمك بحري طبيعي مشوي (ماكريل / سردين / قاروص / دنيس) بملح وزيت زيتون + أرز أبيض + ملعقة خل قصب على كوب ماء بعد الأكل.',
          snack: 'تفاحة أو كمثرى مقشّرة (صنف واحد) + كوب نعناع دافئ.',
          dinner: 'توست بالردة + جبنة فلمنك أو مثلثات طبيعية (خالية من الزيوت المهدرجة).'
        },
        {
          name: 'يوم الكبدة السريعة (اقتصادي ومشبع)',
          morning: 'ماء عند العطش فقط.',
          breakfast: 'توست بالردة محمّص + زيت زيتون وزعتر + 3 تمرات.',
          morningDrink: 'قهوة تركي سادة أو كوب مغات خفيف.',
          lunch: 'كبدة متشوحة في سمنة بلدي وملح فقط (بدون ثوم وبهارات) + بطاطس محمرة أو في الإير فراير + أرز أبيض.',
          snack: 'شيبسي بيتي بالملح أو جوافة منزوعة البذر + كوب ينسون دافئ.',
          dinner: 'توست بالردة + قشطة بلدي وعسل نحل (أو حلاوة طحينية غامقة باعتدال).'
        },
        {
          name: 'يوم الحمام أو السمان المشوي',
          morning: 'كوب ماء دافئ إن رغبت.',
          breakfast: 'توست بالردة + جبنة كاسات أو مثلثات طبيعية + زيتون.',
          morningDrink: 'كاكاو بالماء أو قهوة تركي سادة.',
          lunch: 'حمام أو سمان مشوي + أرز أبيض أو حبة وحبة + شوربة عليها ملعقة خل قصب طبيعي.',
          snack: 'موزة أو حفنة عنب (صنف واحد) + كوب نعناع دافئ.',
          dinner: 'بطاطس مشوية أو مسلوقة بزبدة بلدي + قطعة صغيرة جبنة رومي معتّقة.'
        },
        {
          name: 'يوم فتة الطيبات واللحم الكندوز (مرة أسبوعياً)',
          morning: 'ماء عند العطش فقط.',
          breakfast: 'توست بالردة + زبدة بلدي ومربى (باعتدال) أو جبنة شيدر طبيعية.',
          morningDrink: 'قهوة تركي سادة (أو شاي أخضر لو ميعاده الأسبوعي).',
          lunch: '«فتة طيبات» بدون عيش وثوم: أرز أبيض + شوربة لحمة بملعقة خل قصب + قطعة موزة أو سن كندوز مسلوقة جيداً جداً (Well Done) ومحمرة بسمنة بلدي.',
          snack: 'كوب عصير رمان مصفّى أو عصير قصب (باعتدال) + ينسون دافئ مساءً.',
          dinner: 'توست بالردة + زيت زيتون وزعتر (وقوم قبل الشبع الكامل بـ 20%).'
        }
      ],
      rest: [
        {
          name: 'راحة القلقاس والأرز حبة وحبة',
          morning: 'كوب ماء دافئ لو حابب (والمية طول اليوم عند العطش فقط).',
          breakfast: 'بطاطس مسلوقة ومهروسة بزبدة بلدي وملح + زيتون.',
          morningDrink: 'فنجان قهوة تركي سادة أو كاكاو بالماء.',
          lunch: 'أرز حبة وحبة + قلقاس مطبوخ بالشوربة والسمنة البلدي فقط (بدون سلق أو بصل وثوم) + ملعقة خل قصب.',
          snack: '3–6 تمرات أو تفاحة مقشّرة (صنف واحد) + كوب ينسون دافئ بعد الغداء بساعتين.',
          dinner: 'توست بالردة + جبنة شيدر أو جودا طبيعية، والتوقف عند 80% شبع.'
        },
        {
          name: 'يوم شوربة المواسير والبطاطس (اقتصادي جداً)',
          morning: 'ماء عند العطش فقط.',
          breakfast: 'توست بالردة محمّص + زيت زيتون وزعتر + زيتون.',
          morningDrink: 'قهوة تركي سادة أو كوب مغات باعتدال.',
          lunch: 'أرز أبيض + شوربة عظام (مواسير) بملعقة خل قصب طبيعي + بطاطس محمرة أو في الإير فراير.',
          snack: 'شيبسي بيتي بالملح أو حفنة لب سوري + كوب نعناع دافئ.',
          dinner: 'توست بالردة + زبدة وعسل نحل (أو قشطة بلدي وعسل).'
        },
        {
          name: 'يوم الكوسة أو البامية الخفيفة',
          morning: 'كوب ماء دافئ إن رغبت.',
          breakfast: 'توست بالردة + جبنة مثلثات/كاسات طبيعية (بدون زيوت مهدرجة) + 3 تمرات.',
          morningDrink: 'كاكاو بالماء أو قهوة تركي سادة.',
          lunch: 'أرز أبيض + كوسة أو بامية مطبوخة بالشوربة بدون بصل أو ثوم + بطاطس مشوية.',
          snack: 'جوافة بدون بذر أو موزة (صنف واحد) + كوب ينسون دافئ.',
          dinner: 'توست بالردة + جبنة فلمنك وزيتون.'
        },
        {
          name: 'يوم الأرز المعمر بدون حليب',
          morning: 'ماء عند العطش فقط.',
          breakfast: 'توست بالردة + حلاوة طحينية غامقة (باعتدال) أو جبنة شيدر.',
          morningDrink: 'قهوة تركي سادة (أو إسبريسو سادة).',
          lunch: 'أرز معمر معمول بالشوربة والسمنة والقشطة البلدي فقط (بدون حليب سائل) + بطاطس إير فراير + ملعقة خل قصب في كوب ماء بعد الأكل.',
          snack: 'عصير رمان مصفّى أو عنب (صنف واحد) + كوب نعناع دافئ.',
          dinner: 'بطاطس مسلوقة بزبدة بلدي + زيتون (وقاعدة الشبع 80%).'
        },
        {
          name: 'يوم خفيف وسريع (للشغل أو البيت)',
          morning: 'كوب ماء دافئ إن رغبت.',
          breakfast: '2 توست بالردة محمّص + جبنة شيدر سايحة وزيتون.',
          morningDrink: 'كاكاو بالماء أو قهوة تركي سادة.',
          lunch: 'أرز أبيض مسقي بشوربة عظام وعليها ملعقة خل قصب + بطاطس مهروسة بسمنة بلدي.',
          snack: '3–6 تمرات أو قطعة صغيرة بسبوسة جاهزة (على فترات) + كوب ينسون دافئ.',
          dinner: 'توست بالردة + زيت زيتون وزعتر (خفيف قبل النوم).'
        }
      ]
    };

    const FASTING_DAY_PLANS = {
      protein: [
        {
          name: 'صيام + ضاني وشوربة',
          breakFast: '3 تمرات + كوب ماء أو شوربة عظام دافئة عليها ملعقة خل قصب.',
          iftar: 'أرز أبيض بالسمنة البلدي + لحم ضاني مشوي أو مسلوق (بدون بصل وثوم).',
          nightSnack: 'بعد الإفطار بساعتين: كوب قهوة تركي سادة أو ينسون دافئ + تفاحة مقشّرة لو جعت.',
          suhoor: '2 توست بالردة + جبنة شيدر أو جودا طبيعية + زيتون (ومفيش فول أو زبادي!).'
        },
        {
          name: 'صيام + سمك بحري مشوي',
          breakFast: '3 تمرات + كوب ماء أو عصير قصب/خروب طبيعي باعتدال.',
          iftar: 'سمك بحري طبيعي مشوي بملح وزيت زيتون + أرز أبيض + ملعقة خل قصب على ماء بعد الأكل.',
          nightSnack: 'كوب نعناع دافئ + 3 تمرات أو جوافة بدون بذر عند الجوع.',
          suhoor: 'بطاطس مسلوقة أو مهروسة بزبدة بلدي + توست بالردة وزيت زيتون وزعتر.'
        }
      ],
      rest: [
        {
          name: 'صيام + راحة قلقاس وشوربة عظام',
          breakFast: '3 تمرات + كوب شوربة عظام (مواسير) بملعقة خل قصب طبيعي.',
          iftar: 'أرز حبة وحبة + قلقاس أو كوسة مطبوخة بالشوربة (بدون سلق أو بصل وثوم) + بطاطس محمرة.',
          nightSnack: 'كوب ينسون أو نعناع دافئ + موزة أو شيبسي بيتي لو جعت.',
          suhoor: 'توست بالردة + جبنة مطبوخة طبيعية أو زبدة وعسل نحل (والتوقف قبل الشبع).'
        },
        {
          name: 'صيام + أرز معمر بدون حليب',
          breakFast: '3 تمرات + كوب ماء أو خروب/تمر هندي طبيعي منزلي.',
          iftar: 'أرز معمر بالشوربة والقشطة البلدي (بدون حليب) + بطاطس إير فراير + شوربة بخل قصب.',
          nightSnack: 'قهوة تركي سادة أو كاكاو بالماء + عصير رمان مصفّى.',
          suhoor: '2 توست بالردة + جبنة شيدر طبيعية وزيتون.'
        }
      ]
    };

    const planCursor = { protein: 0, rest: 0, fastProtein: 0, fastRest: 0 };

    function buildDynamicCard(item) {
      if (!item || item._dynamicBuilt) return item;
      if (item._lang === 'en') {
        return { ...buildDynamicCardEn(item), _dynamicBuilt: true };
      }
      const isProtein = userState.dayType === 'protein';

      if (item.type === 'dynamic_lunch') {
        if (isProtein) {
          return {
            ...item,
            badge: '🥩 غداء «يوم آه» (بروتين)',
            title: 'اختار غداك النهارده (يوم بروتين):',
            details: 'بما إنك مختار فوق <strong>«يوم آه»</strong>، دول أحلى اختيارات للغداء (2–3 أصناف بدون بصل/ثوم):<br>• أرز أبيض + لحم ضاني مشوي أو مسلوق + شوربة بملعقة خل قصب.<br>• أرز أبيض + سمك بحري مشوي (سردين، ماكريل، قاروص، دنيس).<br>• حمام أو سمان مشوي، أو كبدة متشوحة بسمنة بلدي وملح + بطاطس محمرة.<br>• أو لحم كندوز مسلوق كويس جداً (Well Done) ومحمر (مرة واحدة أسبوعياً).',
            followUps: ['ظبطلي النهاردة', 'فتة', 'كبدة إسكندراني', 'أكلات اقتصادية']
          };
        }
        return {
          ...item,
          badge: '🌿 غداء «يوم لأ» (راحة من البروتين)',
          title: 'اختار غداك النهارده (يوم راحة):',
          details: 'بما إنك مختار فوق <strong>«يوم لأ»</strong>، نريّح المعدة والكلى النهارده بأكلات خفيفة (بدون لحوم أو أسماك):<br>• أرز أبيض أو حبة وحبة + شوربة عظام بملعقة خل قصب + بطاطس محمرة.<br>• أرز أبيض + قلقاس مطبوخ بالشوربة فقط (بدون سلق أو بصل/ثوم).<br>• أرز أبيض + كوسة أو بامية مطبوخة (بدون بصل/ثوم) + بطاطس مشوية.<br>• أرز معمر بالشوربة والقشطة البلدي (بدون حليب) + بطاطس في الإير فراير.',
          followUps: ['ظبطلي النهاردة', 'كوسة وقلقاس', 'شوربة عظام', 'أكلات اقتصادية']
        };
      }

      if (item.type === 'dynamic_day') {
        const list = isProtein ? DAILY_PLANS.protein : DAILY_PLANS.rest;
        const key = isProtein ? 'protein' : 'rest';
        const idx = planCursor[key] % list.length;
        planCursor[key] += 1;
        const p = list[idx];
        const modeLabel = isProtein ? '«يوم آه» بروتين' : '«يوم لأ» راحة';

        return {
          ...item,
          badge: `🌞 جدول يومك الكامل (${modeLabel} • خطة ${idx + 1}/${list.length})`,
          title: `ظبطّتلك يومك من الصبح لبليل — ${p.name}:`,
          details: [
            `🌅 <strong>أول اليوم:</strong> ${p.morning}`,
            `🥐 <strong>الفطار (عند الجوع الحقيقي):</strong> ${p.breakfast}`,
            `☕ <strong>مشروب الصبح:</strong> ${p.morningDrink}`,
            `🍽️ <strong>الغداء:</strong> ${p.lunch}`,
            `🍓 <strong>سناك ومشروب (لو جعت):</strong> ${p.snack}`,
            `🌙 <strong>العشاء (خفيف):</strong> ${p.dinner}`,
            `<br>💡 <em>لو مش عاجبك الأكل ده دوس <strong>«🔄 اقتراح يوم تاني»</strong> تحت وهعملك منيو مختلف فوراً!</em>`
          ].join('<br>'),
          followUps: ['🔄 اقتراح يوم تاني', '🌙 جدول يوم صيام', 'أسبوع كامل', 'أكلات اقتصادية']
        };
      }

      if (item.type === 'dynamic_fasting_day') {
        const list = isProtein ? FASTING_DAY_PLANS.protein : FASTING_DAY_PLANS.rest;
        const key = isProtein ? 'fastProtein' : 'fastRest';
        const idx = planCursor[key] % list.length;
        planCursor[key] += 1;
        const p = list[idx];
        const modeLabel = isProtein ? '«يوم آه» بروتين' : '«يوم لأ» راحة';

        return {
          ...item,
          badge: `🌙 جدول يوم صيام (${modeLabel} • خطة ${idx + 1}/${list.length})`,
          title: `تظبيطة يوم صيام كامل — ${p.name}:`,
          details: [
            `🌅 <strong>كسر الصيام:</strong> ${p.breakFast}`,
            `🍽️ <strong>الإفطار:</strong> ${p.iftar}`,
            `☕ <strong>سناك ومشروب بالليل (لو جعت):</strong> ${p.nightSnack}`,
            `🌙 <strong>السحور:</strong> ${p.suhoor}`,
            `⚠️ <strong>تنبيه طبي:</strong> مرضى السكري والضغط والحوامل لازم يستشيروا الطبيب قبل الصيام.`
          ].join('<br>'),
          followUps: ['🔄 يوم صيام تاني', 'ظبطلي النهاردة', 'مشروبات رمضان', 'دوخة أو هبوط']
        };
      }

      if (item.type === 'dynamic_week') {
        const weekNotes = {
          1: '<strong>أنت حالياً في الأسبوع 1:</strong> هدفك توقف الدقيق الأبيض والعيش والمكرونة، وتعتمد على الأرز والبطاطس وتوست الردة.',
          2: '<strong>أنت حالياً في الأسبوع 2:</strong> هدفك توقف الحليب والزبادي والجبنة البيضاء والقريش، وتبدّلهم بالأجبان الصفراء الطبيعية.',
          3: '<strong>أنت حالياً في الأسبوع 3:</strong> هدفك توقف الفراخ والبيض، وتطبّق قاعدة «يوم آه ويوم لأ» باللحم والسمك والحمام.',
          4: '<strong>أنت حالياً في الأسبوع 4:</strong> هدفك توقف الورقيات والبقوليات، وتثبّت الصيام وخل القصب.'
        };
        return {
          ...item,
          badge: `📅 خطة البداية (أنت في الأسبوع ${userState.week})`,
          title: 'خطة التدرّج في 4 أسابيع',
          details: `${weekNotes[userState.week]}<br><br>• <strong>الأسبوع 1:</strong> ودّع الدقيق والعيش ➔ أرز، بطاطس، توست ردة.<br>• <strong>الأسبوع 2:</strong> ودّع الحليب والزبادي ➔ أجبان صفراء طبيعية.<br>• <strong>الأسبوع 3:</strong> ودّع الفراخ والبيض ➔ يوم آه ويوم لأ (3 مرات أسبوعياً).<br>• <strong>الأسبوع 4:</strong> ودّع الورقيات والبقوليات ➔ ثبّت الصيام وخل القصب.`,
          followUps: ['ظبطلي النهاردة', 'خريطة البدائل', 'مش عارف أبطل اللبن']
        };
      }

      return item;
    }

    // 6) رسم الرسائل والكروت (مع الحفظ اللوكال + زرار النسخ)
    function appendUserMessage(text, save = true) {
      const div = document.createElement('div');
      div.className = 'flex justify-end tayyib-msg-item';
      div.innerHTML = `
        <div class="bg-emerald-900 text-white rounded-2xl rounded-tl-sm px-3.5 py-2.5 max-w-[85%] shadow-sm">
          ${escapeHtml(text)}
        </div>
      `;
      chatMessages.appendChild(div);
      if (save) {
        chatHistory.push({ role: 'user', text });
        persistHistory();
      }
      return div;
    }

    function appendBotCard(rawItem, shouldAutoSpeak = true, save = true) {
      const item = buildDynamicCard(rawItem);
      const styles = {
        allowed: 'bg-emerald-50/90 border-emerald-200 text-emerald-950',
        conditional: 'bg-amber-50/90 border-amber-200 text-amber-950',
        prohibited: 'bg-rose-50/90 border-rose-200 text-rose-950',
        coach: 'bg-teal-50/90 border-teal-200 text-teal-950',
        info: 'bg-white border-stone-200 text-stone-800'
      };
      const badgeStyles = {
        allowed: 'bg-emerald-100 text-emerald-900',
        conditional: 'bg-amber-100 text-amber-900',
        prohibited: 'bg-rose-100 text-rose-900',
        coach: 'bg-teal-100 text-teal-900',
        info: 'bg-stone-100 text-stone-800'
      };

      const buttonsList = item.suggestions || item.followUps || [];
      const suggestionsHtml = Array.isArray(buttonsList) && buttonsList.length
        ? `<div class="flex flex-wrap gap-1.5 pt-2 border-t border-black/5">
            ${buttonsList.map((s) => `
              <button type="button" data-suggest="${escapeHtml(s)}" class="inline-suggest-btn text-[11px] font-bold bg-white/90 border border-stone-200 hover:bg-emerald-900 hover:text-white hover:border-emerald-900 text-stone-700 px-2.5 py-1 rounded-full transition-colors cursor-pointer">
                ${escapeHtml(s)}
              </button>
            `).join('')}
          </div>`
        : '';

      const cardIsEn = !(/[\u0600-\u06FF]/.test(`${item.title || ''} ${item.details || ''}`));
      const copyTitle = cardIsEn ? 'Copy reply to share' : 'نسخ الرد لمشاركته';
      const voiceTitle = cardIsEn ? 'Listen to Tayyib' : 'اسمع الرد بصوت طيّب';
      const copiedLabel = cardIsEn ? 'Copied!' : 'تم النسخ!';
      const defaultBadge = cardIsEn ? '🌿 Tayyib says:' : '🌿 طيّب بيقولك:';

      const div = document.createElement('div');
      div.setAttribute('dir', cardIsEn ? 'ltr' : 'rtl');
      div.className = `tayyib-msg-item border rounded-2xl p-3.5 shadow-sm space-y-1.5 ${styles[item.status] || styles.info}`;
      div.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <span class="inline-block text-[11px] font-extrabold px-2.5 py-0.5 rounded-full ${badgeStyles[item.status] || badgeStyles.info}">
            ${item.badge || defaultBadge}
          </span>
          <div class="flex items-center gap-0.5 shrink-0">
            <button type="button" class="copy-reply-btn inline-flex items-center gap-1 px-1.5 py-1 rounded-lg hover:bg-black/5 opacity-75 hover:opacity-100 transition-all cursor-pointer text-[10px] font-bold" title="${copyTitle}">
              <i data-lucide="copy" class="w-3.5 h-3.5"></i>
              <span class="copy-label hidden">${copiedLabel}</span>
            </button>
            <button type="button" class="replay-voice-btn p-1 rounded-lg hover:bg-black/5 opacity-75 hover:opacity-100 transition-opacity cursor-pointer" title="${voiceTitle}">
              <i data-lucide="volume-2" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        </div>
        <div class="font-extrabold text-sm">${item.title || ''}</div>
        <div class="text-xs leading-relaxed opacity-95">${item.details || ''}</div>
        ${suggestionsHtml}
      `;

      const fullSpeechText = `${item.title || ''}. ${item.details || ''}`;
      const shortSpeechText = `${item.badge || ''}. ${item.title || ''}`;

      const shareText = [
        cardIsEn ? '🌿 Al-Taybat Diet — Tayyib Reply' : '🌿 نظام الطيبات — رد «طيّب»',
        item.badge || '',
        item.title ? `📌 ${item.title}` : '',
        '',
        htmlToShareText(item.details || ''),
        '',
        cardIsEn ? '🔗 Interactive Guide: https://eltaybat-guide.web.app' : '🔗 الدليل التفاعلي: https://eltaybat-guide.web.app'
      ].filter((line, i, arr) => !(line === '' && arr[i - 1] === '')).join('\n');

      const copyBtn = div.querySelector('.copy-reply-btn');
      copyBtn.addEventListener('click', async () => {
        const ok = await copyTextToClipboard(shareText);
        const isEnNow = getUiLang() === 'en';
        if (ok) {
          copyBtn.classList.add('text-emerald-700', 'bg-emerald-100/80', 'opacity-100');
          copyBtn.innerHTML = `<i data-lucide="check" class="w-3.5 h-3.5"></i><span class="copy-label">${isEnNow ? 'Copied!' : 'تم النسخ!'}</span>`;
          if (window.lucide) window.lucide.createIcons();
          showModeToast(isEnNow ? 'Reply copied! Ready to share 📋💚' : 'تم نسخ الرد! جاهز تبعته للي تحبه 📋💚');
          setTimeout(() => {
            copyBtn.classList.remove('text-emerald-700', 'bg-emerald-100/80', 'opacity-100');
            copyBtn.innerHTML = `<i data-lucide="copy" class="w-3.5 h-3.5"></i><span class="copy-label hidden">${copiedLabel}</span>`;
            if (window.lucide) window.lucide.createIcons();
          }, 1800);
        } else {
          showModeToast(isEnNow ? 'Auto-copy is not supported on this browser' : 'معلش تعذّر النسخ التلقائي على المتصفح ده');
        }
      });

      div.querySelector('.replay-voice-btn').addEventListener('click', () => {
        if (isCurrentlySpeaking && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          isCurrentlySpeaking = false;
        } else {
          speakArabic(fullSpeechText, true);
        }
      });

      div.querySelectorAll('.inline-suggest-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          handleQuery(btn.getAttribute('data-suggest'));
        });
      });

      chatMessages.appendChild(div);
      if (window.lucide) window.lucide.createIcons();

      if (save) {
        chatHistory.push({
          role: 'bot',
          card: {
            status: item.status || 'info',
            badge: item.badge || '',
            title: item.title || '',
            details: item.details || '',
            followUps: buttonsList
          }
        });
        persistHistory();
      }

      if (shouldAutoSpeak && autoTtsEnabled) {
        const textToRead = stripHtml(fullSpeechText).length > 260 ? shortSpeechText : fullSpeechText;
        speakArabic(textToRead, false);
      }

      return div;
    }

    // استرجاع المحادثة المحفوظة عند تحميل الصفحة
    let lastRestoredUserEl = null;
    let lastRestoredBotEl = null;
    function restoreSavedHistory() {
      if (!chatHistory.length) return;
      for (const entry of chatHistory) {
        if (entry.role === 'user' && entry.text) {
          lastRestoredUserEl = appendUserMessage(entry.text, false);
          lastRestoredBotEl = null;
        } else if (entry.role === 'bot' && entry.card) {
          const el = appendBotCard(entry.card, false, false);
          if (!lastRestoredBotEl) lastRestoredBotEl = el;
        }
      }
    }
    restoreSavedHistory();

    // زرار مسح المحادثة بضغطتين (تأكيد ناعم)
    let clearConfirmArmed = false;
    let clearConfirmTimer = null;
    if (chatClear) {
      chatClear.addEventListener('click', () => {
        const isEn = getUiLang() === 'en';
        if (!chatHistory.length && !chatMessages.querySelector('.tayyib-msg-item')) {
          showModeToast(isEn ? 'Chat is already empty ✨' : 'المحادثة فاضية أصلاً يا غالي ✨');
          return;
        }
        if (!clearConfirmArmed) {
          clearConfirmArmed = true;
          chatClear.classList.add('bg-rose-600', 'text-white');
          showModeToast(isEn ? 'Tap trash again to confirm clearing chat 🗑️' : 'اضغط على سلة المسح مرة تانية لتأكيد مسح المحادثة 🗑️');
          clearTimeout(clearConfirmTimer);
          clearConfirmTimer = setTimeout(() => {
            clearConfirmArmed = false;
            chatClear.classList.remove('bg-rose-600', 'text-white');
          }, 3500);
          return;
        }

        clearConfirmArmed = false;
        clearTimeout(clearConfirmTimer);
        chatClear.classList.remove('bg-rose-600', 'text-white');

        chatHistory = [];
        try { localStorage.removeItem(HISTORY_KEY); } catch (_) {}
        chatMessages.querySelectorAll('.tayyib-msg-item').forEach((el) => el.remove());
        lastRestoredUserEl = null;
        lastRestoredBotEl = null;
        if ('speechSynthesis' in window) {
          try { window.speechSynthesis.cancel(); } catch (_) {}
        }
        showModeToast(getUiLang() === 'en' ? 'Chat cleared.. fresh start! ✨' : 'تم مسح المحادثة.. يلا نبدأ على نضافة! ✨');
      });
    }

    function showWelcomeIfEmpty() {
      if (chatHistory.length > 0) return;
      if (chatMessages.querySelector('.tayyib-msg-item')) return;
      const isEn = getUiLang() === 'en';
      const welcomeEl = appendBotCard(isEn ? {
        status: 'coach',
        badge: '🌿 Welcome to Al-Taybat Guide',
        title: 'I’m Tayyib — Your Smart Al-Taybat Companion!',
        details: 'Pick your day mode above (<strong>Protein Day</strong> or <strong>Rest Day</strong>), ask me about any food or drink, or tap <strong>Plan my day</strong> for a full daily schedule — your chat is saved automatically!',
        followUps: ['Plan my day', 'What for lunch?', 'Substitutes map', 'Golden rules']
      } : {
        status: 'coach',
        badge: '🌿 أهلاً بيك في نظام الطيبات',
        title: 'أنا «طيّب» — رفيقك الذكي في الطيبات!',
        details: 'اختار من فوق يومك (<strong>يوم آه</strong> وللا <strong>يوم لأ</strong>)، واسألني بالعامية عن أي أكلة أو أكلتين سوا، أو قولي <strong>إيه اللي صعب تبطّله</strong> وهعملك ليه خطة تدرّج مريحة — ومحادثتنا محفوظة ليك دايماً!',
        followUps: ['ظبطلي النهاردة', 'أتغدى إيه؟', 'مش عارف أبطل اللبن', 'خريطة البدائل']
      }, false, false);
      scrollToStartOfTurn(null, welcomeEl, true);
    }

    let scrolledOnceOnOpen = false;
    function openChat() {
      chatWindow.classList.remove('hidden');
      chatWindow.classList.add('flex');
      showWelcomeIfEmpty();
      if (!scrolledOnceOnOpen && (lastRestoredUserEl || lastRestoredBotEl)) {
        scrolledOnceOnOpen = true;
        scrollToStartOfTurn(lastRestoredUserEl, lastRestoredBotEl, true);
      }
      if (window.innerWidth >= 640) {
        setTimeout(() => chatInput.focus(), 80);
      }
    }

    function closeChat() {
      chatWindow.classList.add('hidden');
      chatWindow.classList.remove('flex');
      if ('speechSynthesis' in window) {
        try { window.speechSynthesis.cancel(); } catch (_) {}
      }
    }

    chatFab.addEventListener('click', () => {
      if (chatWindow.classList.contains('hidden')) openChat();
      else closeChat();
    });

    if (chatClose) {
      chatClose.addEventListener('click', closeChat);
    }

    // 7) محرك البحث الذكي المطور (اللهجة المصرية + أولوية العبارات المركبة + أولوية الأمان الطبي)
    function expandWordVariants(word) {
      const set = new Set([word]);
      if (word.startsWith('وال') && word.length > 4) set.add(word.slice(3));
      if (word.startsWith('بال') && word.length > 4) set.add(word.slice(3));
      if (word.startsWith('لل') && word.length > 3) set.add(word.slice(2));
      if (word.startsWith('ال') && word.length > 3) set.add(word.slice(2));
      if (word.startsWith('و') && word.length > 3) set.add(word.slice(1));
      if (word.startsWith('ب') && word.length > 3) set.add(word.slice(1));
      return Array.from(set);
    }

    function stripAlFromPhrase(phrase) {
      return phrase
        .split(' ')
        .filter(Boolean)
        .map((w) => {
          if (w.startsWith('وال') && w.length > 4) return w.slice(3);
          if (w.startsWith('بال') && w.length > 4) return w.slice(3);
          if (w.startsWith('ال') && w.length > 3) return w.slice(2);
          return w;
        })
        .join(' ');
    }

    function findMatches(searchReady) {
      const coreQuery = stripFillerWords(searchReady);
      const rawWords = searchReady.split(' ').filter(Boolean);
      const expandedWords = new Set();
      rawWords.forEach((w) => expandWordVariants(w).forEach((v) => expandedWords.add(v)));

      const strippedSentence = stripAlFromPhrase(searchReady);
      const strippedCore = stripAlFromPhrase(coreQuery);

      const candidates = [];

      for (const item of KB) {
        let bestKwScore = 0;
        let matchedKw = '';

        for (const kw of item.keywords || []) {
          const normKw = normalizeArabic(kw);
          if (!normKw) continue;
          const kwNoAl = stripAlFromPhrase(normKw);
          let score = 0;

          if (
            searchReady === normKw ||
            coreQuery === normKw ||
            strippedSentence === kwNoAl ||
            strippedCore === kwNoAl
          ) {
            score = 30 + normKw.length;
          } else if (
            normKw.includes(' ') &&
            (searchReady.includes(normKw) || strippedSentence.includes(kwNoAl) || strippedCore.includes(kwNoAl))
          ) {
            score = 22 + normKw.length;
          } else if (expandedWords.has(normKw) || expandedWords.has(kwNoAl)) {
            score = 10 + normKw.length;
          } else if (kwNoAl.length >= 4 && (searchReady.includes(kwNoAl) || strippedSentence.includes(kwNoAl))) {
            score = 5 + kwNoAl.length;
          }

          if (score > bestKwScore) {
            bestKwScore = score;
            matchedKw = kwNoAl;
          }
        }

        if (bestKwScore > 0) {
          candidates.push({ item, score: bestKwScore, matchedKw });
        }
      }

      // أولوية ذكية لطلب «جدول اليوم الكامل» حتى لو المستخدم ذكر معاه سناكس أو مشروبات أو فطار وغداء
      const fullDayHints = [
        'ظبطلي', 'ظبطيلي', 'رتبلي', 'رتبيلي', 'طول اليوم', 'يوم كامل', 'جدول يومي', 'جدول اليوم',
        'جدول النهارده', 'خطه النهارده', 'خطه للنهارده', 'خطه اليوم', 'خطه يوم', 'نظام اليوم',
        'نظام يومي', 'منيو اليوم', 'برنامج اليوم', 'من الصبح', 'فطار وغدا', 'اقتراح يوم تاني',
        'يوم تاني', 'جدول تاني', 'خطه تانيه', 'غيرلي اليوم', 'اكل ايه النهارده'
      ];
      const wantsFullDay = fullDayHints.some((h) => searchReady.includes(h) || strippedSentence.includes(h));
      const wantsFastingDay = (wantsFullDay || searchReady.includes('جدول') || searchReady.includes('خطه') || searchReady.includes('يوم')) &&
        (searchReady.includes('صيام') || searchReady.includes('صايم') || searchReady.includes('صايمه'));

      if (wantsFastingDay) {
        const fastItem = KB.find((k) => k.id === 'fasting_day_dynamic');
        if (fastItem) {
          const existing = candidates.find((c) => c.item.id === 'fasting_day_dynamic');
          if (existing) existing.score = 120;
          else candidates.push({ item: fastItem, score: 120, matchedKw: 'يوم صيام' });
        }
      } else if (wantsFullDay) {
        const dayItem = KB.find((k) => k.id === 'daily_plan_dynamic');
        if (dayItem) {
          const existing = candidates.find((c) => c.item.id === 'daily_plan_dynamic');
          if (existing) existing.score = 120;
          else candidates.push({ item: dayItem, score: 120, matchedKw: 'يوم كامل' });
        }
      }

      candidates.sort((a, b) => b.score - a.score);
      if (!candidates.length) return [];

      // الأولوية الطبية: لو فيه أي كارت طبي متطابق بوضوح نطلعه الأول دايماً
      const medicalCands = candidates.filter((c) => c.item.type === 'medical' && c.score >= 10);
      const selected = [];
      const usedTerms = [];

      function termsOverlap(a, b) {
        if (!a || !b) return false;
        const aWords = a.split(' ');
        const bWords = b.split(' ');
        if (a.includes(b) || b.includes(a)) return true;
        return aWords.some((aw) => aw.length >= 3 && bWords.includes(aw));
      }

      for (const med of medicalCands) {
        if (selected.length < 2 && !usedTerms.some((t) => termsOverlap(t, med.matchedKw))) {
          selected.push(med);
          usedTerms.push(med.matchedKw);
        }
      }

      for (const cand of candidates) {
        if (selected.length >= 3) break;
        if (selected.some((s) => s.item.id === cand.item.id)) continue;

        // منع التكرار أو تضارب العبارة المركبة مع الكلمة المفردة (مثل: عيش توست vs عيش)
        if (usedTerms.some((t) => termsOverlap(t, cand.matchedKw))) continue;

        if (selected.length === 0) {
          selected.push(cand);
          usedTerms.push(cand.matchedKw);
        } else if (
          cand.item.type === 'food' &&
          (selected[0].item.type === 'food' || selected[0].item.type === 'medical') &&
          cand.score >= 12
        ) {
          selected.push(cand);
          usedTerms.push(cand.matchedKw);
        }
      }

      return selected.map((c) => c.item);
    }

    // بحث احتياطي في قائمة الأطعمة المعروضة بالصفحة
    function findInPageFoodItems(searchReady) {
      const items = Array.isArray(window.TAYBAT_FOOD_ITEMS) ? window.TAYBAT_FOOD_ITEMS : [];
      if (!items.length) return null;
      const core = stripAlFromPhrase(stripFillerWords(searchReady));
      if (core.length < 3) return null;
      const hit = items.find((f) => {
        const hay = stripAlFromPhrase(normalizeArabic(`${f.name} ${f.note}`));
        return hay.includes(core);
      });
      if (!hit) return null;
      const badgeMap = {
        allowed: '✅ مسموح في دليل النظام',
        conditional: '⏳ مسموح بشروط / على فترات',
        prohibited: '❌ ممنوع في دليل النظام'
      };
      return {
        status: hit.status,
        badge: badgeMap[hit.status] || '🌿 من دليل الأطعمة',
        title: hit.name,
        details: hit.note,
        followUps: ['خريطة البدائل', 'أتغدى إيه؟', 'القواعد الذهبية']
      };
    }

    // 7.5) محرك الفهم الذكي للأخطاء الإملائية والردود اللطيفة لما الأكلة مش موجودة
    function editDistance(a, b) {
      const m = a.length;
      const n = b.length;
      if (Math.abs(m - n) > 2) return 99;
      const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
      for (let i = 0; i <= m; i++) dp[i][0] = i;
      for (let j = 0; j <= n; j++) dp[0][j] = j;
      for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
          const cost = a[i - 1] === b[j - 1] ? 0 : 1;
          dp[i][j] = Math.min(
            dp[i - 1][j] + 1,
            dp[i][j - 1] + 1,
            dp[i - 1][j - 1] + cost
          );
        }
      }
      return dp[m][n];
    }

    const FUZZY_SKIP_WORDS = new Set([
      'مشروب', 'مشروبات', 'عصير', 'عصائر', 'اكله', 'اكل', 'طبخه', 'طريقه', 'وصفه',
      'مقلي', 'مقليه', 'مشوي', 'مشويه', 'مسلوق', 'مسلوقه', 'محمر', 'محمره', 'مطبوخ', 'مطبوخه',
      'ساقع', 'ساقعه', 'بارد', 'بارده', 'سخن', 'سخنه', 'دافي', 'دافيه', 'حلو', 'حلوه', 'عندي', 'عايز'
    ]);

    function findFuzzySuggestions(searchReady) {
      const core = stripAlFromPhrase(stripFillerWords(searchReady));
      const queryWords = core.split(' ').filter((w) => w.length >= 4 && !FUZZY_SKIP_WORDS.has(w));
      if (!queryWords.length) return [];

      const scored = [];
      for (const item of KB) {
        if (item.type === 'meta') continue;
        let bestDist = 99;
        let bestKw = '';

        for (const kw of item.keywords || []) {
          const normKw = stripAlFromPhrase(normalizeArabic(kw));
          if (!normKw || normKw.length < 4) continue;

          // مقارنة العبارة كاملة لو فيها مسافة
          if (normKw.includes(' ') && core.length >= 5) {
            const dPhrase = editDistance(core, normKw);
            if (dPhrase <= 2 && dPhrase < bestDist) {
              bestDist = dPhrase;
              bestKw = kw;
            }
          }

          // مقارنة الكلمات المفردة غير العامة
          const kwWords = normKw.split(' ').filter((w) => w.length >= 4 && !FUZZY_SKIP_WORDS.has(w));
          for (const qw of queryWords) {
            for (const kwW of kwWords) {
              const maxAllowed = Math.max(qw.length, kwW.length) >= 6 ? 2 : 1;
              const d = editDistance(qw, kwW);
              if (d <= maxAllowed && d < bestDist) {
                bestDist = d;
                bestKw = kw;
              }
            }
          }
        }

        if (bestDist <= 2 && bestKw) {
          scored.push({ label: bestKw, dist: bestDist, id: item.id });
        }
      }

      if (!scored.length) return [];
      scored.sort((a, b) => a.dist - b.dist);
      const minDist = scored[0].dist;

      const unique = [];
      const seenIds = new Set();
      for (const s of scored) {
        if (s.dist > minDist) break;
        if (!seenIds.has(s.id)) {
          seenIds.add(s.id);
          unique.push(s.label);
        }
        if (unique.length >= 4) break;
      }
      return unique;
    }

    const MEDICAL_HINT_WORDS = [
      'مرض', 'مريض', 'تعبان', 'تعبانه', 'وجع', 'الم', 'التهاب', 'عمليه', 'جراحه',
      'دكتور', 'طبيب', 'تحليل', 'تحاليل', 'ضربات', 'خفقان', 'حساسيه', 'ربو', 'عظام',
      'مفاصل', 'بشره', 'حبوب', 'كبسول', 'علاج', 'شفا', 'ضغطي', 'سكري', 'معدتي',
      'قولوني', 'كليتي', 'كبدي', 'اكتئاب', 'ارق', 'صداع', 'غثيان', 'ترجيع', 'قيء', 'حراره'
    ];

    const CATEGORY_HINTS = [
      {
        words: ['اشرب', 'مشروب', 'عصير', 'كوكتيل', 'سموزي', 'موكا', 'شاي', 'قهوه', 'سخن', 'ساقع', 'مثلج'],
        badge: '🥤 قاعدة طيّب السريعة للمشروبات',
        title: 'ملقيتش المشروب ده بالاسم ده.. بس دي القاعدة اللي تحكم بيها فوراً:',
        details: '• <strong>لو فيه حليب أو لبن بودرة أو صودا أو شاي أحمر أو نسكافيه أو عصير بودرة أو بطيخ:</strong> يبقى <strong>ممنوع</strong> في النظام.<br>• <strong>المسموح والمضمون:</strong> قهوة تركي أو إسبريسو سادة، كاكاو بالماء، ينسون، نعناع، مغات، عصير قصب، خروب/تمر هندي طبيعي، وعصائر الفواكه المسموحة.',
        followUps: ['قهوة وكاكاو', 'أعشاب ومغات', 'مشروبات رمضان', 'شاي ونسكافيه']
      },
      {
        words: ['حلو', 'تحليه', 'تورته', 'كيكه', 'شوكولا', 'ايس', 'بوظه', 'كريمه', 'معسل', 'مسكر', 'حلي'],
        badge: '🍯 قاعدة طيّب السريعة للحلويات',
        title: 'الحلو ده مش في القائمة بالاسم ده.. بس احكم عليه في 3 ثواني:',
        details: '• <strong>لو داخله دقيق أبيض أو حليب أو زبادي أو بيض أو شوكولاتة دارك:</strong> يبقى <strong>ممنوع</strong>.<br>• <strong>البدائل المسموحة باعتدال وعلى فترات:</strong> تمر، عسل نحل، بسبوسة جاهزة بدون حليب وبيض، حلاوة طحينية غامقة، أو نوتيلا/شوكولاتة عادية بكمية صغيرة (مع تنبيه لمرضى السكري).',
        followUps: ['الحلويات', 'بسبوسة وشوكولاتة', 'عسل وسكر', 'سناكس']
      },
      {
        words: ['اكله', 'طبخه', 'طبخ', 'وصفه', 'طريقه', 'طاجن', 'صينيه', 'مشوي', 'مقلي', 'مسلوق', 'محمر', 'صلصه', 'ساندوتش', 'ساندويتش'],
        badge: '🍳 إزاي تحكم على أي طبخة أو أكلة بسرعة؟',
        title: 'الأكلة دي مش متسجلة عندي بالاسم ده.. بس خلّينا نفصّصها سوا!',
        details: 'اسألني عن <strong>مكوناتها الأساسية</strong> (اللحمة أو الخضار أو الصوص)، وافتكر <strong>الفلتر السريع لنظام الطيبات</strong>:<br>• <strong>لو فيها:</strong> عيش/دقيق، مكرونة، لبن/زبادي، فراخ/بيض، بقوليات، ورقيات، أو بصل وتوم وبهارات حارة ➔ <strong>ممنوعة</strong>.<br>• <strong>لو معمولة بـ:</strong> أرز أو بطاطس + سمنة بلدي/زيت زيتون + ملح فقط (وبروتين مسموح في «يوم آه») ➔ <strong>دوس بالهنا!</strong>',
        followUps: ['أتغدى إيه؟', 'خريطة البدائل', 'القواعد الذهبية', 'كفتة وحواوشي']
      }
    ];

    let fallbackCycle = 0;

    function buildSmartFallback(rawText, searchReady) {
      const safePreview = escapeHtml((rawText || '').trim().slice(0, 42));
      const coreWords = searchReady.split(' ').filter(Boolean);

      // 1) لو السؤال فيه طابع طبي أو شكوى صحية مش في الكروت
      const looksMedical = MEDICAL_HINT_WORDS.some((w) => searchReady.includes(w));
      if (looksMedical) {
        return {
          status: 'conditional',
          badge: '🩺 سلامتك يا صديقي — خلّينا في الأمان',
          title: 'السؤال ده يخص صحتك، والأصح متعتمدش فيه على بوت!',
          details: 'بأمانة يا صديقي، أنا دليل تثقيفي لقوائم أكل نظام الطيبات بس، ومينفعش أفتي في أي عرض صحي أو مرض أو علاج عشان سلامتك أهم من أي حاجة.<br>• <strong>النصيحة الذهبية:</strong> راجع طبيبك المختص الأول، وممنوع تماماً توقف أو تغيّر أي دواء من نفسك.<br>ولو عاوز تقرأ التنبيهات الطبية الجاهزة في الدليل اختار من تحت 👇',
          followUps: ['تنبيه طبي', 'مرضى السكري والضغط', 'الحموضة والقولون', 'الفيتامينات والمكملات']
        };
      }

      // 2) لو فيه أخطاء إملائية بسيطة أو أصناف قريبة جداً في الدليل
      const fuzzy = findFuzzySuggestions(searchReady);
      if (fuzzy.length > 0) {
        return {
          status: 'info',
          badge: '🧐 أظن قصدك حاجة من دول!',
          title: `ملقيتش «${safePreview}» بالظبط — بس لقيتلك أقرب حاجات:`,
          details: 'ممكن يكون فيه حرف مختلف وأنت بتكتب بسرعة 😉 دوس على الصنف اللي تقصده تحت وهجيبلك حكمه وتفاصيله في ثانية 👇',
          followUps: fuzzy
        };
      }

      // 3) لو عرفنا القسم (مشروب / حلو / طبخة) ندي قاعدة الحكم السريعة بتاعة القسم
      for (const cat of CATEGORY_HINTS) {
        if (cat.words.some((w) => coreWords.includes(w) || searchReady.includes(w))) {
          return {
            status: 'info',
            badge: cat.badge,
            title: cat.title,
            details: cat.details,
            followUps: cat.followUps
          };
        }
      }

      // 4) رد ذكي لطيف ومتنوّع (عشان ميبقاش آلي ومكرر) مع «قاعدة الـ 3 ثواني»
      const friendlyTitles = [
        `يا سيدي «${safePreview}» لسه مش في دفتري — بس هساعدك تحكم عليها بنفسك!`,
        `معلش يا صديقي مش لاقي «${safePreview}» بالاسم ده.. خلّينا نقيسها بقاعدة الطيبات!`,
        `سؤال حلو! «${safePreview}» مش متسجلة عندي حرفياً، بس ده الميزان السريع ليها:`
      ];
      const chosenTitle = friendlyTitles[fallbackCycle % friendlyTitles.length];
      fallbackCycle += 1;

      return {
        status: 'info',
        badge: '🌿 طيّب معاك — قاعدة الـ 3 ثواني',
        title: chosenTitle,
        details: 'عشان متحتارش في أي أكلة جديدة، اسأل نفسك فيها حاجة من دول وللا لأ:<br>• <strong>لو فيها:</strong> دقيق/عيش، مكرونة، لبن/زبادي/جبنة بيضاء، فراخ/بيض، بقوليات، ورقيات، أو بصل وتوم وبهارات ➔ <strong>ممنوعة في النظام</strong>.<br>• <strong>لو مش فيها دول:</strong> اكتبلي اسم <strong>المكوّن الأساسي</strong> بتاعها بكلمة بسيطة (مثلاً: «تونة»، «كوسة»، «شيدر»، «قصب») وهجاوبك فوراً!',
        followUps: ['خريطة البدائل', 'أتغدى إيه؟', 'القواعد الذهبية', 'أكلات اقتصادية']
      };
    }

    // ================= English Assistant Engine (Full Bilingual Support) =================
    const DAILY_PLANS_EN = {
      protein: [
        {
          name: 'Classic Lamb & Broth',
          morning: 'Warm water if desired (drink water only when thirsty all day).',
          breakfast: '2 toasted whole-wheat bran slices + natural cheddar or gouda (no palm oil) + olives.',
          morningDrink: 'Plain Turkish coffee (or water-based cocoa without milk).',
          lunch: 'White rice cooked with natural ghee + grilled/boiled lamb + broth with 1 tbsp sugarcane vinegar (no onions/garlic).',
          snack: '3–6 dates + warm anise or mint tea 2 hours after lunch (only if hungry).',
          dinner: 'Bran toast + olive oil & za’atar (or butter & honey), stopping at 80% fullness.'
        },
        {
          name: 'Wild Grilled Sea Fish Day',
          morning: 'Warm water if desired (no forced hydration).',
          breakfast: 'Boiled or mashed potatoes with natural butter & salt + olives.',
          morningDrink: 'Plain Turkish coffee or water-based cocoa.',
          lunch: 'Wild grilled sea fish (mackerel, sardines, sea bass, or sea bream) with salt & olive oil + white rice + 1 tbsp cane vinegar in water after eating.',
          snack: 'Peeled apple or pear (single item) + warm mint tea.',
          dinner: 'Bran toast + natural Edam or triangle cheese (zero hydrogenated oil).'
        },
        {
          name: 'Quick Budget Liver Day',
          morning: 'Water only upon thirst.',
          breakfast: 'Toasted bran bread + olive oil & za’atar + 3 dates.',
          morningDrink: 'Plain Turkish coffee or light moghat.',
          lunch: 'Pan-seared beef/lamb liver in natural ghee & salt only (no garlic/hot spices) + roasted or air-fried potatoes + white rice.',
          snack: 'Homemade salted potato chips or deseeded guava + warm anise tea.',
          dinner: 'Bran toast + natural cream & honey (or dark sesame halawa in moderation).'
        },
        {
          name: 'Grilled Pigeon or Quail Day',
          morning: 'Warm water if desired.',
          breakfast: 'Bran toast + natural spreadable cheese + olives.',
          morningDrink: 'Water cocoa or plain Turkish coffee.',
          lunch: 'Grilled pigeon or quail + white or half-and-half rice + broth with 1 tbsp sugarcane vinegar.',
          snack: 'Banana or grapes (single fruit) + warm mint tea.',
          dinner: 'Baked/boiled potatoes with butter + a small piece of aged Romi cheese.'
        },
        {
          name: 'Well-Done Beef Shank Day (Max Once/Week)',
          morning: 'Water only when thirsty.',
          breakfast: 'Bran toast + natural butter & jam (sparingly) or natural cheddar.',
          morningDrink: 'Plain Turkish coffee (or green tea if it’s your weekly/biweekly cup).',
          lunch: 'Al-Taybat Fatta (no regular bread/garlic): white rice + meat broth with sugarcane vinegar + very well-boiled beef shank lightly browned in ghee.',
          snack: 'Strained pomegranate juice or sugarcane juice (in moderation) + warm anise.',
          dinner: 'Bran toast + olive oil & za’atar (stop at 80% full).'
        }
      ],
      rest: [
        {
          name: 'Taro & Half-and-Half Rice Rest Day',
          morning: 'Warm water if desired (sip water only on thirst).',
          breakfast: 'Boiled & mashed potatoes with natural butter & salt + olives.',
          morningDrink: 'Plain Turkish coffee or water-based cocoa.',
          lunch: 'Half-and-half rice + taro cooked in broth & natural ghee (no greens, onion, or garlic) + 1 tbsp cane vinegar.',
          snack: '3–6 dates or peeled apple (single item) + warm anise tea 2 hours after lunch.',
          dinner: 'Bran toast + natural cheddar or gouda, stopping at 80% fullness.'
        },
        {
          name: 'Budget Bone Broth & Potatoes Day',
          morning: 'Water only when thirsty.',
          breakfast: 'Toasted bran bread + olive oil & za’atar + olives.',
          morningDrink: 'Plain Turkish coffee or moderate moghat.',
          lunch: 'White rice + bone broth with 1 tbsp sugarcane vinegar + roasted or air-fried potatoes.',
          snack: 'Homemade salted potato chips or sunflower seeds + warm mint tea.',
          dinner: 'Bran toast + butter & honey (or natural cream & honey).'
        },
        {
          name: 'Light Zucchini or Okra Day',
          morning: 'Warm water if desired.',
          breakfast: 'Bran toast + natural triangle/spread cheese (no palm oil) + 3 dates.',
          morningDrink: 'Water cocoa or plain Turkish coffee.',
          lunch: 'White rice + zucchini or okra cooked in broth (no onion/garlic) + baked potatoes.',
          snack: 'Deseeded guava or banana (single item) + warm anise tea.',
          dinner: 'Bran toast + natural Edam cheese & olives.'
        },
        {
          name: 'Milk-Free Baked Rice Day',
          morning: 'Water only on thirst.',
          breakfast: 'Bran toast + dark sesame halawa (sparingly) or natural cheddar.',
          morningDrink: 'Plain Turkish coffee or plain espresso.',
          lunch: 'Baked rice (Roz Moammar) made with broth, ghee & natural cream only (zero liquid milk) + air-fried potatoes + 1 tbsp cane vinegar in water after eating.',
          snack: 'Strained pomegranate juice or grapes + warm mint tea.',
          dinner: 'Boiled potatoes with natural butter + olives (80% satiety rule).'
        },
        {
          name: 'Quick Workday Menu',
          morning: 'Warm water if desired.',
          breakfast: '2 toasted bran slices + melted cheddar & olives.',
          morningDrink: 'Water cocoa or plain Turkish coffee.',
          lunch: 'White rice cooked in bone broth with 1 tbsp cane vinegar + mashed potatoes with ghee.',
          snack: '3–6 dates or a small piece of bakery basbousa (occasionally) + warm anise tea.',
          dinner: 'Bran toast + olive oil & za’atar (light before bed).'
        }
      ]
    };

    const FASTING_DAY_PLANS_EN = {
      protein: [
        {
          name: 'Fasting + Lamb & Broth',
          breakFast: '3 dates + water or warm bone broth with 1 tbsp sugarcane vinegar.',
          iftar: 'White rice with natural ghee + grilled or boiled lamb (no onions/garlic).',
          nightSnack: '2 hours after iftar: plain Turkish coffee or warm anise + peeled apple if hungry.',
          suhoor: '2 bran toast slices + natural cheddar/gouda + olives (no fava beans or yogurt!).'
        },
        {
          name: 'Fasting + Wild Grilled Sea Fish',
          breakFast: '3 dates + water or natural homemade carob/sugarcane juice in moderation.',
          iftar: 'Wild grilled sea fish with salt & olive oil + white rice + 1 tbsp cane vinegar in water after eating.',
          nightSnack: 'Warm mint tea + 3 dates or deseeded guava when hungry.',
          suhoor: 'Boiled/mashed potatoes with natural butter + bran toast with olive oil & za’atar.'
        }
      ],
      rest: [
        {
          name: 'Fasting + Taro & Bone Broth Rest Day',
          breakFast: '3 dates + warm bone broth with 1 tbsp sugarcane vinegar.',
          iftar: 'Half-and-half rice + taro or zucchini cooked in broth (no greens/onion/garlic) + roasted potatoes.',
          nightSnack: 'Warm anise or mint tea + banana or homemade chips if hungry.',
          suhoor: 'Bran toast + natural melted cheese or butter & honey (stop at 80% full).'
        },
        {
          name: 'Fasting + Milk-Free Baked Rice',
          breakFast: '3 dates + water or homemade natural carob/tamarind drink.',
          iftar: 'Baked rice made with broth & natural cream (no liquid milk) + air-fried potatoes + broth with cane vinegar.',
          nightSnack: 'Plain Turkish coffee or water cocoa + strained pomegranate juice.',
          suhoor: '2 bran toast slices + natural cheddar & olives.'
        }
      ]
    };

    function buildDynamicCardEn(item) {
      const res = buildDynamicCardEnCore(item);
      return { ...res, type: 'plan', _dynamicBuilt: true, _lang: 'en' };
    }
    function buildDynamicCardEnCore(item) {
      const isProtein = userState.dayType === 'protein';
      if (item.type === 'dynamic_lunch') {
        if (isProtein) {
          return {
            ...item,
            badge: '🥩 Protein Day Lunch',
            title: 'Great Lunch Ideas for Your Protein Day:',
            details: 'Since you selected <strong>Protein Day</strong> above, here are simple 2–3 item options (no onion/garlic):<br>• White rice + grilled or boiled lamb + broth with 1 tbsp cane vinegar.<br>• White rice + wild grilled sea fish (sardines, mackerel, sea bass, sea bream).<br>• Grilled pigeon/quail, or liver seared in natural ghee & salt + roasted potatoes.<br>• Well-done boiled beef shank lightly browned in ghee (max once a week).',
            followUps: ['Plan my day', 'Budget meals', 'Substitutes map']
          };
        }
        return {
          ...item,
          badge: '🌿 Rest Day Lunch (No Meat/Fish)',
          title: 'Light Lunch Ideas for Your Rest Day:',
          details: 'Since you selected <strong>Rest Day</strong> above, let’s rest digestion without animal protein:<br>• White or half-and-half rice + bone broth with 1 tbsp cane vinegar + roasted potatoes.<br>• White rice + taro cooked in broth & ghee (no greens, onion, or garlic).<br>• White rice + cooked zucchini or okra in broth + baked potatoes.<br>• Milk-free baked rice (broth + natural cream) + air-fried potatoes.',
          followUps: ['Plan my day', 'Budget meals', 'Golden rules']
        };
      }

      if (item.type === 'dynamic_day') {
        const list = isProtein ? DAILY_PLANS_EN.protein : DAILY_PLANS_EN.rest;
        const key = isProtein ? 'protein' : 'rest';
        const idx = planCursor[key] % list.length;
        planCursor[key] += 1;
        const p = list[idx];
        const modeLabel = isProtein ? 'Protein Day' : 'Rest Day';
        return {
          ...item,
          badge: `🌞 Full Day Plan (${modeLabel} • Option ${idx + 1}/${list.length})`,
          title: `Your Full Day Schedule — ${p.name}:`,
          details: [
            `🌅 <strong>Morning:</strong> ${p.morning}`,
            `🥐 <strong>Breakfast (on true hunger):</strong> ${p.breakfast}`,
            `☕ <strong>Morning Drink:</strong> ${p.morningDrink}`,
            `🍽️ <strong>Lunch:</strong> ${p.lunch}`,
            `🍓 <strong>Snack & Drink (if hungry):</strong> ${p.snack}`,
            `🌙 <strong>Light Dinner:</strong> ${p.dinner}`,
            `<br>💡 <em>Want different meals? Tap <strong>«🔄 Another day plan»</strong> below!</em>`
          ].join('<br>'),
          followUps: ['🔄 Another day plan', '🌙 Fasting day plan', 'Weekly plan', 'Budget meals']
        };
      }

      if (item.type === 'dynamic_fasting_day') {
        const list = isProtein ? FASTING_DAY_PLANS_EN.protein : FASTING_DAY_PLANS_EN.rest;
        const key = isProtein ? 'fastProtein' : 'fastRest';
        const idx = planCursor[key] % list.length;
        planCursor[key] += 1;
        const p = list[idx];
        const modeLabel = isProtein ? 'Protein Day' : 'Rest Day';
        return {
          ...item,
          badge: `🌙 Fasting Day Plan (${modeLabel} • Option ${idx + 1}/${list.length})`,
          title: `Complete Fasting Schedule — ${p.name}:`,
          details: [
            `🌅 <strong>Break Fast:</strong> ${p.breakFast}`,
            `🍽️ <strong>Iftar Meal:</strong> ${p.iftar}`,
            `☕ <strong>Evening Snack & Drink (if hungry):</strong> ${p.nightSnack}`,
            `🌙 <strong>Suhoor:</strong> ${p.suhoor}`,
            `⚠️ <strong>Medical Note:</strong> People with diabetes, hypertension, or pregnancy must consult their doctor before fasting.`
          ].join('<br>'),
          followUps: ['🔄 Another fasting plan', 'Plan my day', 'Dizziness or low sugar']
        };
      }

      if (item.type === 'dynamic_week') {
        const weekNotesEn = {
          1: '<strong>You are on Week 1:</strong> Replace white flour, regular bread & pasta with rice, potatoes, and whole-wheat bran toast.',
          2: '<strong>You are on Week 2:</strong> Replace liquid milk, yogurt & white cheese with natural aged yellow cheeses.',
          3: '<strong>You are on Week 3:</strong> Replace chicken & eggs with alternate-day lamb, wild sea fish, pigeon, or liver.',
          4: '<strong>You are on Week 4:</strong> Drop legumes & leafy/raw greens, and settle into fasting & daily cane vinegar.'
        };
        return {
          ...item,
          badge: `📅 4-Week Gradual Start (Week ${userState.week})`,
          title: 'Step-by-Step 4-Week Transition Plan',
          details: `${weekNotesEn[userState.week]}<br><br>• <strong>Week 1:</strong> Drop flour & regular bread ➔ Rice, potatoes, bran toast.<br>• <strong>Week 2:</strong> Drop milk & yogurt ➔ Natural yellow cheeses.<br>• <strong>Week 3:</strong> Drop poultry & eggs ➔ Alternate-day protein (max 3x/week).<br>• <strong>Week 4:</strong> Drop legumes & leafy greens ➔ Fasting & cane vinegar.`,
          followUps: ['Plan my day', 'Substitutes map', 'Golden rules']
        };
      }
      return item;
    }

    const EN_STOP_WORDS = new Set([
      'is', 'are', 'can', 'i', 'eat', 'drink', 'have', 'allowed', 'forbidden', 'avoid', 'okay', 'ok',
      'what', 'about', 'the', 'a', 'an', 'in', 'on', 'for', 'of', 'to', 'and', 'or', 'my', 'me',
      'taybat', 'diet', 'please', 'tell', 'how', 'do', 'does', 'should', 'with', 'without', 'food',
      'in', 'out', 'yes', 'no', 'good', 'bad', 'safe', 'eat', 'eating'
    ]);

    function handleEnglishQuery(rawText, userEl) {
      const cleanEn = (rawText || '').toLowerCase().replace(/[^a-z0-9\s'-]/g, ' ').replace(/\s+/g, ' ').trim();
      const words = cleanEn.split(' ').filter((w) => w.length >= 2 && !EN_STOP_WORDS.has(w));
      const coreEn = words.join(' ').trim() || cleanEn;

      // 1) Check KB_EN (with medical priority!)
      const cands = [];
      for (const item of KB_EN) {
        let best = 0;
        for (const kw of item.keywords || []) {
          const nkw = kw.toLowerCase();
          if (cleanEn === nkw || coreEn === nkw) best = Math.max(best, 30 + nkw.length);
          else if (nkw.includes(' ') && cleanEn.includes(nkw)) best = Math.max(best, 22 + nkw.length);
          else if (words.includes(nkw) || (nkw.length >= 4 && cleanEn.includes(nkw))) best = Math.max(best, 10 + nkw.length);
        }
        if (best > 0) cands.push({ item, score: best });
      }
      cands.sort((a, b) => b.score - a.score);

      const medHit = cands.find((c) => c.item.type === 'medical' && c.score >= 10);
      if (medHit) {
        const el = appendBotCard(medHit.item, true, true);
        scrollToStartOfTurn(userEl, el);
        return;
      }

      // 2) Full-day / fasting-day boost in English
      const wantsFast = (cleanEn.includes('fast') || cleanEn.includes('suhoor') || cleanEn.includes('iftar')) &&
        (cleanEn.includes('plan') || cleanEn.includes('day') || cleanEn.includes('schedule') || cleanEn.includes('another'));
      const wantsDay = cleanEn.includes('plan my day') || cleanEn.includes('daily plan') || cleanEn.includes('full day') ||
        cleanEn.includes('another day') || cleanEn.includes('today plan') || cleanEn.includes('day schedule');
      if (wantsFast) {
        const fastCard = KB_EN.find((k) => k.id === 'fasting_day_dynamic');
        if (fastCard) {
          const el = appendBotCard(buildDynamicCardEn(fastCard), true, true);
          scrollToStartOfTurn(userEl, el);
          return;
        }
      }
      if (wantsDay) {
        const dayCard = KB_EN.find((k) => k.id === 'daily_plan_dynamic');
        if (dayCard) {
          const el = appendBotCard(buildDynamicCardEn(dayCard), true, true);
          scrollToStartOfTurn(userEl, el);
          return;
        }
      }

      // 3) English struggle coaching
      const enStruggle = ['hard to quit', 'cant quit', "can't quit", 'cannot quit', 'miss ', 'addicted', 'hard to stop', 'struggling'].some((t) => cleanEn.includes(t));
      if (enStruggle) {
        const coachEl = appendBotCard({
          status: 'coach',
          badge: '💚 Take It Step by Step!',
          title: 'No need to change everything overnight!',
          details: `It’s totally normal to miss familiar foods! That’s why our <strong>4-Week Gradual Plan</strong> (you’re on <strong>Week ${userState.week}</strong>) eases you in:<br>• <strong>Week 1:</strong> Swap regular bread & pasta for bran toast, rice & potatoes.<br>• <strong>Week 2:</strong> Swap milk & white cheese for natural aged yellow cheeses.<br>• <strong>Week 3:</strong> Swap chicken & eggs for alternate-day lamb, wild sea fish, or liver.<br>• <strong>Week 4:</strong> Drop legumes & leafy greens, and add fasting & cane vinegar.`,
          followUps: ['4-week plan', 'Substitutes map', 'Plan my day']
        }, true, true);
        scrollToStartOfTurn(userEl, coachEl);
        return;
      }

      // 4) Direct match in KB_EN
      if (cands.length > 0 && cands[0].score >= 12) {
        const top = cands[0].item;
        const built = top.type && top.type.startsWith('dynamic_') ? buildDynamicCardEn(top) : top;
        const el = appendBotCard(built, true, true);
        scrollToStartOfTurn(userEl, el);
        return;
      }

      // 5) Search all 56 translated FOOD_EN items (exact food lookups like chicken, milk, rice, cheddar, stevia, etc.)
      const foodItems = Array.isArray(window.TAYBAT_FOOD_ITEMS) ? window.TAYBAT_FOOD_ITEMS : [];
      const foodEnMap = window.TAYBAT_FOOD_EN || {};
      const foodMatches = [];
      for (const f of foodItems) {
        const pair = foodEnMap[f.id];
        if (!pair) continue;
        const [fName, fNote] = pair;
        const nameLow = fName.toLowerCase();
        const noteLow = fNote.toLowerCase();
        let score = 0;
        if (coreEn.length >= 3 && nameLow.includes(coreEn)) score = 25 + coreEn.length;
        else {
          for (const w of words) {
            if (w.length < 3) continue;
            const stem = w.endsWith('s') && w.length > 4 ? w.slice(0, -1) : w;
            if (nameLow.includes(w) || nameLow.includes(stem)) score += 14 + w.length;
            else if (noteLow.includes(w) || noteLow.includes(stem)) score += 7 + w.length;
          }
        }
        if (score > 0) foodMatches.push({ f, fName, fNote, score });
      }
      foodMatches.sort((a, b) => b.score - a.score);

      if (foodMatches.length > 0) {
        const badgeEn = {
          allowed: '✅ Allowed Daily',
          conditional: '⏳ Conditional / Spaced',
          prohibited: '❌ Strictly Avoided'
        };
        let firstEl = null;
        foodMatches.slice(0, 2).forEach((m, idx) => {
          const el = appendBotCard({
            status: m.f.status,
            badge: badgeEn[m.f.status] || '🌿 Food Guide',
            title: m.fName,
            details: m.fNote,
            followUps: ['Plan my day', 'Substitutes map', 'Golden rules']
          }, idx === 0, true);
          if (idx === 0) firstEl = el;
        });
        scrollToStartOfTurn(userEl, firstEl);
        return;
      }

      // 6) Fallback for KB_EN low-score hits
      if (cands.length > 0) {
        const top = cands[0].item;
        const built = top.type && top.type.startsWith('dynamic_') ? buildDynamicCardEn(top) : top;
        const el = appendBotCard(built, true, true);
        scrollToStartOfTurn(userEl, el);
        return;
      }

      // 7) Medical hint safety check in English
      const enMedHints = ['pain', 'ache', 'surgery', 'hospital', 'symptom', 'disease', 'allergy', 'fever', 'vomit', 'pill', 'drug', 'dose', 'lab', 'test'];
      if (enMedHints.some((w) => cleanEn.includes(w))) {
        const medEl = appendBotCard({
          status: 'conditional',
          badge: '🩺 Safety First',
          title: 'Please consult your doctor for medical questions!',
          details: 'I’m an educational food guide for Al-Taybat Diet only and cannot give medical advice or diagnose symptoms. Always speak with your physician and never stop prescribed medications on your own.',
          followUps: ['Medical warning', 'Chronic conditions', 'Colon & acidity']
        }, true, true);
        scrollToStartOfTurn(userEl, medEl);
        return;
      }

      // 8) Smart friendly English 3-second rule fallback
      const safePrev = escapeHtml((rawText || '').trim().slice(0, 42));
      const fbEl = appendBotCard({
        status: 'info',
        badge: '🌿 Tayyib 3-Second Filter',
        title: `I don’t have «${safePrev}» listed by name—here’s how to check it fast:`,
        details: '• <strong>Contains:</strong> white flour/bread, pasta, milk/yogurt/white cheese, chicken/eggs, legumes, leafy/raw greens, or onion/garlic/hot spices ➔ <strong>Avoid</strong>.<br>• <strong>Otherwise:</strong> type its <strong>main ingredient</strong> simply (e.g., "tuna", "cheddar", "dates", "oat", "coffee") and I’ll tell you right away!',
        followUps: ['Plan my day', 'Substitutes map', 'Golden rules', 'Budget meals']
      }, true, true);
      scrollToStartOfTurn(userEl, fbEl);
    }

    async function handleQuery(rawText) {
      const qLang = detectQueryLang(rawText);
      if (qLang === 'en') {
        const trimmed = (rawText || '').trim();
        if (!trimmed) return;
        const userEl = appendUserMessage(trimmed, true);
        handleEnglishQuery(trimmed, userEl);
        return;
      }
      const clean = normalizeArabic(rawText);
      if (!clean) return;

      const userEl = appendUserMessage(rawText, true);

      const searchReady = clean
        .replace(/يا\s*(عسل|سكر|طيب|جميل|قمر|غالي|صديقي|حبيبي|عم|باشا|كابتن)/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      const matchedItems = findMatches(searchReady);
      const medicalMatches = matchedItems.filter((m) => m.type === 'medical');

      // 1) السلامة الطبية أولاً قبل أي حاجة (مستحيل تتحجب برد تدرّج!)
      if (medicalMatches.length > 0) {
        let firstBotEl = null;
        const toShow = [...medicalMatches];

        if (hasStruggleIntent(searchReady)) {
          const coachCards = buildStruggleResponse(searchReady, matchedItems);
          if (coachCards.length) toShow.push(coachCards[0]);
        } else {
          const foodMatch = matchedItems.find((m) => m.type === 'food');
          if (foodMatch) toShow.push(foodMatch);
        }

        toShow.slice(0, 2).forEach((card, idx) => {
          const el = appendBotCard(card, idx === 0, true);
          if (idx === 0) firstBotEl = el;
        });
        scrollToStartOfTurn(userEl, firstBotEl);
        return;
      }

      // 2) محرك التدرّج الإنساني (لما المستخدم يعبر عن صعوبة تبطيل صنف)
      if (hasStruggleIntent(searchReady)) {
        const coachCards = buildStruggleResponse(searchReady, matchedItems);
        let firstBotEl = null;
        coachCards.forEach((card, idx) => {
          const el = appendBotCard(card, idx === 0, true);
          if (idx === 0) firstBotEl = el;
        });
        scrollToStartOfTurn(userEl, firstBotEl);
        return;
      }

      // 3) تطابق مباشر من قاعدة المعرفة
      if (matchedItems.length > 0) {
        let firstBotEl = null;
        matchedItems.forEach((item, idx) => {
          const el = appendBotCard(item, idx === 0, true);
          if (idx === 0) firstBotEl = el;
        });
        scrollToStartOfTurn(userEl, firstBotEl);
        return;
      }

      // 4) بحث احتياطي محلي في دليل أطعمة الصفحة (يعمل أوفلاين وأونلاين)
      const pageHit = findInPageFoodItems(searchReady);
      if (pageHit) {
        const pageEl = appendBotCard(pageHit, true, true);
        scrollToStartOfTurn(userEl, pageEl);
        return;
      }

      // 5) لو فيه رابط AI متفعل مستقبلاً نستخدمه، وإلا نرد فوراً بمحرك الرد الذكي المحلي
      if (TAYYIB_AI_URL && TAYYIB_AI_URL.startsWith('http') && navigator.onLine !== false) {
        const typingDiv = document.createElement('div');
        typingDiv.id = 'tayyib-typing';
        typingDiv.className = 'bg-white border border-stone-200 rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-xs text-stone-500 animate-pulse';
        typingDiv.textContent = 'طيّب بيدوّرلك في الدليل... 🌿';
        chatMessages.appendChild(typingDiv);
        scrollToStartOfTurn(userEl, typingDiv);

        try {
          const res = await fetch(TAYYIB_AI_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              question: rawText,
              dayType: userState.dayType,
              week: userState.week
            })
          });
          const aiReply = await res.json();
          typingDiv.remove();

          if (aiReply && aiReply.title !== 'تعذّر الاتصال بـ Gemini' && !/quota/i.test(aiReply.details || '')) {
            aiReply.details = formatAiText(aiReply.details || '');
            const aiEl = appendBotCard(aiReply, true, true);
            scrollToStartOfTurn(userEl, aiEl);
            return;
          }
        } catch (_) {
          typingDiv.remove();
        }
      }

      // 6) الرد الذكي اللطيف المحلي (تقريب الأخطاء الإملائية + أمان طبي + قاعدة الـ 3 ثواني)
      const smartReply = buildSmartFallback(rawText, searchReady);
      const fallbackEl = appendBotCard(smartReply, true, true);
      scrollToStartOfTurn(userEl, fallbackEl);
    }

    chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = chatInput.value;
      if (!val.trim()) return;
      chatInput.value = '';
      handleQuery(val);
    });

    document.querySelectorAll('.quick-q-btn, [data-quick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openChat();
        handleQuery(btn.getAttribute('data-quick') || btn.textContent);
      });
    });

    // 8) المايك (Speech-to-Text)
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (voiceBtn && SpeechRec) {
      const rec = new SpeechRec();
      rec.lang = 'ar-EG';
      rec.interimResults = false;
      rec.maxAlternatives = 1;

      voiceBtn.addEventListener('click', () => {
        openChat();
        const isEn = getUiLang() === 'en';
        rec.lang = isEn ? 'en-US' : 'ar-EG';
        try {
          rec.start();
          if (voiceStatus) {
            voiceStatus.classList.remove('hidden');
            voiceStatus.textContent = isEn ? '🎙️ Listening... speak now' : '🎙️ أنا سامعك... اتكلم دلوقتي';
          }
        } catch (_) {}
      });

      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (voiceStatus) voiceStatus.classList.add('hidden');
        if (transcript.trim()) {
          handleQuery(transcript.trim());
        }
      };

      rec.onerror = () => {
        if (voiceStatus) {
          voiceStatus.textContent = getUiLang() === 'en'
            ? 'Could not capture audio—try again or type your question.'
            : 'معلش المايك لم يلتقط الصوت، جرّب تاني أو اكتب سؤالك.';
          setTimeout(() => voiceStatus.classList.add('hidden'), 2500);
        }
      };

      rec.onend = () => {
        if (voiceStatus && voiceStatus.textContent.startsWith('🎙️')) {
          voiceStatus.classList.add('hidden');
        }
      };
    } else if (voiceBtn) {
      voiceBtn.addEventListener('click', () => {
        openChat();
        const isEnMic = getUiLang() === 'en';
        const micEl = appendBotCard(isEnMic ? {
          status: 'info',
          badge: '🎙️ Mic Notice',
          title: 'Voice input is not supported in this browser',
          details: 'Type your question below or tap any quick shortcut button and I will reply right away.'
        } : {
          status: 'info',
          badge: '🎙️ تنبيه المايك',
          title: 'المتصفح لا يدعم التسجيل الصوتي هنا',
          details: 'اكتب سؤالك في الخانة تحت أو اضغط على أي زر سريع وهرد عليك فوراً.'
        }, false, false);
        scrollToStartOfTurn(null, micEl);
      });
    }

    setTtsUi();
    if (window.lucide) {
      window.lucide.createIcons();
    }
    console.log('✅ طيّب v8.1 جاهز (عربي/إنجليزي كامل + هيدر ثابت + جدول يومي متنوع + أمان طبي)! عدد الكروت:', KB.length);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTayyib);
  } else {
    initTayyib();
  }
})();
