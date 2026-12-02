/**
 * ============================================================================
 * CIVIL KATTA EXAM ARENA — FRONTEND APPLICATION LOGIC (script.js)
 * ============================================================================
 */

(function () {
  'use strict';

  const CFG = window.APP_CONFIG || {};
  const STORAGE_KEY_LOCAL = 'ck_arena_auth_v1';
  const STORAGE_KEY_SESSION = 'ck_arena_auth_session_v1';
  const THEME_STORAGE_KEY = 'ck_arena_theme';
  const SOUND_STORAGE_KEY = 'ck_arena_sound';

  /* ==========================================================================
   * APPLICATION STATE
   * ======================================================================== */
  const state = {
    token: null,
    student: null,
    remember: true,
    theme: localStorage.getItem(THEME_STORAGE_KEY) || 'dark',
    soundEnabled: localStorage.getItem(SOUND_STORAGE_KEY) !== 'false',

    dashboardData: null,
    performanceData: null,

    // Auth timers
    pendingRegEmail: '',
    pendingResetEmail: '',
    otpTimerInterval: null,
    resendCooldownInterval: null,

    // Configurator state
    selectedCount: '10',

    // Active Exam state
    exam: null,
    lastSubmitPayload: null,
    lastResult: null,
    reviewFilter: 'all'
  };

  /* ==========================================================================
   * DOM REFERENCES
   * ======================================================================== */
  const $ = (id) => document.getElementById(id);

  const views = {
    auth: $('authView'),
    dashboard: $('dashboardView'),
    exam: $('examView'),
    results: $('resultsView'),
    performance: $('performanceView')
  };

  /* ==========================================================================
   * INITIALIZATION
   * ======================================================================== */
  document.addEventListener('DOMContentLoaded', () => {
    applyTheme(state.theme);
    updateSoundButton();
    applyBrandText();
    checkApiConfigured();
    bindEvents();
    restoreSessionAndBoot();
  });

  function applyBrandText() {
    const title = CFG.WEBSITE_NAME || 'Civil Katta Exam Arena';
    document.title = title;
    $('headerBrandTitle').textContent = title;
    $('authHeroTitle').textContent = title;
  }

  function isApiConfigured() {
    return (
      CFG.API_URL &&
      typeof CFG.API_URL === 'string' &&
      CFG.API_URL.startsWith('https://script.google.com/')
    );
  }

  function checkApiConfigured() {
    if (!isApiConfigured()) {
      $('apiConfigWarning').classList.remove('hidden');
    } else {
      $('apiConfigWarning').classList.add('hidden');
    }
  }

  /* ==========================================================================
   * EVENT BINDINGS
   * ======================================================================== */
  function bindEvents() {
    // Theme & Sound toggles
    $('themeToggleBtn').addEventListener('click', toggleTheme);
    $('authThemeToggleBtn').addEventListener('click', toggleTheme);
    $('soundToggleBtn').addEventListener('click', toggleSound);

    // Password eye toggles
    document.querySelectorAll('.pw-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = $(btn.dataset.target);
        if (!input) return;
        const isPw = input.type === 'password';
        input.type = isPw ? 'text' : 'password';
        btn.textContent = isPw ? '🙈' : '👁️';
      });
    });

    // Auth Tabs
    document.querySelectorAll('.auth-tab').forEach((tab) => {
      tab.addEventListener('click', () => switchAuthTab(tab.dataset.authTab));
    });
    $('goToForgotBtn').addEventListener('click', () => switchAuthTab('forgot'));

    // Password strength meter
    $('regPassword').addEventListener('input', updatePasswordStrength);

    // Login submit
    $('loginForm').addEventListener('submit', onLoginSubmit);

    // Registration steps
    $('registerDetailsForm').addEventListener('submit', onRegisterRequestOtp);
    $('registerOtpForm').addEventListener('submit', onVerifyRegistrationOtp);
    $('resendRegOtpBtn').addEventListener('click', onResendRegistrationOtp);
    $('backToRegDetailsBtn').addEventListener('click', () => {
      clearOtpTimers();
      $('registerOtpForm').classList.add('hidden');
      $('registerDetailsForm').classList.remove('hidden');
    });

    // Forgot Password steps
    $('forgotEmailForm').addEventListener('submit', onRequestResetOtp);
    $('forgotResetForm').addEventListener('submit', onResetPasswordSubmit);
    $('backToForgotEmailBtn').addEventListener('click', () => {
      $('forgotResetForm').classList.add('hidden');
      $('forgotEmailForm').classList.remove('hidden');
    });

    // Header navigation & logout
    $('brandHomeBtn').addEventListener('click', () => navigateProtected('dashboard'));
    $('navDashboardBtn').addEventListener('click', () => navigateProtected('dashboard'));
    $('navPerformanceBtn').addEventListener('click', () => navigateProtected('performance'));
    $('logoutBtn').addEventListener('click', onLogout);

    // Dashboard controls
    $('quickMixedQuizBtn').addEventListener('click', () => {
      startExam({ mode: 'mixed', subject: 'Mixed All Subjects', subtopic: 'ALL', count: state.selectedCount });
    });
    $('dashViewPerfBtn').addEventListener('click', () => navigateProtected('performance'));
    $('viewAllHistoryBtn').addEventListener('click', () => navigateProtected('performance'));

    $('examModeSelect').addEventListener('change', onConfiguratorChange);
    $('examSubjectSelect').addEventListener('change', () => {
      populateSubtopicSelect();
      updateMatchingCountBadge();
    });
    $('examSubtopicSelect').addEventListener('change', updateMatchingCountBadge);

    document.querySelectorAll('#questionCountPills .count-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        document.querySelectorAll('#questionCountPills .count-pill').forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        state.selectedCount = pill.dataset.count;
      });
    });

    $('startConfiguredExamBtn').addEventListener('click', () => {
      const mode = $('examModeSelect').value;
      const subject = $('examSubjectSelect').value;
      const subtopic = $('examSubtopicSelect').value;
      startExam({
        mode: mode,
        subject: mode === 'mixed' ? 'Mixed All Subjects' : subject,
        subtopic: mode === 'mixed' ? 'ALL' : subtopic,
        count: state.selectedCount
      });
    });

    // Exam navigation
    $('prevQuestionBtn').addEventListener('click', () => goToQuestion(state.exam.currentIndex - 1));
    $('nextQuestionBtn').addEventListener('click', () => goToQuestion(state.exam.currentIndex + 1));
    $('finishExamBtn').addEventListener('click', finishExam);
    $('quitExamBtn').addEventListener('click', quitExam);

    // Results actions
    $('retrySaveBtn').addEventListener('click', retrySaveAttempt);
    $('toggleReviewBtn').addEventListener('click', () => {
      const sec = $('reviewSection');
      sec.classList.toggle('hidden');
      if (!sec.classList.contains('hidden')) {
        sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
    $('retakeExamBtn').addEventListener('click', retakeLastExam);
    $('resultsPerfBtn').addEventListener('click', () => navigateProtected('performance'));
    $('resultsDashBtn').addEventListener('click', () => navigateProtected('dashboard'));

    document.querySelectorAll('#reviewFilters .filter-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        document.querySelectorAll('#reviewFilters .filter-pill').forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        state.reviewFilter = pill.dataset.filter;
        renderAnswerReview();
      });
    });

    // Performance view actions
    $('refreshPerfBtn').addEventListener('click', () => loadPerformanceView(true));
    $('perfBackDashBtn').addEventListener('click', () => navigateProtected('dashboard'));

    // Modal close
    $('closePastReviewBtn').addEventListener('click', closePastReviewModal);
    $('pastReviewBackdrop').addEventListener('click', closePastReviewModal);

    // Keyboard shortcuts during flashcard exam
    document.addEventListener('keydown', onExamKeyDown);

    // Warn on unload if exam in progress
    window.addEventListener('beforeunload', (e) => {
      if (state.exam && !state.exam.submitted) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
  }

  /* ==========================================================================
   * NETWORK / API LAYER (CORS-SAFE POST WITH JSON VERIFICATION)
   * ======================================================================== */
  async function apiPost(action, payload = {}, options = {}) {
    if (!isApiConfigured()) {
      throw new Error('Apps Script API_URL is not configured in config.js.');
    }

    const controller = new AbortController();
    const timeoutMs = CFG.REQUEST_TIMEOUT_MS || 25000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const body = Object.assign({ action: action }, payload);
      if (state.token && !body.token) {
        body.token = state.token;
      }

      // IMPORTANT: Use text/plain;charset=utf-8 to send a CORS simple request
      // without triggering an OPTIONS preflight that Apps Script cannot answer.
      // Never use mode: 'no-cors' so we always verify genuine server responses.
      const res = await fetch(CFG.API_URL, {
        method: 'POST',
        redirect: 'follow',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8'
        },
        body: JSON.stringify(body),
        signal: controller.signal
      });

      if (!res.ok) {
        throw new Error('Server returned HTTP ' + res.status);
      }

      const data = await res.json();
      if (!data || typeof data !== 'object') {
        throw new Error('Invalid JSON response from backend.');
      }

      if (data.authError && !options.skipAuthRedirect) {
        clearStoredAuth();
        state.token = null;
        state.student = null;
        state.exam = null;
        showView('auth');
        showToast(data.error || 'Session expired. Please sign in again.', 'warning');
      }

      return data;
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error('Request timed out. Please check your internet connection and try again.');
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  /* ==========================================================================
   * AUTHENTICATION & SESSION HANDLING
   * ======================================================================== */
  function saveAuth(token, student, remember) {
    state.token = token;
    state.student = student;
    state.remember = remember;
    const serialized = JSON.stringify({ token, student });
    if (remember) {
      localStorage.setItem(STORAGE_KEY_LOCAL, serialized);
      sessionStorage.removeItem(STORAGE_KEY_SESSION);
    } else {
      sessionStorage.setItem(STORAGE_KEY_SESSION, serialized);
      localStorage.removeItem(STORAGE_KEY_LOCAL);
    }
  }

  function loadStoredAuth() {
    const raw = sessionStorage.getItem(STORAGE_KEY_SESSION) || localStorage.getItem(STORAGE_KEY_LOCAL);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return parsed && parsed.token ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function clearStoredAuth() {
    localStorage.removeItem(STORAGE_KEY_LOCAL);
    sessionStorage.removeItem(STORAGE_KEY_SESSION);
  }

  async function restoreSessionAndBoot() {
    const stored = loadStoredAuth();
    if (!stored || !isApiConfigured()) {
      showView('auth');
      return;
    }

    state.token = stored.token;
    state.student = stored.student;
    setLoading(true, 'Verifying your session...');
    try {
      const res = await apiPost('validateSession', {}, { skipAuthRedirect: true });
      if (res.ok && res.student) {
        state.student = res.student;
        await loadDashboard();
      } else {
        clearStoredAuth();
        state.token = null;
        state.student = null;
        showView('auth');
      }
    } catch (err) {
      showView('auth');
      showToast('Could not verify saved session: ' + err.message, 'warning');
    } finally {
      setLoading(false);
    }
  }

  function switchAuthTab(tabName) {
    document.querySelectorAll('.auth-tab').forEach((t) => {
      t.classList.toggle('active', t.dataset.authTab === tabName);
    });
    $('loginForm').classList.toggle('hidden', tabName !== 'login');
    $('registerPanel').classList.toggle('hidden', tabName !== 'register');
    $('forgotPanel').classList.toggle('hidden', tabName !== 'forgot');
  }

  function updatePasswordStrength() {
    const pw = $('regPassword').value || '';
    const bar = $('regPwStrengthBar');
    const label = $('regPwStrengthLabel');
    let score = 0;
    if (pw.length >= 6) score += 1;
    if (pw.length >= 10) score += 1;
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
    if (/\d/.test(pw)) score += 1;
    if (/[^A-Za-z0-9]/.test(pw)) score += 1;

    const widths = ['0%', '25%', '45%', '70%', '88%', '100%'];
    const colors = ['transparent', '#ef4444', '#f59e0b', '#38bdf8', '#22c55e', '#10b981'];
    const texts = [
      'Use 6+ characters with numbers or symbols.',
      'Weak password — add numbers or uppercase letters.',
      'Fair password — a bit longer is safer.',
      'Good password strength.',
      'Strong password!',
      'Excellent password strength!'
    ];

    bar.style.width = widths[score];
    bar.style.backgroundColor = colors[score];
    label.textContent = texts[score];
  }

  async function onLoginSubmit(e) {
    e.preventDefault();
    const identifier = $('loginIdentifier').value.trim();
    const password = $('loginPassword').value;
    const remember = $('rememberSession').checked;

    if (!identifier || !password) {
      showToast('Please enter your Name/Email and Password.', 'warning');
      return;
    }

    setLoading(true, 'Signing you in...');
    try {
      const res = await apiPost('login', { identifier, password }, { skipAuthRedirect: true });
      if (!res.ok) {
        showToast(res.error || 'Login failed.', 'error');
        return;
      }

      saveAuth(res.token, res.student, remember);
      $('loginPassword').value = '';
      playSound('success');
      showToast('Welcome back, ' + res.student.name + '!', 'success');
      await loadDashboard();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function onRegisterRequestOtp(e) {
    e.preventDefault();
    const name = $('regName').value.trim();
    const email = $('regEmail').value.trim().toLowerCase();
    const password = $('regPassword').value;
    const confirmPassword = $('regConfirmPassword').value;

    if (password !== confirmPassword) {
      showToast('Passwords do not match.', 'error');
      return;
    }

    setLoading(true, 'Sending 6-digit OTP to your email...');
    try {
      const res = await apiPost('requestRegistrationOtp', {
        name,
        email,
        password,
        confirmPassword
      }, { skipAuthRedirect: true });

      if (!res.ok) {
        showToast(res.error || 'Could not send OTP.', 'error');
        return;
      }

      state.pendingRegEmail = email;
      $('regOtpTargetEmail').textContent = email;
      $('regOtpInput').value = '';
      $('registerDetailsForm').classList.add('hidden');
      $('registerOtpForm').classList.remove('hidden');
      startOtpCountdown(res.expiresInSeconds || 600);
      startResendCooldown(30);
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function onResendRegistrationOtp() {
    const name = $('regName').value.trim();
    const email = state.pendingRegEmail || $('regEmail').value.trim().toLowerCase();
    const password = $('regPassword').value;
    const confirmPassword = $('regConfirmPassword').value;

    setLoading(true, 'Resending verification OTP...');
    try {
      const res = await apiPost('requestRegistrationOtp', {
        name,
        email,
        password,
        confirmPassword
      }, { skipAuthRedirect: true });

      if (!res.ok) {
        showToast(res.error || 'Could not resend OTP.', 'error');
        return;
      }

      startOtpCountdown(res.expiresInSeconds || 600);
      startResendCooldown(30);
      showToast('Fresh OTP sent to ' + email, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function onVerifyRegistrationOtp(e) {
    e.preventDefault();
    const email = state.pendingRegEmail;
    const otp = $('regOtpInput').value.trim();

    if (!/^\d{6}$/.test(otp)) {
      showToast('Please enter the 6-digit numeric OTP.', 'warning');
      return;
    }

    setLoading(true, 'Verifying OTP & activating account...');
    try {
      const res = await apiPost('verifyRegistrationOtp', { email, otp }, { skipAuthRedirect: true });
      if (!res.ok) {
        showToast(res.error || 'OTP verification failed.', 'error');
        return;
      }

      clearOtpTimers();
      playSound('success');
      launchConfetti(65);
      showToast(res.message, 'success');

      // Reset registration panel and pre-fill login
      $('registerDetailsForm').reset();
      $('registerOtpForm').reset();
      $('registerOtpForm').classList.add('hidden');
      $('registerDetailsForm').classList.remove('hidden');
      $('loginIdentifier').value = email;
      switchAuthTab('login');
      $('loginPassword').focus();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function onRequestResetOtp(e) {
    e.preventDefault();
    const email = $('forgotEmail').value.trim().toLowerCase();

    setLoading(true, 'Sending password reset OTP...');
    try {
      const res = await apiPost('requestPasswordResetOtp', { email }, { skipAuthRedirect: true });
      if (!res.ok) {
        showToast(res.error || 'Could not send reset OTP.', 'error');
        return;
      }

      state.pendingResetEmail = email;
      $('resetOtpTargetEmail').textContent = email;
      $('forgotEmailForm').classList.add('hidden');
      $('forgotResetForm').classList.remove('hidden');
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function onResetPasswordSubmit(e) {
    e.preventDefault();
    const email = state.pendingResetEmail;
    const otp = $('resetOtpInput').value.trim();
    const newPassword = $('resetNewPassword').value;
    const confirmPassword = $('resetConfirmPassword').value;

    if (newPassword !== confirmPassword) {
      showToast('Passwords do not match.', 'error');
      return;
    }

    setLoading(true, 'Resetting password...');
    try {
      const res = await apiPost('resetPassword', {
        email,
        otp,
        newPassword,
        confirmPassword
      }, { skipAuthRedirect: true });

      if (!res.ok) {
        showToast(res.error || 'Password reset failed.', 'error');
        return;
      }

      playSound('success');
      showToast(res.message, 'success');
      $('forgotEmailForm').reset();
      $('forgotResetForm').reset();
      $('forgotResetForm').classList.add('hidden');
      $('forgotEmailForm').classList.remove('hidden');
      $('loginIdentifier').value = email;
      switchAuthTab('login');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function onLogout() {
    if (state.exam && !state.exam.submitted) {
      const ok = window.confirm('An exam is currently in progress. Exit and log out?');
      if (!ok) return;
      stopExamTimer();
      state.exam = null;
    }

    setLoading(true, 'Signing out...');
    try {
      await apiPost('logout', {}, { skipAuthRedirect: true });
    } catch (e) {
      // Proceed with local cleanup regardless
    } finally {
      clearStoredAuth();
      state.token = null;
      state.student = null;
      state.dashboardData = null;
      state.performanceData = null;
      setLoading(false);
      showView('auth');
      showToast('Signed out safely.', 'info');
    }
  }

  function clearOtpTimers() {
    if (state.otpTimerInterval) clearInterval(state.otpTimerInterval);
    if (state.resendCooldownInterval) clearInterval(state.resendCooldownInterval);
  }

  function startOtpCountdown(seconds) {
    if (state.otpTimerInterval) clearInterval(state.otpTimerInterval);
    let remaining = seconds;
    const el = $('regOtpCountdown');
    const tick = () => {
      const m = Math.floor(remaining / 60);
      const s = remaining % 60;
      el.textContent = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
      if (remaining <= 0) {
        clearInterval(state.otpTimerInterval);
        el.textContent = 'Expired';
      }
      remaining -= 1;
    };
    tick();
    state.otpTimerInterval = setInterval(tick, 1000);
  }

  function startResendCooldown(seconds) {
    if (state.resendCooldownInterval) clearInterval(state.resendCooldownInterval);
    const btn = $('resendRegOtpBtn');
    let remaining = seconds;
    const tick = () => {
      if (remaining <= 0) {
        clearInterval(state.resendCooldownInterval);
        btn.disabled = false;
        btn.textContent = 'Resend OTP';
        return;
      }
      btn.disabled = true;
      btn.textContent = 'Resend in ' + remaining + 's';
      remaining -= 1;
    };
    tick();
    state.resendCooldownInterval = setInterval(tick, 1000);
  }

  /* ==========================================================================
   * NAVIGATION & VIEW SWITCHING
   * ======================================================================== */
  function showView(name) {
    Object.keys(views).forEach((key) => {
      views[key].classList.toggle('hidden', key !== name);
    });

    const isAuthed = Boolean(state.token && state.student && name !== 'auth');
    $('appHeader').classList.toggle('hidden', !isAuthed);

    document.querySelectorAll('.nav-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.nav === name);
    });

    if (state.student) {
      $('headerStudentName').textContent = state.student.name;
      $('headerStudentAvatar').textContent = (state.student.name || 'S').charAt(0).toUpperCase();
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function navigateProtected(target) {
    if (!state.token) {
      showView('auth');
      return;
    }

    if (state.exam && !state.exam.submitted && target !== 'exam') {
      const confirmLeave = window.confirm('Leave the active flashcard exam? Unsubmitted progress will be lost.');
      if (!confirmLeave) return;
      stopExamTimer();
      state.exam = null;
    }

    if (target === 'dashboard') {
      await loadDashboard();
    } else if (target === 'performance') {
      await loadPerformanceView(false);
    }
  }

  /* ==========================================================================
   * DASHBOARD RENDERING
   * ======================================================================== */
  async function loadDashboard() {
    setLoading(true, 'Loading Arena Dashboard...');
    try {
      const res = await apiPost('getDashboard');
      if (!res.ok) {
        showToast(res.error || 'Failed to load dashboard.', 'error');
        return;
      }

      state.dashboardData = res;
      state.student = res.student;
      renderDashboard(res);
      showView('dashboard');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  function renderDashboard(data) {
    const stats = data.stats || {};
    $('dashStudentName').textContent = data.student.name;

    // XP & Level
    const xp = stats.xp || 0;
    const level = stats.level || 1;
    const xpIntoLevel = xp % 250;
    const pct = Math.min(100, Math.round((xpIntoLevel / 250) * 100));

    $('headerLevelBadge').textContent = 'Lv. ' + level;
    $('headerXpBadge').textContent = xp + ' XP';
    $('dashLevelTitle').textContent = 'Level ' + level + ' Aspirant';
    $('dashXpProgressText').textContent = xpIntoLevel + ' / 250 XP to Level ' + (level + 1);
    $('dashXpBar').style.width = pct + '%';

    // KPI Cards
    $('statTotalQuestions').textContent = data.totalQuestions || 0;
    $('statExamsAttempted').textContent = stats.examsAttempted || 0;
    $('statBestScore').textContent = (stats.bestPercentage || 0) + '%';
    $('statAverageScore').textContent = (stats.averagePercentage || 0) + '%';

    const recent = data.recentAttempts || [];
    if (recent.length > 0) {
      const latest = recent[0];
      $('statRecentPerf').textContent = latest.percentage + '% (' + latest.subject + ')';
    } else {
      $('statRecentPerf').textContent = 'No attempts yet';
    }

    // Configurator dropdowns
    populateSubjectSelect(data.subjects || []);
    onConfiguratorChange();

    // 9 Subject Cards
    renderSubjectCards(data.subjects || []);

    // Recent Activity
    renderRecentAttempts(recent);
  }

  function populateSubjectSelect(subjects) {
    const select = $('examSubjectSelect');
    const prev = select.value;
    select.innerHTML = '';

    subjects.forEach((subj) => {
      const opt = document.createElement('option');
      opt.value = subj.name;
      opt.textContent = subj.name + ' (' + subj.count + ')';
      select.appendChild(opt);
    });

    if (prev && Array.from(select.options).some((o) => o.value === prev)) {
      select.value = prev;
    }
    populateSubtopicSelect();
  }

  function populateSubtopicSelect() {
    const subSelect = $('examSubtopicSelect');
    const selectedSubject = $('examSubjectSelect').value;
    const subjects = (state.dashboardData && state.dashboardData.subjects) || [];
    const entry = subjects.find((s) => s.name === selectedSubject);

    subSelect.innerHTML = '';
    const allOpt = document.createElement('option');
    allOpt.value = 'ALL';
    allOpt.textContent = 'All Subtopics (' + (entry ? entry.count : 0) + ')';
    subSelect.appendChild(allOpt);

    if (entry && Array.isArray(entry.subtopics)) {
      entry.subtopics.forEach((st) => {
        const opt = document.createElement('option');
        opt.value = st.name;
        opt.textContent = st.name + ' (' + st.count + ')';
        subSelect.appendChild(opt);
      });
    }
  }

  function onConfiguratorChange() {
    const isMixed = $('examModeSelect').value === 'mixed';
    $('subjectSelectGroup').classList.toggle('hidden', isMixed);
    $('subtopicSelectGroup').classList.toggle('hidden', isMixed);
    updateMatchingCountBadge();
  }

  function updateMatchingCountBadge() {
    if (!state.dashboardData) return;
    const mode = $('examModeSelect').value;
    let count = 0;

    if (mode === 'mixed') {
      count = state.dashboardData.totalQuestions || 0;
    } else {
      const subjName = $('examSubjectSelect').value;
      const stName = $('examSubtopicSelect').value;
      const subj = (state.dashboardData.subjects || []).find((s) => s.name === subjName);
      if (subj) {
        if (stName === 'ALL') {
          count = subj.count;
        } else {
          const st = (subj.subtopics || []).find((x) => x.name === stName);
          count = st ? st.count : 0;
        }
      }
    }

    $('matchingQuestionBadge').textContent = count + ' matching question' + (count === 1 ? '' : 's');
  }

  function renderSubjectCards(subjects) {
    const grid = $('subjectsGrid');
    grid.innerHTML = '';

    const themeMap = {};
    (CFG.SUBJECTS || []).forEach((s) => {
      themeMap[s.name] = s;
    });

    subjects.forEach((subj) => {
      const meta = themeMap[subj.name] || {
        icon: '📘',
        subtitle: 'Competitive Exam Practice',
        gradient: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
        accent: '#3b82f6'
      };

      const card = document.createElement('div');
      card.className = 'subject-card';

      const subtopicOptionsHtml = [
        `<option value="ALL">All Subtopics (${subj.count})</option>`,
        ...(subj.subtopics || []).map(
          (st) => `<option value="${escapeAttr(st.name)}">${escapeHtml(st.name)} (${st.count})</option>`
        )
      ].join('');

      card.innerHTML = `
        <div class="subject-card-bar" style="background: ${meta.gradient};"></div>
        <div class="subject-card-top">
          <div class="subject-icon-box" style="background: ${meta.gradient};">${meta.icon}</div>
          <span class="subject-q-badge">${subj.count} Qs</span>
        </div>
        <div>
          <h3>${escapeHtml(subj.name)}</h3>
          <p>${escapeHtml(meta.subtitle)}</p>
        </div>
        <div class="subject-card-controls">
          <select class="subject-subtopic-select" aria-label="Subtopic for ${escapeAttr(subj.name)}">
            ${subtopicOptionsHtml}
          </select>
          <button type="button" class="btn btn-primary btn-block start-subj-btn" ${subj.count === 0 ? 'disabled' : ''}>
            ${subj.count === 0 ? 'No Questions Yet' : 'Start ' + escapeHtml(subj.name) + ' →'}
          </button>
        </div>
      `;

      const selectEl = card.querySelector('.subject-subtopic-select');
      const startBtn = card.querySelector('.start-subj-btn');

      startBtn.addEventListener('click', () => {
        startExam({
          mode: 'subject',
          subject: subj.name,
          subtopic: selectEl.value,
          count: state.selectedCount
        });
      });

      grid.appendChild(card);
    });
  }

  function renderRecentAttempts(attempts) {
    const container = $('recentAttemptsContainer');
    container.innerHTML = '';

    if (!attempts || attempts.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          No completed exams yet. Pick any subject above to launch your first flashcard challenge!
        </div>
      `;
      return;
    }

    attempts.forEach((att) => {
      const cls = att.percentage >= 75 ? 'score-high' : att.percentage >= 50 ? 'score-mid' : 'score-low';
      const row = document.createElement('div');
      row.className = 'recent-item';
      row.innerHTML = `
        <div>
          <strong>${escapeHtml(att.subject)}</strong>
          <span class="hint-text">${escapeHtml(att.subtopic)} • ${escapeHtml(att.date)} • ⏱️ ${escapeHtml(att.timeTaken)}</span>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <span class="recent-score-pill ${cls}">${att.score}/${att.totalQuestions} (${att.percentage}%)</span>
          <button type="button" class="btn btn-ghost btn-sm review-past-btn">Review</button>
        </div>
      `;
      row.querySelector('.review-past-btn').addEventListener('click', () => openPastAttemptReview(att.attemptId));
      container.appendChild(row);
    });
  }

  /* ==========================================================================
   * INTERACTIVE FLASHCARD EXAM ENGINE
   * ======================================================================== */
  async function startExam(params) {
    setLoading(true, 'Preparing your flashcard deck...');
    try {
      const res = await apiPost('getQuestions', {
        mode: params.mode,
        subject: params.subject,
        subtopic: params.subtopic,
        count: params.count
      });

      if (!res.ok) {
        showToast(res.error || 'Could not load questions.', 'error');
        return;
      }

      if (!res.questions || res.questions.length === 0) {
        showToast('No questions available for this selection.', 'warning');
        return;
      }

      stopExamTimer();
      state.exam = {
        params: params,
        attemptId: res.attemptId,
        subject: res.subject,
        subtopic: res.subtopic,
        questions: res.questions,
        currentIndex: 0,
        answers: {}, // { questionId: 'A'|'B'|'C'|'D' }
        locked: {},  // { questionId: true } prevents changing answers & duplicate scoring
        score: 0,
        streak: 0,
        bestStreak: 0,
        xpEarned: 0,
        badges: [],
        elapsedSeconds: 0,
        timerInterval: null,
        submitted: false
      };

      $('achievementBanner').classList.add('hidden');
      renderExamShell();
      startExamTimer();
      showView('exam');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  function startExamTimer() {
    stopExamTimer();
    const tick = () => {
      if (!state.exam) return;
      $('examHudTimer').textContent = formatSeconds(state.exam.elapsedSeconds);
      state.exam.elapsedSeconds += 1;
    };
    tick();
    state.exam.timerInterval = setInterval(tick, 1000);
  }

  function stopExamTimer() {
    if (state.exam && state.exam.timerInterval) {
      clearInterval(state.exam.timerInterval);
      state.exam.timerInterval = null;
    }
  }

  function renderExamShell() {
    const ex = state.exam;
    $('examHudSubject').textContent = ex.subject;
    $('examHudSubtopic').textContent = ex.subtopic;
    updateExamHud();
    renderQuestionPalette();
    renderCurrentFlashcard();
  }

  function updateExamHud() {
    const ex = state.exam;
    const total = ex.questions.length;
    const answeredCount = Object.keys(ex.locked).length;
    const progressPct = Math.round(((ex.currentIndex + 1) / total) * 100);

    $('examHudScore').textContent = ex.score + '/' + total;
    $('examHudStreak').textContent = ex.streak + 'x';
    $('examHudXp').textContent = '+' + ex.xpEarned + ' XP';
    $('examProgressLabel').textContent = 'Question ' + (ex.currentIndex + 1) + ' of ' + total;
    $('examAnsweredCountLabel').textContent = answeredCount + ' of ' + total + ' answered';
    $('examProgressBar').style.width = progressPct + '%';

    const streakWrap = $('examHudStreak').closest('.streak-pill');
    if (streakWrap) {
      streakWrap.classList.toggle('hot', ex.streak >= 3);
    }
  }

  function renderQuestionPalette() {
    const ex = state.exam;
    const palette = $('questionPalette');
    palette.innerHTML = '';

    ex.questions.forEach((q, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'palette-dot';
      btn.textContent = idx + 1;

      if (idx === ex.currentIndex) btn.classList.add('current');
      if (ex.locked[q.questionId]) {
        const isCorrect = ex.answers[q.questionId] === q.correctAnswer;
        btn.classList.add(isCorrect ? 'correct' : 'incorrect');
      }

      btn.addEventListener('click', () => goToQuestion(idx));
      palette.appendChild(btn);
    });
  }

  function renderCurrentFlashcard() {
    const ex = state.exam;
    const q = ex.questions[ex.currentIndex];
    const isAnswered = Boolean(ex.locked[q.questionId]);
    const selected = ex.answers[q.questionId] || '';

    // Re-trigger subtle card animation
    const card = $('flashcardCard');
    card.style.animation = 'none';
    void card.offsetWidth;
    card.style.animation = '';

    $('cardQuestionBadge').textContent = 'Question ' + (ex.currentIndex + 1) + ' • ' + q.subject;
    $('cardStatusBadge').textContent = isAnswered
      ? (selected === q.correctAnswer ? '✓ Answered Correctly' : '✕ Answered Incorrectly')
      : 'Tap an option below';

    $('cardQuestionText').textContent = q.question;

    // Render 4 options
    const grid = $('cardOptionsGrid');
    grid.innerHTML = '';

    ['A', 'B', 'C', 'D'].forEach((key) => {
      const optText = q.options[key];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option-btn';
      btn.disabled = isAnswered;

      if (isAnswered) {
        if (key === q.correctAnswer) {
          btn.classList.add('opt-correct');
        } else if (key === selected && selected !== q.correctAnswer) {
          btn.classList.add('opt-wrong');
        }
      }

      btn.innerHTML = `
        <span class="option-key">${key}</span>
        <span class="option-text">${escapeHtml(optText)}</span>
      `;

      btn.addEventListener('click', () => submitOptionSelection(key));
      grid.appendChild(btn);
    });

    // Render explanation & important points if answered
    const feedbackPanel = $('cardFeedbackPanel');
    if (isAnswered) {
      feedbackPanel.classList.remove('hidden');
      const isRight = selected === q.correctAnswer;
      const verdictEl = $('feedbackVerdict');
      verdictEl.className = 'feedback-verdict ' + (isRight ? 'verdict-correct' : 'verdict-wrong');
      verdictEl.textContent = isRight
        ? '✓ Correct Answer! Well done!'
        : '✕ Incorrect — Correct Answer is Option ' + q.correctAnswer + ': ' + q.options[q.correctAnswer];

      $('feedbackExplanationText').textContent = q.explanation || 'No additional explanation provided for this question.';
      renderImportantPoints($('feedbackPointsText'), q.importantPoints);
    } else {
      feedbackPanel.classList.add('hidden');
    }

    // Navigation buttons
    const isFirst = ex.currentIndex === 0;
    const isLast = ex.currentIndex === ex.questions.length - 1;
    $('prevQuestionBtn').disabled = isFirst;
    $('nextQuestionBtn').classList.toggle('hidden', isLast);
    $('finishExamBtn').classList.toggle('hidden', !isLast);
  }

  function renderImportantPoints(container, rawText) {
    const text = String(rawText || '').trim();
    if (!text) {
      container.textContent = 'Review key definitions, dates, and formulas related to this topic.';
      return;
    }

    const parts = text
      .split(/\s*\|\s*|\n+/)
      .map((p) => p.trim())
      .filter(Boolean);

    if (parts.length <= 1) {
      container.textContent = text;
      return;
    }

    const ul = document.createElement('ul');
    ul.className = 'points-list';
    parts.forEach((p) => {
      const li = document.createElement('li');
      li.textContent = p;
      ul.appendChild(li);
    });
    container.innerHTML = '';
    container.appendChild(ul);
  }

  function submitOptionSelection(optionKey) {
    const ex = state.exam;
    if (!ex || ex.submitted) return;

    const q = ex.questions[ex.currentIndex];
    // Hard guard: prevent changing submitted answers and duplicate scoring
    if (ex.locked[q.questionId]) {
      return;
    }

    ex.locked[q.questionId] = true;
    ex.answers[q.questionId] = optionKey;

    const isCorrect = optionKey === q.correctAnswer;
    if (isCorrect) {
      ex.score += 1;
      ex.streak += 1;
      if (ex.streak > ex.bestStreak) ex.bestStreak = ex.streak;
      const bonus = ex.streak >= 3 ? 5 : 0;
      ex.xpEarned += 10 + bonus;
      playSound('correct', ex.streak);
      checkLiveAchievements();
    } else {
      ex.streak = 0;
      playSound('wrong');
    }

    updateExamHud();
    renderQuestionPalette();
    renderCurrentFlashcard();
  }

  function checkLiveAchievements() {
    const ex = state.exam;
    const unlocked = [];

    if (ex.score === 1 && !ex.badges.includes('First Strike')) {
      unlocked.push({ name: 'First Strike', label: '🎯 Achievement Unlocked: First Strike!' });
    }
    if (ex.streak === 3 && !ex.badges.includes('3x Hot Streak')) {
      unlocked.push({ name: '3x Hot Streak', label: '🔥 3x Hot Streak! +5 Bonus XP per correct answer!' });
      launchConfetti(45);
    }
    if (ex.streak === 5 && !ex.badges.includes('5x Unstoppable')) {
      unlocked.push({ name: '5x Unstoppable', label: '⚡ 5x Unstoppable Streak! Keep dominating!' });
      launchConfetti(80);
    }
    if (ex.streak === 10 && !ex.badges.includes('10x Grandmaster')) {
      unlocked.push({ name: '10x Grandmaster', label: '👑 10x Grandmaster Streak! Incredible focus!' });
      launchConfetti(120);
    }

    if (unlocked.length > 0) {
      unlocked.forEach((b) => ex.badges.push(b.name));
      const banner = $('achievementBanner');
      banner.textContent = unlocked[unlocked.length - 1].label;
      banner.classList.remove('hidden');
    }
  }

  function goToQuestion(index) {
    const ex = state.exam;
    if (!ex) return;
    if (index < 0 || index >= ex.questions.length) return;
    ex.currentIndex = index;
    updateExamHud();
    renderQuestionPalette();
    renderCurrentFlashcard();
  }

  function onExamKeyDown(e) {
    if (!state.exam || views.exam.classList.contains('hidden')) return;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

    const key = e.key.toUpperCase();
    if (key === 'A' || key === '1') submitOptionSelection('A');
    else if (key === 'B' || key === '2') submitOptionSelection('B');
    else if (key === 'C' || key === '3') submitOptionSelection('C');
    else if (key === 'D' || key === '4') submitOptionSelection('D');
    else if (e.key === 'ArrowLeft') goToQuestion(state.exam.currentIndex - 1);
    else if (e.key === 'ArrowRight') {
      if (state.exam.currentIndex < state.exam.questions.length - 1) {
        goToQuestion(state.exam.currentIndex + 1);
      }
    }
  }

  function quitExam() {
    if (!state.exam) return;
    const ok = window.confirm('Exit this exam without saving? Your current progress will be discarded.');
    if (!ok) return;
    stopExamTimer();
    state.exam = null;
    loadDashboard();
  }

  async function finishExam() {
    const ex = state.exam;
    if (!ex || ex.submitted) return;

    const answeredCount = Object.keys(ex.locked).length;
    const total = ex.questions.length;
    if (answeredCount < total) {
      const proceed = window.confirm(
        'You have answered ' + answeredCount + ' out of ' + total + ' questions (' + (total - answeredCount) + ' unanswered). Submit exam now?'
      );
      if (!proceed) return;
    }

    stopExamTimer();
    ex.submitted = true;

    const timeTakenSeconds = Math.max(1, ex.elapsedSeconds);
    const responses = ex.questions.map((q) => ({
      questionId: q.questionId,
      selectedAnswer: ex.answers[q.questionId] || ''
    }));

    const submitPayload = {
      attemptId: ex.attemptId,
      subject: ex.subject,
      subtopic: ex.subtopic,
      timeTakenSeconds: timeTakenSeconds,
      responses: responses
    };

    state.lastSubmitPayload = submitPayload;
    await submitAndRenderResults(submitPayload);
  }

  async function submitAndRenderResults(submitPayload) {
    const ex = state.exam;
    // Compute local provisional breakdown for immediate display while server verifies & saves
    const total = ex.questions.length;
    let correct = 0;
    let incorrect = 0;
    let unanswered = 0;
    ex.questions.forEach((q) => {
      const sel = ex.answers[q.questionId] || '';
      if (!sel) unanswered += 1;
      else if (sel === q.correctAnswer) correct += 1;
      else incorrect += 1;
    });
    const pct = total > 0 ? Math.round(((correct / total) * 100) * 100) / 100 : 0;

    renderResultsScreen({
      score: correct,
      totalQuestions: total,
      correct: correct,
      incorrect: incorrect,
      unanswered: unanswered,
      percentage: pct,
      timeTaken: formatSeconds(submitPayload.timeTakenSeconds),
      badge: pct >= 90 ? 'Grandmaster' : pct >= 75 ? 'Exam Topper' : pct >= 60 ? 'Rising Warrior' : pct >= 40 ? 'Steady Learner' : 'Keep Practicing',
      badgesEarned: ex.badges.slice()
    });
    showView('results');

    const statusBanner = $('saveStatusBanner');
    const statusText = $('saveStatusText');
    const retryBtn = $('retrySaveBtn');

    statusBanner.className = 'save-status-banner';
    statusText.textContent = 'Saving verified attempt to Google Sheets...';
    retryBtn.classList.add('hidden');

    try {
      const res = await apiPost('submitExamAttempt', submitPayload);
      if (!res.ok) {
        statusBanner.className = 'save-status-banner error';
        statusText.textContent = 'Save failed: ' + (res.error || 'Unknown error');
        retryBtn.classList.remove('hidden');
        showToast('Result could not be saved: ' + res.error, 'error');
        return;
      }

      // Update UI with authoritative server-verified result
      const srv = res.result;
      state.lastResult = srv;
      renderResultsScreen({
        score: srv.score,
        totalQuestions: srv.totalQuestions,
        correct: srv.correct,
        incorrect: srv.incorrect,
        unanswered: srv.unanswered,
        percentage: srv.percentage,
        timeTaken: srv.timeTaken,
        badge: srv.badge,
        badgesEarned: ex.badges.slice()
      });

      statusBanner.className = 'save-status-banner saved';
      statusText.textContent = '✓ Saved & verified in Google Sheets (Attempt ' + srv.attemptId + ')';
      retryBtn.classList.add('hidden');

      playSound('finish');
      if (srv.percentage >= 50) {
        launchConfetti(110);
      }
      showToast('Exam attempt saved to your profile!', 'success');
    } catch (err) {
      statusBanner.className = 'save-status-banner error';
      statusText.textContent = 'Network error while saving: ' + err.message;
      retryBtn.classList.remove('hidden');
      showToast('Could not confirm save to Google Sheets. Click Retry Save.', 'error');
    }
  }

  async function retrySaveAttempt() {
    if (!state.lastSubmitPayload) return;
    await submitAndRenderResults(state.lastSubmitPayload);
  }

  function renderResultsScreen(summary) {
    $('resScore').textContent = summary.score + ' / ' + summary.totalQuestions;
    $('resAccuracy').textContent = summary.percentage + '%';
    $('resCorrect').textContent = summary.correct;
    $('resIncorrect').textContent = summary.incorrect;
    $('resUnanswered').textContent = summary.unanswered;
    $('resTimeTaken').textContent = summary.timeTaken;
    $('resultsBadgeText').textContent = summary.badge;

    let emoji = '💪';
    if (summary.percentage >= 90) emoji = '👑';
    else if (summary.percentage >= 75) emoji = '🏆';
    else if (summary.percentage >= 60) emoji = '🚀';
    else if (summary.percentage >= 40) emoji = '📘';
    $('resultsBadgeEmoji').textContent = emoji;

    const badgesRow = $('earnedBadgesRow');
    badgesRow.innerHTML = '';
    const extraBadges = summary.badgesEarned || [];
    if (summary.percentage === 100) extraBadges.push('100% Perfectionist');
    if (summary.unanswered === 0 && summary.totalQuestions >= 10) extraBadges.push('Full Attempt');

    Array.from(new Set(extraBadges)).forEach((b) => {
      const chip = document.createElement('span');
      chip.className = 'badge-chip';
      chip.textContent = '🏅 ' + b;
      badgesRow.appendChild(chip);
    });

    $('reviewSection').classList.add('hidden');
    state.reviewFilter = 'all';
    document.querySelectorAll('#reviewFilters .filter-pill').forEach((p) => {
      p.classList.toggle('active', p.dataset.filter === 'all');
    });
    renderAnswerReview();
  }

  function renderAnswerReview() {
    if (!state.exam) return;
    const ex = state.exam;
    const list = $('reviewList');
    list.innerHTML = '';

    const items = ex.questions
      .map((q, idx) => {
        const selected = ex.answers[q.questionId] || '';
        const status = !selected ? 'unanswered' : (selected === q.correctAnswer ? 'correct' : 'incorrect');
        return { q, idx: idx + 1, selected, status };
      })
      .filter((item) => state.reviewFilter === 'all' || item.status === state.reviewFilter);

    if (items.length === 0) {
      list.innerHTML = '<div class="empty-state">No questions match this filter.</div>';
      return;
    }

    items.forEach((item) => {
      const q = item.q;
      const badgeClass = item.status === 'correct' ? 'score-high' : item.status === 'incorrect' ? 'score-low' : 'score-mid';
      const badgeLabel = item.status === 'correct' ? '✓ Correct' : item.status === 'incorrect' ? '✕ Incorrect' : '• Unanswered';

      const selectedText = item.selected
        ? 'Option ' + item.selected + ': ' + q.options[item.selected]
        : 'Not answered';
      const correctText = 'Option ' + q.correctAnswer + ': ' + q.options[q.correctAnswer];

      const card = document.createElement('div');
      card.className = 'review-item';
      card.innerHTML = `
        <div class="review-item-head">
          <div>
            <span class="tag tag-subject">Q${item.idx} • ${escapeHtml(q.subject)}</span>
            <span class="tag tag-subtopic">${escapeHtml(q.subtopic)}</span>
          </div>
          <span class="recent-score-pill ${badgeClass}">${badgeLabel}</span>
        </div>
        <div class="review-q-text">${escapeHtml(q.question)}</div>
        <div class="review-answers-row">
          <div class="review-ans-box"><strong>Your Answer:</strong> ${escapeHtml(selectedText)}</div>
          <div class="review-ans-box"><strong>Correct Answer:</strong> ${escapeHtml(correctText)}</div>
        </div>
        <div class="feedback-box explanation-box" style="margin-bottom:8px;">
          <div class="feedback-box-title">💡 Explanation</div>
          <div class="feedback-box-body">${escapeHtml(q.explanation || '—')}</div>
        </div>
        <div class="feedback-box points-box">
          <div class="feedback-box-title">📌 Important Points</div>
          <div class="feedback-box-body">${escapeHtml(q.importantPoints || '—')}</div>
        </div>
      `;
      list.appendChild(card);
    });
  }

  function retakeLastExam() {
    if (!state.exam || !state.exam.params) {
      navigateProtected('dashboard');
      return;
    }
    const params = Object.assign({}, state.exam.params);
    state.exam = null;
    startExam(params);
  }

  /* ==========================================================================
   * STUDENT PERFORMANCE ANALYTICS PAGE
   * ======================================================================== */
  async function loadPerformanceView(forceRefresh) {
    setLoading(true, 'Loading your performance analytics...');
    try {
      const res = await apiPost('getPerformance');
      if (!res.ok) {
        showToast(res.error || 'Could not load performance data.', 'error');
        return;
      }

      state.performanceData = res;
      renderPerformanceView(res);
      showView('performance');
      if (forceRefresh) {
        showToast('Performance data updated.', 'info');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  function renderPerformanceView(data) {
    const s = data.summary || {};
    $('perfStudentName').textContent = (data.student && data.student.name) || 'Student';
    $('perfTotalExams').textContent = s.totalExams || 0;
    $('perfBestScore').textContent = (s.bestPercentage || 0) + '%';
    $('perfAvgScore').textContent = (s.averagePercentage || 0) + '%';
    $('perfOverallAcc').textContent = (s.overallAccuracy || 0) + '%';

    renderTrendChart(data.trend || []);
    renderSubjectPerformance(data.subjectPerformance || []);
    renderWeakTopics(data.weakTopics || []);
    renderExamHistoryTable(data.history || []);
  }

  function renderTrendChart(trend) {
    const container = $('trendChartContainer');
    container.innerHTML = '';

    if (!trend || trend.length === 0) {
      container.innerHTML = '<div class="empty-state">Complete at least 1 exam to visualize your score improvement over time.</div>';
      return;
    }

    const width = Math.max(560, trend.length * 76);
    const height = 230;
    const padL = 44;
    const padR = 24;
    const padT = 22;
    const padB = 38;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const points = trend.map((pt, i) => {
      const x = trend.length === 1 ? padL + plotW / 2 : padL + (i / (trend.length - 1)) * plotW;
      const y = padT + plotH - (Math.max(0, Math.min(100, pt.percentage)) / 100) * plotH;
      return { x, y, pt };
    });

    const linePath = points.map((p, idx) => (idx === 0 ? 'M' : 'L') + p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ');
    const areaPath =
      linePath +
      ' L' + points[points.length - 1].x.toFixed(1) + ',' + (padT + plotH) +
      ' L' + points[0].x.toFixed(1) + ',' + (padT + plotH) + ' Z';

    const gridLines = [0, 25, 50, 75, 100]
      .map((val) => {
        const y = padT + plotH - (val / 100) * plotH;
        return `
          <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="rgba(148,163,184,0.2)" stroke-dasharray="4 4" />
          <text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="#94a3b8" font-size="11" font-family="JetBrains Mono, monospace">${val}%</text>
        `;
      })
      .join('');

    const dots = points
      .map((p, idx) => `
        <g>
          <circle cx="${p.x}" cy="${p.y}" r="6" fill="#38bdf8" stroke="#0f172a" stroke-width="2">
            <title>Exam #${idx + 1}: ${escapeHtml(p.pt.subject)} — ${p.pt.percentage}% (${p.pt.score}/${p.pt.totalQuestions})</title>
          </circle>
          <text x="${p.x}" y="${p.y - 11}" text-anchor="middle" fill="#e2e8f0" font-size="11" font-weight="700" font-family="JetBrains Mono, monospace">${p.pt.percentage}%</text>
          <text x="${p.x}" y="${padT + plotH + 20}" text-anchor="middle" fill="#94a3b8" font-size="11">#${idx + 1}</text>
        </g>
      `)
      .join('');

    container.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}" style="min-width:${width}px;">
        <defs>
          <linearGradient id="trendAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.4" />
            <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.02" />
          </linearGradient>
        </defs>
        ${gridLines}
        <path d="${areaPath}" fill="url(#trendAreaGrad)" />
        <path d="${linePath}" fill="none" stroke="#38bdf8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
        ${dots}
      </svg>
    `;
  }

  function renderSubjectPerformance(items) {
    const container = $('subjectPerformanceList');
    container.innerHTML = '';

    if (!items.length) {
      container.innerHTML = '<div class="empty-state">No subject data available yet.</div>';
      return;
    }

    items.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'subj-perf-row';
      row.innerHTML = `
        <div class="subj-perf-head">
          <span>${escapeHtml(item.subject)}</span>
          <span class="mono">${item.questionsAnswered > 0 ? item.accuracy + '% (' + item.correct + '/' + item.questionsAnswered + ')' : 'Not attempted'}</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${item.accuracy}%;"></div>
        </div>
      `;
      container.appendChild(row);
    });
  }

  function renderWeakTopics(topics) {
    const container = $('weakTopicsList');
    container.innerHTML = '';

    if (!topics || topics.length === 0) {
      container.innerHTML = '<div class="empty-state">Great job! No weak topics below 70% accuracy detected yet.</div>';
      return;
    }

    topics.forEach((topic) => {
      const card = document.createElement('div');
      card.className = 'weak-topic-card';
      card.innerHTML = `
        <div>
          <strong>${escapeHtml(topic.subtopic)}</strong>
          <div class="hint-text">${escapeHtml(topic.subject)} • Accuracy: <strong class="mono">${topic.accuracy}%</strong> (${topic.correct}/${topic.total})</div>
        </div>
        <button type="button" class="btn btn-accent btn-sm practice-weak-btn">Practice</button>
      `;
      card.querySelector('.practice-weak-btn').addEventListener('click', () => {
        startExam({
          mode: 'subject',
          subject: topic.subject,
          subtopic: topic.subtopic,
          count: '10'
        });
      });
      container.appendChild(card);
    });
  }

  function renderExamHistoryTable(history) {
    const container = $('examHistoryContainer');
    container.innerHTML = '';

    if (!history || history.length === 0) {
      container.innerHTML = '<div class="empty-state">You have not completed any exams yet.</div>';
      return;
    }

    const table = document.createElement('table');
    table.className = 'history-table';
    table.innerHTML = `
      <thead>
        <tr>
          <th>Date</th>
          <th>Subject</th>
          <th>Subtopic</th>
          <th>Questions</th>
          <th>Score</th>
          <th>Accuracy</th>
          <th>Time</th>
          <th>Action</th>
        </tr>
      </thead>
      <tbody></tbody>
    `;

    const tbody = table.querySelector('tbody');
    history.forEach((att) => {
      const cls = att.percentage >= 75 ? 'score-high' : att.percentage >= 50 ? 'score-mid' : 'score-low';
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${escapeHtml(att.date)}</td>
        <td><strong>${escapeHtml(att.subject)}</strong></td>
        <td>${escapeHtml(att.subtopic)}</td>
        <td class="mono">${att.totalQuestions}</td>
        <td class="mono">${att.score}/${att.totalQuestions}</td>
        <td><span class="recent-score-pill ${cls}">${att.percentage}%</span></td>
        <td class="mono">${escapeHtml(att.timeTaken)}</td>
        <td><button type="button" class="btn btn-ghost btn-sm history-review-btn">Review</button></td>
      `;
      tr.querySelector('.history-review-btn').addEventListener('click', () => openPastAttemptReview(att.attemptId));
      tbody.appendChild(tr);
    });

    container.appendChild(table);
  }

  async function openPastAttemptReview(attemptId) {
    setLoading(true, 'Loading attempt responses...');
    try {
      const res = await apiPost('getAttemptReview', { attemptId });
      if (!res.ok) {
        showToast(res.error || 'Could not load attempt review.', 'error');
        return;
      }

      const att = res.attempt;
      $('pastReviewTitle').textContent = att.subject + ' — ' + att.score + '/' + att.totalQuestions + ' (' + att.percentage + '%)';
      $('pastReviewSubtitle').textContent = 'Attempt ID: ' + att.attemptId + ' • ' + att.date + ' • Time: ' + att.timeTaken;

      const body = $('pastReviewBody');
      body.innerHTML = '';

      if (!res.items || res.items.length === 0) {
        body.innerHTML = '<div class="empty-state">No question responses recorded for this attempt.</div>';
      } else {
        res.items.forEach((item) => {
          const badgeClass = item.isCorrect ? 'score-high' : (!item.selectedAnswer ? 'score-mid' : 'score-low');
          const badgeLabel = item.isCorrect ? '✓ Correct' : (!item.selectedAnswer ? '• Unanswered' : '✕ Incorrect');
          const selText = item.selectedAnswer ? 'Option ' + item.selectedAnswer + ': ' + (item.options[item.selectedAnswer] || '') : 'Unanswered';
          const corrText = 'Option ' + item.correctAnswer + ': ' + (item.options[item.correctAnswer] || '');

          const card = document.createElement('div');
          card.className = 'review-item';
          card.innerHTML = `
            <div class="review-item-head">
              <span class="tag tag-subject">Q${item.number} • ${escapeHtml(item.subject)}</span>
              <span class="recent-score-pill ${badgeClass}">${badgeLabel}</span>
            </div>
            <div class="review-q-text">${escapeHtml(item.question)}</div>
            <div class="review-answers-row">
              <div class="review-ans-box"><strong>Your Answer:</strong> ${escapeHtml(selText)}</div>
              <div class="review-ans-box"><strong>Correct Answer:</strong> ${escapeHtml(corrText)}</div>
            </div>
            ${item.explanation ? `<div class="feedback-box explanation-box" style="margin-bottom:8px;"><div class="feedback-box-title">💡 Explanation</div><div class="feedback-box-body">${escapeHtml(item.explanation)}</div></div>` : ''}
            ${item.importantPoints ? `<div class="feedback-box points-box"><div class="feedback-box-title">📌 Important Points</div><div class="feedback-box-body">${escapeHtml(item.importantPoints)}</div></div>` : ''}
          `;
          body.appendChild(card);
        });
      }

      $('pastReviewModal').classList.remove('hidden');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  function closePastReviewModal() {
    $('pastReviewModal').classList.add('hidden');
  }

  /* ==========================================================================
   * GAMIFICATION EFFECTS: CONFETTI & WEB AUDIO SOUND FX
   * ======================================================================== */
  function toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem(THEME_STORAGE_KEY, state.theme);
    applyTheme(state.theme);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const icon = theme === 'dark' ? '☀️' : '🌙';
    $('themeToggleBtn').textContent = icon;
    $('authThemeToggleBtn').textContent = icon + ' Switch Theme';
  }

  function toggleSound() {
    state.soundEnabled = !state.soundEnabled;
    localStorage.setItem(SOUND_STORAGE_KEY, String(state.soundEnabled));
    updateSoundButton();
  }

  function updateSoundButton() {
    $('soundToggleBtn').textContent = state.soundEnabled ? '🔊' : '🔇';
  }

  function playSound(type, streak = 1) {
    if (!state.soundEnabled) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      const beep = (freq, startOffset, duration, wave = 'sine', gainVal = 0.12) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(gainVal, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration);
      };

      if (type === 'correct') {
        const boost = Math.min(streak, 6) * 30;
        beep(523.25 + boost, 0, 0.12, 'triangle', 0.14);
        beep(659.25 + boost, 0.08, 0.18, 'triangle', 0.14);
      } else if (type === 'wrong') {
        beep(220, 0, 0.14, 'sawtooth', 0.08);
        beep(175, 0.1, 0.2, 'sawtooth', 0.07);
      } else if (type === 'success' || type === 'finish') {
        beep(523.25, 0, 0.12, 'triangle', 0.13);
        beep(659.25, 0.1, 0.12, 'triangle', 0.13);
        beep(783.99, 0.2, 0.25, 'triangle', 0.15);
      }
    } catch (e) {
      // Ignore audio autoplay blocks
    }
  }

  function launchConfetti(count = 75) {
    const canvas = $('confettiCanvas');
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ['#38bdf8', '#a855f7', '#f97316', '#22c55e', '#f59e0b', '#ec4899'];
    const pieces = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * 140,
      w: 6 + Math.random() * 7,
      h: 8 + Math.random() * 10,
      vx: (Math.random() - 0.5) * 6,
      vy: 3 + Math.random() * 5,
      rot: Math.random() * 360,
      vRot: (Math.random() - 0.5) * 12,
      color: colors[Math.floor(Math.random() * colors.length)]
    }));

    let frame = 0;
    function animate() {
      frame += 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      let alive = false;
      pieces.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.08;
        p.rot += p.vRot;

        if (p.y < canvas.height + 30) alive = true;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rot * Math.PI) / 180);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });

      if (alive && frame < 190) {
        requestAnimationFrame(animate);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }

    requestAnimationFrame(animate);
  }

  /* ==========================================================================
   * UI HELPERS
   * ======================================================================== */
  function setLoading(visible, message = 'Loading...') {
    $('loadingMessage').textContent = message;
    $('loadingOverlay').classList.toggle('hidden', !visible);
  }

  function showToast(message, type = 'info') {
    const container = $('toastContainer');
    const toast = document.createElement('div');
    toast.className = 'toast toast-' + type;
    const icons = { success: '✅', error: '⛔', warning: '⚠️', info: 'ℹ️' };
    toast.innerHTML = `<span>${icons[type] || 'ℹ️'}</span><span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(20px)';
      toast.style.transition = 'all 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 4500);
  }

  function formatSeconds(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeAttr(str) {
    return escapeHtml(str);
  }
})();
