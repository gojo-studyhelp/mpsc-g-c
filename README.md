# Civil Katta Exam Arena

A production-ready, gamified flashcard examination platform for **MPSC, MJP, PWD, WRD, and PMC** aspirants (English & मराठी), powered by **HTML/CSS/Vanilla JS** on **GitHub Pages**, **Google Apps Script** backend, and **Google Sheets** database.

## Configured Spreadsheet Details
- **Spreadsheet Name:** `mpsc g c`
- **Spreadsheet ID:** `15-BDmAGdIhBGBLExqq-OY-au6OoURSxX9vY5Ry_1_jY`
- **Questions Worksheet:** `Questions`
- **Website Name:** `Civil Katta Exam Arena`

---

## Project Files
- `index.html` — Responsive SPA structure (Auth, Dashboard, Flashcard Exam, Results, Analytics)
- `style.css` — Modern gamified styling, Devanagari + Latin typography, dark/light themes
- `script.js` — Auth & OTP flows, flashcard engine, XP/streaks/confetti/audio, SVG trend chart
- `config.js` — Frontend configuration (`WEBSITE_NAME`, `API_URL`, 9 subjects)
- `Code.gs` — Google Apps Script backend (`doGet`, `doPost`, salted PBKDF2-like SHA-256 hashing, MailApp OTP, LockService, server-side grading, session auth)

---

## Deployment Instructions

### 1. Prepare Google Spreadsheet (`mpsc g c`)
1. Open your Google Spreadsheet: `https://docs.google.com/spreadsheets/d/15-BDmAGdIhBGBLExqq-OY-au6OoURSxX9vY5Ry_1_jY/edit`
2. Make sure the spreadsheet contains (or let `Code.gs` auto-create) the worksheet named **`Questions`**.
3. `Code.gs` will automatically create and format all required worksheets on first run:
   - `Questions` (`Date | Subject | Subtopic | Question | Option A | Option B | Option C | Option D | Correct Answer | Explanation | Important Points`)
   - `Students` (`Student ID | Name | Email | Password Hash | Salt | Registration Date | Email Verified | Account Status`)
   - `OTP Verification` (`Email | OTP Hash | Expiry | Verification Status`)
   - `Exam Attempts` (`Attempt ID | Student ID | Student Name | Date | Subject | Subtopic | Total Questions | Attempted | Correct | Incorrect | Unanswered | Score | Percentage | Time Taken`)
   - `Question Responses` (`Attempt ID | Student ID | Question ID | Selected Answer | Correct Answer | Is Correct`)
   - `_Sessions` (hidden internal worksheet storing hashed session tokens for server-side logout & revocation)

### 2. Set Up Google Apps Script (`Code.gs`)
1. In your Google Spreadsheet, click **Extensions → Apps Script**.
2. Delete any placeholder code in `Code.gs` and paste the entire contents of `Code.gs` from this project.
3. Click **Save** (`Ctrl+S`).
4. Select `setupDatabase` in the function dropdown at the top and click **Run**.
5. Grant permissions when prompted (**Review permissions → Choose your Google account → Advanced → Go to ... (unsafe) → Allow**) — this authorizes Sheets access and `MailApp` email delivery for OTPs.
6. *(Optional)* If your `Questions` sheet is currently empty and you want sample Marathi & English questions for testing, select `seedSampleQuestions` in the dropdown and click **Run** once.

### 3. Deploy Apps Script as a Web App
1. In the Apps Script editor, click **Deploy → New deployment**.
2. Click the gear icon next to *Select type* and choose **Web app**.
3. Configure:
   - **Description:** `Civil Katta Exam Arena v1`
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
4. Click **Deploy**, authorize if prompted, and copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`).
5. Verify the deployment by opening the Web App URL directly in a browser tab — it should return JSON with `"ok": true` and `"spreadsheetName": "mpsc g c"`.

> **Note:** Whenever you edit `Code.gs` in the future, always use **Deploy → Manage deployments → Edit (pencil) → New version → Deploy** so the live Web App URL reflects your changes.

### 4. Configure `config.js`
1. Open `config.js`.
2. Replace `'PASTE_YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL_HERE'` with your deployed Web App URL:
   ```js
   API_URL: 'https://script.google.com/macros/s/AKfycb.../exec',
   ```
3. Save `config.js`.

### 5. Host on GitHub Pages
1. Create a new repository on GitHub (e.g., `civil-katta-exam-arena`).
2. Upload **`index.html`**, **`style.css`**, **`script.js`**, **`config.js`**, and **`README.md`** to the root of the repository (`main` branch). *(You may also keep `Code.gs` in the repo for reference, as it contains no secrets.)*
3. Go to **Settings → Pages**:
   - **Source:** `Deploy from a branch`
   - **Branch:** `main` / `/ (root)`
   - Click **Save**.
4. Wait 1–2 minutes and open your live GitHub Pages URL (`https://<your-username>.github.io/<repo-name>/`).

---

## End-to-End Testing Checklist
1. **Registration & Email OTP:** Register with a real email address, check your inbox for the 6-digit OTP, enter it before expiry, and verify the new row appears in `Students` (with salted `Password Hash` and `Salt`, never plain-text) and `OTP Verification` shows `VERIFIED` with `OTP Hash`.
2. **Duplicate Email & Password Validation:** Try registering the same email again (blocked), and try logging in with a wrong password (blocked).
3. **Login by Name OR Email:** Sign in once using your registered Email, log out, then sign in using your registered Full Name.
4. **Forgot Password:** Use *Forgot Password*, receive the reset OTP email, set a new password, and verify the old password no longer works.
5. **Interactive Flashcard Exam:** Launch a subject or mixed quiz, verify immediate Correct/Incorrect feedback, Explanation, Important Points, XP/streak/confetti/sound effects, and confirm clicked answers cannot be changed or double-scored.
6. **Result Storage & Data Isolation:** Finish an exam, confirm `✓ Saved & verified in Google Sheets`, verify `Exam Attempts` and `Question Responses` rows match your `Student ID`, and test with a second student account to confirm each student only sees their own history, analytics, and weak topics.
