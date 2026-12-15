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
      tip.innerHTML = `
        <div class="flex items-start justify-between gap-2 mb-1.5">
          <strong class="text-amber-300 text-sm">📲 تثبيت التطبيق على الآيفون</strong>
          <button type="button" id="close-ios-tip" class="text-emerald-200 hover:text-white font-bold px-1">✕</button>
        </div>
        <p>اضغطي على زر <strong>المشاركة (⬆️)</strong> أسفل الشاشة في Safari، ثم اختاري <strong>«إضافة إلى الشاشة الرئيسية» (Add to Home Screen)</strong> وهينزل عندك كأنه تطبيق!</p>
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

  // ================= تشغيل المساعد الذكي (طيّب v4) =================
  function initTayyib() {
    setupPWA();

    if (window.lucide) {
      window.lucide.createIcons();
    }

    const TAYYIB_AI_URL = 'https://tayyib-ai.ghamdy82.workers.dev';
    const KB = Array.isArray(window.TAYBAT_KB) ? window.TAYBAT_KB : [];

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
        const isProtein = userState.dayType === 'protein';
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
        showModeToast('تم اختيار «يوم آه» — هقترحلك وجبات بروتين 🥩');
      });

      btnRest.addEventListener('click', () => {
        userState.dayType = 'rest';
        saveUserState();
        renderBarState();
        showModeToast('تم اختيار «يوم لأ» — هقترحلك وجبات راحة بدون لحوم 🌿');
      });

      weekSelect.addEventListener('change', () => {
        userState.week = Number(weekSelect.value) || 1;
        saveUserState();
        showModeToast(`تم حفظ مرحلتك: الأسبوع ${userState.week} من خطة التدرّج 📅`);
      });

      renderBarState();
    }

    let voiceStatus = document.getElementById('taybat-voice-status');
    if (!voiceStatus && chatForm.parentNode) {
      voiceStatus = document.createElement('div');
      voiceStatus.id = 'taybat-voice-status';
      voiceStatus.className = 'hidden bg-emerald-900 text-amber-200 text-xs font-bold px-3.5 py-1.5 text-center animate-pulse shrink-0';
      chatForm.parentNode.insertBefore(voiceStatus, chatForm);
    }

    injectMemoryBar();

    // 2) الصوت الهادي + النسخ النظيف للردود
    let autoTtsEnabled = false;
    let isCurrentlySpeaking = false;

    function normalizeArabic(str) {
      return (str || '')
        .toLowerCase()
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
        utter.lang = 'ar-EG';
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
      ttsToggle.setAttribute('aria-pressed', String(autoTtsEnabled));
      ttsToggle.title = autoTtsEnabled ? 'إيقاف القراءة التلقائية' : 'تفعيل القراءة التلقائية للردود';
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

    // 4) محرك التفاعل الإنساني والتدرّج
    const STRUGGLE_TRIGGERS = [
      'مش عارف', 'مش عارفه', 'مقدرش', 'مش قادر', 'مش قادره', 'صعب', 'ابطل', 'ابطله',
      'ابطلها', 'تبطيل', 'اتعودت', 'متعود', 'متعوده', 'مدمن', 'مدمنه', 'مشتاق', 'مشتاقه',
      'زهقت', 'تعبت', 'مليش غير', 'استغني', 'بالتدريج', 'تدرج', 'اعمل ايه عشان ابطل',
      'نفسي في', 'بحب', 'حاسس بصعوبه', 'مخنوق'
    ];

    const STRUGGLE_GUIDES = [
      {
        id: 'coach_dairy',
        keywords: ['لبن', 'حليب', 'زبادي', 'رايب', 'لبنه', 'جبنه بيضاء', 'قريش', 'بلبن'],
        status: 'coach',
        badge: '💚 ولا يهمك.. واحدة واحدة مع اللبن!',
        title: 'خطة تدرّج ذكية لتبطيل اللبن والزبادي من غير حرمان:',
        details: 'حقك جداً والله! اللبن بالذات عادة يومية ونفسية مش بس أكل، وعشان كده د. ضياء مخلّي منعه في <strong>الأسبوع التاني</strong> مش أول يوم:<br><br>• <strong>الخطوة 1 (أول 3–4 أيام):</strong> لو لسه بادئة، سيبي اللبن دلوقتي وركّزي على العيش بس لحد ما تتعودي. ولو بتشربيه مع قهوة أو نسكافيه قلّلي كميته للنص بس.<br>• <strong>الخطوة 2 (بديل المشروب الدافي):</strong> في نفس ميعاد كوباية اللبن، اعملي <strong>كاكاو بالماء مع سكر أو عسل</strong> أو <strong>مغات</strong> أو <strong>قهوة تركي سادة</strong> — المهم الكوباية الدافية تفضل في إيدك!<br>• <strong>الخطوة 3 (بديل الطعم الدسم):</strong> كل ما تشتاقي للجبنة البيضاء أو الزبادي، سيّحي <strong>جبنة شيدر أو جودا أو مثلثات أصلية</strong> على توست ردة محمص (أو قشطة بلدي وعسل). خلال 5 أيام بس اشتياقك للبن هيقل جداً!',
        followUps: ['جبنة صفراء', 'خطة 4 أسابيع', 'فطار', 'مغات ومشروبات']
      },
      {
        id: 'coach_bread',
        keywords: ['عيش', 'خبز', 'فينو', 'بلدي', 'مكرونه', 'بيتزا', 'معجنات', 'دقيق'],
        status: 'coach',
        badge: '💚 التدرّج مع العيش والمخبوزات',
        title: 'إزاي تبطّلي العيش البلدي والمكرونة من غير ما تجوعي؟',
        details: 'طبيعي جداً في الأول نحس إن الأكل «ملوش طعم من غير عيش»! امشي بالتدرّج ده:<br><br>• <strong>الخطوة 1 (خلي البديل جاهز):</strong> هاتي <strong>توست قمح كامل بالردة</strong> وحمّصيه في التوستر أو الطاسة بحتة زبدة بلدي؛ القرمشة والريحة هتخليكي تنسي العيش البلدي.<br>• <strong>الخطوة 2 (اشبعي في الغداء):</strong> زوّدي حصتك من <strong>الأرز المصري</strong> و<strong>البطاطس</strong> (مهروسة أو محمرة أو في الإير فراير) عشان متجوعيش وتجري على الفينو.<br>• <strong>الخطوة 3 (مفيش حرمان مفاجئ):</strong> ابدأي بتغيير وجبة الفطار أول يومين، وبعدها الغداء، وخلال أسبوع هتلاقي بطنك ارتاحت جداً من الانتفاخ!',
        followUps: ['توست بالردة', 'أرز', 'بطاطس', 'خريطة البدائل']
      },
      {
        id: 'coach_tea_soda',
        keywords: ['شاي', 'نسكافيه', 'قهوه بلبن', '3 في 1', 'بيبسي', 'صودا', 'غازيه', 'كولا'],
        status: 'coach',
        badge: '💚 تدرّج سهل للشاي والنسكافيه والصودا',
        title: 'تبطّلي الشاي الأحمر أو النسكافيه من غير صداع!',
        details: 'تبطيل الكافيين فجأة ممكن يعمل صداع وزعل، فخلّينا أذكى منه:<br><br>• <strong>الخطوة 1 (تخفيف 3 أيام):</strong> لو بتشربي 3 كوبايات شاي أو نسكافيه في اليوم، نزّليهم لكوباية واحدة بس أول 3 أيام.<br>• <strong>الخطوة 2 (البديل اللي يضبط الدماغ):</strong> انقلي لـ <strong>قهوة تركي سادة</strong> (بتدي نفس التركيز من غير تعب الشاي والنسكافيه) أو <strong>شاي أخضر</strong> على فترات.<br>• <strong>الخطوة 3 (بعد الأكل):</strong> كوباية <strong>ينسون أو نعناع دافي</strong> بتعمل نفس مفعول كوباية الشاي بعد الغداء وبتريّح القولون. ولو مدمنة بيبسي بدّليه بـ <strong>عصير قصب أو رمان مصفّى ساقع</strong>!',
        followUps: ['قهوة وكاكاو', 'أعشاب ومغات', 'شاي أخضر']
      },
      {
        id: 'coach_poultry',
        keywords: ['فراخ', 'دجاج', 'بيض', 'بانيه', 'بط', 'دواجن'],
        status: 'coach',
        badge: '💚 تدرّج سهل مع الفراخ والبيض',
        title: 'إزاي تستغني عن الفراخ والبيض بسهولة؟',
        details: 'أغلب البيوت المصرية معتمدة على الفراخ والبيض يومياً، فعشان كده منعهم متأجل لـ <strong>الأسبوع التالت</strong> في خطة التدرّج:<br><br>• <strong>الخطوة 1 (فطار مشبع بدل البيض):</strong> جرّبي توست بالردة + <strong>جبنة شيدر سايحة وزيتون</strong>، أو <strong>بطاطس مسلوقة بزبدة بلدي</strong> — بتشبّع أكتر بكتير!<br>• <strong>الخطوة 2 (توزيع ذكي للأسبوع):</strong> افتكري إنك أصلاً عندك 4 أيام «يوم لأ» بدون بروتين حيواني، فمحتاجة بس 3 وجبات في الأسبوع.<br>• <strong>الخطوة 3 (التنويع):</strong> نوّعي الـ 3 مرات بين <strong>سمك بحري مشوي (أو تونة)، حمام، كبدة بسمن بلدي، ولحمة ضاني أو كندوز مسلوقة كويس</strong>.',
        followUps: ['يوم آه ويوم لأ', 'أنواع اللحوم', 'تونة', 'فطار']
      },
      {
        id: 'coach_sweets',
        keywords: ['حلويات', 'كنافه', 'بسبوسه', 'كيك', 'شوكولاته', 'سكر', 'مسكر', 'جاتوه', 'بسكويت'],
        status: 'coach',
        badge: '💚 خبر يفرحك في الحلويات!',
        title: 'مش مضطرة تحرمي نفسك من الحلو في الطيبات!',
        details: 'الجميل إن النظام سايبلك بدائل حلوة كتير فمش هتحسي بحرمان:<br><br>• <strong>الحلو اليومي السريع:</strong> <strong>3–6 تمرات</strong>، أو توست بالردة مع <strong>قشطة بلدي وعسل نحل</strong>، أو <strong>حلاوة طحينية غامقة</strong>.<br>• <strong>وقت اشتياق الشوكولاتة:</strong> ملعقة <strong>نوتيلا</strong> على توست محمص أو قطعة صغيرة شوكولاتة عادية (على فترات).<br>• <strong>وقت اشتياق الشرقي:</strong> قطعة <strong>بسبوسة جاهزة</strong> (بدون حليب وبيض) على فترات متباعدة.<br>⚠️ <strong>تنبيه طبي:</strong> لو عندك سكري، راجعي طبيبك الأول في كمية التمر والعسل والحلويات.',
        followUps: ['بسبوسة وشوكولاتة', 'عسل ونوتيلا', 'سناكس']
      },
      {
        id: 'coach_beans_veggies',
        keywords: ['فول', 'طعميه', 'سلطه', 'ملوخيه', 'خيار', 'طماطم', 'بقوليات', 'خضار'],
        status: 'coach',
        badge: '💚 تدرّج الفول والسلطة والورقيات',
        title: 'إزاي تتعودي من غير فول وسلطة خضراء؟',
        details: 'دول آخر حاجة بتتمنع في <strong>الأسبوع الرابع</strong> عشان متضغطيش على نفسك من الأول:<br><br>• <strong>بدل الفول والطعمية الصبح:</strong> بطاطس مهروسة بزبدة بلدي أو زيت زيتون + توست بالردة وزيتون.<br>• <strong>بدل الملوخية والسلطة في الغداء:</strong> شوربة عظام دافية بخل قصب مع الأرز، وعلى فترات <strong>قلقاس أو كوسة أو بامية</strong> مطبوخين بدون بصل أو سلق.',
        followUps: ['كوسة وقلقاس', 'شوربة عظام', 'خطة 4 أسابيع']
      }
    ];

    function hasStruggleIntent(cleanText) {
      return STRUGGLE_TRIGGERS.some((t) => cleanText.includes(t));
    }

    function buildStruggleResponse(searchReady, kbMatches) {
      if (kbMatches.length === 1 && kbMatches[0].type === 'food' && kbMatches[0].status === 'allowed') {
        const item = kbMatches[0];
        return [{
          status: 'allowed',
          badge: '😄 خبر حلو أوي ليكي!',
          title: `ومين قالك تبطّلي «${item.title}»؟ دي معانا!`,
          details: `اطمّني تماماً يا ستي، الصنف ده <strong>مسموح في نظام الطيبات</strong> ومش محتاجة تبطّليه خالص!<br><br>${item.details}`,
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

      if (kbMatches.length > 0 && kbMatches[0].type === 'food') {
        const item = kbMatches[0];
        return [{
          status: 'coach',
          badge: '💚 خديها بالتدريج ولا تضغطي على نفسك',
          title: `بخصوص «${item.title}».. نعمل إيه؟`,
          details: `متزعليش نفسك خالص، التغيير بياخد أيام عشان الجسم والعادة يهدوا. ${item.details}<br><br>💡 <strong>نصيحة التدرّج:</strong> امشي على <strong>خطة الـ 4 أسابيع</strong> (أنتي حالياً على الأسبوع ${userState.week})، وجهّزي البديل المسموح قدامك قبل ما تجوعي عشان متضعفيش!`,
          followUps: ['خطة 4 أسابيع', 'خريطة البدائل', 'أتغدى إيه؟']
        }];
      }

      return [{
        status: 'coach',
        badge: '💚 أنا معاكي.. خطوة بخطوة!',
        title: 'طبيعي جداً تحسي بصعوبة في الأول — خديها بالتدريج!',
        details: `مفيش حد بيقلب أكله 100% في يوم وليلة من غير ما يتعب! عشان كده أريح طريقة هي <strong>خطة الـ 4 أسابيع</strong> (أنتي دلوقتي مختارة <strong>الأسبوع ${userState.week}</strong>):<br><br>• <strong>الأسبوع 1:</strong> بدّلي العيش والمكرونة بس بـ (توست ردة، أرز، بطاطس).<br>• <strong>الأسبوع 2:</strong> بدّلي اللبن والجبنة البيضاء بالأجبان الصفراء.<br>• <strong>الأسبوع 3:</strong> بدّلي الفراخ والبيض بـ «يوم آه ويوم لأ».<br>• <strong>الأسبوع 4:</strong> امنعي البقوليات والورقيات وثبّتي الصيام.<br><br>قوليلي إيه أكتر أكلة أو مشروب صعب تبطّليه دلوقتي وهعملك ليه خطة تدرّج مخصوصة! 🌿`,
        followUps: ['مش عارفة أبطل اللبن', 'صعب أبطل العيش', 'مدمنة شاي ونسكافيه', 'خريطة البدائل']
      }];
    }

    // 5) تخصيص الردود الديناميكية حسب اليوم والأسبوع
    function buildDynamicCard(item) {
      const isProtein = userState.dayType === 'protein';
      if (item.type === 'dynamic_lunch') {
        if (isProtein) {
          return {
            ...item,
            badge: '🥩 غداء «يوم آه» (بروتين)',
            title: 'اختار غداك النهارده (يوم بروتين):',
            details: 'بما إنك مختار فوق <strong>«يوم آه»</strong>، دول أحلى اختيارات للغداء (2–3 أصناف بدون بصل/ثوم):<br>• أرز أبيض + لحم ضاني مشوي أو مسلوق + شوربة بملعقة خل قصب.<br>• أرز أبيض + سمك بحري مشوي (سردين، ماكريل، قاروص).<br>• حمام مشوي أو كبدة متشوحة بسمنة بلدي وملح + بطاطس محمرة.<br>• أو لحم كندوز مسلوق كويس جداً (Well Done) ومحمر (مرة واحدة أسبوعياً).',
            followUps: ['فتة طيبات', 'كبدة إسكندراني', 'تونة']
          };
        }
        return {
          ...item,
          badge: '🌿 غداء «يوم لأ» (راحة من البروتين)',
          title: 'اختار غداك النهارده (يوم راحة):',
          details: 'بما إنك مختار فوق <strong>«يوم لأ»</strong>، نريّح المعدة والكلى النهارده بأكلات خفيفة (بدون بروتين حيواني):<br>• أرز أبيض أو حبة وحبة + شوربة عظام بملعقة خل قصب + بطاطس محمرة.<br>• أرز أبيض + قلقاس مطبوخ بالشوربة فقط (بدون سلق أو بصل/ثوم).<br>• أرز أبيض + كوسة أو بامية مطبوخة (بدون بصل/ثوم) + بطاطس مشوية.<br>• بطاطس مهروسة بسمنة بلدي + توست بالردة + جبنة شيدر.',
          followUps: ['قلقاس وكوسة', 'شوربة عظام', 'أرز معمر']
        };
      }

      if (item.type === 'dynamic_day') {
        const lunchText = isProtein
          ? 'أرز أبيض (بدون بصل/ثوم) + لحم ضاني أو سمك بحري مشوي + شوربة بملعقة خل قصب.'
          : 'أرز أبيض أو حبة وحبة + شوربة عظام بملعقة خل قصب + بطاطس محمرة أو كوسة/قلقاس بدون سلق.';
        return {
          ...item,
          badge: isProtein ? '🌞 يومك الكامل («يوم آه» بروتين)' : '🌞 يومك الكامل («يوم لأ» راحة)',
          title: isProtein ? 'نظام يوم كامل — يوم بروتين' : 'نظام يوم كامل — يوم راحة',
          details: `• <strong>الفطار (عند الجوع الحقيقي):</strong> توست بالردة + جبنة شيدر أو زيت زيتون وزعتر + 3 تمرات.<br>• <strong>الغداء:</strong> ${lunchText}<br>• <strong>سناك (لو جعت):</strong> 3–6 تمرات أو تفاحة مقشّرة أو شيبسي بيتي بالملح.<br>• <strong>العشاء (خفيف):</strong> توست بالردة + زبدة وعسل نحل أو جبنة جودا، والتوقف قبل الشبع (قاعدة 80%).`,
          followUps: ['أسبوع كامل', 'سناكس', 'قواعد النظام']
        };
      }

      if (item.type === 'dynamic_week') {
        const weekNotes = {
          1: '<strong>أنت حالياً في الأسبوع 1:</strong> هدفك توقف الدقيق الأبيض والعيش والمكرونة، وتعتمد على الأرز والبطاطس وتوست الردة.',
          2: '<strong>أنت حالياً في الأسبوع 2:</strong> هدفك توقف الحليب والزبادي والجبنة البيضاء والقريش، وتبدّلهم بالأجبان الصفراء.',
          3: '<strong>أنت حالياً في الأسبوع 3:</strong> هدفك توقف الفراخ والبيض، وتطبّق قاعدة «يوم آه ويوم لأ» باللحم والسمك والحمام.',
          4: '<strong>أنت حالياً في الأسبوع 4:</strong> هدفك توقف الورقيات والبقوليات، وتثبّت الصيام وخل القصب.'
        };
        return {
          ...item,
          badge: `📅 خطة البداية (أنت في الأسبوع ${userState.week})`,
          title: 'خطة التدرّج في 4 أسابيع',
          details: `${weekNotes[userState.week]}<br><br>• <strong>الأسبوع 1:</strong> ودّع الدقيق والعيش ➔ أرز، بطاطس، توست ردة.<br>• <strong>الأسبوع 2:</strong> ودّع الحليب والزبادي ➔ أجبان صفراء.<br>• <strong>الأسبوع 3:</strong> ودّع الفراخ والبيض ➔ يوم آه ويوم لأ.<br>• <strong>الأسبوع 4:</strong> ودّع الورقيات والبقوليات ➔ ثبّت الصيام.`,
          followUps: ['خريطة البدائل', 'نظام يوم كامل', 'مش عارفة أبطل اللبن']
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
          ${text.replace(/</g, '&lt;').replace(/>/g, '&gt;')}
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
              <button type="button" data-suggest="${s}" class="inline-suggest-btn text-[11px] font-bold bg-white/90 border border-stone-200 hover:bg-emerald-900 hover:text-white hover:border-emerald-900 text-stone-700 px-2.5 py-1 rounded-full transition-colors cursor-pointer">
                ${s}
              </button>
            `).join('')}
          </div>`
        : '';

      const div = document.createElement('div');
      div.className = `tayyib-msg-item border rounded-2xl rounded-tr-sm p-3.5 shadow-sm space-y-1.5 ${styles[item.status] || styles.info}`;
      div.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <span class="inline-block text-[11px] font-extrabold px-2.5 py-0.5 rounded-full ${badgeStyles[item.status] || badgeStyles.info}">
            ${item.badge || '🌿 طيّب بيقولك:'}
          </span>
          <div class="flex items-center gap-0.5 shrink-0">
            <button type="button" class="copy-reply-btn inline-flex items-center gap-1 px-1.5 py-1 rounded-lg hover:bg-black/5 opacity-75 hover:opacity-100 transition-all cursor-pointer text-[10px] font-bold" title="نسخ الرد لمشاركته">
              <i data-lucide="copy" class="w-3.5 h-3.5"></i>
              <span class="copy-label hidden">تم النسخ</span>
            </button>
            <button type="button" class="replay-voice-btn p-1 rounded-lg hover:bg-black/5 opacity-75 hover:opacity-100 transition-opacity cursor-pointer" title="اسمع الرد بصوت طيّب">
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
        '🌿 نظام الطيبات — رد «طيّب»',
        item.badge || '',
        item.title ? `📌 ${item.title}` : '',
        '',
        htmlToShareText(item.details || ''),
        '',
        '🔗 الدليل التفاعلي: https://eltaybat-guide.web.app'
      ].filter((line, i, arr) => !(line === '' && arr[i - 1] === '')).join('\n');

      const copyBtn = div.querySelector('.copy-reply-btn');
      const copyLabel = div.querySelector('.copy-label');
      copyBtn.addEventListener('click', async () => {
        const ok = await copyTextToClipboard(shareText);
        if (ok) {
          copyBtn.classList.add('text-emerald-700', 'bg-emerald-100/80', 'opacity-100');
          copyLabel.classList.remove('hidden');
          const iconEl = copyBtn.querySelector('svg, i');
          if (iconEl) {
            copyBtn.innerHTML = '<i data-lucide="check" class="w-3.5 h-3.5"></i><span class="copy-label">تم النسخ!</span>';
            if (window.lucide) window.lucide.createIcons();
          }
          showModeToast('تم نسخ الرد! جاهز تبعتيه للي تحبيه 📋💚');
          setTimeout(() => {
            copyBtn.classList.remove('text-emerald-700', 'bg-emerald-100/80', 'opacity-100');
            copyBtn.innerHTML = '<i data-lucide="copy" class="w-3.5 h-3.5"></i><span class="copy-label hidden">تم النسخ</span>';
            if (window.lucide) window.lucide.createIcons();
          }, 1800);
        } else {
          showModeToast('معلش تعذّر النسخ التلقائي على المتصفح ده');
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

    // زرار مسح المحادثة بضغطتين (تأكيد ناعم بدون نافذة منبثقة مزعجة)
    let clearConfirmArmed = false;
    let clearConfirmTimer = null;
    if (chatClear) {
      chatClear.addEventListener('click', () => {
        if (!chatHistory.length && !chatMessages.querySelector('.tayyib-msg-item')) {
          showModeToast('المحادثة فاضية أصلاً يا غالي ✨');
          return;
        }
        if (!clearConfirmArmed) {
          clearConfirmArmed = true;
          chatClear.classList.add('bg-rose-600', 'text-white');
          showModeToast('اضغطي على سلة المسح مرة تانية لتأكيد مسح المحادثة 🗑️');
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
        showModeToast('تم مسح المحادثة.. يلا نبدأ على نضافة! ✨');
      });
    }

    function showWelcomeIfEmpty() {
      if (chatHistory.length > 0) return;
      if (chatMessages.querySelector('.tayyib-msg-item')) return;
      const welcomeEl = appendBotCard({
        status: 'coach',
        badge: '🌿 أهلاً بيك في نظام الطيبات',
        title: 'أنا «طيّب» — رفيقك الذكي في الطيبات!',
        details: 'اختار من فوق يومك (<strong>يوم آه</strong> وللا <strong>يوم لأ</strong>)، واسألني عن أكلة أو أكلتين سوا، أو قولي <strong>إيه اللي صعب تبطّله</strong> وهعملك ليه خطة تدرّج مريحة — ومحادثتنا محفوظة ليك دايماً!',
        followUps: ['أتغدى إيه؟', 'مش عارفة أبطل اللبن', 'نظام يوم كامل', 'خريطة البدائل']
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

    // 7) محرك البحث الذكي (يدعم أكتر من صنف + التدرج الإنساني)
    function expandWordVariants(word) {
      const set = new Set([word]);
      if (word.startsWith('وال') && word.length > 4) set.add(word.slice(3));
      if (word.startsWith('بال') && word.length > 4) set.add(word.slice(3));
      if (word.startsWith('ال') && word.length > 3) set.add(word.slice(2));
      if (word.startsWith('و') && word.length > 3) set.add(word.slice(1));
      if (word.startsWith('ب') && word.length > 3) set.add(word.slice(1));
      return Array.from(set);
    }

    function findMatches(searchReady) {
      const rawWords = searchReady.split(' ').filter(Boolean);
      const expandedWords = new Set();
      rawWords.forEach((w) => expandWordVariants(w).forEach((v) => expandedWords.add(v)));

      const strippedSentence = rawWords
        .map((w) => (w.startsWith('ال') && w.length > 3 ? w.slice(2) : w))
        .join(' ');

      const candidates = [];

      for (const item of KB) {
        let bestKwScore = 0;
        let matchedKw = '';

        for (const kw of item.keywords || []) {
          const normKw = normalizeArabic(kw);
          if (!normKw) continue;
          const kwNoAl = normKw.startsWith('ال') && normKw.length > 3 ? normKw.slice(2) : normKw;
          let score = 0;

          if (searchReady === normKw || strippedSentence === kwNoAl) {
            score = 20 + normKw.length;
          } else if (normKw.includes(' ') && (searchReady.includes(normKw) || strippedSentence.includes(kwNoAl))) {
            score = 12 + normKw.length;
          } else if (expandedWords.has(normKw) || expandedWords.has(kwNoAl)) {
            score = 8 + normKw.length;
          } else if (kwNoAl.length >= 4 && (searchReady.includes(kwNoAl) || strippedSentence.includes(kwNoAl))) {
            score = 4 + kwNoAl.length;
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

      candidates.sort((a, b) => b.score - a.score);
      if (!candidates.length) return [];

      const selected = [candidates[0]];
      const usedTerms = [candidates[0].matchedKw];

      for (let i = 1; i < candidates.length && selected.length < 3; i++) {
        const cand = candidates[i];
        if (
          cand.item.type === 'food' &&
          candidates[0].item.type === 'food' &&
          cand.score >= 10 &&
          !usedTerms.some((t) => t.includes(cand.matchedKw) || cand.matchedKw.includes(t))
        ) {
          selected.push(cand);
          usedTerms.push(cand.matchedKw);
        }
      }

      return selected.map((c) => c.item);
    }

    async function handleQuery(rawText) {
      const clean = normalizeArabic(rawText);
      if (!clean) return;

      const userEl = appendUserMessage(rawText, true);

      const searchReady = clean
        .replace(/يا\s*(عسل|سكر|طيب|جميل|قمر|غالي|صديقي|حبيبي)/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      const matchedItems = findMatches(searchReady);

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

      if (matchedItems.length > 0) {
        let firstBotEl = null;
        matchedItems.forEach((item, idx) => {
          const el = appendBotCard(item, idx === 0, true);
          if (idx === 0) firstBotEl = el;
        });
        scrollToStartOfTurn(userEl, firstBotEl);
        return;
      }

      if (TAYYIB_AI_URL && TAYYIB_AI_URL.startsWith('http')) {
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
            body: JSON.stringify({ question: rawText })
          });
          const aiReply = await res.json();
          typingDiv.remove();

          if (!aiReply || aiReply.title === 'تعذّر الاتصال بـ Gemini' || /quota/i.test(aiReply.details || '')) {
            const fallbackEl = appendBotCard({
              status: 'info',
              badge: '🤔 طيّب بيقولك:',
              title: 'اختار الصنف أو النظام من هنا:',
              details: 'دوس على أي زرار تحت أو قولي إيه الأكلة اللي محيّراك وهجاوبك فوراً:',
              followUps: ['أتغدى إيه؟', 'مش عارفة أبطل اللبن', 'خريطة البدائل', 'كشري', 'توست بالردة']
            }, true, true);
            scrollToStartOfTurn(userEl, fallbackEl);
            return;
          }

          const aiEl = appendBotCard(aiReply, true, true);
          scrollToStartOfTurn(userEl, aiEl);
          return;
        } catch (_) {
          typingDiv.remove();
        }
      }

      const defaultEl = appendBotCard({
        status: 'info',
        badge: '🤔 طيّب بيقولك:',
        title: 'وضحلي أكتر يا غالي أو اختار من دول:',
        details: 'دوس على أي زرار تحت وهجاوبك فوراً من دليل نظام الطيبات:',
        followUps: ['أتغدى إيه؟', 'مش عارفة أبطل اللبن', 'خريطة البدائل', 'نظام يوم كامل', 'أسبوع كامل']
      }, true, true);
      scrollToStartOfTurn(userEl, defaultEl);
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
        try {
          rec.start();
          if (voiceStatus) {
            voiceStatus.classList.remove('hidden');
            voiceStatus.textContent = '🎙️ أنا سامعك... اتكلم دلوقتي';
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
          voiceStatus.textContent = 'معلش المايك لم يلتقط الصوت، جرّب تاني أو اكتب سؤالك.';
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
        const micEl = appendBotCard({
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
    console.log('✅ طيّب v4 جاهز (حفظ المحادثة + نسخ الردود + PWA)! عدد الكروت:', KB.length);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTayyib);
  } else {
    initTayyib();
  }
})();
