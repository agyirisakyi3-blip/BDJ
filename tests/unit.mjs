import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const ROOT = new URL('../', import.meta.url);
const utils = await import(new URL('frontend/src/utils.js', ROOT).href);

let passCount = 0;
let failCount = 0;
function check(name, ok, detail = '') {
  if (ok) passCount++;
  else failCount++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`);
}

/* ---------- pure frontend helpers ---------- */
check('parseQr splits tenant|token', JSON.stringify(utils.parseQr('acme|SECRET')) === JSON.stringify({ tenant: 'acme', token: 'SECRET' }));
check('parseQr without tenant returns token', utils.parseQr('  ONLYTOKEN ').token === 'ONLYTOKEN' && utils.parseQr('ONLYTOKEN').tenant === '');
check('parseQr keeps extra pipes in token', utils.parseQr('a|b|c').token === 'b|c');
check('fmtHours formats 1.5 -> 1h 30m', utils.fmtHours(1.5) === '1h 30m');
check('fmtHours handles null/NaN', utils.fmtHours(null) === '\u2014' && utils.fmtHours(NaN) === '\u2014');
check('timeToMinutes parses HH:MM', utils.timeToMinutes('09:00') === 540 && utils.timeToMinutes('9:05') === 545);
check('timeToMinutes rejects invalid', utils.timeToMinutes('nope') === -1 && utils.timeToMinutes('') === -1);
check('escapeHtml neutralizes tags/quotes', utils.escapeHtml('<img src="x" onerror="y">') === '&lt;img src=&quot;x&quot; onerror=&quot;y&quot;&gt;');
check('cmpVals compares numbers numerically', utils.cmpVals(2, 10) === -1 && utils.cmpVals(10, 2) === 1 && utils.cmpVals(5, 5) === 0);
check('cmpVals falls back to strings', utils.cmpVals('a', 'b') < 0);
check('avatarInitials from name and email', utils.avatarInitials('Ada Lovelace', '') === 'AL' && utils.avatarInitials('', 'ada.lovelace@x.z') === 'AL');
check('todayStr/shiftDateStr are YYYY-MM-DD', /^\d{4}-\d{2}-\d{2}$/.test(utils.todayStr()) && utils.shiftDateStr(-1) < utils.todayStr());
check('dayLabel maps date to weekday', utils.dayLabel('2026-10-23') === 'Ve');
check('avatarHue is deterministic and in palette', utils.avatarHue('a@b.c') === utils.avatarHue('a@b.c') && [258, 160, 199, 24, 340, 42, 120, 286].includes(utils.avatarHue('a@b.c')));

/* ---------- printReportPDF must survive the production CSP ---------- */
{
  const html = [];
  const handlers = {};
  let printed = 0;
  const fakeWindow = {
    document: {
      write: (chunk) => html.push(chunk),
      close: () => {},
      getElementById: (id) => (id === 'print-btn'
        ? { addEventListener: (event, fn) => { handlers[event] = fn; } }
        : null),
    },
    focus: () => {},
    print: () => { printed++; },
  };
  const savedWindow = globalThis.window;
  const savedAlert = globalThis.alert;
  globalThis.window = { ...savedWindow, open: () => fakeWindow };
  globalThis.alert = () => {};
  try {
    utils.printReportPDF('Rapport <script>alert(1)</script>', '01/10 - 31/10', ['Nom', 'Heures'], [['<img src=x onerror=alert(2)>', '8h 00m']]);
    await sleep(450);
    const doc = html.join('');
    check('printReportPDF contains no inline <script>', !/<script/i.test(doc), doc.slice(0, 60));
    check('printReportPDF contains no inline event handlers', !/\son[a-z]+\s*=\s*["']/i.test(doc));
    check('printReportPDF escapes user content', doc.includes('&lt;script&gt;') && doc.includes('&lt;img src=x onerror=alert(2)&gt;'));
    check('printReportPDF opens the print dialog itself', printed >= 1, `printed=${printed}`);
    check('printReportPDF wires the print button', typeof handlers.click === 'function');
    if (typeof handlers.click === 'function') {
      const before = printed;
      handlers.click();
      check('print button triggers printing', printed === before + 1);
    }
  } finally {
    globalThis.window = savedWindow;
    globalThis.alert = savedAlert;
  }
}

/* ---------- real backend helpers extracted from Code.gs ---------- */
const gs = readFileSync(new URL('appsscript/Code.gs', ROOT), 'utf8');
function extract(name) {
  const start = gs.indexOf('function ' + name + '(');
  if (start === -1) throw new Error('missing ' + name);
  let i = gs.indexOf('{', start);
  let depth = 0;
  for (; i < gs.length; i++) {
    if (gs[i] === '{') depth++;
    else if (gs[i] === '}') {
      depth--;
      if (depth === 0) return gs.slice(start, i + 1);
    }
  }
  throw new Error('unterminated ' + name);
}
const haversineM_ = new Function(extract('haversineM_') + '; return haversineM_;')();
const safeCell_ = new Function(extract('safeCell_') + '; return safeCell_;')();

check('haversine same point is 0 m', haversineM_(5.6037168, -0.1869644, 5.6037168, -0.1869644) === 0);
check('haversine 1 degree latitude ~111.2 km', Math.abs(haversineM_(0, 0, 1, 0) - 111194.9) < 50);
check('haversine 0.001 degree ~111 m', Math.abs(haversineM_(5.6037168, -0.1869644, 5.6047168, -0.1869644) - 111.2) < 1);
check('safeCell_ defuses formula injection', safeCell_('=SUM(A1)').startsWith("'=") && safeCell_('+1').startsWith("'+") && safeCell_('-1').startsWith("'-") && safeCell_('@x').startsWith("'@"));
check('safeCell_ leaves plain text intact', safeCell_('Ada Lovelace') === 'Ada Lovelace');
check('safeCell_ strips control characters', safeCell_('a\u0000b\u0007c') === 'abc');
check('safeCell_ caps length at 200', safeCell_('x'.repeat(500)).length === 200);
check('safeCell_ handles null', safeCell_(null) === '');

/* ---------- server-side geofence / anti-spoof policy ---------- */
const locationPolicy = new Function(
  extract('coordNum_') + ';' +
  extract('gpsAccuracyOk_') + ';' +
  extract('travelSpeedKmh_') + ';' +
  extract('sameCoords_') + ';' +
  extract('haversineM_') + ';' +
  extract('evaluateLocation_') + ';' +
  'return { coordNum_, gpsAccuracyOk_, travelSpeedKmh_, sameCoords_, evaluateLocation_ };'
)();
const { coordNum_, gpsAccuracyOk_, travelSpeedKmh_, sameCoords_, evaluateLocation_ } = locationPolicy;

check('coordNum_ treats blank as missing and 0 as valid',
  coordNum_('') === null && coordNum_(null) === null && coordNum_(0) === 0 && coordNum_('5.5') === 5.5);
check('gpsAccuracyOk_ enforces the accuracy cap',
  gpsAccuracyOk_(50, 200) && !gpsAccuracyOk_(250, 200) && !gpsAccuracyOk_(0, 200) && gpsAccuracyOk_(50, 0));
check('travelSpeedKmh_ computes plausible speed',
  Math.abs(travelSpeedKmh_(0, 0, 0.001, 0, 60) - 6.6717) < 0.1 && travelSpeedKmh_(0, 0, 0, 0, 0) === -1);
check('sameCoords_ compares at 6-decimal precision',
  sameCoords_(5.6037168, -0.1869644, 5.6037168, -0.1869644) &&
  !sameCoords_(5.6037168, -0.1869644, 5.6037188, -0.1869644));

const office = { lat: 5.6037168, lng: -0.1869644, radius: 150 };
const geoCfg = { radiusMeters: 150, maxAccuracyM: 200, maxMoveKmh: 300, coordReuseBlock: true };
const fix = (lat, lng, accuracy) => ({ has: true, lat, lng, accuracy });
const atOffice = fix(5.6037168, -0.1869644, 20);
const verdict = (loc, prior = null, rows = []) => evaluateLocation_(loc, office, geoCfg, prior, rows, 'a@x.z', 100);

check('evaluateLocation_ accepts a fix inside the radius', verdict(atOffice).ok && verdict(atOffice).distM === 0);
check('evaluateLocation_ rejects missing location', verdict({ has: false }).code === 'NO_LOCATION');
check('evaluateLocation_ rejects weak GPS accuracy', verdict(fix(5.6037168, -0.1869644, 250)).code === 'ACCURACY_LOW');
check('evaluateLocation_ rejects outside radius', verdict(fix(5.6057168, -0.1869644, 20)).code === 'OUTSIDE_RANGE');
check('evaluateLocation_ rejects implausible travel speed',
  verdict(fix(5.6037168, -0.1869644, 20), { lat: 5.7037168, lng: -0.1869644, sec: 40 }, []).code === 'IMPLAUSIBLE');
check('evaluateLocation_ rejects coordinates reused by another person',
  verdict(atOffice, null, [{ email: 'b@x.z', lat: 5.6037168, lng: -0.1869644 }]).code === 'SPOOF_REUSE');
check('evaluateLocation_ skips offices without coordinates',
  evaluateLocation_(atOffice, { lat: NaN, lng: NaN }, geoCfg, null, [], 'a@x.z', 100).ok);
check('Attendance calls the location policy before writing',
  /var locResult = evaluateLocation_[\s\S]*?if \(!locResult\.ok\)[\s\S]*?att\.appendRow/.test(gs));
check('Location policy has default Config values',
  gs.includes("appendRow(['maxAccuracyM', '200'])") &&
  gs.includes("appendRow(['maxMoveKmh', '300'])") &&
  gs.includes("appendRow(['coordReuseBlock', 'true'])"));

/* ---------- request hardening (Code.gs) ---------- */
check('Unexpected server errors are not returned to clients',
  !gs.includes("'Server error: ' + err") && gs.includes("error_('Something went wrong. Please try again.')"));
check('Tenant provisioning is rate limited per email and capped',
  gs.includes("writeBudget_('provq:email:' + adminEmail") &&
  gs.includes('masterCfg.maxTenants') &&
  /Object\.keys\(allTenants_\(\)\)\.length >= maxTenants/.test(gs));
check('Write budgets keep their entry for the full window', gs.includes('Math.min(21600, Math.ceil(windowMs / 1000))'));

/* ---------- concurrency lock + backups (Code.gs) ---------- */
const backupExpired_ = new Function(extract('backupExpired_') + '; return backupExpired_;')();
const nowMs = new Date('2026-10-23T12:00:00Z');
const daysAgo = (n) => new Date(nowMs.getTime() - n * 86400000);
check('backupExpired_ keeps recent backups', !backupExpired_(daysAgo(29), nowMs, 30));
check('backupExpired_ expires old backups', backupExpired_(daysAgo(31), nowMs, 30));
check('backupExpired_ defaults to 30 days', !backupExpired_(daysAgo(29), nowMs, 0) && backupExpired_(daysAgo(31), nowMs, 0));
check('backupExpired_ ignores invalid dates', !backupExpired_(null, nowMs, 30) && !backupExpired_(new Date('invalid'), nowMs, 30));
check('Attendance writes are serialized by a script lock',
  /function recordAttendance_\([^)]*\)\s*\{[\s\S]*?getScriptLock\(\)[\s\S]*?tryLock\(/.test(gs) &&
  /return recordAttendanceLocked_\(/.test(gs));
check('Backup functions are present',
  ['backupSpreadsheets_', 'pruneBackups_', 'enableDailyBackup', 'runBackupNow'].every((name) => gs.includes('function ' + name + '(')));
check('Backup retention is configurable', gs.includes("appendRow(['backupRetentionDays', '30'])") && gs.includes('cfg.backupRetentionDays'));
check('Attendance menu exposes backups', gs.includes("'Enable daily backups (03:00)'") && gs.includes("'Run backup now'"));
const manifest = JSON.parse(readFileSync(new URL('appsscript/appsscript.json', ROOT), 'utf8'));
check('Manifest grants Drive access for backups', (manifest.oauthScopes || []).includes('https://www.googleapis.com/auth/drive'));

/* ---------- teacher roster fields (Code.gs) ---------- */
const employeeColumns_ = new Function(extract('employeeColumns_') + '; return employeeColumns_;')();
const rosterHeader = ['Name', 'Email', 'Department', 'Created', 'ShiftStart', 'ShiftEnd', 'Role', 'Phone', 'BirthDate', 'Photo', 'Code', 'StaffID', 'Subjects', 'Classes', 'Contract'];
const fakeSheet = { getLastColumn: () => rosterHeader.length, getRange: () => ({ getValues: () => [rosterHeader] }) };
const cols = employeeColumns_(fakeSheet);
check('employeeColumns_ maps teacher fields', cols.staffId === 11 && cols.subjects === 12 && cols.classes === 13 && cols.contract === 14);
check('Employees schema includes teacher columns', gs.includes("'StaffID', 'Subjects', 'Classes', 'Contract'"));
check('Teacher fields are stored on add/update',
  gs.includes('row[c.staffId < 0 ? 11 : c.staffId] = staffId') &&
  gs.includes('row[c.subjects < 0 ? 12 : c.subjects] = subjects') &&
  gs.includes('row[c.classes < 0 ? 13 : c.classes] = classes') &&
  gs.includes('row[c.contract < 0 ? 14 : c.contract] = contract'));
check('Employee payloads return teacher fields',
  gs.includes('staffId: staffId') && gs.includes('subjects: subjects') && gs.includes('classes: classes') && gs.includes('contract: contract'));
const staffIdInUse_ = new Function(extract('staffIdInUse_') + '; return staffIdInUse_;')();
const c2 = { email: 1, staffId: 2 };
const rows2 = [['Name', 'Email', 'StaffID'], ['A', 'a@x.z', 'MAT-1'], ['B', 'b@x.z', '']];
check('staffIdInUse_ detects duplicates case-insensitively', staffIdInUse_(rows2, c2, 'mat-1', '') === true);
check('staffIdInUse_ lets a person keep their own ID', staffIdInUse_(rows2, c2, 'MAT-1', 'a@x.z') === false);
check('staffIdInUse_ ignores blank IDs', staffIdInUse_(rows2, c2, '', '') === false);
check('New schools use their name as the site name', /setConfigValue_\(tenant, 'officeName', appName\)/.test(gs));

console.log(`\n${passCount} passed, ${failCount} failed`);
process.exit(failCount ? 1 : 0);
