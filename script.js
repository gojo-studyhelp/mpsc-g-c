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
  const LANG_STORAGE_KEY = 'ck_arena_lang';

  /* ==========================================================================
   * APPLICATION STATE
   * ======================================================================== */
  const state = {
    token: null,
    student: null,
    remember: true,
    theme: localStorage.getItem(THEME_STORAGE_KEY) || 'dark',
    soundEnabled: localStorage.getItem(SOUND_STORAGE_KEY) !== 'false',
    langMode: localStorage.getItem(LANG_STORAGE_KEY) || 'BOTH',

    dashboardData: null,
    performanceData: null,
    challengesData: null,
    leaderboardData: null,
    leaderboardType: 'global',
    leaderboardChallengeId: '',
    leaderboardScope: 'overall',
    leaderboardDayDate: '',
    examSelectedSubjects: [],
    examSelectedSubtopics: [],
    adminSelectedSubjects: [],
    adminSelectedSubtopics: [],
    adminData: null,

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
    performance: $('performanceView'),
    challenges: $('challengesView'),
    leaderboard: $('leaderboardView'),
    admin: $('adminView')
  };

  /* ==========================================================================
   * INITIALIZATION
   * ======================================================================== */
  document.addEventListener('DOMContentLoaded', () => {
    applyTheme(state.theme);
    updateSoundButton();
    applyLangMode(state.langMode);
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
    $('navChallengesBtn').addEventListener('click', () => navigateProtected('challenges'));
    $('navLeaderboardBtn').addEventListener('click', () => navigateProtected('leaderboard'));
    $('navPerformanceBtn').addEventListener('click', () => navigateProtected('performance'));
    $('navAdminBtn').addEventListener('click', () => navigateProtected('admin'));
    $('logoutBtn').addEventListener('click', onLogout);

    // Language switchers
    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyLangMode(btn.dataset.lang);
        if (state.exam && !views.exam.classList.contains('hidden')) {
          renderCurrentFlashcard();
        }
        if (!views.results.classList.contains('hidden')) {
          renderAnswerReview();
        }
      });
    });

    // Dashboard controls
    $('quickMixedQuizBtn').addEventListener('click', () => {
      startExam({ mode: 'mixed', subject: 'Mixed All Subjects', subtopic: 'ALL', count: state.selectedCount });
    });
    $('dashOpenChallengesBtn').addEventListener('click', () => navigateProtected('challenges'));
    $('dashViewAllChallengesBtn').addEventListener('click', () => navigateProtected('challenges'));
    $('dashViewPerfBtn').addEventListener('click', () => navigateProtected('performance'));
    $('viewAllHistoryBtn').addEventListener('click', () => navigateProtected('performance'));

    $('examModeSelect').addEventListener('change', onConfiguratorChange);
    $('examSubjAllBtn').addEventListener('click', () => {
      const allSubj = ((state.dashboardData && state.dashboardData.subjects) || []).map((s) => s.name);
      state.examSelectedSubjects = allSubj;
      renderExamMultiSelectors();
      updateMatchingCountBadge();
    });
    $('examSubjClearBtn').addEventListener('click', () => {
      state.examSelectedSubjects = [];
      state.examSelectedSubtopics = [];
      renderExamMultiSelectors();
      updateMatchingCountBadge();
    });
      $('examSubtopicAllBtn').addEventListener('click', () => {
        state.examSelectedSubtopics = getAvailableSubtopicsForSubjects(state.examSelectedSubjects, state.dashboardData && state.dashboardData.subjects);
        renderExamSubtopicCheckboxes();
        updateMatchingCountBadge();
      });
      $('examSubtopicClearBtn').addEventListener('click', () => {
        state.examSelectedSubtopics = [];
        renderExamSubtopicCheckboxes();
        updateMatchingCountBadge();
      });

      $('examDateSelect').addEventListener('change', () => {
        if ($('examDateSelect').value !== 'ALL') {
          $('examDateFrom').value = '';
          $('examDateTo').value = '';
        }
        updateMatchingCountBadge();
      });
      [$('examDateFrom'), $('examDateTo')].forEach((el) => {
        el.addEventListener('change', () => {
          if ($('examDateFrom').value || $('examDateTo').value) {
            $('examDateSelect').value = 'ALL';
          }
          updateMatchingCountBadge();
        });
      });
      $('clearExamDatesBtn').addEventListener('click', () => {
        $('examDateSelect').value = 'ALL';
        $('examDateFrom').value = '';
        $('examDateTo').value = '';
        updateMatchingCountBadge();
      });

      document.querySelectorAll('#questionCountPills .count-pill').forEach((pill) => {
        pill.addEventListener('click', () => {
          document.querySelectorAll('#questionCountPills .count-pill').forEach((p) => p.classList.remove('active'));
          pill.classList.add('active');
          state.selectedCount = pill.dataset.count;
        });
      });

      $('startConfiguredExamBtn').addEventListener('click', () => {
        const mode = $('examModeSelect').value;
        const questionDate = $('examDateSelect').value;
        const dateFrom = $('examDateFrom').value;
        const dateTo = $('examDateTo').value;
        if (dateFrom && dateTo && dateFrom > dateTo) {
          showToast('"From Date" cannot be after "To Date".', 'warning');
          return;
        }
        if (mode !== 'mixed' && state.examSelectedSubjects.length === 0) {
          showToast('Please select at least 1 subject (or switch to Mixed mode).', 'warning');
          return;
        }
        startExam({
          mode: mode,
          subjects: mode === 'mixed' ? [] : state.examSelectedSubjects.slice(),
          subtopics: mode === 'mixed' ? [] : state.examSelectedSubtopics.slice(),
          subject: mode === 'mixed' ? 'Mixed All Subjects' : state.examSelectedSubjects.join(', '),
          subtopic: mode === 'mixed' ? 'All Topics' : (state.examSelectedSubtopics.length ? state.examSelectedSubtopics.join(', ') : 'ALL'),
          questionDate: questionDate,
          dateFrom: dateFrom,
          dateTo: dateTo,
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
      $('resultsLeaderboardBtn').addEventListener('click', () => {
        if (state.lastResult && state.lastResult.challengeId) {
          state.leaderboardType = 'challenge';
          state.leaderboardChallengeId = state.lastResult.challengeId;
        }
        navigateProtected('leaderboard');
      });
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

      // Challenges view actions
      $('refreshChallengesBtn').addEventListener('click', () => loadChallengesView(true));
      $('challengesToLeaderboardBtn').addEventListener('click', () => navigateProtected('leaderboard'));

      // Leaderboard view actions
      $('refreshLeaderboardBtn').addEventListener('click', () => loadLeaderboardView(true));
      document.querySelectorAll('.lb-tabs .filter-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.leaderboardType = btn.dataset.lbType;
          loadLeaderboardView(false);
        });
      });
      $('leaderboardChallengeSelect').addEventListener('change', (e) => {
        state.leaderboardChallengeId = e.target.value;
        state.leaderboardDayDate = '';
        loadLeaderboardView(false);
      });
      [$('lbScopeOverall'), $('lbScopeDaily')].forEach((btn) => {
        btn.addEventListener('click', () => {
          state.leaderboardScope = btn.dataset.lbScope;
          loadLeaderboardView(false);
        });
      });
      $('leaderboardDaySelect').addEventListener('change', (e) => {
        state.leaderboardDayDate = e.target.value;
        loadLeaderboardView(false);
      });

      // Admin console actions
      $('refreshAdminBtn').addEventListener('click', () => loadAdminView(true));
      document.querySelectorAll('.admin-subtabs .filter-pill').forEach((tab) => {
        tab.addEventListener('click', () => switchAdminTab(tab.dataset.adminTab));
      });
      $('adminChType').addEventListener('change', updateAdminChallengeTypeFields);
      $('adminChMode').addEventListener('change', () => {
        updateAdminChallengeModeFields();
        updateAdminChallengeMatchingBadge();
      });
      $('adminChSubjAllBtn').addEventListener('click', () => {
        state.adminSelectedSubjects = (CFG.SUBJECTS || []).map((s) => s.name);
        renderAdminChallengeMultiSelectors();
        updateAdminChallengeMatchingBadge();
      });
      $('adminChSubjClearBtn').addEventListener('click', () => {
        state.adminSelectedSubjects = [];
        state.adminSelectedSubtopics = [];
        renderAdminChallengeMultiSelectors();
        updateAdminChallengeMatchingBadge();
      });
        $('adminChSubtopicAllBtn').addEventListener('click', () => {
          state.adminSelectedSubtopics = getAdminAvailableSubtopicsForSubjects(state.adminSelectedSubjects);
          renderAdminSubtopicCheckboxes();
          updateAdminChallengeMatchingBadge();
        });
        $('adminChSubtopicClearBtn').addEventListener('click', () => {
          state.adminSelectedSubtopics = [];
          renderAdminSubtopicCheckboxes();
          updateAdminChallengeMatchingBadge();
        });
        $('adminChQuestionDate').addEventListener('change', () => {
          if ($('adminChQuestionDate').value !== 'ALL') {
            $('adminChDateFrom').value = '';
            $('adminChDateTo').value = '';
          }
          updateAdminChallengeMatchingBadge();
        });
        [$('adminChDateFrom'), $('adminChDateTo')].forEach((el) => {
          el.addEventListener('change', () => {
            if ($('adminChDateFrom').value || $('adminChDateTo').value) {
              $('adminChQuestionDate').value = 'ALL';
            }
            updateAdminChallengeMatchingBadge();
          });
        });
        $('adminChallengeForm').addEventListener('submit', onAdminSaveChallenge);
        $('adminCancelEditChallengeBtn').addEventListener('click', resetAdminChallengeForm);
        $('adminChallengeFilterSelect').addEventListener('change', renderAdminChallengesTable);
        $('adminAddQuestionForm').addEventListener('submit', onAdminAddQuestion);
        $('adminStudentSearch').addEventListener('input', renderAdminStudentsTable);

        // Modal close
        $('closePastReviewBtn').addEventListener('click', closePastReviewModal);
        $('pastReviewBackdrop').addEventListener('click', closePastReviewModal);
        $('closeDailyScheduleBtn').addEventListener('click', closeDailyScheduleModal);
        $('dailyScheduleBackdrop').addEventListener('click', closeDailyScheduleModal);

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
            $('navAdminBtn').classList.toggle('hidden', !state.student.isAdmin);
          } else {
            $('navAdminBtn').classList.add('hidden');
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
          } else if (target === 'challenges') {
            await loadChallengesView(false);
          } else if (target === 'leaderboard') {
            await loadLeaderboardView(false);
          } else if (target === 'performance') {
            await loadPerformanceView(false);
          } else if (target === 'admin') {
            if (!state.student || !state.student.isAdmin) {
              showToast('Administrator privileges required.', 'error');
              return;
            }
            await loadAdminView(false);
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

          // Configurator multi-selects & date filters
          if (state.examSelectedSubjects.length === 0 && data.subjects && data.subjects.length > 0) {
            state.examSelectedSubjects = [data.subjects[0].name];
          }
          renderExamMultiSelectors();
          populateDateSelect($('examDateSelect'), data.availableDates || []);
          onConfiguratorChange();

          // 9 Subject Cards
          renderSubjectCards(data.subjects || []);

          // Active Challenges spotlight & nav badge
          const activeCount = data.activeChallengesCount || 0;
          const badgeEl = $('navChallengeCount');
          badgeEl.textContent = activeCount;
          badgeEl.classList.toggle('hidden', activeCount === 0);

          const activeList = data.activeChallenges || [];
          const chWrap = $('dashboardChallengesWrap');
          const chGrid = $('dashActiveChallengesGrid');
          if (activeList.length > 0) {
            chWrap.classList.remove('hidden');
            renderChallengeCards(chGrid, activeList, 'active');
          } else {
            chWrap.classList.add('hidden');
            chGrid.innerHTML = '';
          }

          // Recent Activity
          renderRecentAttempts(recent);
        }

  function renderMultiCheckboxGroup(container, items, selectedValues, onToggle) {
    container.innerHTML = '';
    if (!items || items.length === 0) {
      container.innerHTML = '<span class="hint-text">No options available.</span>';
      return;
    }
    const selectedSet = new Set(selectedValues.map((v) => String(v).toLowerCase()));
    items.forEach((item) => {
      const val = item.value;
      const isChecked = selectedSet.has(String(val).toLowerCase());
      const label = document.createElement('label');
      label.className = 'multi-check-pill' + (isChecked ? ' checked' : '');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = val;
      cb.checked = isChecked;
      cb.addEventListener('change', () => onToggle(val, cb.checked));
      const text = document.createElement('span');
      text.textContent = item.label;
      label.appendChild(cb);
      label.appendChild(text);
      container.appendChild(label);
    });
  }

  function getAvailableSubtopicsForSubjects(selectedSubjects, subjectCatalog) {
    const subjList = subjectCatalog || [];
    const targetSet = new Set((selectedSubjects || []).map((s) => s.toLowerCase()));
    const stSet = new Set();
    subjList.forEach((s) => {
      if (targetSet.size === 0 || targetSet.has(s.name.toLowerCase())) {
        (s.subtopics || []).forEach((st) => stSet.add(st.name));
      }
    });
    return Array.from(stSet).sort();
  }

  function renderExamMultiSelectors() {
    const subjects = (state.dashboardData && state.dashboardData.subjects) || [];
    const items = subjects.map((s) => ({ value: s.name, label: s.name + ' (' + s.count + ')' }));
    renderMultiCheckboxGroup($('examSubjectsBox'), items, state.examSelectedSubjects, (val, checked) => {
      if (checked) {
        if (!state.examSelectedSubjects.includes(val)) state.examSelectedSubjects.push(val);
      } else {
        state.examSelectedSubjects = state.examSelectedSubjects.filter((x) => x !== val);
      }
      renderExamMultiSelectors();
      updateMatchingCountBadge();
    });
    renderExamSubtopicCheckboxes();
  }

  function renderExamSubtopicCheckboxes() {
    const subjects = (state.dashboardData && state.dashboardData.subjects) || [];
    const targetSet = new Set(state.examSelectedSubjects.map((s) => s.toLowerCase()));
    const items = [];
    const validNames = new Set();
    subjects.forEach((s) => {
      if (!targetSet.has(s.name.toLowerCase())) return;
      (s.subtopics || []).forEach((st) => {
        validNames.add(st.name);
        items.push({
          value: st.name,
          label: (state.examSelectedSubjects.length > 1 ? s.name + ': ' : '') + st.name + ' (' + st.count + ')'
        });
      });
    });
    state.examSelectedSubtopics = state.examSelectedSubtopics.filter((t) => validNames.has(t));
    renderMultiCheckboxGroup($('examSubtopicsBox'), items, state.examSelectedSubtopics, (val, checked) => {
      if (checked) {
        if (!state.examSelectedSubtopics.includes(val)) state.examSelectedSubtopics.push(val);
      } else {
        state.examSelectedSubtopics = state.examSelectedSubtopics.filter((x) => x !== val);
      }
      renderExamSubtopicCheckboxes();
      updateMatchingCountBadge();
    });
  }

  function onConfiguratorChange() {
    const isMixed = $('examModeSelect').value === 'mixed';
    $('subjectSelectGroup').classList.toggle('hidden', isMixed);
    $('subtopicSelectGroup').classList.toggle('hidden', isMixed);
    updateMatchingCountBadge();
  }

  function populateDateSelect(selectEl, availableDates) {
    const prev = selectEl.value;
    selectEl.innerHTML = '<option value="ALL">All Dates</option>';
    (availableDates || []).forEach((item) => {
      const opt = document.createElement('option');
      opt.value = item.date;
      opt.textContent = item.date + ' (' + item.count + ' Qs)';
      selectEl.appendChild(opt);
    });
    if (prev && Array.from(selectEl.options).some((o) => o.value === prev)) {
      selectEl.value = prev;
    }
  }

  function countMatchingQuestionsByFacets(facets, opts) {
    if (!Array.isArray(facets)) return 0;
    const isMixed = opts.mode === 'mixed';
    const subjList = Array.isArray(opts.subjects)
      ? opts.subjects.filter((x) => x && x !== 'ALL').map((x) => x.toLowerCase())
      : (opts.subject && opts.subject !== 'ALL' ? [String(opts.subject).toLowerCase()] : []);
    const subtopicList = Array.isArray(opts.subtopics)
      ? opts.subtopics.filter((x) => x && x !== 'ALL').map((x) => x.toLowerCase())
      : (opts.subtopic && opts.subtopic !== 'ALL' ? [String(opts.subtopic).toLowerCase()] : []);

    const qDate = opts.questionDate && opts.questionDate !== 'ALL' ? opts.questionDate : '';
    const dateFrom = qDate ? '' : (opts.dateFrom || '');
    const dateTo = qDate ? '' : (opts.dateTo || '');

    let total = 0;
    facets.forEach((f) => {
      if (!isMixed) {
        if (opts.requireSubject && subjList.length === 0) return;
        if (subjList.length > 0 && subjList.indexOf(String(f.s).toLowerCase()) === -1) return;
        if (subtopicList.length > 0 && subtopicList.indexOf(String(f.t).toLowerCase()) === -1) return;
      }
      if (qDate) {
        if (f.d !== qDate) return;
      } else if (dateFrom || dateTo) {
        if (!f.d) return;
        if (dateFrom && f.d < dateFrom) return;
        if (dateTo && f.d > dateTo) return;
      }
      total += Number(f.c) || 0;
    });
    return total;
  }

  function updateMatchingCountBadge() {
    if (!state.dashboardData) return;
    const facets = state.dashboardData.questionFacets;
    let count = 0;
    if (Array.isArray(facets)) {
      count = countMatchingQuestionsByFacets(facets, {
        mode: $('examModeSelect').value,
        requireSubject: true,
        subjects: state.examSelectedSubjects,
        subtopics: state.examSelectedSubtopics,
        questionDate: $('examDateSelect').value,
        dateFrom: $('examDateFrom').value,
        dateTo: $('examDateTo').value
      });
    } else {
      count = state.dashboardData.totalQuestions || 0;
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
                      subjects: params.subjects || undefined,
                      subtopics: params.subtopics || undefined,
                      subject: params.subject,
                      subtopic: params.subtopic,
                      questionDate: params.questionDate || 'ALL',
                      dateFrom: params.dateFrom || '',
                      dateTo: params.dateTo || '',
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
                  const timerPill = $('examHudTimer').closest('.hud-pill');
                  const tick = () => {
                    if (!state.exam) return;
                    const ex = state.exam;

                    if (ex.isChallenge && ex.timeLimitSec > 0) {
                      const remaining = Math.max(0, ex.timeLimitSec - ex.elapsedSeconds);
                      $('examHudTimer').textContent = formatSeconds(remaining);
                      if (timerPill) timerPill.classList.toggle('timer-warning', remaining <= 60);
                      if (remaining <= 0) {
                        stopExamTimer();
                        showToast('Time is up! Submitting your challenge attempt...', 'warning');
                        finishExam(true);
                        return;
                      }
                    } else {
                      if (timerPill) timerPill.classList.remove('timer-warning');
                      $('examHudTimer').textContent = formatSeconds(ex.elapsedSeconds);
                    }
                    ex.elapsedSeconds += 1;
                  };
                  tick();
                  state.exam.timerInterval = setInterval(tick, 1000);
                }

                function stopExamTimer() {
                  if (state.exam && state.exam.timerInterval) {
                    clearInterval(state.exam.timerInterval);
                    state.exam.timerInterval = null;
                  }
                  const timerPill = $('examHudTimer') && $('examHudTimer').closest('.hud-pill');
                  if (timerPill) timerPill.classList.remove('timer-warning');
                }

                function renderExamShell() {
                  const ex = state.exam;
                  $('examHudChallengeBadge').classList.toggle('hidden', !ex.isChallenge);
                  $('examHudChallengeBadge').textContent = ex.isChallenge && ex.challenge
                    ? '🔥 ' + ex.challenge.title
                    : '🔥 Target Challenge';
                  $('examHudSubject').textContent = ex.subject;
                  $('examHudSubtopic').textContent = ex.subtopic;
                  updateExamHud();
                  renderQuestionPalette();
                  renderCurrentFlashcard();
                }

                function isSecureExamMode(ex) {
                  return Boolean(ex && ex.isChallenge && ex.feedbackMode === 'SECURE_EXAM');
                }

                function isSecureImmediateMode(ex) {
                  return Boolean(ex && ex.isChallenge && ex.feedbackMode === 'SECURE_IMMEDIATE');
                }

                function formatFeedbackModeLabel(mode) {
                  const clean = String(mode || 'SPEED').toUpperCase();
                  if (clean === 'SECURE_IMMEDIATE') return '🛡️ Secure (~1s Check)';
                  if (clean === 'SECURE_EXAM') return '🔒 Secure Exam (Submit to Reveal)';
                  return '⚡ Speed (0ms Instant)';
                }

                function updateExamHud() {
                  const ex = state.exam;
                  const total = ex.questions.length;
                  const answeredCount = Object.keys(ex.locked).length;
                  const progressPct = Math.round(((ex.currentIndex + 1) / total) * 100);
                  const secureExam = isSecureExamMode(ex);

                  $('examHudScore').textContent = secureExam ? '🔒 Hidden' : (ex.score + '/' + total);
                  $('examHudStreak').textContent = secureExam ? '🔒 Exam' : (ex.streak + 'x');
                  $('examHudXp').textContent = secureExam ? 'On Submit' : ('+' + ex.xpEarned + ' XP');
                  $('examProgressLabel').textContent = 'Question ' + (ex.currentIndex + 1) + ' of ' + total;
                  $('examAnsweredCountLabel').textContent = answeredCount + ' of ' + total + ' answered';
                  $('examProgressBar').style.width = progressPct + '%';

                  const streakWrap = $('examHudStreak').closest('.streak-pill');
                  if (streakWrap) {
                    streakWrap.classList.toggle('hot', !secureExam && ex.streak >= 3);
                  }
                }

                function renderQuestionPalette() {
                  const ex = state.exam;
                  const palette = $('questionPalette');
                  palette.innerHTML = '';
                  const secureExam = isSecureExamMode(ex);

                  ex.questions.forEach((q, idx) => {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'palette-dot';
                    btn.textContent = idx + 1;

                    if (idx === ex.currentIndex) btn.classList.add('current');
                    if (ex.locked[q.questionId]) {
                      if (secureExam) {
                        btn.classList.add('locked');
                      } else {
                        const isCorrect = ex.answers[q.questionId] === q.correctAnswer;
                        btn.classList.add(isCorrect ? 'correct' : 'incorrect');
                      }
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
                  const secureExam = isSecureExamMode(ex);
                  const secureImmediate = isSecureImmediateMode(ex);

                  // Re-trigger subtle card animation
                  const card = $('flashcardCard');
                  card.style.animation = 'none';
                  void card.offsetWidth;
                  card.style.animation = '';

                  $('cardQuestionBadge').textContent = 'Question ' + (ex.currentIndex + 1) + ' • ' + q.subject;
                  if (ex.checkingAnswer && ex.checkingQuestionId === q.questionId) {
                    $('cardStatusBadge').textContent = '⏳ Verifying on server...';
                  } else if (isAnswered) {
                    $('cardStatusBadge').textContent = secureExam
                      ? '✓ Answer Locked (Revealed on Submit)'
                      : (selected === q.correctAnswer ? '✓ Answered Correctly' : '✕ Answered Incorrectly');
                  } else {
                    $('cardStatusBadge').textContent = secureImmediate
                      ? 'Tap an option (fast server check)'
                      : (secureExam ? 'Tap an option (0ms Secure Exam)' : 'Tap an option below');
                  }

                  const qText = resolveBilingual(q.question, q.questionMr);
                  renderBilingualNode($('cardQuestionText'), qText.primary, qText.secondary, 'bilingual-sub');

                  // Render 4 options
                  const grid = $('cardOptionsGrid');
                  grid.innerHTML = '';

                  ['A', 'B', 'C', 'D'].forEach((key) => {
                    const optPair = resolveBilingual(q.options && q.options[key], q.optionsMr && q.optionsMr[key]);
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'option-btn';
                    btn.dataset.optionKey = key;
                    btn.disabled = isAnswered || Boolean(ex.checkingAnswer);

                    if (isAnswered) {
                      if (secureExam) {
                        if (key === selected) btn.classList.add('opt-locked');
                      } else if (q.correctAnswer) {
                        if (key === q.correctAnswer) {
                          btn.classList.add('opt-correct');
                        } else if (key === selected && selected !== q.correctAnswer) {
                          btn.classList.add('opt-wrong');
                        }
                      }
                    } else if (ex.checkingAnswer && ex.checkingQuestionId === q.questionId && ex.pendingOptionKey === key) {
                      btn.classList.add('opt-verifying');
                    }

                    const keySpan = document.createElement('span');
                    keySpan.className = 'option-key';
                    keySpan.textContent = key;

                    const textSpan = document.createElement('span');
                    textSpan.className = 'option-text';
                    renderBilingualNode(textSpan, optPair.primary, optPair.secondary, 'option-text-sub');

                    btn.appendChild(keySpan);
                    btn.appendChild(textSpan);
                    btn.addEventListener('click', () => submitOptionSelection(key));
                    grid.appendChild(btn);
                  });

                  // Render explanation & important points if answered (hidden in Secure Exam mode until submit)
                  const feedbackPanel = $('cardFeedbackPanel');
                  if (isAnswered && q.correctAnswer && !secureExam) {
                    feedbackPanel.classList.remove('hidden');
                    const isRight = selected === q.correctAnswer;
                    const verdictEl = $('feedbackVerdict');
                    verdictEl.className = 'feedback-verdict ' + (isRight ? 'verdict-correct' : 'verdict-wrong');
                    const corrPair = resolveBilingual(q.options[q.correctAnswer], q.optionsMr && q.optionsMr[q.correctAnswer]);
                    verdictEl.textContent = isRight
                      ? '✓ Correct Answer! Well done!'
                      : '✕ Incorrect — Correct Answer is Option ' + q.correctAnswer + ': ' + corrPair.primary;

                    const expPair = resolveBilingual(q.explanation, q.explanationMr);
                    renderBilingualNode(
                      $('feedbackExplanationText'),
                      expPair.primary || 'No additional explanation provided for this question.',
                      expPair.secondary,
                      'bilingual-sub'
                    );

                    const ptsPair = resolveBilingual(q.importantPoints, q.importantPointsMr);
                    const ptsContainer = $('feedbackPointsText');
                    if (ptsPair.secondary) {
                      ptsContainer.innerHTML = '';
                      const p1 = document.createElement('div');
                      renderImportantPoints(p1, ptsPair.primary);
                      const p2 = document.createElement('div');
                      p2.className = 'bilingual-sub';
                      renderImportantPoints(p2, ptsPair.secondary);
                      ptsContainer.appendChild(p1);
                      ptsContainer.appendChild(p2);
                    } else {
                      renderImportantPoints(ptsContainer, ptsPair.primary);
                    }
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

                async function submitOptionSelection(optionKey) {
                  const ex = state.exam;
                  if (!ex || ex.submitted || ex.checkingAnswer) return;

                  const q = ex.questions[ex.currentIndex];
                  // Hard guard: prevent changing submitted answers and duplicate scoring
                  if (ex.locked[q.questionId]) {
                    return;
                  }

                  const needsServerCheck = isSecureImmediateMode(ex) || (ex.isChallenge && !isSecureExamMode(ex) && !q.correctAnswer);
                  if (needsServerCheck) {
                    ex.checkingAnswer = true;
                    ex.checkingQuestionId = q.questionId;
                    ex.pendingOptionKey = optionKey;
                    $('cardStatusBadge').textContent = '⏳ Verifying on server...';
                    Array.from($('cardOptionsGrid').querySelectorAll('.option-btn')).forEach((btn) => {
                      btn.disabled = true;
                      if (btn.dataset.optionKey === optionKey) {
                        btn.classList.add('opt-verifying');
                      }
                    });
                    try {
                      const res = await apiPost('checkChallengeAnswer', {
                        attemptId: ex.attemptId,
                        questionId: q.questionId,
                        selectedAnswer: optionKey
                      });
                      if (!res.ok) {
                        showToast(res.error || 'Could not verify answer.', 'error');
                        return;
                      }
                      q.correctAnswer = res.correctAnswer;
                      q.explanation = res.explanation || '';
                      q.explanationMr = res.explanationMr || '';
                      q.importantPoints = res.importantPoints || '';
                      q.importantPointsMr = res.importantPointsMr || '';
                    } catch (err) {
                      showToast(err.message, 'error');
                      return;
                    } finally {
                      ex.checkingAnswer = false;
                      ex.checkingQuestionId = null;
                      ex.pendingOptionKey = null;
                      if (!ex.locked[q.questionId]) {
                        renderCurrentFlashcard();
                      }
                    }
                  }

                  ex.locked[q.questionId] = true;
                  ex.answers[q.questionId] = optionKey;

                  if (!isSecureExamMode(ex)) {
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

                async function finishExam(isAutoTimeout = false) {
                  const ex = state.exam;
                  if (!ex || ex.submitted) return;

                  const answeredCount = Object.keys(ex.locked).length;
                  const total = ex.questions.length;
                  if (!isAutoTimeout && answeredCount < total) {
                    const proceed = window.confirm(
                      'You have answered ' + answeredCount + ' out of ' + total + ' questions (' + (total - answeredCount) + ' unanswered). Submit exam now?'
                    );
                    if (!proceed) return;
                  }

                  stopExamTimer();
                  ex.submitted = true;

                  const timeTakenSeconds = Math.max(1, ex.elapsedSeconds);
                  const submitPayload = ex.isChallenge
                    ? {
                      isChallenge: true,
                      attemptId: ex.attemptId,
                      challengeId: ex.challenge.challengeId,
                      timeTakenSeconds: timeTakenSeconds,
                      responses: ex.questions.map((q) => ({
                        questionId: q.questionId,
                        selectedAnswer: ex.answers[q.questionId] || ''
                      }))
                    }
                    : {
                      isChallenge: false,
                      attemptId: ex.attemptId,
                      subject: ex.subject,
                      subtopic: ex.subtopic,
                      timeTakenSeconds: timeTakenSeconds,
                      responses: ex.questions.map((q) => ({
                        questionId: q.questionId,
                        selectedAnswer: ex.answers[q.questionId] || ''
                      }))
                    };

                  state.lastSubmitPayload = submitPayload;
                  await submitAndRenderResults(submitPayload);
                }

                async function submitAndRenderResults(submitPayload) {
                  const ex = state.exam;
                  const total = ex.questions.length;
                  const pendingVerify = isSecureExamMode(ex);
                  let correct = 0;
                  let incorrect = 0;
                  let unanswered = 0;
                  ex.questions.forEach((q) => {
                    const sel = ex.answers[q.questionId] || '';
                    if (!sel) unanswered += 1;
                    else if (!pendingVerify && q.correctAnswer && sel === q.correctAnswer) correct += 1;
                    else if (!pendingVerify) incorrect += 1;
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
                    badge: pendingVerify
                      ? 'Grading on Server...'
                      : (pct >= 90 ? 'Grandmaster' : pct >= 75 ? 'Exam Topper' : pct >= 60 ? 'Rising Warrior' : pct >= 40 ? 'Steady Learner' : 'Keep Practicing'),
                    badgesEarned: ex.badges.slice(),
                    isChallenge: Boolean(ex.isChallenge),
                    pendingVerification: pendingVerify
                  });
                  showView('results');

                  const statusBanner = $('saveStatusBanner');
                  const statusText = $('saveStatusText');
                  const retryBtn = $('retrySaveBtn');

                  statusBanner.className = 'save-status-banner';
                  statusText.textContent = 'Verifying and saving attempt to Google Sheets...';
                  retryBtn.classList.add('hidden');

                  try {
                    const endpoint = submitPayload.isChallenge ? 'submitChallengeAttempt' : 'submitExamAttempt';
                    const res = await apiPost(endpoint, submitPayload);
                    if (!res.ok) {
                      statusBanner.className = 'save-status-banner error';
                      statusText.textContent = 'Save failed: ' + (res.error || 'Unknown error');
                      retryBtn.classList.remove('hidden');
                      showToast('Result could not be saved: ' + res.error, 'error');
                      return;
                    }

                    const srv = res.result;
                    state.lastResult = srv;

                    // Merge authoritative answers/explanations for challenge review (including unanswered questions)
                    if (submitPayload.isChallenge && Array.isArray(srv.reviewItems)) {
                      const revMap = {};
                      srv.reviewItems.forEach((item) => { revMap[item.questionId] = item; });
                      ex.questions.forEach((q) => {
                        const r = revMap[q.questionId];
                        if (r) {
                          q.correctAnswer = r.correctAnswer;
                          q.explanation = r.explanation;
                          q.explanationMr = r.explanationMr;
                          q.importantPoints = r.importantPoints;
                          q.importantPointsMr = r.importantPointsMr;
                        }
                      });
                    }

                    renderResultsScreen({
                      score: srv.score,
                      totalQuestions: srv.totalQuestions,
                      correct: srv.correct,
                      incorrect: srv.incorrect,
                      unanswered: srv.unanswered,
                      percentage: srv.percentage,
                      timeTaken: srv.timeTaken,
                      badge: srv.badge,
                      badgesEarned: ex.badges.slice(),
                      isChallenge: Boolean(submitPayload.isChallenge),
                      challengeRank: srv.challengeRank,
                      totalParticipants: srv.totalParticipants,
                      dailyRank: srv.dailyRank,
                      dailyParticipants: srv.dailyParticipants,
                      bonusXpAwarded: srv.bonusXpAwarded
                    });

                    statusBanner.className = 'save-status-banner saved';
                    statusText.textContent = '✓ Saved & verified in Google Sheets (Attempt ' + srv.attemptId + ')';
                    retryBtn.classList.add('hidden');

                    playSound('finish');
                    if (srv.percentage >= 50) {
                      launchConfetti(110);
                    }
                    showToast(submitPayload.isChallenge ? 'Target Challenge verified & ranked!' : 'Exam attempt saved to your profile!', 'success');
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
                  const isPending = Boolean(summary.pendingVerification);
                  $('resScore').textContent = (isPending ? '...' : summary.score) + ' / ' + summary.totalQuestions;
                  $('resAccuracy').textContent = isPending ? '...' : (summary.percentage + '%');
                  $('resCorrect').textContent = isPending ? '...' : summary.correct;
                  $('resIncorrect').textContent = isPending ? '...' : summary.incorrect;
                  $('resUnanswered').textContent = summary.unanswered;
                  $('resTimeTaken').textContent = summary.timeTaken;
                  $('resultsBadgeText').textContent = summary.badge;

                  let emoji = isPending ? '⏳' : '💪';
                  if (!isPending) {
                    if (summary.percentage >= 90) emoji = '👑';
                    else if (summary.percentage >= 75) emoji = '🏆';
                    else if (summary.percentage >= 60) emoji = '🚀';
                    else if (summary.percentage >= 40) emoji = '📘';
                  }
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

                  const rankBox = $('resChallengeRankBox');
                  const lbBtn = $('resultsLeaderboardBtn');
                  if (summary.isChallenge && summary.challengeRank) {
                    rankBox.classList.remove('hidden');
                    const dailyRankHtml = summary.dailyRank
                      ? `<span>📅 Today's Rank: <strong>#${summary.dailyRank}</strong> of ${summary.dailyParticipants}</span>`
                      : '';
                    rankBox.innerHTML = `
        <span>🏆 Challenge Rank: <strong>#${summary.challengeRank}</strong> of ${summary.totalParticipants}</span>
        <span>🏆 Overall Rank: <strong>#${summary.challengeRank}</strong> of ${summary.totalParticipants}</span>
        ${dailyRankHtml}
        <span>⚡ Bonus XP: <strong>+${summary.bonusXpAwarded || 0} XP</strong></span>
      `;
                    lbBtn.classList.remove('hidden');
                  } else {
                    rankBox.classList.add('hidden');
                    lbBtn.classList.toggle('hidden', !summary.isChallenge);
                  }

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

                    const qPair = resolveBilingual(q.question, q.questionMr);
                    const selOptPair = item.selected
                      ? resolveBilingual(q.options[item.selected], q.optionsMr && q.optionsMr[item.selected])
                      : null;
                    const corrOptPair = resolveBilingual(q.options[q.correctAnswer], q.optionsMr && q.optionsMr[q.correctAnswer]);
                    const expPair = resolveBilingual(q.explanation, q.explanationMr);
                    const ptsPair = resolveBilingual(q.importantPoints, q.importantPointsMr);

                    const selectedText = selOptPair
                      ? 'Option ' + item.selected + ': ' + selOptPair.primary + (selOptPair.secondary ? ' / ' + selOptPair.secondary : '')
                      : 'Not answered';
                    const correctText = 'Option ' + q.correctAnswer + ': ' + corrOptPair.primary + (corrOptPair.secondary ? ' / ' + corrOptPair.secondary : '');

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
        <div class="review-q-text">${escapeHtml(qPair.primary)}${qPair.secondary ? `<span class="bilingual-sub">${escapeHtml(qPair.secondary)}</span>` : ''}</div>
        <div class="review-answers-row">
          <div class="review-ans-box"><strong>Your Answer:</strong> ${escapeHtml(selectedText)}</div>
          <div class="review-ans-box"><strong>Correct Answer:</strong> ${escapeHtml(correctText)}</div>
        </div>
        <div class="feedback-box explanation-box" style="margin-bottom:8px;">
          <div class="feedback-box-title">💡 Explanation</div>
          <div class="feedback-box-body">${escapeHtml(expPair.primary || '—')}${expPair.secondary ? `<span class="bilingual-sub">${escapeHtml(expPair.secondary)}</span>` : ''}</div>
        </div>
        <div class="feedback-box points-box">
          <div class="feedback-box-title">📌 Important Points</div>
          <div class="feedback-box-body">${escapeHtml(ptsPair.primary || '—')}${ptsPair.secondary ? `<span class="bilingual-sub">${escapeHtml(ptsPair.secondary)}</span>` : ''}</div>
        </div>
      `;
                    list.appendChild(card);
                  });
                }

                function retakeLastExam() {
                  if (!state.exam) {
                    navigateProtected('dashboard');
                    return;
                  }
                  if (state.exam.isChallenge && state.exam.challenge) {
                    const chId = state.exam.challenge.challengeId;
                    state.exam = null;
                    startChallenge(chId);
                    return;
                  }
                  if (!state.exam.params) {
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
                        const qPair = resolveBilingual(item.question, item.questionMr);
                        const selPair = item.selectedAnswer
                          ? resolveBilingual(item.options[item.selectedAnswer] || '', item.optionsMr && item.optionsMr[item.selectedAnswer])
                          : null;
                        const corrPair = resolveBilingual(item.options[item.correctAnswer] || '', item.optionsMr && item.optionsMr[item.correctAnswer]);
                        const expPair = resolveBilingual(item.explanation, item.explanationMr);
                        const ptsPair = resolveBilingual(item.importantPoints, item.importantPointsMr);

                        const selText = selPair
                          ? 'Option ' + item.selectedAnswer + ': ' + selPair.primary + (selPair.secondary ? ' / ' + selPair.secondary : '')
                          : 'Unanswered';
                        const corrText = 'Option ' + item.correctAnswer + ': ' + corrPair.primary + (corrPair.secondary ? ' / ' + corrPair.secondary : '');

                        const card = document.createElement('div');
                        card.className = 'review-item';
                        card.innerHTML = `
            <div class="review-item-head">
              <span class="tag tag-subject">Q${item.number} • ${escapeHtml(item.subject)}</span>
              <span class="recent-score-pill ${badgeClass}">${badgeLabel}</span>
            </div>
            <div class="review-q-text">${escapeHtml(qPair.primary)}${qPair.secondary ? `<span class="bilingual-sub">${escapeHtml(qPair.secondary)}</span>` : ''}</div>
            <div class="review-answers-row">
              <div class="review-ans-box"><strong>Your Answer:</strong> ${escapeHtml(selText)}</div>
              <div class="review-ans-box"><strong>Correct Answer:</strong> ${escapeHtml(corrText)}</div>
            </div>
            ${expPair.primary ? `<div class="feedback-box explanation-box" style="margin-bottom:8px;"><div class="feedback-box-title">💡 Explanation</div><div class="feedback-box-body">${escapeHtml(expPair.primary)}${expPair.secondary ? `<span class="bilingual-sub">${escapeHtml(expPair.secondary)}</span>` : ''}</div></div>` : ''}
            ${ptsPair.primary ? `<div class="feedback-box points-box"><div class="feedback-box-title">📌 Important Points</div><div class="feedback-box-body">${escapeHtml(ptsPair.primary)}${ptsPair.secondary ? `<span class="bilingual-sub">${escapeHtml(ptsPair.secondary)}</span>` : ''}</div></div>` : ''}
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
                 * BILINGUAL LANGUAGE HELPERS (EN / मराठी / BOTH)
                 * ======================================================================== */
                function applyLangMode(mode) {
                  const valid = ['BOTH', 'EN', 'MR'].includes(mode) ? mode : 'BOTH';
                  state.langMode = valid;
                  localStorage.setItem(LANG_STORAGE_KEY, valid);
                  document.querySelectorAll('.lang-btn').forEach((btn) => {
                    btn.classList.toggle('active', btn.dataset.lang === valid);
                  });
                }

                function resolveBilingual(primaryText, marathiText) {
                  const en = String(primaryText || '').trim();
                  const mr = String(marathiText || '').trim();
                  if (state.langMode === 'EN') {
                    return { primary: en || mr, secondary: '' };
                  }
                  if (state.langMode === 'MR') {
                    return { primary: mr || en, secondary: '' };
                  }
                  if (en && mr && en !== mr) {
                    return { primary: en, secondary: mr };
                  }
                  return { primary: en || mr, secondary: '' };
                }

                function renderBilingualNode(el, primary, secondary, subClass) {
                  el.innerHTML = '';
                  const mainSpan = document.createElement('span');
                  mainSpan.textContent = primary || '';
                  el.appendChild(mainSpan);
                  if (secondary) {
                    const subSpan = document.createElement('span');
                    subSpan.className = subClass || 'bilingual-sub';
                    subSpan.textContent = secondary;
                    el.appendChild(subSpan);
                  }
                }

                /* ==========================================================================
                 * TARGET CHALLENGES HUB & CHALLENGE EXECUTION
                 * ======================================================================== */
                async function loadChallengesView(forceToast) {
                  setLoading(true, 'Loading Target Challenges...');
                  try {
                    const res = await apiPost('getChallenges');
                    if (!res.ok) {
                      showToast(res.error || 'Could not load Target Challenges.', 'error');
                      return;
                    }

                    state.challengesData = res;
                    const activeCount = (res.active || []).length;
                    $('navChallengeCount').textContent = activeCount;
                    $('navChallengeCount').classList.toggle('hidden', activeCount === 0);

                    renderChallengeCards($('activeChallengesGrid'), res.active || [], 'active');
                    renderChallengeCards($('upcomingChallengesGrid'), res.upcoming || [], 'upcoming');
                    renderChallengeCards($('completedChallengesGrid'), res.completed || [], 'completed');

                    showView('challenges');
                    if (forceToast) showToast('Challenges refreshed.', 'info');
                  } catch (err) {
                    showToast(err.message, 'error');
                  } finally {
                    setLoading(false);
                  }
                }

                function formatTargetCountdownBadge(targetExamDate, daysToTarget) {
                  if (!targetExamDate || daysToTarget === null || daysToTarget === undefined) return '';
                  if (daysToTarget > 0) {
                    return `<span class="target-countdown-chip">🎯 ${daysToTarget} Day${daysToTarget === 1 ? '' : 's'} Left for Target Exam (${escapeHtml(targetExamDate)})</span>`;
                  }
                  if (daysToTarget === 0) {
                    return `<span class="target-countdown-chip">🔥 Target Exam Day Today! (${escapeHtml(targetExamDate)})</span>`;
                  }
                  return `<span class="meta-chip">🏁 Target Date: ${escapeHtml(targetExamDate)}</span>`;
                }

                function renderChallengeCards(container, list, bucket) {
                  container.innerHTML = '';
                  if (!list || list.length === 0) {
                    const msg =
                      bucket === 'active'
                        ? 'No active Target Challenges at the moment. Check back soon or practice any subject on the Arena!'
                        : bucket === 'upcoming'
                          ? 'No upcoming challenges scheduled right now.'
                          : 'No completed challenges yet.';
                    container.innerHTML = `<div class="empty-state">${msg}</div>`;
                    return;
                  }

                  list.forEach((ch) => {
                    const card = document.createElement('div');
                    card.className = 'challenge-card';

                    const isDaily = ch.challengeType === 'Daily';
                    const statusBadgeClass =
                      bucket === 'active' ? 'status-active' : bucket === 'upcoming' ? 'status-upcoming' : 'status-completed';
                    const statusText = bucket === 'active'
                      ? (isDaily && ch.currentDayNumber ? 'Day ' + ch.currentDayNumber + ' Live' : 'Live Now')
                      : (bucket === 'upcoming' ? 'Upcoming' : 'Completed');

                    const scopeLabel = ch.mode === 'mixed'
                      ? 'Mixed All Subjects'
                      : (ch.subject + (ch.subtopic && ch.subtopic !== 'ALL' ? ' • ' + ch.subtopic : ''));
                    const timeLabel = ch.timeLimitMin > 0 ? ch.timeLimitMin + ' min timer' : 'Untimed';
                    const attemptsLabel = ch.maxAttempts === 0
                      ? (isDaily ? 'Unlimited today' : 'Unlimited attempts')
                      : (ch.attemptsRemaining + ' of ' + ch.maxAttempts + (isDaily ? ' left today' : ' left'));
                    const myBestHtml = ch.bestPercentage !== null && ch.bestPercentage !== undefined
                      ? `<span class="meta-chip">🏅 ${isDaily ? 'Total' : 'Best'}: ${isDaily ? ch.totalScoreSum + ' pts' : ch.bestScore + ' (' + ch.bestPercentage + '%)'}</span>`
                      : '';

                    const countdownHtml = formatTargetCountdownBadge(ch.targetExamDate, ch.daysToTarget);
                    const typeChip = isDaily
                      ? `<span class="meta-chip">🗓️ Daily Series (${(ch.dailySchedule || []).length} Days)</span>`
                      : '';
                    const dateBadgeHtml = (!isDaily && ch.questionDate && ch.questionDate !== 'ALL')
                      ? `<span class="meta-chip">📅 Q Date: ${escapeHtml(ch.questionDate)}</span>`
                      : ((!isDaily && (ch.dateFrom || ch.dateTo))
                          ? `<span class="meta-chip">📅 Qs: ${escapeHtml(ch.dateFrom || 'Start')} → ${escapeHtml(ch.dateTo || 'Latest')}</span>`
                          : '');

                    card.innerHTML = `
        <div>
          <div class="challenge-card-head">
            <h3>${escapeHtml(ch.title)}</h3>
            <span class="status-badge ${statusBadgeClass}">${statusText}</span>
          </div>
          <p>${escapeHtml(ch.description || 'Official Civil Katta competitive challenge.')}</p>
        </div>

        <div class="challenge-meta-pills">
          ${countdownHtml}
          ${typeChip}
          <span class="meta-chip">${escapeHtml(formatFeedbackModeLabel(ch.feedbackMode))}</span>
          <span class="meta-chip">📚 ${escapeHtml(scopeLabel)}</span>
          ${dateBadgeHtml}
          <span class="meta-chip">❓ ${escapeHtml(ch.questionCount)} Qs${isDaily ? '/day' : ''}</span>
          <span class="meta-chip">⏱️ ${escapeHtml(timeLabel)}</span>
          <span class="meta-chip">⚡ +${ch.bonusXp} Bonus XP</span>
          <span class="meta-chip">👥 ${ch.participantCount || 0} joined</span>
          <span class="meta-chip">🎯 ${escapeHtml(attemptsLabel)}</span>
          ${myBestHtml}
          ${ch.endAt ? `<span class="meta-chip">⏳ Ends: ${escapeHtml(ch.endAt)}</span>` : ''}
        </div>

        <div class="challenge-card-actions">
          ${bucket === 'active'
            ? `<button type="button" class="btn btn-accent btn-sm enter-challenge-btn" ${ch.canAttempt ? '' : 'disabled'}>
                 ${ch.canAttempt ? (isDaily && ch.currentDayNumber ? '⚡ Attempt Day ' + ch.currentDayNumber : '⚡ Enter Challenge') : (isDaily ? 'Done for Today' : 'Attempts Used')}
               </button>`
            : ''}
          ${isDaily && (ch.dailySchedule || []).length > 0
            ? '<button type="button" class="btn btn-primary btn-sm ch-schedule-btn">📅 Day Schedule</button>'
            : ''}
          <button type="button" class="btn btn-outline btn-sm ch-leaderboard-btn">🏆 Leaderboard</button>
        </div>
      `;

                    const enterBtn = card.querySelector('.enter-challenge-btn');
                    if (enterBtn) {
                      enterBtn.addEventListener('click', () => startChallenge(ch.challengeId));
                    }
                    const schedBtn = card.querySelector('.ch-schedule-btn');
                    if (schedBtn) {
                      schedBtn.addEventListener('click', () => openDailyScheduleModal(ch));
                    }
                    card.querySelector('.ch-leaderboard-btn').addEventListener('click', () => {
                      state.leaderboardType = 'challenge';
                      state.leaderboardChallengeId = ch.challengeId;
                      state.leaderboardScope = 'overall';
                      state.leaderboardDayDate = '';
                      navigateProtected('leaderboard');
                    });

                    container.appendChild(card);
                  });
                }

                function openDailyScheduleModal(ch) {
                  $('dailyScheduleTitle').textContent = ch.title + ' — Daily Schedule';
                  const countdownText = ch.daysToTarget !== null && ch.daysToTarget !== undefined
                    ? (' • Target Exam in ' + ch.daysToTarget + ' day(s)')
                    : '';
                  $('dailyScheduleSubtitle').textContent =
                    'Past missed days are locked. Attempt today\'s challenge or review past attempted days.' + countdownText;

                  const body = $('dailyScheduleBody');
                  body.innerHTML = '';
                  const schedule = ch.dailySchedule || [];
                  if (schedule.length === 0) {
                    body.innerHTML = '<div class="empty-state">No schedule days configured.</div>';
                    $('dailyScheduleModal').classList.remove('hidden');
                    return;
                  }

                  const grid = document.createElement('div');
                  grid.className = 'daily-schedule-grid';

                  schedule.forEach((slot) => {
                    const slotCard = document.createElement('div');
                    slotCard.className = 'day-slot-card' +
                      (slot.state === 'today' ? ' day-today' : '') +
                      (slot.state === 'missed' ? ' day-missed' : '');

                    const badgeMap = {
                      today: '<span class="status-badge status-active">Today</span>',
                      attempted: '<span class="status-badge status-completed">Completed</span>',
                      missed: '<span class="status-badge status-archived">🔒 Missed</span>',
                      upcoming: '<span class="status-badge status-upcoming">Upcoming</span>'
                    };

                    const scoreInfo = slot.bestScore !== null && slot.bestScore !== undefined
                      ? `<div class="mono" style="font-size:0.86rem;">Score: <strong>${slot.bestScore}/${slot.totalQuestions} (${slot.bestPercentage}%)</strong></div>`
                      : `<div class="hint-text">${slot.state === 'missed' ? 'Day ended — closed for new attempts' : (slot.state === 'upcoming' ? 'Unlocks on ' + slot.date : 'Ready to attempt today')}</div>`;

                    slotCard.innerHTML = `
        <div>
          <div class="day-slot-head">
            <strong>Day ${slot.dayNumber}</strong>
            ${badgeMap[slot.state] || ''}
          </div>
          <div class="hint-text mono" style="margin-bottom:6px;">${escapeHtml(slot.date)}</div>
          ${scoreInfo}
        </div>
        <div class="action-btn-group">
          ${slot.canAttempt ? `<button type="button" class="btn btn-accent btn-sm slot-attempt-btn">⚡ Attempt Day ${slot.dayNumber}</button>` : ''}
          ${slot.bestAttemptId ? `<button type="button" class="btn btn-outline btn-sm slot-review-btn">📖 Review</button>` : ''}
          ${slot.state !== 'upcoming' ? `<button type="button" class="btn btn-ghost btn-sm slot-lb-btn">🏆 Day Rank</button>` : ''}
        </div>
      `;

                    const attBtn = slotCard.querySelector('.slot-attempt-btn');
                    if (attBtn) {
                      attBtn.addEventListener('click', () => {
                        closeDailyScheduleModal();
                        startChallenge(ch.challengeId);
                      });
                    }
                    const revBtn = slotCard.querySelector('.slot-review-btn');
                    if (revBtn) {
                      revBtn.addEventListener('click', () => {
                        closeDailyScheduleModal();
                        openPastAttemptReview(slot.bestAttemptId);
                      });
                    }
                    const lbBtn = slotCard.querySelector('.slot-lb-btn');
                    if (lbBtn) {
                      lbBtn.addEventListener('click', () => {
                        closeDailyScheduleModal();
                        state.leaderboardType = 'challenge';
                        state.leaderboardChallengeId = ch.challengeId;
                        state.leaderboardScope = 'daily';
                        state.leaderboardDayDate = slot.date;
                        navigateProtected('leaderboard');
                      });
                    }

                    grid.appendChild(slotCard);
                  });

                  body.appendChild(grid);
                  $('dailyScheduleModal').classList.remove('hidden');
                }

                function closeDailyScheduleModal() {
                  $('dailyScheduleModal').classList.add('hidden');
                }

                async function startChallenge(challengeId) {
                  setLoading(true, 'Entering Target Challenge...');
                  try {
                    const res = await apiPost('startChallengeAttempt', { challengeId });
                    if (!res.ok) {
                      showToast(res.error || 'Could not start challenge.', 'error');
                      return;
                    }

                    if (!res.questions || res.questions.length === 0) {
                      showToast('This challenge has no matching questions yet.', 'warning');
                      return;
                    }

                    if (res.challenge && res.challenge.language) {
                      applyLangMode(res.challenge.language);
                    }

                    stopExamTimer();
                    const hasInlineAnswers = Boolean(res.questions[0] && res.questions[0].correctAnswer);
                    const resolvedFeedbackMode = (res.challenge && res.challenge.feedbackMode)
                      || (hasInlineAnswers ? 'SPEED' : 'SECURE_IMMEDIATE');
                    state.exam = {
                      isChallenge: true,
                      challenge: res.challenge,
                      feedbackMode: resolvedFeedbackMode,
                      attemptId: res.attemptId,
                      subject: res.challenge.subject,
                      subtopic: res.challenge.subtopic,
                      questions: res.questions,
                      currentIndex: 0,
                      answers: {},
                      locked: {},
                      score: 0,
                      streak: 0,
                      bestStreak: 0,
                      xpEarned: 0,
                      badges: [],
                      elapsedSeconds: 0,
                      timeLimitSec: (res.challenge.timeLimitMin || 0) * 60,
                      timerInterval: null,
                      checkingAnswer: false,
                      checkingQuestionId: null,
                      pendingOptionKey: null,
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

                /* ==========================================================================
                 * COMPETITIVE LEADERBOARDS
                 * ======================================================================== */
                async function loadLeaderboardView(forceToast) {
                  setLoading(true, 'Loading Competitive Leaderboard...');
                  try {
                    const res = await apiPost('getLeaderboard', {
                      type: state.leaderboardType,
                      challengeId: state.leaderboardChallengeId,
                      scope: state.leaderboardScope,
                      date: state.leaderboardDayDate
                    });

                    if (!res.ok) {
                      showToast(res.error || 'Failed to load leaderboard.', 'error');
                      return;
                    }

                    state.leaderboardData = res;
                    renderLeaderboardView(res);
                    showView('leaderboard');
                    if (forceToast) showToast('Rankings refreshed.', 'info');
                  } catch (err) {
                    showToast(err.message, 'error');
                  } finally {
                    setLoading(false);
                  }
                }

                function renderLeaderboardView(data) {
                  const isChallenge = data.type === 'challenge';
                  const selCh = data.selectedChallenge;
                  const isDailyCh = Boolean(isChallenge && selCh && selCh.challengeType === 'Daily');
                  const isDailyScope = isDailyCh && data.scope === 'daily';

                  $('lbTabGlobal').classList.toggle('active', !isChallenge);
                  $('lbTabChallenge').classList.toggle('active', isChallenge);
                  $('lbChallengePickerWrap').classList.toggle('hidden', !isChallenge);
                  $('lbDailyScopeWrap').classList.toggle('hidden', !isDailyCh);

                  if (isDailyCh) {
                    $('lbScopeOverall').classList.toggle('active', !isDailyScope);
                    $('lbScopeDaily').classList.toggle('active', isDailyScope);
                    const daySel = $('leaderboardDaySelect');
                    daySel.classList.toggle('hidden', !isDailyScope);
                    daySel.innerHTML = '';
                    (data.availableDays || []).forEach((d) => {
                      const opt = document.createElement('option');
                      opt.value = d.date;
                      opt.textContent = 'Day ' + d.dayNumber + ' (' + d.date + ')';
                      daySel.appendChild(opt);
                    });
                    if (data.selectedDate) {
                      daySel.value = data.selectedDate;
                      state.leaderboardDayDate = data.selectedDate;
                    }
                  }

                  const metaBanner = $('lbChallengeMetaBanner');
                  if (isChallenge && selCh) {
                    const countdown = formatTargetCountdownBadge(selCh.targetExamDate, selCh.daysToTarget);
                    const scopeDesc = isDailyCh
                      ? (isDailyScope ? ('📅 Daily Leaderboard for ' + data.selectedDate) : '🏆 Overall Cumulative Multi-Day Standings')
                      : '🔥 Standard Challenge Standings';
                    metaBanner.classList.remove('hidden');
                    metaBanner.innerHTML = `<span><strong>${escapeHtml(selCh.title)}</strong> — ${scopeDesc}</span>${countdown}`;
                  } else {
                    metaBanner.classList.add('hidden');
                    metaBanner.innerHTML = '';
                  }

                  const chSelect = $('leaderboardChallengeSelect');
                  const challenges = data.challenges || [];
                  chSelect.innerHTML = '';
                  if (challenges.length === 0) {
                    const opt = document.createElement('option');
                    opt.value = '';
                    opt.textContent = 'No Active/Completed Challenges';
                    chSelect.appendChild(opt);
                  } else {
                    challenges.forEach((c) => {
                      const opt = document.createElement('option');
                      opt.value = c.challengeId;
                      opt.textContent = c.title + ' (' + (c.challengeType === 'Daily' ? 'Daily • ' : '') + c.status + ')';
                      chSelect.appendChild(opt);
                    });
                    if (selCh) {
                      chSelect.value = selCh.challengeId;
                      state.leaderboardChallengeId = selCh.challengeId;
                    }
                  }

                  // My Rank Banner
                  const myBanner = $('myRankBanner');
                  if (data.myEntry) {
                    myBanner.classList.remove('hidden');
                    if (isChallenge) {
                      const daysLabel = (isDailyCh && !isDailyScope) ? ` • ${data.myEntry.daysCompleted} day(s)` : '';
                      myBanner.innerHTML = `
          <span>Your Rank: <strong>#${data.myEntry.rank}</strong> of ${data.totalParticipants}</span>
          <span class="mono">${data.myEntry.score}/${data.myEntry.totalQuestions} (${data.myEntry.percentage}%)${daysLabel} • ⏱️ ${escapeHtml(data.myEntry.timeTaken)}</span>
        `;
                    } else {
                      myBanner.innerHTML = `
          <span>Your Global Rank: <strong>#${data.myEntry.rank}</strong> of ${data.totalStudentsRanked}</span>
          <span class="mono">Lv. ${data.myEntry.level} • ${data.myEntry.xp} XP • Avg ${data.myEntry.averagePercentage}%</span>
        `;
                    }
                  } else {
                    myBanner.classList.add('hidden');
                  }

                  // Podium Top 3
                  const entries = data.entries || [];
                  const podium = $('leaderboardPodium');
                  podium.innerHTML = '';
                  const medals = ['🥇', '🥈', '🥉'];
                  entries.slice(0, 3).forEach((entry, idx) => {
                    const card = document.createElement('div');
                    card.className = 'podium-card rank-' + (idx + 1);
                    const statLine = isChallenge
                      ? `${entry.score}/${entry.totalQuestions} (${entry.percentage}%)${isDailyCh && !isDailyScope ? ' • ' + entry.daysCompleted + 'd' : ''} • ${entry.timeTaken}`
                      : `${entry.xp} XP • Lv. ${entry.level} • Avg ${entry.averagePercentage}%`;
                    card.innerHTML = `
        <div class="podium-medal">${medals[idx]}</div>
        <div class="podium-name">${escapeHtml(entry.studentName)}${entry.isMe ? ' (You)' : ''}</div>
        <div class="podium-stat">${escapeHtml(statLine)}</div>
      `;
                    podium.appendChild(card);
                  });

                  // Full Ranking Table
                  const wrap = $('leaderboardTableWrap');
                  wrap.innerHTML = '';
                  if (entries.length === 0) {
                    wrap.innerHTML = '<div class="empty-state">No ranked participants yet. Be the first to compete!</div>';
                    return;
                  }

                  const table = document.createElement('table');
                  table.className = 'history-table';
                  if (isChallenge) {
                    const showDaysCol = isDailyCh && !isDailyScope;
                    table.innerHTML = `
        <thead>
          <tr>
            <th>Rank</th>
            <th>Aspirant</th>
            ${showDaysCol ? '<th>Days</th>' : ''}
            <th>${showDaysCol ? 'Total Score' : 'Score'}</th>
            <th>Accuracy</th>
            <th>Time Taken</th>
            <th>Bonus XP</th>
          </tr>
        </thead>
        <tbody></tbody>
      `;
                      const tbody = table.querySelector('tbody');
                      entries.forEach((e) => {
                        const tr = document.createElement('tr');
                        if (e.isMe) tr.className = 'row-highlight-me';
                        tr.innerHTML = `
          <td class="mono"><strong>#${e.rank}</strong></td>
          <td><strong>${escapeHtml(e.studentName)}</strong>${e.isMe ? ' <span class="tag tag-subject">You</span>' : ''}</td>
          ${showDaysCol ? `<td class="mono">${e.daysCompleted}d</td>` : ''}
          <td class="mono">${e.score}/${e.totalQuestions}</td>
          <td class="mono">${e.percentage}%</td>
          <td class="mono">${escapeHtml(e.timeTaken)}</td>
          <td class="mono">+${e.bonusXpAwarded} XP</td>
        `;
                        tbody.appendChild(tr);
                      });
                    } else {
                      table.innerHTML = `
        <thead>
          <tr>
            <th>Rank</th>
            <th>Aspirant</th>
            <th>Level</th>
            <th>Total XP</th>
            <th>Exams</th>
            <th>Avg Score</th>
            <th>Best Score</th>
          </tr>
        </thead>
        <tbody></tbody>
      `;
                      const tbody = table.querySelector('tbody');
                      entries.forEach((e) => {
                        const tr = document.createElement('tr');
                        if (e.isMe) tr.className = 'row-highlight-me';
                        tr.innerHTML = `
          <td class="mono"><strong>#${e.rank}</strong></td>
          <td><strong>${escapeHtml(e.studentName)}</strong>${e.isMe ? ' <span class="tag tag-subject">You</span>' : ''}</td>
          <td class="mono">Lv. ${e.level}</td>
          <td class="mono"><strong>${e.xp} XP</strong></td>
          <td class="mono">${e.examsAttempted}</td>
          <td class="mono">${e.averagePercentage}%</td>
          <td class="mono">${e.bestPercentage}%</td>
        `;
                        tbody.appendChild(tr);
                      });
                    }
                    wrap.appendChild(table);
                  }

                  /* ==========================================================================
                   * SECURE ADMINISTRATOR CONSOLE
                   * ======================================================================== */
                  async function loadAdminView(forceToast) {
                    setLoading(true, 'Loading Administrator Console...');
                    try {
                      const res = await apiPost('adminGetOverview');
                      if (!res.ok) {
                        showToast(res.error || 'Access denied.', 'error');
                        return;
                      }

                      state.adminData = res;
                      renderAdminOverview(res);
                      showView('admin');
                      if (forceToast) showToast('Admin console synced with Google Sheets.', 'info');
                    } catch (err) {
                      showToast(err.message, 'error');
                    } finally {
                      setLoading(false);
                    }
                  }

                  function switchAdminTab(tabName) {
                    document.querySelectorAll('.admin-subtabs .filter-pill').forEach((btn) => {
                      btn.classList.toggle('active', btn.dataset.adminTab === tabName);
                    });
                    $('adminTabChallenges').classList.toggle('hidden', tabName !== 'challenges');
                    $('adminTabQuestions').classList.toggle('hidden', tabName !== 'questions');
                    $('adminTabStudents').classList.toggle('hidden', tabName !== 'students');
                  }

                  function renderAdminOverview(data) {
                    const challenges = data.challenges || [];
                    const students = data.students || [];
                    const qStats = data.questionStats || {};

                    $('adminStatChallenges').textContent = challenges.length;
                    $('adminStatActiveChallenges').textContent = challenges.filter((c) => c.status === 'Active').length;
                    $('adminStatQuestions').textContent = (qStats.totalQuestions || 0) + ' (' + (qStats.bilingualCount || 0) + ' MR)';
                    $('adminStatStudents').textContent = students.length;

                    // Populate Subject dropdown for Add Bilingual Question form
                    const subjects = (CFG.SUBJECTS || []).map((s) => s.name);
                    const qSubSel = $('adminQSubject');
                    const prevQSub = qSubSel.value;
                    qSubSel.innerHTML = '';
                    subjects.forEach((name) => {
                      const opt = document.createElement('option');
                      opt.value = name;
                      opt.textContent = name + ' (' + ((qStats.subjectCounts && qStats.subjectCounts[name]) || 0) + ')';
                      qSubSel.appendChild(opt);
                    });
                    if (prevQSub && subjects.includes(prevQSub)) qSubSel.value = prevQSub;

                    if (state.adminSelectedSubjects.length === 0 && subjects.length > 0) {
                      state.adminSelectedSubjects = [subjects[0]];
                    }
                    populateDateSelect($('adminChQuestionDate'), data.availableDates || []);
                    renderAdminChallengeMultiSelectors();
                    updateAdminChallengeTypeFields();
                    updateAdminChallengeModeFields();
                    updateAdminChallengeMatchingBadge();
                    renderAdminChallengesTable();
                    renderAdminQuestionCoverage(qStats);
                    renderAdminStudentsTable();
                  }

  function getAdminAvailableSubtopicsForSubjects(selectedSubjects) {
                        const map = (state.adminData && state.adminData.questionStats && state.adminData.questionStats.subtopicsBySubject) || {};
                        const set = new Set();
                        (selectedSubjects || []).forEach((subj) => {
                          (map[subj] || []).forEach((st) => set.add(st));
                        });
                        return Array.from(set).sort();
                      }

  function renderAdminChallengeMultiSelectors() {
                        const qStats = (state.adminData && state.adminData.questionStats) || {};
                        const counts = qStats.subjectCounts || {};
                        const subjects = (CFG.SUBJECTS || []).map((s) => ({
                          value: s.name,
                          label: s.name + ' (' + (counts[s.name] || 0) + ')'
                        }));

                        renderMultiCheckboxGroup($('adminChSubjectsBox'), subjects, state.adminSelectedSubjects, (val, checked) => {
                          if (checked) {
                            if (!state.adminSelectedSubjects.includes(val)) state.adminSelectedSubjects.push(val);
                          } else {
                            state.adminSelectedSubjects = state.adminSelectedSubjects.filter((x) => x !== val);
                          }
                          renderAdminChallengeMultiSelectors();
                          updateAdminChallengeMatchingBadge();
                        });
                        renderAdminSubtopicCheckboxes();
                      }

  function renderAdminSubtopicCheckboxes() {
                        const map = (state.adminData && state.adminData.questionStats && state.adminData.questionStats.subtopicsBySubject) || {};
                        const items = [];
                        const valid = new Set();
                        state.adminSelectedSubjects.forEach((subj) => {
                          (map[subj] || []).forEach((st) => {
                            valid.add(st);
                            items.push({
                              value: st,
                              label: (state.adminSelectedSubjects.length > 1 ? subj + ': ' : '') + st
                            });
                          });
                        });
                        state.adminSelectedSubtopics = state.adminSelectedSubtopics.filter((t) => valid.has(t));
                        renderMultiCheckboxGroup($('adminChSubtopicsBox'), items, state.adminSelectedSubtopics, (val, checked) => {
                          if (checked) {
                            if (!state.adminSelectedSubtopics.includes(val)) state.adminSelectedSubtopics.push(val);
                          } else {
                            state.adminSelectedSubtopics = state.adminSelectedSubtopics.filter((x) => x !== val);
                          }
                          renderAdminSubtopicCheckboxes();
                          updateAdminChallengeMatchingBadge();
                        });
                      }

  function updateAdminChallengeTypeFields() {
                        const isDaily = $('adminChType').value === 'Daily';
                        $('adminDailyInfoBanner').classList.toggle('hidden', !isDaily);
                        $('adminChQDateWrap').classList.toggle('hidden', isDaily);
                        $('adminChDateFromWrap').classList.toggle('hidden', isDaily);
                        $('adminChDateToWrap').classList.toggle('hidden', isDaily);
                        updateAdminChallengeMatchingBadge();
                      }

  function updateAdminChallengeMatchingBadge() {
    const facets = state.adminData && state.adminData.questionFacets;
    if (!Array.isArray(facets)) return;
    const isDaily = $('adminChType').value === 'Daily';
    const count = countMatchingQuestionsByFacets(facets, {
      mode: $('adminChMode').value,
      requireSubject: true,
      subjects: state.adminSelectedSubjects,
      subtopics: state.adminSelectedSubtopics,
      questionDate: isDaily ? 'ALL' : $('adminChQuestionDate').value,
      dateFrom: isDaily ? '' : $('adminChDateFrom').value,
      dateTo: isDaily ? '' : $('adminChDateTo').value
    });
    $('adminChMatchingBadge').textContent = count + ' matching pool question' + (count === 1 ? '' : 's');
  }

  function updateAdminChallengeModeFields() {
    const isMixed = $('adminChMode').value === 'mixed';
    $('adminChSubjectWrap').classList.toggle('hidden', isMixed);
    $('adminChSubtopicWrap').classList.toggle('hidden', isMixed);
  }

  function renderAdminChallengesTable() {
                        const wrap = $('adminChallengesTableWrap');
                        wrap.innerHTML = '';
                        const filter = $('adminChallengeFilterSelect').value;
                        const list = ((state.adminData && state.adminData.challenges) || []).filter(
                          (c) => filter === 'ALL' || c.status === filter
                        );

                        if (list.length === 0) {
                          wrap.innerHTML = '<div class="empty-state">No challenges match this filter. Create one above!</div>';
                          return;
                        }

                        const table = document.createElement('table');
                        table.className = 'history-table';
                        table.innerHTML = `
      <thead>
        <tr>
          <th>Title</th>
          <th>Scope</th>
          <th>Qs / Time</th>
          <th>Bonus XP</th>
          <th>Attempts</th>
          <th>Status</th>
          <th>Admin Controls</th>
        </tr>
      </thead>
      <tbody></tbody>
    `;

                        const tbody = table.querySelector('tbody');
                        list.forEach((ch) => {
                          const tr = document.createElement('tr');
      const isDaily = ch.challengeType === 'Daily';
      const scope = ch.mode === 'mixed' ? 'Mixed' : (ch.subject + (ch.subtopic !== 'ALL' ? ' / ' + ch.subtopic : ''));
      const dateFilterLabel = (!isDaily && ch.questionDate && ch.questionDate !== 'ALL')
        ? ('Q Date: ' + ch.questionDate)
        : ((!isDaily && (ch.dateFrom || ch.dateTo)) ? ('Q Dates: ' + (ch.dateFrom || 'Start') + ' → ' + (ch.dateTo || 'Latest')) : '');
      const targetLabel = ch.targetExamDate ? ('Target: ' + ch.targetExamDate) : '';
      const statusCls = 'status-' + ch.status.toLowerCase();
      tr.innerHTML = `
        <td>
          <strong>${escapeHtml(ch.title)}</strong>
          <div class="hint-text mono">${escapeHtml(ch.challengeId)} • ${isDaily ? '🗓️ Daily' : '⚡ Standard'} • ${escapeHtml(formatFeedbackModeLabel(ch.feedbackMode))}</div>
        </td>
        <td>
          ${escapeHtml(scope)}
          ${dateFilterLabel ? `<div class="hint-text">${escapeHtml(dateFilterLabel)}</div>` : ''}
          ${targetLabel ? `<div class="hint-text">${escapeHtml(targetLabel)}</div>` : ''}
        </td>
        <td class="mono">${escapeHtml(ch.questionCount)} Qs / ${ch.timeLimitMin > 0 ? ch.timeLimitMin + 'm' : '∞'}</td>
        <td class="mono">+${ch.bonusXp}</td>
        <td class="mono">${ch.attemptsCount || 0}</td>
        <td><span class="status-badge ${statusCls}">${escapeHtml(ch.status)}</span></td>
        <td>
          <div class="action-btn-group">
            <button type="button" class="btn btn-ghost btn-sm adm-edit-btn">Edit</button>
            <button type="button" class="btn btn-ghost btn-sm adm-clone-btn">Clone</button>
            ${ch.status !== 'Active' ? '<button type="button" class="btn btn-success btn-sm adm-activate-btn">Activate</button>' : ''}
            ${ch.status !== 'Completed' ? '<button type="button" class="btn btn-primary btn-sm adm-complete-btn">Complete</button>' : ''}
            ${ch.status !== 'Archived' ? '<button type="button" class="btn btn-outline btn-sm adm-archive-btn">Archive</button>' : ''}
            ${ch.attemptsCount > 0 ? '<button type="button" class="btn btn-warning btn-sm adm-clear-btn">Clear Scores</button>' : ''}
            <button type="button" class="btn btn-danger btn-sm adm-delete-btn">Delete</button>
          </div>
        </td>
      `;

                          tr.querySelector('.adm-edit-btn').addEventListener('click', () => loadChallengeIntoAdminForm(ch, false));
                          tr.querySelector('.adm-clone-btn').addEventListener('click', () => loadChallengeIntoAdminForm(ch, true));

                          const actBtn = tr.querySelector('.adm-activate-btn');
                          if (actBtn) actBtn.addEventListener('click', () => updateAdminChallengeStatus(ch.challengeId, 'Active'));

                          const compBtn = tr.querySelector('.adm-complete-btn');
                          if (compBtn) compBtn.addEventListener('click', () => updateAdminChallengeStatus(ch.challengeId, 'Completed'));

                          const archBtn = tr.querySelector('.adm-archive-btn');
                          if (archBtn) archBtn.addEventListener('click', () => updateAdminChallengeStatus(ch.challengeId, 'Archived'));

                          const clrBtn = tr.querySelector('.adm-clear-btn');
                          if (clrBtn) {
                            clrBtn.addEventListener('click', async () => {
                              if (!window.confirm('Clear all Challenge Attempts leaderboard scores for "' + ch.title + '"?')) return;
                              await adminAction('adminClearChallengeAttempts', { challengeId: ch.challengeId });
                            });
                          }

                          tr.querySelector('.adm-delete-btn').addEventListener('click', () => {
                            if (!window.confirm('Permanently delete challenge "' + ch.title + '"?')) return;
                            updateAdminChallengeStatus(ch.challengeId, 'DELETE');
                          });

                          tbody.appendChild(tr);
                        });

                        wrap.appendChild(table);
                      }

  function toDatetimeLocalValue(raw) {
                        if (!raw) return '';
                        const s = String(raw).trim().replace(' ', 'T');
                        return s.length >= 16 ? s.slice(0, 16) : '';
                      }

  function loadChallengeIntoAdminForm(ch, isClone) {
                        $('adminChallengeId').value = isClone ? '' : ch.challengeId;
                        $('adminChallengeFormTitle').textContent = isClone
                          ? '🧬 Clone Challenge'
                          : ('✏️ Edit Challenge: ' + ch.title);
                        $('adminCancelEditChallengeBtn').classList.toggle('hidden', isClone);
                        $('adminSaveChallengeBtn').textContent = isClone ? 'Create Cloned Challenge 🚀' : 'Update Challenge ✓';

                        $('adminChTitle').value = isClone ? (ch.title + ' (Copy)') : ch.title;
                        $('adminChDescription').value = ch.description || '';
                        $('adminChType').value = ch.challengeType === 'Daily' ? 'Daily' : 'Standard';
                        $('adminChTargetExamDate').value = ch.targetExamDate || '';
                        updateAdminChallengeTypeFields();
                        $('adminChMode').value = ch.mode || 'subject';
                        updateAdminChallengeModeFields();
    if (ch.mode !== 'mixed') {
      state.adminSelectedSubjects = (ch.subject && ch.subject !== 'ALL')
        ? ch.subject.split(',').map((s) => s.trim()).filter(Boolean)
        : (CFG.SUBJECTS || []).map((s) => s.name);
      state.adminSelectedSubtopics = (ch.subtopic && ch.subtopic !== 'ALL')
        ? ch.subtopic.split(',').map((s) => s.trim()).filter(Boolean)
        : [];
      renderAdminChallengeMultiSelectors();
    }
    $('adminChQuestionDate').value = ch.questionDate && Array.from($('adminChQuestionDate').options).some((o) => o.value === ch.questionDate)
      ? ch.questionDate
      : 'ALL';
    $('adminChDateFrom').value = ch.dateFrom || '';
    $('adminChDateTo').value = ch.dateTo || '';
    updateAdminChallengeMatchingBadge();
    $('adminChCount').value = ch.questionCount || '10';
    $('adminChLanguage').value = ch.language || 'BOTH';
    $('adminChTimeLimit').value = ch.timeLimitMin || 0;
    $('adminChMaxAttempts').value = ch.maxAttempts != null ? ch.maxAttempts : 1;
    $('adminChBonusXp').value = ch.bonusXp || 0;
    $('adminChFeedbackMode').value = ch.feedbackMode || 'SPEED';
    $('adminChStatus').value = isClone ? 'Draft' : (ch.status || 'Draft');
    $('adminChStartAt').value = toDatetimeLocalValue(ch.startAt);
    $('adminChEndAt').value = toDatetimeLocalValue(ch.endAt);

    $('adminChallengeForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function resetAdminChallengeForm() {
    $('adminChallengeForm').reset();
    $('adminChallengeId').value = '';
    $('adminChFeedbackMode').value = 'SPEED';
    $('adminChallengeFormTitle').textContent = '➕ Create New Target Challenge';
    $('adminCancelEditChallengeBtn').classList.add('hidden');
    $('adminSaveChallengeBtn').textContent = 'Save Target Challenge 🚀';
    const subjects = (CFG.SUBJECTS || []).map((s) => s.name);
    state.adminSelectedSubjects = subjects.length ? [subjects[0]] : [];
    state.adminSelectedSubtopics = [];
    renderAdminChallengeMultiSelectors();
    updateAdminChallengeTypeFields();
    updateAdminChallengeModeFields();
    updateAdminChallengeMatchingBadge();
  }

  async function onAdminSaveChallenge(e) {
    e.preventDefault();
    const challengeType = $('adminChType').value;
    const mode = $('adminChMode').value;
    const dateFrom = $('adminChDateFrom').value;
    const dateTo = $('adminChDateTo').value;
    if (challengeType !== 'Daily' && dateFrom && dateTo && dateFrom > dateTo) {
      showToast('"Questions From Date" cannot be after "Questions To Date".', 'warning');
      return;
    }
    if (mode !== 'mixed' && state.adminSelectedSubjects.length === 0) {
      showToast('Please select at least 1 subject (or use Mixed mode).', 'warning');
      return;
    }

    const payload = {
      challengeId: $('adminChallengeId').value.trim(),
      title: $('adminChTitle').value.trim(),
      description: $('adminChDescription').value.trim(),
      challengeType: challengeType,
      targetExamDate: $('adminChTargetExamDate').value,
      mode: mode,
      subjects: mode === 'mixed' ? [] : state.adminSelectedSubjects.slice(),
      subtopics: mode === 'mixed' ? [] : state.adminSelectedSubtopics.slice(),
      questionDate: challengeType === 'Daily' ? 'ALL' : $('adminChQuestionDate').value,
      dateFrom: challengeType === 'Daily' ? '' : dateFrom,
      dateTo: challengeType === 'Daily' ? '' : dateTo,
      questionCount: $('adminChCount').value.trim(),
      language: $('adminChLanguage').value,
      timeLimitMin: $('adminChTimeLimit').value,
      maxAttempts: $('adminChMaxAttempts').value,
      bonusXp: $('adminChBonusXp').value,
      feedbackMode: $('adminChFeedbackMode').value,
      status: $('adminChStatus').value,
      startAt: $('adminChStartAt').value,
      endAt: $('adminChEndAt').value
    };

    const ok = await adminAction('adminSaveChallenge', payload);
    if (ok) resetAdminChallengeForm();
  }

                          async function updateAdminChallengeStatus(challengeId, status) {
                            await adminAction('adminUpdateChallengeStatus', { challengeId, status });
                          }

                          async function onAdminAddQuestion(e) {
                            e.preventDefault();
                            const payload = {
                              subject: $('adminQSubject').value,
                              subtopic: $('adminQSubtopic').value.trim(),
                              question: $('adminQTextEn').value.trim(),
                              optionA: $('adminQOptAEn').value.trim(),
                              optionB: $('adminQOptBEn').value.trim(),
                              optionC: $('adminQOptCEn').value.trim(),
                              optionD: $('adminQOptDEn').value.trim(),
                              correctAnswer: $('adminQCorrect').value,
                              explanation: $('adminQExpEn').value.trim(),
                              importantPoints: $('adminQPointsEn').value.trim(),
                              questionMr: $('adminQTextMr').value.trim(),
                              optionAMr: $('adminQOptAMr').value.trim(),
                              optionBMr: $('adminQOptBMr').value.trim(),
                              optionCMr: $('adminQOptCMr').value.trim(),
                              optionDMr: $('adminQOptDMr').value.trim(),
                              explanationMr: $('adminQExpMr').value.trim(),
                              importantPointsMr: $('adminQPointsMr').value.trim()
                            };

                            const ok = await adminAction('adminAddQuestion', payload);
                            if (ok) {
                              $('adminAddQuestionForm').reset();
                            }
                          }

                          function renderAdminQuestionCoverage(qStats) {
                            const container = $('adminQuestionCoverage');
                            container.innerHTML = '';
                            const counts = qStats.subjectCounts || {};
                            const total = Math.max(1, qStats.totalQuestions || 0);

                            (CFG.SUBJECTS || []).forEach((s) => {
                              const cnt = counts[s.name] || 0;
                              const pct = Math.round((cnt / total) * 100);
                              const row = document.createElement('div');
                              row.className = 'subj-perf-row';
                              row.innerHTML = `
        <div class="subj-perf-head">
          <span>${s.icon} ${escapeHtml(s.name)}</span>
          <span class="mono">${cnt} Qs (${pct}%)</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${pct}%;"></div>
        </div>
      `;
                              container.appendChild(row);
                            });
                          }

                          function renderAdminStudentsTable() {
                            const wrap = $('adminStudentsTableWrap');
                            wrap.innerHTML = '';
                            const query = ($('adminStudentSearch').value || '').trim().toLowerCase();
                            const list = ((state.adminData && state.adminData.students) || []).filter((s) => {
                              if (!query) return true;
                              return (
                                s.name.toLowerCase().includes(query) ||
                                s.email.toLowerCase().includes(query) ||
                                s.studentId.toLowerCase().includes(query)
                              );
                            });

                            if (list.length === 0) {
                              wrap.innerHTML = '<div class="empty-state">No student accounts matched your search.</div>';
                              return;
                            }

                            const table = document.createElement('table');
                            table.className = 'history-table';
                            table.innerHTML = `
      <thead>
        <tr>
          <th>Student ID</th>
          <th>Name</th>
          <th>Email</th>
          <th>Role</th>
          <th>Status</th>
          <th>Joined</th>
          <th>Controls</th>
        </tr>
      </thead>
      <tbody></tbody>
    `;

                            const tbody = table.querySelector('tbody');
                            list.forEach((st) => {
                              const isMe = state.student && st.studentId === state.student.studentId;
                              const isAdmin = String(st.role).toLowerCase() === 'admin';
                              const isActive = String(st.accountStatus).toLowerCase() === 'active';
                              const tr = document.createElement('tr');
                              tr.innerHTML = `
        <td class="mono">${escapeHtml(st.studentId)}</td>
        <td><strong>${escapeHtml(st.name)}</strong>${isMe ? ' <span class="tag tag-subject">You</span>' : ''}</td>
        <td>${escapeHtml(st.email)}</td>
        <td><span class="status-badge ${isAdmin ? 'status-upcoming' : 'status-archived'}">${escapeHtml(st.role)}</span></td>
        <td><span class="status-badge ${isActive ? 'status-active' : 'status-draft'}">${escapeHtml(st.accountStatus)}</span></td>
        <td>${escapeHtml(st.registrationDate)}</td>
        <td>
          ${isMe
                                  ? '<span class="hint-text">Current Admin</span>'
                                  : `<div class="action-btn-group">
                 <button type="button" class="btn btn-outline btn-sm adm-role-btn">${isAdmin ? 'Set Student' : 'Make Admin'}</button>
                 <button type="button" class="btn ${isActive ? 'btn-danger' : 'btn-success'} btn-sm adm-status-btn">${isActive ? 'Suspend' : 'Activate'}</button>
               </div>`
                                }
        </td>
      `;

                              const roleBtn = tr.querySelector('.adm-role-btn');
                              if (roleBtn) {
                                roleBtn.addEventListener('click', () => {
                                  const nextRole = isAdmin ? 'Student' : 'Admin';
                                  if (!window.confirm('Change role for ' + st.name + ' to ' + nextRole + '?')) return;
                                  adminAction('adminUpdateStudent', { studentId: st.studentId, role: nextRole });
                                });
                              }

                              const statusBtn = tr.querySelector('.adm-status-btn');
                              if (statusBtn) {
                                statusBtn.addEventListener('click', () => {
                                  const nextStatus = isActive ? 'Suspended' : 'Active';
                                  if (!window.confirm('Set account status for ' + st.name + ' to ' + nextStatus + '?')) return;
                                  adminAction('adminUpdateStudent', { studentId: st.studentId, accountStatus: nextStatus });
                                });
                              }

                              tbody.appendChild(tr);
                            });

                            wrap.appendChild(table);
                          }

                          async function adminAction(actionName, payload) {
                            setLoading(true, 'Applying admin update...');
                            try {
                              const res = await apiPost(actionName, payload);
                              if (!res.ok) {
                                showToast(res.error || 'Admin action failed.', 'error');
                                return false;
                              }
                              showToast(res.message || 'Updated successfully.', 'success');
                              await loadAdminView(false);
                              return true;
                            } catch (err) {
                              showToast(err.message, 'error');
                              return false;
                            } finally {
                              setLoading(false);
                            }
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
