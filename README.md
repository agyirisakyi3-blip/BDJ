# Attendance App (QR + Geolocation + Google Sheets)

A mobile-friendly web app (PWA) for school attendance check-in / check-out:

- Teachers scan the school QR code and must be physically inside the school geo-fence.
- Attendance rows are written to a Google Sheet via a Google Apps Script web app.
- Admin view shows live status (on site now), a per-person hours-worked report for any date range, CSV export, and a link to the sheet.
- Teachers can view their own monthly history (days present, hours, late arrivals).
- Every rejected attempt is logged to an Audit sheet; a daily email digest can be enabled.
- Multi-site: give each school/campus its own QR token + geo-fence.

The app also includes: a first-run walkthrough, a recent-activity list and last-7-days hours chart on the home screen, live distance-from-office while checked in, an offline check-in queue that auto-syncs, an installable PWA with a service-worker-cached app shell (opens offline), vibration + shake feedback on scans, a camera-failure retry card, a check-in success overlay, a "not checked in today" roster view for admins, collapsible admin cards, loading skeletons, and a light/dark/auto theme toggle.

The interface includes an English/French selector on the public, employee, and admin sign-in screens. The selected language is saved locally and also applies to the employee home, profile, attendance history, and primary admin dashboard controls.

## What's new

- **QR code management** - administrators generate and print school QR codes from the React admin
  dashboard (**QR & acces**).
- **Break tracking** - Check-out is now a small state machine: `Check-in -> Break-out -> Break-in -> Check-out`.
  Scanning while on break resumes work; dedicated buttons let staff pause/resume without the QR.
  Total break minutes per day are tracked and shown on home, admin chips and reports.
- **Selfie at check-in (optional)** - set `selfieMode` in Config to `off` (default), `optional`
  or `required`. When required, checking in without a camera selfie is refused; photos are stored
  in a Drive folder next to your sheet and linked from the Attendance row.
- **Per-person shifts & late rules** - each teacher can have their own shift start/end; lateness
  falls back per person instead of one office-wide `lateAfter`.
- **Leave & holidays** - admins manage leave requests and public holidays from the dashboard;
  people on approved leave are excluded from "absent" lists and marked **En conge**, holidays
  show as non-working days across dashboard, digest and reports.
- **Audited manual corrections** - admins can fix a day (set a missing check-out, add/remove a
  pair) without touching formulas; corrections keep an audit trail with who/when.
- **Check-in / check-out reminders** - optional local notifications when someone hasn't checked
  in shortly after their shift start, or is still checked in after hours (toggle in Profile).
- **Monthly summary card** - days present, total hours, break time, late count for the current
  month, right on the home screen.
- **CI** - GitHub Actions runs lint, build, audits, unit tests and the full Puppeteer E2E suite
  on Node 22 for every push/PR. Production deploys run only after CI succeeds.

## Files

| File | Purpose |
| --- | --- |
| `frontend/` | Vite-powered React application |
| `frontend/src/config.js` | Frontend constants; API URL comes from `VITE_API_URL` |
| `frontend/public/manifest.webmanifest` | PWA metadata |
| `frontend/public/sw.js` | Service worker (offline app shell + install support) |
| `frontend/scripts/build-sw.mjs` | Post-build: injects the hashed asset list + cache version into the service worker |
| `frontend/public/icons/` | App icons |
| `appsscript/Code.gs` | Google Apps Script backend (paste into your Sheet's script editor) |

## Setup

### 1. Create the Google Sheet backend

1. Go to sheets.google.com and create a new spreadsheet. Name it e.g. `Attendance App`.
2. Open `Extensions > Apps Script`.
3. Delete the default `function myFunction(){}` and paste the whole contents of `appsscript/Code.gs`.
4. Save (Ctrl+S), then in the editor toolbar run the `setup` function once and grant permissions.
   This creates the `Attendance`, `Config`, `Roster`, `Offices` and `Audit` sheets with default values.
5. Back in the spreadsheet, open the **Config** tab and fill in:
   - `appName` - shown in the app
   - `officeName` - shown as the school/campus location (default `Mon ecole`)
   - `officeLat` / `officeLng` - your school coordinates. Get them by right-clicking your school on Google Maps.
   - `radiusMeters` - allowed distance from that point (default `150`)
   - `qrSecret` - the token the school QR must contain. Generate a random string; it is the gate, keep it private.
   - `adminPin` - PIN for the admin view.
   - `adminEmail` - where the daily digest is sent (leave empty to disable).
   - `rosterMode` - who may check in: `open` (anyone), `domain` (any email under `rosterDomain`), or `roster` (emails listed in the **Roster** sheet).
   - `rosterDomain` - used in `domain` mode, e.g. `company.com`.
   - `minScanIntervalSec` - minimum seconds between one person's scans (default `60`, prevents accidental double-taps).
   - `replayMaxAgeMs` - how old a check-in request may be before it is rejected (default `300000` = 5 min, blocks request replay).
   - `pinMaxAttempts` - wrong admin PIN attempts before lockout (default `5`).
   - `pinLockoutMs` - admin PIN lockout duration (default `900000` = 15 min).
   - `writeQuotaPerEmail` - max attendance writes per email per hour (default `60`, protects against scripted flooding).
   - `writeQuotaTenant` - max attendance writes per tenant per hour (default `600`).
   - `coordReuseBlock` - reject a check-in whose exact coordinates were already reported by a different person that day (default `true`).
   - `maxAccuracyM` - maximum allowed GPS fix error in metres (default `200`, blocks weak/spoofed fixes).
   - `maxMoveKmh` - maximum implied travel speed between your check-ins (default `300` km/h).
   - `retentionDays` - how many days of Attendance rows to keep (default `0` = keep everything; >0 enables purging).
   - `backupRetentionDays` - how many days of daily Drive backups to keep (default `30`).
   - `lateAfter` - time (HH:MM) after which a check-in counts as late, e.g. `09:00` (leave empty to disable). Per-person shifts override this.
   - `selfieMode` - `off`, `optional` or `required`; requires a camera selfie on Check-in when `required`.
   - `reminderCheckInAfter` / `reminderCheckOutAfter` - minutes after shift start / end for local reminders (client-side, opt-in in Profile).

   The **Roster** sheet (created automatically) holds one allowed email per row, used when `rosterMode` is `roster`.

### Adding teachers (optional)

For pre-approved teachers with consistent names, subjects and classes:

1. In the app, open **Admin** and log in with the PIN.
2. Under **Enseignants**, add each teacher's name, email and, optionally, staff ID, subjects, classes, contract, department and function.
3. They are stored in the **Employees** sheet (`Name`, `Email`, `Department`, `Created`, `ShiftStart`, `ShiftEnd`, `Role`, `Phone`, `BirthDate`, `Photo`, `Code`, `StaffID`, `Subjects`, `Classes`, `Contract`).
4. On check-in, a teacher's stored name (if present) overrides whatever they typed in their profile, so the Attendance records stay clean.
5. When `rosterMode` is `roster`, an email is allowed if it is in the **Roster** sheet **or** the **Employees** sheet.

Bulk import accepts `Nom,Email,Departement,Debut,Fin,Matricule,Matieres,Classes,Contrat`;
the last four columns are optional and existing 5-column files keep working.

You can also add rows directly in the **Employees** tab of the spreadsheet — the app reads them on the next check-in.

### Multi-office (optional)

Instead of `qrSecret`, you can define any number of offices on the **Offices** sheet
(created automatically). One row per office:

| Name | QR Token | Latitude | Longitude | Radius (m) |
| --- | --- | --- | --- | --- |
| Accra HQ | `ATT-AC-9F2K` | 5.6037168 | -0.1869644 | 150 |
| Kumasi Branch | `ATT-KU-7D1M` | 6.6871 | -1.6219 | 200 |

- As soon as the Offices sheet has at least one row, only those tokens are accepted
  (the legacy `qrSecret` is ignored).
- Print one QR per office from **Admin > QR & acces** using that office's token.
- The check-in response and Attendance sheet record which office was used.

### 2. Deploy the web app

1. In the Apps Script editor: `Deploy > New deployment`.
2. Type: **Web app**.
   - Description: `attendance`
   - Execute as: **Me**
   - Who has access: **Anyone**
3. Click **Deploy**, then **Authorize access** with your Google account.
4. Copy the **Web app URL** (ends in `/exec`).

### 3. Point the app at it

Set `VITE_API_URL` to your deployed script URL (it ends in `/exec`), either in `frontend/.env.local`
for local builds or as a production environment variable on your host, e.g.:

```sh
VITE_API_URL=https://script.google.com/macros/s/AKfycbxxxxxxxxxxx/exec
```

The app shows a configuration banner and refuses API calls until this value is present. The
production deploy workflow also fails when Vercel's environment is missing it.
### 4. Print the school QR

1. Open the React app and sign in as an administrator.
2. Open **QR & acces**, paste the same `qrSecret` from the Config sheet, and generate the code.
3. Download or print the PNG and post it at the school entrance.

### 5. Host the app

Camera and geolocation **require HTTPS**. Any static host works:

- **Vercel** - this repo already includes `vercel.json`: import the repo, set the `VITE_API_URL`
  production environment variable, and deploy. Pushes to the production branch rebuild `frontend/dist`.
- **Netlify / GitHub Pages / any static host** - run `npm run build` and serve the contents of
  `frontend/dist`; rewrite unknown routes to `index.html`.
- Test the production build locally with `npm run build && npm --prefix frontend run preview`
  (localhost is treated as secure). `npm test` runs unit + E2E.

### Create additional organizations

After the backend is deployed and the frontend has its API URL configured, open **Create an
organization** from the sign-in screen. Enter the organization name, a unique code (2-24 lowercase
letters, digits or hyphens), and the administrator email. The backend creates a separate
spreadsheet for that organization and emails the administrator setup credentials. Share the
organization code with staff; it is required on employee and administrator sign-in. Each tenant
keeps its own roster, attendance records, settings, and QR codes.

Tenant creation is limited to 10 organizations per hour, one per administrator email per hour, and
a deployment-wide `maxTenants` cap (default 100, stored in the master Config sheet). This
Apps Script/Sheets implementation is intended for small teams and has not been load-tested for
large multi-organization deployments.

## Security & privacy

- **QR tokens never leave the server** - the public `config` endpoint used to return each
  office's QR token plus coordinates, which let anyone forge a check-in for any email. Tokens
  are now server-side only: the server alone validates the token and the geofence, and the app
  only receives office *names* and locations for display. Keep the Config/Offices sheets private.
- **Admin entry point is hidden from teachers** - the app asks the server (`admin_check`)
  whether the signed-in profile email is in the Admins sheet; if not, the Admin button is
  hidden and navigating to `#admin` redirects home with a notice. This only hides the door:
  real enforcement stays server-side (Admins sheet + PIN + one-time code + audited sessions).
- **Roster-gated data reads** - once the **Employees** or **Roster** sheet has at least one
  row, the `recent`, `week` and `myattendance` actions only return data for emails listed on
  the roster. A random person who finds the web app URL can no longer read anyone's history;
  denials are logged to the **Audit** sheet as `PRIVACY_DENY`. If no roster is configured yet,
  reads stay open for backwards compatibility until staff are added.
- **Employee sign-in is roster-gated email + one-time-code** - the login view asks for a
  profile email (a 6-digit code valid for 10 minutes, max 5 tries) and only emails listed on
  the **Roster**/**Employees** sheet may sign in; blocked sign-ins are logged as
  `LOGIN_DENIED`, OTP requests as `USER_OTP`, and successful sign-ins as `USER_LOGIN`. Admins
  who sign in this way get a working admin session token on the same ride.
- **Admin access is PIN + one-time-code and audited** - logging in sends a one-time code to
  `adminEmail` (a 6-digit code valid for 10 minutes, max 5 tries) and succeeds only when you
  enter the PIN *and* the emailed code. Successful logins are logged as `ADMIN_OK` / `ADMIN_2FA`,
  bad PINs as `BAD_PIN`, bad codes as `BAD_OTP`. The session is a random server-side token that
  is kept in memory only (never stored on disk) and expires after 30 minutes. PIN lockout after
  `pinMaxAttempts` wrong PINs for `pinLockoutMs`. If no `adminEmail` is configured, the app shows
  a development code on screen - set `adminEmail` for production.
- **Secrets live in Apps Script Script Properties, not the sheet** - `adminPin`, `qrSecret` and
  per-tenant PIN/QR secrets are stored in Script Properties (keyed per tenant), with the sheet
  values only used as a migration fallback. Use the **Attendance** menu:
  **Rotate admin PIN** and **Rotate QR secret** to rotate credentials on demand.
- **Encrypted device storage** - your profile, check-in status and offline queue are encrypted
  at rest in localStorage with AES-GCM (WebCrypto, per-device random key). Only the theme and
  onboarding flag stay plaintext. A device without WebCrypto falls back to plaintext.
- **Spreadsheet-injection defense** - every user-supplied value (names, departments, tenant
  names) is defused with `safeCell_`: a value starting with `=`, `+`, `-` or `@` is prefixed
  with `'` so it can never execute as a formula in your Sheets, control characters are
  stripped, and length is capped.
- **Serialized attendance writes** - `recordAttendance_` holds a script lock across the
  read → decide → append section, so two simultaneous scans cannot both record a check-in or
  a duplicate break (Sheets has no transactions).
- **Write quotas** - the Attendance endpoint is rate-limited per email (`writeQuotaPerEmail`,
  default 60/hour) and per tenant (`writeQuotaTenant`, default 600/hour), and tenant creation
  is limited to 10/hour. This stops a scripted flood from burning Apps Script quota or bloating
  your spreadsheet; over-quota attempts are logged (`QUOTA_EMAIL` / `QUOTA_TENANT`).
- **No secret data in URLs** - all requests use POST with a JSON body; tokens and emails are
  never in query strings, and the `no-referrer` policy keeps the sheet URL from leaking.
- **Content Security Policy** - the app ships a strict CSP (`script-src 'self'`) with all scripts
  served from its own origin - including the vendored QR libraries - which blocks injected
  scripts / XSS-style data exfiltration.
- **Geofence + replay + coordinate-reuse checks** - the server independently re-verifies the
  office radius, rejects stale timestamps (`replayMaxAgeMs`) and blocks shared-location reuse
  (`coordReuseBlock`), so a QR captured elsewhere or a replayed request is refused.
- **GPS anti-spoofing** - the server rejects fixes weaker than `maxAccuracyM` (default 200 m)
  and any check-in that implies a physically impossible travel speed between two of your
  check-ins (`maxMoveKmh`, default 300 km/h), logging `ACCURACY_LOW` / `IMPLAUSIBLE`.
- **Data-subject rights** - in **My history**, teachers can download all of their own
  attendance as CSV (**Download my data**) or permanently erase all of it from the sheet
  (**Erase my data**), both logged (`DATA_ERASED`). Administrators can enforce a retention
  window with `retentionDays` (0 = off) and enable **Enable auto-purge** from the menu
  (daily 02:00 cleanup) or run **Run retention purge now**.
- **Device data** - your name, email and check-in state live only in this browser's local
  storage, encrypted (see above). Clear site data when using a shared device (a reminder shows
  in the profile dialog).

## How it works

1. Employee opens the app, sets name + email once (stored on their device).
2. They tap **Scan QR**, the phone camera reads the school QR.
3. The app gets a high-accuracy GPS fix and sends it with the attendance request.
4. Apps Script validates the QR token and enforces the office radius, accuracy cap, travel-speed
   guard and coordinate-reuse guard before writing anything.
5. The server then toggles Check-in / Check-out for that person's email for today and appends a
   row to the Attendance sheet.
6. **My history** (home screen) shows the teacher their own attendance for the current month.
7. **Admin** (PIN + emailed one-time code) shows live status plus a per-person hours-worked
   report for any date range, with total hours, days present, late arrivals and missing
   check-outs; CSV export downloads the report.
8. Every rejected attempt (bad QR, out of range, spoof, roster deny, bad PIN, ...) is written to the **Audit** sheet.
9. A daily digest email can be sent automatically (see below).

### Attendance sheet columns

`Date`, `Time`, `Name`, `Email`, `Action` (Check-in/Check-out/Break-out/Break-in), `Status` (On-site/Corrected/Manual), `Latitude`, `Longitude`, `Distance(m)`, `QR Token`, `Office`, `Selfie link`

### Audit sheet

`Date`, `Time`, `Email`, `Reason`, `Code`. Codes: `INVALID_QR`, `STALE`, `ROSTER_DENIED`, `NO_LOCATION`,
`OUTSIDE_RANGE`, `SPOOF_REUSE`, `TOO_QUICK`, `ACCURACY_LOW`, `IMPLAUSIBLE`, `QUOTA_EMAIL`,
`QUOTA_TENANT`, `PRIVACY_DENY`, `BAD_PIN`, `BAD_OTP`, `ADMIN_OK`, `ADMIN_2FA`, `LOGIN_DENIED`,
`USER_OTP`, `USER_LOGIN`, `DATA_ERASED`.

### Daily digest

1. Set `adminEmail` in the Config sheet.
2. In the spreadsheet, use the **Attendance** menu (App Scripts `onOpen` creates it):
   - **Enable daily digest (17:00)** - schedules a daily 5pm email with who was present and hours,
     who is still checked in, who is on leave, and today's holidays.
   - **Send digest now** - sends immediately for the current day.
   - **Enable check-out reminders (hourly)** - hourly email nudge for people still checked in.
   - **Rotate admin PIN** / **Rotate QR secret** - rotate credentials (stored in Script Properties).
   - **Enable auto-purge** / **Run retention purge now** - retention cleanup using `retentionDays`.
   - **Enable daily backups (03:00)** / **Run backup now** - copies the master and every tenant
     spreadsheet to the **Attendance Backups** Drive folder and prunes copies older than
     `backupRetentionDays` (default 30).

## Notes & limitations

- The `qrSecret`, office `QR Token`s and `adminPin` live in Apps Script **Script Properties**
  (the sheet copy is only a migration fallback) and are never exposed to the app UI
  (only the web app and the printed QR know them).
- Cross-midnight shifts are counted as two days (open day + next-day check-out); fine for standard office hours.
- **Offline mode** - the service worker precaches the app shell, every build asset, icons and QR libraries, so the app opens and scans offline from the first visit; queued check-ins flush when you reconnect. Admin reports and teacher history always need the backend.
- Browser geolocation can be spoofed; the accuracy cap, travel-speed check and coord-reuse
  check make that much harder, but this remains a reasonable-enough guard for a small office.
- Apps Script "Anyone" web apps are rate-limited; fine for a small team.
- Change the deployed web app version when you edit `Code.gs` (Deploy > Manage deployments > pencil > New version).
- For accuracy, use an Android device (GPS), enable high-accuracy location, and keep WiFi on.

## Security model

Enforcement lives in the Apps Script backend (client checks are cosmetic):

1. **QR secret gate** - the scanned token must match `qrSecret`. Anyone who doesn't have the school QR is rejected.
2. **Geo-fence** - distance to the school is recomputed server-side; requests outside the radius are rejected.
3. **Roster whitelist** - in `domain`/`roster` mode only allowed emails can check in.
4. **Request freshness** - every request carries a timestamp; anything older than `replayMaxAgeMs` is rejected, so captured requests can't be replayed.
5. **Rapid-scan guard** - one person can't scan twice within `minScanIntervalSec`.
6. **Coord-reuse check** - the exact same coordinates reported by two different people in a day is treated as a spoofed location.
7. **GPS accuracy & travel-speed checks** - fixes weaker than `maxAccuracyM` or that imply a faster
   move than `maxMoveKmh` between your check-ins are rejected.
8. **Admin PIN lockout** - after `pinMaxAttempts` failures, the admin view is locked for `pinLockoutMs`.
9. **Admin 2FA + sessions** - the admin view requires the PIN *and* a one-time code emailed to
   `adminEmail`; success issues a random, memory-only session token valid for 30 minutes.
10. **Write quotas & audit** - attendance is rate-limited per email and per tenant, and every
    success or denial is written to the **Audit** sheet for review.
