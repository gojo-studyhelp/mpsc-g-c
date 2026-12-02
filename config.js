/**11
 * ============================================================================
 * CIVIL KATTA EXAM ARENA — FRONTEND CONFIGURATION (config.js)
 * ============================================================================
 * Note: Keep this file free of any secrets, passwords, or private keys.
 * Only public UI metadata and your deployed Apps Script Web App URL belong here.
 * ============================================================================
 */

window.APP_CONFIG = {
  WEBSITE_NAME: 'Civil Katta Exam Arena',
  BRAND_SHORT: 'CIVIL KATTA',
  TAGLINE: 'MPSC • MJP • PWD • WRD • PMC Competitive Exam Arena',
  SPREADSHEET_NAME: 'mpsc g c',
  QUESTIONS_WORKSHEET_NAME: 'Questions',

  /**
   * STEP: After deploying Code.gs as a Google Apps Script Web App
   * (Execute as: Me | Who has access: Anyone), paste the Web App URL below.
   * Example: 'https://script.google.com/macros/s/AKfycb.../exec'
   */
  API_URL: 'https://script.google.com/macros/s/AKfycbwdfHMvK9_ZICxUII_dzlhDF6Y_b0JO_DcokQauN33-xGCbYyV0UkAMBTkdKAGhD0hzXg/exec',

  QUESTION_COUNT_OPTIONS: [10, 20, 25, 50, 'ALL'],
  REQUEST_TIMEOUT_MS: 25000,

  SUBJECTS: [
    {
      name: 'Polity',
      icon: '⚖️',
      subtitle: 'Constitution, Governance & Panchayati Raj',
      accent: '#3b82f6',
      gradient: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)'
    },
    {
      name: 'Economics',
      icon: '📈',
      subtitle: 'Indian Economy, Budget & Fiscal Policy',
      accent: '#10b981',
      gradient: 'linear-gradient(135deg, #059669 0%, #047857 100%)'
    },
    {
      name: 'Geography',
      icon: '🌍',
      subtitle: 'Maharashtra, India & Physical Geography',
      accent: '#06b6d4',
      gradient: 'linear-gradient(135deg, #0891b2 0%, #0e7490 100%)'
    },
    {
      name: 'History',
      icon: '🏛️',
      subtitle: 'Modern India & Maharashtra Reformers',
      accent: '#f59e0b',
      gradient: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)'
    },
    {
      name: 'Science',
      icon: '🔬',
      subtitle: 'Physics, Chemistry & Everyday Biology',
      accent: '#a855f7',
      gradient: 'linear-gradient(135deg, #9333ea 0%, #7e22ce 100%)'
    },
    {
      name: 'Mathematics',
      icon: '🧮',
      subtitle: 'Arithmetic, Algebra & Quantitative Aptitude',
      accent: '#ec4899',
      gradient: 'linear-gradient(135deg, #db2777 0%, #be185d 100%)'
    },
    {
      name: 'Reasoning',
      icon: '🧩',
      subtitle: 'Logical, Analytical & Verbal Reasoning',
      accent: '#6366f1',
      gradient: 'linear-gradient(135deg, #4f46e5 0%, #4338ca 100%)'
    },
    {
      name: 'Civil Engineering',
      icon: '🏗️',
      subtitle: 'SOM, RCC, Hydraulics, Surveying & Highway',
      accent: '#f97316',
      gradient: 'linear-gradient(135deg, #ea580c 0%, #c2410c 100%)'
    },
    {
      name: 'Current Affairs',
      icon: '⚡',
      subtitle: 'National, State Schemes & Recent Updates',
      accent: '#ef4444',
      gradient: 'linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)'
    }
  ]
};
