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
3. `Code.gs` will automatically create and upgrade all required worksheets without altering existing records:
   - `Questions` (`Date | Subject | Subtopic | Question | Option A | Option B | Option C | Option D | Correct Answer | Explanation | Important Points | Question MR | Option A MR | Option B MR | Option C MR | Option D MR | Explanation MR | Important Points MR`)
   - `Students` (`Student ID | Name | Email | Password Hash | Salt | Registration Date | Email Verified | Account Status | Role`)
   - `OTP Verification` (`Email | OTP Hash | Expiry | Verification Status`)
   - `Exam Attempts` (`Attempt ID | Student ID | Student Name | Date | Subject | Subtopic | Total Questions | Attempted | Correct | Incorrect | Unanswered | Score | Percentage | Time Taken`)
   - `Question Responses` (`Attempt ID | Student ID | Question ID | Selected Answer | Correct Answer | Is Correct`)
   - `Target Challenges` (`Challenge ID | Title | Description | Mode | Subject | Subtopic | Question Count | Language | Time Limit Min | Max Attempts | Start At | End At | Bonus XP | Status | Created By | Created At | Updated At`)
   - `Challenge Attempts` (`Challenge Attempt ID | Challenge ID | Attempt ID | Student ID | Student Name | Score | Total Questions | Percentage | Time Taken Seconds | Bonus XP Awarded | Submitted At`)
   - `_Sessions` (hidden internal worksheet storing hashed session tokens for server-side logout & revocation)

### 2. Update Your Existing Google Apps Script Deployment (`Code.gs`)
1. Open your Google Spreadsheet → **Extensions → Apps Script**.
2. Replace `Code.gs` with the updated `Code.gs` and click **Save** (`Ctrl+S`).
3. Run `setupDatabase` once to automatically add the new worksheets and trailing bilingual/`Role` columns without modifying existing rows.
4. Promote your own verified account to Admin via **Civil Katta Admin → Promote Student to Admin (by Email)** in the spreadsheet menu (or run `promoteAdminByEmail('you@example.com')` in the Apps Script editor, or set `Role` = `Admin` in the `Students` sheet).
5. To keep your existing Web App URL in `config.js` unchanged, click **Deploy → Manage deployments → Edit (pencil icon) → Version: New version → Deploy**.

> **Important:** Whenever you edit `Code.gs` in the future, always use **Deploy → Manage deployments → Edit → New version → Deploy** so your live Web App URL stays the same.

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
7. **Admin Console & Target Challenges:** Log in with your `Role = Admin` account, open the **Admin** tab, create a Target Challenge, activate it, switch to a student account, test bilingual (`EN+म` / `EN` / `मराठी`) mode, complete the challenge with immediate server-verified feedback, and confirm rankings appear on the **Leaderboard** tab.
