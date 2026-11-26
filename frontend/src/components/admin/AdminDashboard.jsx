import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../hooks/useApp';
import { fmtHours, todayStr, shiftDateStr, cmpVals } from '../../utils';
import AdminLogin from './AdminLogin';
import QRGenerator from './QRGenerator';
import AnimatedNumber from './AnimatedNumber';
import Reveal from './Reveal';
import HoursChart from './HoursChart';
import PresenceDonut from './PresenceDonut';
import PhotoAvatar from './PhotoAvatar';
import AdminSidebar from './AdminSidebar';
import AdminHelp from './AdminHelp';
import AdminTour from './AdminTour';
import ConfirmModal from './ConfirmModal';
import { compressImage, printReportPDF } from '../../utils';
import { translate } from '../../i18n';

const PEOPLE_STATUS = {
  onsite: { label: 'Sur place', cls: 'in' },
  break: { label: 'En pause', cls: 'pause' },
  leave: { label: 'En conge', cls: 'leave' },
  out: { label: 'Sorti', cls: 'out' },
  absent: { label: 'Absent', cls: 'neutral' },
};

const PEOPLE_SORT_KEYS = {
  name: (p) => p.name || p.email || '',
  daysPresent: (p) => Number(p.daysPresent || 0),
  totalHours: (p) => p.totalHours == null ? -1 : Number(p.totalHours),
  avgHours: (p) => p.avgHours == null ? -1 : Number(p.avgHours),
  lateCount: (p) => Number(p.lateCount || 0),
  statusToday: (p) => PEOPLE_STATUS[p.statusToday]?.label || '',
};

const REPORT_SORT_KEYS = {
  date: (p) => p.date || '',
  name: (p) => p.name || '',
  in: (p) => p.in || '',
  out: (p) => p.out || '',
  hours: (p) => p.hours == null ? -1 : Number(p.hours),
  status: (p) => p.missing ? 2 : p.late ? 1 : 0,
};

const PAYROLL_SORT_KEYS = {
  name: (r) => r.name || r.email || '',
  days: (r) => Number(r.days || 0),
  hours: (r) => r.hours == null ? -1 : Number(r.hours),
  avgHours: (r) => r.avgHours == null ? -1 : Number(r.avgHours),
  breakMin: (r) => Number(r.breakMin || 0),
  late: (r) => Number(r.late || 0),
  missing: (r) => Number(r.missing || 0),
};

const DEPT_SORT_KEYS = {
  name: (r) => r.name || '',
  employees: (r) => Number(r.employees || 0),
  hours: (r) => r.hours == null ? -1 : Number(r.hours),
  avgHours: (r) => r.avgHours == null ? -1 : Number(r.avgHours),
  breakMin: (r) => Number(r.breakMin || 0),
  late: (r) => Number(r.late || 0),
  missing: (r) => Number(r.missing || 0),
};

const ATT_SORT_KEYS = {
  name: (r) => r.name || r.email || '',
  days: (r) => Number(r.days || 0),
  percent: (r) => Number(r.percent || 0),
  hours: (r) => r.hours == null ? -1 : Number(r.hours),
  late: (r) => Number(r.late || 0),
  missing: (r) => Number(r.missing || 0),
  currentStreak: (r) => Number(r.currentStreak || 0),
  bestStreak: (r) => Number(r.bestStreak || 0),
};

const VIEW_TITLES = {
  dashboard: 'dashboard',
  effectif: 'workforce',
  annuaire: 'directory',
  rapport: 'report',
  paie: 'payroll',
  departements: 'departmentAnalytics',
  assiduite: 'attendance',
  alertes: 'alertsAnomalies',
  gestion: 'management',
  qr: 'qrAccess',
  annonces: 'announcements',
  aide: 'help',
};

const ANOMALY_MIN_HOURS = 2;      // days under this number of net hours
const ANOMALY_MAX_HOURS = 16;     // days over this number of net hours
const ANOMALY_MAX_BREAK = 120;    // minutes of break above which we flag

function buildAnomalies(pairs, people) {
  const items = [];
  (pairs || []).forEach((p) => {
    if (!p.date) return;
    if (p.hours != null && !isNaN(p.hours)) {
      if (p.hours < ANOMALY_MIN_HOURS) items.push({ kind: 'short', p, detail: fmtHours(p.hours) + ' h sur ' + p.date });
      else if (p.hours > ANOMALY_MAX_HOURS) items.push({ kind: 'long', p, detail: fmtHours(p.hours) + ' h sur ' + p.date });
    }
    if (p.breakMin != null && p.breakMin > ANOMALY_MAX_BREAK) items.push({ kind: 'break', p, detail: Math.round(p.breakMin / 60 * 10) / 10 + ' h de pause le ' + p.date });
    if (p.missing) items.push({ kind: 'missing', p, detail: 'Pas de sortie le ' + p.date });
  });
  (people || []).forEach((per) => {
    const late = Number(per.lateCount || 0);
    if (late >= 5) items.push({ kind: 'repeat-late', per, detail: late + ' retards sur la periode' });
  });
  items.sort((a, b) => (b.p && b.p.date || '').localeCompare(a.p && a.p.date || ''));
  return items;
}

function buildAlerts(adminData) {
  const out = [];
  const live = (adminData && adminData.live) || {};
  const summary = (adminData && adminData.summary) || {};

  if (!live.isHolidayToday && (live.absent || []).length > 0) {
    out.push({
      kind: 'absent',
      title: (live.absent || []).length + ' personne' + ((live.absent || []).length > 1 ? 's' : '') + ' pas encore pointe' + ((live.absent || []).length > 1 ? 'es' : 'e') + " aujourd'hui",
      rows: (live.absent || []).slice(0, 12).map((p) => p.name ? p.name + ' \u00b7 ' + p.email : p.email),
      more: (live.absent || []).length > 12 ? (live.absent || []).length - 12 + ' de plus...' : ''
    });
  }

  if (summary.missingOut > 0) {
    out.push({
      kind: 'missingout',
      title: summary.missingOut + ' sortie' + (summary.missingOut > 1 ? 's' : '') + ' manquante' + (summary.missingOut > 1 ? 's' : '') + ' sur la periode',
      rows: []
    });
  }

  if (summary.lateCount > 0) {
    out.push({
      kind: 'late',
      title: summary.lateCount + ' retard' + (summary.lateCount > 1 ? 's' : '') + ' sur la periode',
      rows: []
    });
  }

  return out;
}

function CollapsibleCard({ title, count, children, defaultCollapsed = false }) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  return (
    <div className={'card block' + (collapsed ? ' collapsed' : '')}>
      <div className="block-head collapsible" onClick={() => setCollapsed(!collapsed)}>
        <h3>{title}</h3>
        {count !== undefined && <span className="pill">{count}</span>}
      </div>
      {!collapsed && <div className="block-body">{children}</div>}
    </div>
  );
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { showFeedback, apiCall, setAdminToken: contextSetToken, setAdminEmail: contextSetEmail, cycleTheme, themeMode, language } = useApp();
  const t = (key) => translate(language, key);
  const statusTranslationKeys = {
    onsite: 'attendanceStatusOnsite',
    break: 'attendanceStatusBreak',
    leave: 'attendanceStatusLeave',
    out: 'attendanceStatusOut',
    absent: 'attendanceStatusAbsent',
  };
  const [token, setToken] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminData, setAdminData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [dateFrom, setDateFrom] = useState(todayStr());
  const [dateTo, setDateTo] = useState(todayStr());
  const [activeQuickRange, setActiveQuickRange] = useState('today');
  const [activeView, setActiveView] = useState(() => {
    try { return sessionStorage.getItem('adminView') || 'dashboard'; } catch { return 'dashboard'; }
  });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);

  const openAdminView = (v) => {
    setActiveView(v);
    try { sessionStorage.setItem('adminView', v); } catch {}
  };

  // Confirm dialog state (replaces native window.confirm)
  const confirmResolveRef = useRef(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmBody, setConfirmBody] = useState({});
  const requestConfirm = useCallback((settings) => new Promise((resolve) => {
    confirmResolveRef.current = (val) => { resolve(val); setConfirmOpen(false); };
    setConfirmBody(settings);
    setConfirmOpen(true);
  }), []);

  // Sub-section data
  const [employees, setEmployees] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPinned, setAnnPinned] = useState(false);

  // People table state
  const [peopleQuery, setPeopleQuery] = useState('');
  const [peopleSort, setPeopleSort] = useState({ key: '', dir: 1 });
  // Report table state
  const [reportQuery, setReportQuery] = useState('');
  const [reportSort, setReportSort] = useState({ key: '', dir: 1 });
  // Payroll table state
  const [payrollQuery, setPayrollQuery] = useState('');
  const [payrollSort, setPayrollSort] = useState({ key: 'hours', dir: -1 });
  // Department table state
  const [deptQuery, setDeptQuery] = useState('');
  const [deptSort, setDeptSort] = useState({ key: 'hours', dir: -1 });
  // Attendance table state
  const [attQuery, setAttQuery] = useState('');
  const [attSort, setAttSort] = useState({ key: 'percent', dir: -1 });
  // Live refresh
  const [liveRefresh, setLiveRefresh] = useState(true);

  const loadSubData = useCallback((tkn) => {
    const t = tkn || token;
    apiCall({ action: 'employees', token: t }).then((r) => setEmployees(r.ok ? r.employees || [] : [])).catch(() => {});
    apiCall({ action: 'admins_list', token: t }).then((r) => setAdmins(r.ok ? r.admins || [] : [])).catch(() => {});
    apiCall({ action: 'leave_list', token: t }).then((r) => setLeaves(r.ok ? r.leaves || [] : [])).catch(() => {});
    apiCall({ action: 'holiday_list', token: t }).then((r) => setHolidays(r.ok ? r.holidays || [] : [])).catch(() => {});
    apiCall({ action: 'announcement_list', token: t }).then((r) => setAnnouncements(r.ok ? r.announcements || [] : [])).catch(() => {});
  }, [apiCall, token]);

  const loadDashboardRef = useRef(null);
  const loadDashboard = useCallback(async (from, to, tkn) => {
    setLoading(true);
    try {
      const res = await apiCall({ action: 'admin', from, to, token: tkn || token });
      if (!res.ok) throw new Error(res.message || 'Echec');
      setAdminData(res.admin);
      setToken(tkn || token);
      loadSubData(tkn || token);
    } catch (err) {
      showFeedback('error', err.message);
      if (err.message?.includes('Admin login required')) {
        setToken('');
        setAdminData(null);
      }
    }
    setLoading(false);
  }, [apiCall, token, showFeedback, loadSubData]);

  useEffect(() => { loadDashboardRef.current = loadDashboard; }, [loadDashboard]);

  // Auto-refresh the "today" dashboard every 30s for live on-site status.
  useEffect(() => {
    if (!adminData || !liveRefresh || activeQuickRange !== 'today') return;
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') loadDashboardRef.current?.(todayStr(), todayStr());
    }, 30000);
    return () => clearInterval(id);
  }, [adminData, liveRefresh, activeQuickRange]);

  const handleLogin = ({ token: tkn, email, data }) => {
    setToken(tkn);
    setAdminEmail(email);
    contextSetToken(tkn);
    contextSetEmail(email);
    setAdminData(data.admin);
    const from = todayStr();
    const to = todayStr();
    setDateFrom(from);
    setDateTo(to);
    loadSubData(tkn);
  };

  const handleQuickRange = (range) => {
    const today = todayStr();
    let from, to;
    if (range === 'today') { from = today; to = today; }
    else if (range === '7d') { from = shiftDateStr(-6); to = today; }
    else if (range === '30d') { from = shiftDateStr(-29); to = today; }
    else if (range === 'month') {
      const n = new Date();
      from = n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-01';
      to = today;
    }
    setDateFrom(from); setDateTo(to); setActiveQuickRange(range);
    loadDashboard(from, to);
  };

  const handleRefresh = () => loadDashboard(dateFrom, dateTo);

  const a = adminData || {};
  const live = a.live || {};
  const summary = a.summary || {};
  const pairs = a.pairs || [];
  const allPeople = a.people || [];

  const {
    photoByEmail, filteredPeople, filteredReport, hoursChartData, totalShownHours,
    payroll, payrollTotals, depts, deptTotals, attendance, attSettings, attTopStreak,
    expectedDays, statusBuckets, donutTotal,
  } = useMemo(() => {
    const a = adminData || {};
    const live = a.live || {};
    const pairs = a.pairs || [];
    const allPeople = a.people || [];

    // Map employee email -> uploaded photo (from the employees roster) so the
    // Effectif table and bios can show photos.
    const photoByEmail = {};
    employees.forEach((e) => { if (e.email) photoByEmail[e.email.toLowerCase()] = e.photo || ''; });

    // Filter + sort people
    const pq = peopleQuery.trim().toLowerCase();
    let filteredPeople = pq ? allPeople.filter((p) => [p.name, p.email, p.department].filter(Boolean).join(' ').toLowerCase().includes(pq)) : [...allPeople];
    if (peopleSort.key && PEOPLE_SORT_KEYS[peopleSort.key]) {
      filteredPeople.sort((x, y) => cmpVals(PEOPLE_SORT_KEYS[peopleSort.key](x), PEOPLE_SORT_KEYS[peopleSort.key](y)) * peopleSort.dir);
    }

    // Filter + sort report
    const rq = reportQuery.trim().toLowerCase();
    let filteredReport = rq ? pairs.filter((p) => (p.name || '').toLowerCase().includes(rq)) : [...pairs];
    if (reportSort.key && REPORT_SORT_KEYS[reportSort.key]) {
      filteredReport.sort((x, y) => cmpVals(REPORT_SORT_KEYS[reportSort.key](x), REPORT_SORT_KEYS[reportSort.key](y)) * reportSort.dir);
    } else {
      filteredReport.sort((x, y) => (y.date + y.in).localeCompare(x.date + x.in));
    }

    // Hours chart
    const hoursByDate = {};
    const dates = [];
    pairs.forEach((p) => { if (!p.date) return; if (!hoursByDate[p.date]) { hoursByDate[p.date] = 0; dates.push(p.date); } hoursByDate[p.date] += (p.hours != null && !isNaN(p.hours)) ? p.hours : 0; });
    dates.sort();
    const totalShownHours = dates.slice(-14).reduce((s, d) => s + hoursByDate[d], 0);
    const hoursChartData = dates.slice(-14).map((d) => ({
      label: d.slice(8, 10) + '/' + d.slice(5, 7),
      hours: Math.round(hoursByDate[d] * 10) / 10,
    }));

    // Payroll: aggregate net hours / breaks / late / missing per employee over period
    const payrollMap = {};
    pairs.forEach((p) => {
      if (!p.email) return;
      const e = p.email.toLowerCase();
      if (!payrollMap[e]) payrollMap[e] = { email: e, name: p.name || e, days: 0, hours: 0, breakMin: 0, late: 0, missing: 0 };
      const row = payrollMap[e];
      row.days += 1;
      if (p.hours != null && !isNaN(p.hours)) row.hours += p.hours;
      if (p.breakMin != null) row.breakMin += p.breakMin;
      if (p.late) row.late += 1;
      if (p.missing) row.missing += 1;
    });
    let payroll = Object.keys(payrollMap).map((k) => {
      const r = payrollMap[k];
      return {
        email: r.email,
        name: r.name,
        days: r.days,
        hours: Math.round(r.hours * 100) / 100,
        avgHours: r.days ? Math.round((r.hours / r.days) * 100) / 100 : 0,
        breakMin: Math.round(r.breakMin),
        late: r.late,
        missing: r.missing,
      };
    });
    const pql = payrollQuery.trim().toLowerCase();
    if (pql) payroll = payroll.filter((r) => [r.name, r.email].filter(Boolean).join(' ').toLowerCase().includes(pql));
    if (payrollSort.key && PAYROLL_SORT_KEYS[payrollSort.key]) {
      payroll.sort((x, y) => cmpVals(PAYROLL_SORT_KEYS[payrollSort.key](x), PAYROLL_SORT_KEYS[payrollSort.key](y)) * payrollSort.dir);
    }
    const payrollTotals = payroll.reduce((acc, r) => {
      acc.days += r.days; acc.hours += r.hours; acc.breakMin += r.breakMin; acc.late += r.late; acc.missing += r.missing;
      return acc;
    }, { days: 0, hours: 0, breakMin: 0, late: 0, missing: 0 });
    payrollTotals.hours = Math.round(payrollTotals.hours * 100) / 100;

    // Department analytics: aggregate attendance per department over period
    const deptOf = {};
    allPeople.forEach((p) => { if (p && p.email) deptOf[String(p.email).toLowerCase()] = (p.department || '').trim(); });
    const deptMap = {};
    pairs.forEach((p) => {
      if (!p.email) return;
      const dept = deptOf[String(p.email).toLowerCase()] || 'Sans departement';
      if (!deptMap[dept]) deptMap[dept] = { name: dept, emails: {}, hours: 0, days: 0, breakMin: 0, late: 0, missing: 0 };
      const row = deptMap[dept];
      row.emails[p.email.toLowerCase()] = 1;
      row.days += 1;
      if (p.hours != null && !isNaN(p.hours)) row.hours += p.hours;
      if (p.breakMin != null) row.breakMin += p.breakMin;
      if (p.late) row.late += 1;
      if (p.missing) row.missing += 1;
    });
    let depts = Object.keys(deptMap).map((k) => {
      const r = deptMap[k];
      return {
        name: r.name,
        employees: Object.keys(r.emails).length,
        days: r.days,
        hours: Math.round(r.hours * 100) / 100,
        avgHours: r.days ? Math.round((r.hours / r.days) * 100) / 100 : 0,
        breakMin: Math.round(r.breakMin),
        late: r.late,
        missing: r.missing,
      };
    });
    const dql = deptQuery.trim().toLowerCase();
    if (dql) depts = depts.filter((r) => r.name.toLowerCase().includes(dql));
    if (deptSort.key && DEPT_SORT_KEYS[deptSort.key]) {
      depts.sort((x, y) => cmpVals(DEPT_SORT_KEYS[deptSort.key](x), DEPT_SORT_KEYS[deptSort.key](y)) * deptSort.dir);
    }
    const deptTotals = depts.reduce((acc, r) => {
      acc.employees += r.employees; acc.days += r.days; acc.hours += r.hours; acc.breakMin += r.breakMin; acc.late += r.late; acc.missing += r.missing;
      return acc;
    }, { employees: 0, days: 0, hours: 0, breakMin: 0, late: 0, missing: 0 });
    deptTotals.hours = Math.round(deptTotals.hours * 100) / 100;

    // Attendance: presence %, current & best consecutive-day streak per employee
    const isWeekday = (ds) => { const p = ds.split('-'); const d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])); const dw = d.getDay(); return dw !== 0 && dw !== 6; };
    const parseD = (ds) => new Date(Number(ds.slice(0, 4)), Number(ds.slice(5, 7)) - 1, Number(ds.slice(8, 10)));
    const diffDays = (b, a) => Math.round((parseD(b) - parseD(a)) / 86400000);
    const expectedDays = (() => {
      if (!dateFrom || !dateTo) return 0;
      let n = 0;
      const cur = new Date(parseD(dateFrom));
      const end = parseD(dateTo);
      while (cur <= end) {
        const dw = cur.getDay();
        if (dw !== 0 && dw !== 6) n++;
        cur.setDate(cur.getDate() + 1);
      }
      return n;
    })();
    const attMap = {};
    pairs.forEach((p) => {
      if (!p.email || !p.date || !isWeekday(p.date)) return;
      const e = p.email.toLowerCase();
      if (!attMap[e]) attMap[e] = { email: e, name: p.name || e, days: 0, hours: 0, late: 0, missing: 0, dates: [] };
      const row = attMap[e];
      row.days += 1;
      if (p.hours != null && !isNaN(p.hours)) row.hours += p.hours;
      if (p.late) row.late += 1;
      if (p.missing) row.missing += 1;
      row.dates.push(p.date);
    });
    let attendance = Object.keys(attMap).map((k) => {
      const r = attMap[k];
      const uniq = Array.from(new Set(r.dates)).sort();
      if (!uniq.length) return null;
      let currentStreak = 0, bestStreak = 0;
      for (let i = 0; i < uniq.length; i++) {
        if (i === 0) { currentStreak = 1; bestStreak = 1; continue; }
        const gap = diffDays(uniq[i], uniq[i - 1]);
        if (gap <= 3) currentStreak += 1;
        else currentStreak = 1;
        if (currentStreak > bestStreak) bestStreak = currentStreak;
      }
      // currentStreak holds the final run — update bestStreak if needed
      if (currentStreak > bestStreak) bestStreak = currentStreak;
      return {
        email: r.email,
        name: r.name,
        days: r.days,
        percent: expectedDays ? Math.round((r.days / expectedDays) * 100) : 0,
        hours: Math.round(r.hours * 100) / 100,
        late: r.late,
        missing: r.missing,
        currentStreak,
        bestStreak,
      };
    }).filter(Boolean);
    const attSettings = (() => {
      const bucket = (p) => p.percent >= 95 ? 'haute' : p.percent >= 75 ? 'moyenne' : p.percent >= 50 ? 'faible' : 'critique';
      const zero = { count: 0, sum: 0, high: 0, med: 0, low: 0, crit: 0 };
      const agg = attendance.reduce((acc, r) => {
        acc.count += 1; acc.sum += r.percent;
        const b = bucket(r);
        if (b === 'haute') acc.high += 1; else if (b === 'moyenne') acc.med += 1; else if (b === 'faible') acc.low += 1; else acc.crit += 1;
        return acc;
      }, zero);
      agg.avg = agg.count ? Math.round(agg.sum / agg.count) : 0;
      return agg;
    })();
    const atql = attQuery.trim().toLowerCase();
    if (atql) attendance = attendance.filter((r) => [r.name, r.email].filter(Boolean).join(' ').toLowerCase().includes(atql));
    if (attSort.key && ATT_SORT_KEYS[attSort.key]) {
      attendance.sort((x, y) => cmpVals(ATT_SORT_KEYS[attSort.key](x), ATT_SORT_KEYS[attSort.key](y)) * attSort.dir);
    } else {
      attendance.sort((x, y) => y.percent - x.percent);
    }
    const attTopStreak = attendance.reduce((m, r) => (r.bestStreak > m ? r.bestStreak : m), 0);

    // Presence donut (today's status breakdown)
    const onBreakCount = (live.onBreakNames || []).length;
    const statusBuckets = [
      { key: 'onsite', value: Number(live.onSite || 0) },
      { key: 'break', value: onBreakCount },
      { key: 'leave', value: Number(live.onLeave || 0) },
      { key: 'out', value: Number(live.checkedOutToday || 0) },
      { key: 'absent', value: Number((live.absent || []).length) },
    ].filter((b) => b.value > 0);
    const donutTotal = statusBuckets.reduce((s, b) => s + b.value, 0);

    return {
      photoByEmail, filteredPeople, filteredReport, hoursChartData, totalShownHours,
      payroll, payrollTotals, depts, deptTotals, attendance, attSettings, attTopStreak,
      expectedDays, statusBuckets, donutTotal,
    };
  }, [adminData, employees, dateFrom, dateTo, peopleQuery, peopleSort, reportQuery, reportSort, payrollQuery, payrollSort, deptQuery, deptSort, attQuery, attSort]);

  if (!adminData) {
    return (
      <div>
        <header className="topbar">
          <div className="brand">
            <span className="brand-mark brand-logo" aria-hidden="true">
              <img src="/icons/icon-192.png" alt="Logo addredance" />
            </span>
            <div className="brand-text"><h1>{t('adminTitle')}</h1><p className="muted">{t('todaySummary')}</p></div>
          </div>
          <button className="icon-btn" type="button" onClick={() => navigate('/')}>{t('back')}</button>
        </header>
        <AdminLogin onLogin={handleLogin} />
      </div>
    );
  }

  const handleEmployeeAdd = async (data) => {
    try {
      const res = await apiCall({ action: 'employee_add', token, ...data });
      if (!res.ok) throw new Error(res.message);
      showFeedback('success', 'Enseignant "' + res.employee.name + '" enregistré.');
      loadSubData();
    } catch (err) { showFeedback('error', err.message); }
  };

  const handleBioUpdate = async (data) => {
    try {
      const res = await apiCall({ action: 'employee_bio_update', token, ...data });
      if (!res.ok) throw new Error(res.message);
      showFeedback('success', 'Fiche de "' + data.email + '" mise a jour.');
      loadSubData();
    } catch (err) { showFeedback('error', err.message); }
  };

  const handleEmployeeDelete = async (email) => {
    if (!(await requestConfirm({ title: 'Supprimer cet enseignant', message: 'Supprimer ' + email + ' ? Cette action est irréversible.', confirmLabel: 'Supprimer', danger: true }))) return;
    try {
      const res = await apiCall({ action: 'employee_delete', token, email });
      if (!res.ok) throw new Error(res.message);
      showFeedback('success', email + ' supprime.');
      loadSubData();
    } catch (err) { showFeedback('error', err.message); }
  };

  const handleCodeReset = async (email) => {
    if (!(await requestConfirm({ title: 'Regenerer le code', message: 'Generer un nouveau code pour ' + email + ' ? L\'ancien cessera de fonctionner.', confirmLabel: 'Regenerer' }))) return;
    try {
      const res = await apiCall({ action: 'employee_code_reset', token, email });
      if (!res.ok) throw new Error(res.message);
      showFeedback('success', 'Nouveau code envoye par email a ' + email + '.');
      loadSubData();
    } catch (err) { showFeedback('error', err.message); }
  };

  const handleSendCodes = async () => {
    if (!(await requestConfirm({ title: 'Envoyer les codes', message: 'Envoyer le code personnel à chaque enseignant par email ? Seuls les enseignants avec un code configuré dans la liste seront contactés.', confirmLabel: 'Envoyer' }))) return;
    try {
      const res = await apiCall({ action: 'send_codes', token, adminEmail });
      if (!res.ok) throw new Error(res.message);
      const msg = res.sent + ' code' + (res.sent === 1 ? '' : 's') + ' envoye' + (res.sent === 1 ? '' : 's') +
        (res.failed && res.failed.length ? ' (' + res.failed.length + ' echec' + (res.failed.length > 1 ? 's' : '') + ')' : '') + '.';
      showFeedback(res.failed && res.failed.length ? 'warn' : 'success', msg);
      loadSubData();
    } catch (err) { showFeedback('error', err.message); }
  };

  const handleBulkImport = async (rows) => {
    let added = 0, updated = 0, failed = 0;
    for (const r of rows) {
      try {
        const res = await apiCall({ action: 'employee_add', token, ...r });
        if (!res.ok) throw new Error(res.message);
        if (res.employee && res.updated) updated++; else added++;
      } catch { failed++; }
    }
    if (added || updated) {
      showFeedback('success', added + ' ajoute' + (added > 1 ? 's' : '') + ', ' + updated + ' mis a jour' + (failed ? ', ' + failed + ' en erreur' : '') + '.');
      loadSubData();
    } else {
      showFeedback('error', 'Aucun enseignant ajouté' + (failed ? ' (' + failed + ' erreur' + (failed > 1 ? 's' : '') + ').' : '.'));
    }
  };

  const handleAdminAdd = async (data) => {
    try {
      const res = await apiCall({ action: 'admin_add', token, ...data, adminEmail });
      if (!res.ok) throw new Error(res.message);
      showFeedback('success', res.message || data.email + ' est maintenant admin.');
      loadSubData();
    } catch (err) { showFeedback('error', err.message); }
  };

  const handleAdminRemove = async (email) => {
    if (!(await requestConfirm({ title: 'Retirer un admin', message: 'Retirer l\'acces admin de ' + email + ' ?', confirmLabel: 'Retirer', danger: true }))) return;
    try {
      const res = await apiCall({ action: 'admin_remove', token, email, adminEmail });
      if (!res.ok) throw new Error(res.message);
      showFeedback('success', email + ' retire des admins.');
      loadSubData();
    } catch (err) { showFeedback('error', err.message); }
  };

  const handleLeaveAdd = async (data) => {
    try {
      const res = await apiCall({ action: 'leave_add', token, ...data, adminEmail });
      if (!res.ok) throw new Error(res.message);
      showFeedback('success', 'Conge enregistre pour ' + data.email + '.');
      loadSubData();
    } catch (err) { showFeedback('error', err.message); }
  };

  const handleLeaveDelete = async (leave) => {
    if (!(await requestConfirm({ title: 'Supprimer le conge', message: 'Supprimer cette periode de conge ?', confirmLabel: 'Supprimer', danger: true }))) return;
    try {
      const res = await apiCall({ action: 'leave_delete', token, email: leave.email, start: leave.start, end: leave.end, adminEmail });
      if (!res.ok) throw new Error(res.message);
      showFeedback('success', 'Conge supprime.');
      loadSubData();
    } catch (err) { showFeedback('error', err.message); }
  };

  const handleHolidayAdd = async (data) => {
    try {
      const res = await apiCall({ action: 'holiday_add', token, ...data, adminEmail });
      if (!res.ok) throw new Error(res.message);
      showFeedback('success', 'Jour ferie enregistre.');
      loadSubData();
    } catch (err) { showFeedback('error', err.message); }
  };

  const handleHolidayDelete = async (holiday) => {
    if (!(await requestConfirm({ title: 'Supprimer le jour ferie', message: 'Supprimer ce jour ferie ?', confirmLabel: 'Supprimer', danger: true }))) return;
    try {
      const res = await apiCall({ action: 'holiday_delete', token, date: holiday.date, adminEmail });
      if (!res.ok) throw new Error(res.message);
      showFeedback('success', 'Jour ferie supprime.');
      loadSubData();
    } catch (err) { showFeedback('error', err.message); }
  };

  const handleAnnouncementAdd = async (e) => {
    e.preventDefault();
    const title = annTitle.trim();
    const body = annBody.trim();
    if (!title && !body) { showFeedback('error', 'Titre ou message requis.'); return; }
    try {
      const res = await apiCall({ action: 'announcement_add', token, title, body, pinned: annPinned, adminEmail });
      if (!res.ok) throw new Error(res.message);
      showFeedback('success', 'Annonce publiee.');
      setAnnTitle('');
      setAnnBody('');
      setAnnPinned(false);
      loadSubData();
    } catch (err) { showFeedback('error', err.message); }
  };

  const handleAnnouncementDelete = async (announcement) => {
    if (!(await requestConfirm({ title: 'Supprimer l\'annonce', message: 'Supprimer cette annonce ? Elle disparaîtra aussi pour les enseignants.', confirmLabel: 'Supprimer', danger: true }))) return;
    try {
      const res = await apiCall({ action: 'announcement_delete', token, title: announcement.title, body: announcement.body, postedOn: announcement.postedOn, adminEmail });
      if (!res.ok) throw new Error(res.message);
      showFeedback('success', 'Annonce supprimee.');
      loadSubData();
    } catch (err) { showFeedback('error', err.message); }
  };

  const handleCorrection = async (data) => {
    const typeLabel =
      data.fixMode === 'set_out' ? 'forcer une sortie' :
      data.fixMode === 'add_pair' ? 'ajouter une paire complete' :
      'supprimer le dernier pointage';
    const detail = (data.email || '') + ' le ' + (data.date || '') +
      (data.fixMode !== 'remove_last' && data.out ? ' a ' + data.out + ' (sortie)' : '') +
      (data.fixMode === 'add_pair' && data.inTime ? ' / entree ' + data.inTime : '');
    if (!(await requestConfirm({ title: 'Appliquer une correction', message: 'Voulez-vous ' + typeLabel + ' pour ' + detail + ' ?', confirmLabel: 'Appliquer', danger: true }))) return;
    try {
      const res = await apiCall({ action: 'correction_apply', token, ...data, adminEmail });
      if (!res.ok) throw new Error(res.message);
      showFeedback('success', 'Correction appliquee.');
      loadDashboard(dateFrom, dateTo);
    } catch (err) { showFeedback('error', err.message); }
  };

  const downloadReportCsv = () => {
    const head = ['Date', 'Nom', 'Email', 'Entree', 'Sortie', 'Heures', 'Statut'];
    const lines = [head.join(',')];
    pairs.forEach((p) => {
      const status = p.missing ? 'Pas de sortie' : p.late ? 'Retard' : 'OK';
      const row = [p.date, p.name, p.email, p.in || '', p.out || '', p.hours != null ? p.hours : '', status];
      lines.push(row.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(','));
    });
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'presence-' + dateFrom + '_' + dateTo + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
  };

  const downloadPayrollCsv = () => {
    const head = ['Nom', 'Email', 'Jours', 'Total heures', 'Moyenne/jour', 'Pause (min)', 'Retards', 'Sorties manquantes'];
    const lines = [head.join(',')];
    payroll.forEach((r) => {
      const row = [r.name || '', r.email, r.days, r.hours, r.avgHours, r.breakMin, r.late, r.missing];
      lines.push(row.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(','));
    });
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'paie-' + dateFrom + '_' + dateTo + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
  };

  const downloadDeptCsv = () => {
    const head = ['Département', 'Enseignants (pointés)', 'Total heures', 'Moyenne/jour', 'Pause (min)', 'Retards', 'Sorties manquantes'];
    const lines = [head.join(',')];
    depts.forEach((r) => {
      const row = [r.name, r.employees, r.hours, r.avgHours, r.breakMin, r.late, r.missing];
      lines.push(row.map((c) => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(','));
    });
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'departements-' + dateFrom + '_' + dateTo + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
  };

  const downloadAttendanceCsv = () => {
    const head = ['Nom', 'Email', 'Jours presents', 'Assiduite (%)', 'Total heures', 'Retards', 'Sorties manquantes', 'Serie actuelle', 'Meilleure serie'];
    const lines = [head.join(',')];
    attendance.forEach((r) => {
      const row = [r.name || '', r.email, r.days, r.percent + '%', r.hours, r.late, r.missing, r.currentStreak, r.bestStreak];
      lines.push(row.map((c) => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(','));
    });
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'assiduite-' + dateFrom + '_' + dateTo + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
  };

  const period = dateFrom + ' \u2192 ' + dateTo;
  const printReportPdf = () => {
    const columns = ['Date', 'Nom', 'Email', 'Entree', 'Sortie', 'Heures', 'Statut'];
    const rows = pairs.map((p) => [p.date, p.name, p.email, p.in || '\u2014', p.out || '\u2014', p.hours != null ? fmtHours(p.hours) : '', p.missing ? 'Pas de sortie' : p.late ? 'Retard' : 'OK']);
    printReportPDF('Rapport de presence', period, columns, rows);
  };

  const printPayrollPdf = () => {
    const columns = ['Nom', 'Email', 'Jours', 'Total heures', 'Moyenne/jour', 'Pause (min)', 'Retards', 'Sorties manquantes'];
    const rows = payroll.map((r) => [r.name || r.email, r.email, r.days, fmtHours(r.hours), fmtHours(r.avgHours), Math.round(r.breakMin), r.late, r.missing]);
    printReportPDF('Synthese paie', period, columns, rows);
  };

  const printDeptPdf = () => {
    const columns = ['Département', 'Enseignants', 'Total heures', 'Moyenne/jour', 'Pause (min)', 'Retards', 'Sorties manquantes'];
    const rows = depts.map((r) => [r.name, r.employees, fmtHours(r.hours), fmtHours(r.avgHours), Math.round(r.breakMin), r.late, r.missing]);
    printReportPDF('Analytique par departement', period, columns, rows);
  };

  const printAttendancePdf = () => {
    const columns = ['Nom', 'Email', 'Jours', 'Assiduite (%)', 'Total heures', 'Retards', 'Sorties manquantes', 'Serie act.', 'Meilleure'];
    const rows = attendance.map((r) => [r.name || r.email, r.email, r.days, r.percent + '%', fmtHours(r.hours), r.late, r.missing, r.currentStreak, r.bestStreak]);
    printReportPDF('Assiduite & series', period, columns, rows);
  };

  const downloadPeopleCsv = () => {
    const head = ['Nom', 'Email', 'Departement', 'Jours presents', 'Total heures', 'Moyenne', 'Retards', 'Statut'];
    const lines = [head.join(',')];
    allPeople.forEach((p) => {
      const st = PEOPLE_STATUS[p.statusToday];
      const row = [p.name || '', p.email, p.department || '', p.daysPresent || 0, p.totalHours ?? '', p.avgHours ?? '', p.lateCount || 0, st?.label || ''];
      lines.push(row.map((c) => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(','));
    });
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'effectif-' + dateFrom + '_' + dateTo + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
  };

  const onBreakSet = {};
  (live.onBreakNames || []).forEach((n) => { onBreakSet[n] = true; });

  return (
    <div className="admin-shell">
      <AdminSidebar
        active={activeView}
        onSelect={(v) => { setActiveView(v); try { sessionStorage.setItem('adminView', v); } catch {} }}
        open={sidebarOpen}
        onToggle={(val) => { if (typeof val === 'boolean') setSidebarOpen(val); else setSidebarOpen((s) => !s); }}
        onLogout={() => { setToken(''); setAdminData(null); contextSetToken(''); }}
        adminEmail={adminEmail}
        themeMode={themeMode}
        onToggleTheme={cycleTheme}
      />

      <div className="admin-content">
        {/* Dashboard Toolbar */}
        <div className="card block dash-toolbar">
          <div className="block-body">
            <div className="dash-toolbar-head">
              <button className="sidebar-toggle" type="button" onClick={() => setSidebarOpen(true)} aria-label={t('openMenu')}>
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
              </button>
              <span className="kpi-icon lg kpi-violet" aria-hidden="true">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
              </span>
              <div><h3>{t(VIEW_TITLES[activeView] || 'dashboard')}</h3><p className="hint">{t('period')}: {dateFrom} \u2192 {dateTo}</p></div>
            </div>
            {activeQuickRange === 'today' && (
              <label className="live-toggle" title={t('autoRefresh')}>
                <input type="checkbox" checked={liveRefresh} onChange={(e) => setLiveRefresh(e.target.checked)} />
                <span className="live-dot" aria-hidden="true"></span>
                {t('live')}
              </label>
            )}
            <div className="quick-ranges">
              {['today','7d','30d','month'].map((r) => (
                <button key={r} className={'qr-chip' + (activeQuickRange === r ? ' active' : '')} onClick={() => handleQuickRange(r)}>
                  {r === 'today' ? t('today') : r === '7d' ? t('last7Days') : r === '30d' ? t('last30Days') : t('thisMonthShort')}
                </button>
              ))}
            </div>
            <div className="range-row">
              <label className="range-field"><span>{t('from')}</span>
                <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
              </label>
              <label className="range-field"><span>{t('to')}</span>
                <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
              </label>
              <button className="primary-btn range-btn" onClick={() => loadDashboard(dateFrom, dateTo)}>
                {loading ? t('loading') : t('load')}
              </button>
            </div>
          </div>
        </div>

        {activeView === 'dashboard' && (
          <>
            {/* KPIs */}
            <Reveal>
              <div className="kpi-grid">
                <div className="kpi">
                  <span className="kpi-icon kpi-violet"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></span>
                  <b><AnimatedNumber value={allPeople.length} /></b><span>{t('headcount')}</span>
                </div>
                <div className="kpi">
                  <span className="kpi-icon kpi-emerald"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg></span>
                  <b><AnimatedNumber value={live.onSite || 0} /></b><span>{t('onSite')}</span>
                </div>
                <div className="kpi">
                  <span className="kpi-icon kpi-blue"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg></span>
                  <b><AnimatedNumber value={live.checkedInToday || 0} /></b><span>{t('entriesToday')}</span>
                </div>
                <div className="kpi">
                  <span className="kpi-icon kpi-amber"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg></span>
                  <b><AnimatedNumber value={live.checkedOutToday || 0} /></b><span>{t('exitsToday')}</span>
                </div>
              </div>
            </Reveal>

            {/* Charts row */}
            <Reveal delay={80}>
              <div className="charts-row">
                <div className="card block chart-card">
                  <div className="block-head">
                    <h3>{t('hoursPerDay')}</h3>
                    <span className="pill">{totalShownHours ? Math.round(totalShownHours * 10) / 10 : 0} h</span>
                  </div>
                  <div className="block-body">
                    <HoursChart data={hoursChartData} />
                  </div>
                </div>
                <div className="card block chart-card donut-card">
                  <div className="block-head">
                    <h3>{t('presenceToday')}</h3>
                    <span className="pill">{donutTotal} {t('people')}</span>
                  </div>
                  <div className="block-body">
                    <PresenceDonut data={statusBuckets} total={donutTotal} />
                  </div>
                </div>
              </div>
            </Reveal>

            {/* Period Summary */}
            <Reveal delay={40}>
              <div>
                <p className="stat-caption">{t('selectedPeriod')}</p>
                <div className="report-summary stat-row">
                  <div className="stat stat-in"><b>{fmtHours(summary.totalHours)}</b><span>{t('totalHours')}</span></div>
                  <div className="stat stat-on"><b><AnimatedNumber value={summary.daysPresent} /></b><span>{t('daysPresent')}</span></div>
                  <div className="stat stat-out"><b><AnimatedNumber value={summary.lateCount} /></b><span>{t('lateCount')}</span></div>
                  <div className="stat stat-in"><b><AnimatedNumber value={summary.missingOut} /></b><span>{t('noCheckOuts')}</span></div>
                </div>
              </div>
            </Reveal>

            {/* On-site / Absent */}
            <Reveal delay={60}>
              <div className="card block">
                <div className="block-head collapsible">
                  <h3>{t('presentNow')}</h3>
                  <span className="pill">{live.onSite || 0} {t('onSiteCount')}</span>
                </div>
              <div className="block-body">
                <div className="chips">
                  {(!live.onSiteNames || live.onSiteNames.length === 0) ? (
                    <span className="empty">{live.isHolidayToday ? t('holidayNoOneExpected') + ': ' + (live.holidayToday || '') : t('noOneOnSite')}</span>
                  ) : live.onSiteNames.map((n) => (
                    <span key={n} className={'chip' + (onBreakSet[n] ? ' chip-pause' : '')}>{onBreakSet[n] ? n + ' \u00b7 pause' : n}</span>
                  ))}
                </div>
                <div className="absent-block">
                  <div className="block-head"><h3>{t('notCheckedYet')}</h3><span className="pill">{(live.absent || []).length} {t('notCheckedCount')}</span></div>
                  <div className="chips">
                    {live.isWeekendToday ? (
                      <span className="empty">{t('weekendClosed')}</span>
                    ) : live.isHolidayToday ? (
                      <span className="empty">{t('holidayNoOneExpected')} ({live.holidayToday || ''}).</span>
                    ) : (live.absent || []).length === 0 ? (
                      <span className="empty">{t('everyoneCheckedIn')}</span>
                    ) : (live.absent || []).map((p) => (
                      <span key={p.email} className="chip absent" title={p.email}>{p.name ? p.name + ' \u00b7 ' + p.email : p.email}</span>
                    ))}
                  </div>
                </div>
                </div>
              </div>
            </Reveal>
          </>
        )}

        {activeView === 'effectif' && (
          <>
            {/* People Table */}
            <Reveal delay={40}>
              <div className="card block">
                <div className="block-head collapsible">
                  <h3>{t('fullWorkforce')}</h3>
                  <span className="pill">{filteredPeople.length === allPeople.length ? allPeople.length + ' ' + (allPeople.length === 1 ? t('personCount') : t('peopleCount')) : filteredPeople.length + ' / ' + allPeople.length}</span>
                </div>
              <div className="block-body">
                <div className="table-tools">
                  <div className="search-wrap">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                    <input type="search" placeholder={t('searchNameEmailDepartment')} value={peopleQuery} onChange={(e) => setPeopleQuery(e.target.value)} />
                  </div>
                </div>
                <div className="table-wrap people-table">
                  <table>
                    <thead>
                      <tr>
                        {[{key:'name',label:t('name')},{key:'daysPresent',label:t('days')},{key:'totalHours',label:t('hours')},{key:'avgHours',label:t('averagePerDay')},{key:'lateCount',label:t('lateCount')},{key:'statusToday',label:t('today')}].map((col) => (
                          <th key={col.key} className="sortable" onClick={() => setPeopleSort((s) => s.key === col.key ? { key: col.key, dir: -s.dir } : { key: col.key, dir: 1 })}>{col.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPeople.length === 0 ? (
                        <tr><td className="empty" colSpan={6}>{allPeople.length === 0 ? t('noStaffConfigured') : t('noSearchResults')}</td></tr>
                      ) : filteredPeople.map((p) => {
                        const st = PEOPLE_STATUS[p.statusToday];
                        return (
                          <tr key={p.email} className="clickable-row" title={t('viewPersonDetails') + ' ' + p.email}
                              onClick={() => navigate('/admin/employe/' + encodeURIComponent(p.email))}>
                            <td>
                              <div className="person-cell">
                                <PhotoAvatar name={p.name} email={p.email} photo={photoByEmail[String(p.email || '').toLowerCase()]} />
                                <span className="person-name">{p.name || p.email}</span>
                                {p.department && <span className="person-dept">{p.department}</span>}
                              </div>
                            </td>
                            <td>{p.daysPresent || 0}</td>
                            <td>{fmtHours(p.totalHours)}</td>
                            <td>{fmtHours(p.avgHours)}</td>
                            <td>{p.lateCount || 0}</td>
                            <td>{st ? <span className={'tag ' + st.cls}>{t(statusTranslationKeys[p.statusToday] || 'status')}</span> : '\u2014'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <button className="ghost-btn sm" onClick={downloadPeopleCsv}>
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                  <span>{t('exportWorkforce')}</span>
                </button>
                </div>
              </div>
            </Reveal>
          </>
        )}

        {activeView === 'annuaire' && (
          <Reveal delay={40}>
            {employees.length > 0
              ? <BiosSection employees={employees} onBioUpdate={handleBioUpdate} />
              : <div className="card block"><div className="block-body"><p className="empty">{t('noProfilesAddInManagement')}</p></div></div>}
          </Reveal>
        )}

        {activeView === 'rapport' && (
          <>
            {/* Report Table */}
            <Reveal delay={40}>
              <div className="card block">
                <div className="block-head collapsible">
                  <h3>{t('report')}</h3>
                <span className="pill">{filteredReport.length === pairs.length ? pairs.length + ' entree' + (pairs.length > 1 ? 's' : '') : filteredReport.length + ' / ' + pairs.length}</span>
              </div>
              <div className="block-body">
                <div className="table-tools">
                  <div className="search-wrap">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                    <input type="search" placeholder={t('searchName')} value={reportQuery} onChange={(e) => setReportQuery(e.target.value)} />
                  </div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        {[{key:'date',label:t('date')},{key:'name',label:t('name')},{key:'in',label:t('checkIn')},{key:'out',label:t('checkOut')},{key:'hours',label:t('hours')},{key:'status',label:t('status')}].map((col) => (
                          <th key={col.key} className="sortable" onClick={() => setReportSort((s) => s.key === col.key ? { key: col.key, dir: -s.dir } : { key: col.key, dir: 1 })}>{col.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredReport.length === 0 ? (
                        <tr><td className="empty" colSpan={6}>{pairs.length === 0 ? t('noAttendancePeriod') : t('noSearchResults')}</td></tr>
                      ) : filteredReport.map((p) => (
                        <tr key={p.email + '|' + (p.date || '')} className={p.missing ? 'row-missing' : p.late ? 'row-late' : ''}>
                          <td>{p.date}</td><td>{p.name}</td><td>{p.in || '\u2014'}</td><td>{p.out || '\u2014'}</td><td>{fmtHours(p.hours)}</td>
                          <td><span className={'tag ' + (p.missing ? 'neutral' : p.late ? 'out' : 'in')}>{p.missing ? t('noCheckOuts') : p.late ? t('late') : 'OK'}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                </div>
              </div>
            </Reveal>

            {/* Export buttons */}
            <Reveal delay={40}>
              <div className="btn-row">
                <button className="ghost-btn" onClick={downloadReportCsv}>CSV</button>
                <button className="ghost-btn" onClick={printReportPdf}>PDF</button>
                <a className="ghost-btn" href={a.sheetUrl || '#'} target="_blank" rel="noopener">{t('sheet')}</a>
                <button className="ghost-btn" onClick={handleRefresh}>{t('refresh')}</button>
              </div>
            </Reveal>
          </>
        )}

        {activeView === 'paie' && (
          <>
            {/* Payroll summary */}
            <Reveal delay={40}>
              <div className="kpi-grid">
                <div className="kpi">
                  <span className="kpi-icon lg kpi-blue" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M14 7l3 3-6 6-3-3"/></svg></span>
                  <div className="kpi-txt">
                    <span className="kpi-label">{t('teachers')}</span>
                    <AnimatedNumber value={payroll.length} suffix=" " />
                    <span className="kpi-sub muted">{dateFrom} → {dateTo}</span>
                  </div>
                </div>
                <div className="kpi">
                  <span className="kpi-icon lg kpi-green" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20V10 M18 20V4 M6 20v-4"/></svg></span>
                  <div className="kpi-txt">
                    <span className="kpi-label">{t('totalHours')}</span>
                    <AnimatedNumber value={Math.round(payrollTotals.hours * 10) / 10} decimals={1} suffix=" h" />
                    <span className="kpi-sub muted">{t('daysInPeriod').replace('{days}', String(payrollTotals.days))}</span>
                  </div>
                </div>
                <div className="kpi">
                  <span className="kpi-icon lg kpi-violet" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2a4 4 0 0 1 4 4v2a4 4 0 0 1-8 0V6a4 4 0 0 1 4-4z M5 22a7 7 0 0 1 14 0"/></svg></span>
                  <div className="kpi-txt">
                    <span className="kpi-label">{t('totalBreak')}</span>
                    <AnimatedNumber value={Math.round(payrollTotals.breakMin)} suffix=" min" />
                    <span className="kpi-sub muted">{payrollTotals.late} retard(s) · {payrollTotals.missing} s. manquante(s)</span>
                  </div>
                </div>
              </div>
            </Reveal>

            {/* Payroll table */}
            <Reveal delay={40}>
              <div className="card block">
                <div className="block-head">
                  <h3>{t('payrollSummary')}</h3>
                  <span className="pill">{payroll.length} {t('teachers')}</span>
                </div>
                <div className="block-body">
                  <div className="table-tools">
                    <div className="search-wrap">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                      <input type="search" placeholder={t('searchTeacher')} value={payrollQuery} onChange={(e) => setPayrollQuery(e.target.value)} />
                    </div>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          {[{key:'name',label:t('name')},{key:'days',label:t('days')},{key:'hours',label:t('totalHours')},{key:'avgHours',label:t('average')},{key:'breakMin',label:t('break')},{key:'late',label:t('lateCount')},{key:'missing',label:t('missingOutShort')}].map((col) => (
                          <th key={col.key} className="sortable" onClick={() => setPayrollSort((s) => s.key === col.key ? { key: col.key, dir: -s.dir } : { key: col.key, dir: 1 })}>
                            {col.label}{payrollSort.key === col.key ? (payrollSort.dir === 1 ? ' \u2191' : ' \u2193') : ''}
                          </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {payroll.length === 0 ? (
                          <tr><td className="empty" colSpan={7}>{t('noTeacherPeriod')}</td></tr>
                        ) : payroll.map((r) => (
                          <tr key={r.email}>
                            <td>{r.name || r.email}</td>
                            <td>{r.days}</td>
                            <td className="num">{fmtHours(r.hours)}</td>
                            <td className="num">{fmtHours(r.avgHours)}</td>
                            <td className="num">{Math.round(r.breakMin)} min</td>
                            <td className="num"><span className={'tag ' + (r.late ? 'out' : 'in')}>{r.late}</span></td>
                            <td className="num"><span className={'tag ' + (r.missing ? 'neutral' : 'in')}>{r.missing}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </Reveal>

            {/* Payroll export */}
            <Reveal delay={40}>
              <div className="btn-row">
                <button className="ghost-btn" onClick={downloadPayrollCsv}>{t('exportCsv')}</button>
                <button className="ghost-btn" onClick={printPayrollPdf}>PDF</button>
                <button className="ghost-btn" onClick={handleRefresh}>{t('refresh')}</button>
              </div>
            </Reveal>
          </>
        )}

        {activeView === 'departements' && (
          <>
            {/* Department analytics */}
            <Reveal delay={40}>
              <div className="kpi-grid">
                <div className="kpi">
                  <span className="kpi-icon lg kpi-blue" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 21h18 M5 21V7a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v14 M10 21V4a2 2 0 0 1 2-2h0a2 2 0 0 1 2 2v17 M14 21v-9a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v9"/></svg></span>
                  <div className="kpi-txt">
                    <span className="kpi-label">{t('departments')}</span>
                    <AnimatedNumber value={depts.length} suffix=" " />
                    <span className="kpi-sub muted">{dateFrom} → {dateTo}</span>
                  </div>
                </div>
                <div className="kpi">
                  <span className="kpi-icon lg kpi-green" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20V10 M18 20V4 M6 20v-4"/></svg></span>
                  <div className="kpi-txt">
                    <span className="kpi-label">{t('totalHours')}</span>
                    <AnimatedNumber value={Math.round(deptTotals.hours * 10) / 10} decimals={1} suffix=" h" />
                    <span className="kpi-sub muted">{t('daysInPeriod').replace('{days}', String(deptTotals.days))}</span>
                  </div>
                </div>
                <div className="kpi">
                  <span className="kpi-icon lg kpi-violet" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2a4 4 0 0 1 4 4v2a4 4 0 0 1-8 0V6a4 4 0 0 1 4-4z M5 22a7 7 0 0 1 14 0"/></svg></span>
                  <div className="kpi-txt">
                    <span className="kpi-label">{t('totalBreak')}</span>
                    <AnimatedNumber value={Math.round(deptTotals.breakMin)} suffix=" min" />
                    <span className="kpi-sub muted">{deptTotals.late} retard(s) · {deptTotals.missing} s. manquante(s)</span>
                  </div>
                </div>
              </div>
            </Reveal>

            {/* Department table */}
            <Reveal delay={40}>
              <div className="card block">
                <div className="block-head">
                  <h3>{t('departmentAnalytics')}</h3>
                  <span className="pill">{depts.length} {t('departmentCount')}</span>
                </div>
                <div className="block-body">
                  <div className="table-tools">
                    <div className="search-wrap">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                      <input type="search" placeholder={t('searchDepartment')} value={deptQuery} onChange={(e) => setDeptQuery(e.target.value)} />
                    </div>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          {[{key:'name',label:t('departments')},{key:'employees',label:t('teachers')},{key:'hours',label:t('totalHours')},{key:'avgHours',label:t('average')},{key:'breakMin',label:t('break')},{key:'late',label:t('lateCount')},{key:'missing',label:t('missingOutShort')}].map((col) => (
                          <th key={col.key} className="sortable" onClick={() => setDeptSort((s) => s.key === col.key ? { key: col.key, dir: -s.dir } : { key: col.key, dir: 1 })}>
                            {col.label}{deptSort.key === col.key ? (deptSort.dir === 1 ? ' \u2191' : ' \u2193') : ''}
                          </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {depts.length === 0 ? (
                          <tr><td className="empty" colSpan={7}>{t('noDepartmentPeriod')}</td></tr>
                        ) : depts.map((r) => (
                          <tr key={r.name}>
                            <td>{r.name}</td>
                            <td className="num">{r.employees}</td>
                            <td className="num">{fmtHours(r.hours)}</td>
                            <td className="num">{fmtHours(r.avgHours)}</td>
                            <td className="num">{Math.round(r.breakMin)} min</td>
                            <td className="num"><span className={'tag ' + (r.late ? 'out' : 'in')}>{r.late}</span></td>
                            <td className="num"><span className={'tag ' + (r.missing ? 'neutral' : 'in')}>{r.missing}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </Reveal>

            {/* Department export */}
            <Reveal delay={40}>
              <div className="btn-row">
                <button className="ghost-btn" onClick={downloadDeptCsv}>{t('exportCsv')}</button>
                <button className="ghost-btn" onClick={printDeptPdf}>PDF</button>
                <button className="ghost-btn" onClick={handleRefresh}>{t('refresh')}</button>
              </div>
            </Reveal>
          </>
        )}

        {activeView === 'assiduite' && (
          <>
            {/* Attendance summary */}
            <Reveal delay={40}>
              <div className="kpi-grid">
                <div className="kpi">
                  <span className="kpi-icon lg kpi-blue" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg></span>
                  <div className="kpi-txt">
                    <span className="kpi-label">{t('averageAttendance')}</span>
                    <AnimatedNumber value={attSettings.avg} suffix=" %" />
                    <span className="kpi-sub muted">{language === 'en' ? 'over ' : 'sur '}{expectedDays} {t('workingDays')}</span>
                  </div>
                </div>
                <div className="kpi">
                  <span className="kpi-icon lg kpi-emerald" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg></span>
                  <div className="kpi-txt">
                    <span className="kpi-label">{t('highAttendance')}</span>
                    <AnimatedNumber value={attSettings.high} suffix=" " />
                    <span className="kpi-sub muted">{'>='} 95% &middot; {attSettings.med} moyenne &middot; {attSettings.low} faible</span>
                  </div>
                </div>
                <div className="kpi">
                  <span className="kpi-icon lg kpi-amber" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2v4 M4.93 4.93l2.83 2.83 M2 12h4 M4.93 19.07l2.83-2.83 M12 22v-4 M19.07 19.07l-2.83-2.83 M22 12h-4 M19.07 4.93l-2.83 2.83"/><circle cx="12" cy="12" r="4"/></svg></span>
                  <div className="kpi-txt">
                    <span className="kpi-label">{t('bestStreak')}</span>
                    <AnimatedNumber value={attTopStreak} suffix=" j" />
                    <span className="kpi-sub muted">consecutifs &middot; {attSettings.crit} critique(s)</span>
                  </div>
                </div>
              </div>
            </Reveal>

            {/* Attendance table */}
            <Reveal delay={40}>
              <div className="card block">
                <div className="block-head">
                  <h3>{t('attendanceByTeacher')}</h3>
                  <span className="pill">{attendance.length} {t('teachers')}</span>
                </div>
                <div className="block-body">
                  <div className="table-tools">
                    <div className="search-wrap">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                      <input type="search" placeholder={t('searchTeacher')} value={attQuery} onChange={(e) => setAttQuery(e.target.value)} />
                    </div>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          {[{key:'name',label:t('name')},{key:'days',label:t('days')},{key:'percent',label:t('attendanceRate')},{key:'hours',label:t('hours')},{key:'late',label:t('lateCount')},{key:'missing',label:t('missingOutShort')},{key:'currentStreak',label:t('currentStreak')},{key:'bestStreak',label:t('bestStreak')}].map((col) => (
                          <th key={col.key} className="sortable" onClick={() => setAttSort((s) => s.key === col.key ? { key: col.key, dir: -s.dir } : { key: col.key, dir: 1 })}>
                            {col.label}{attSort.key === col.key ? (attSort.dir === 1 ? ' \u2191' : ' \u2193') : ''}
                          </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {attendance.length === 0 ? (
                          <tr><td className="empty" colSpan={8}>{t('noAttendanceInPeriod')}</td></tr>
                        ) : attendance.map((r) => (
                          <tr key={r.email}>
                            <td>{r.name || r.email}</td>
                            <td className="num">{r.days}</td>
                            <td className="num">
                              <span className={'tag ' + (r.percent >= 95 ? 'in' : r.percent >= 75 ? 'pause' : r.percent >= 50 ? 'out' : 'neutral')}>{r.percent}%</span>
                              <div className="mini-bar" aria-hidden="true"><span style={{ width: Math.max(2, Math.min(100, r.percent)) + '%' }}></span></div>
                            </td>
                            <td className="num">{fmtHours(r.hours)}</td>
                            <td className="num"><span className={'tag ' + (r.late ? 'out' : 'in')}>{r.late}</span></td>
                            <td className="num"><span className={'tag ' + (r.missing ? 'neutral' : 'in')}>{r.missing}</span></td>
                            <td className="num">{r.currentStreak}</td>
                            <td className="num">{r.bestStreak}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </Reveal>

            {/* Attendance export */}
            <Reveal delay={40}>
              <div className="btn-row">
                <button className="ghost-btn" onClick={downloadAttendanceCsv}>{t('exportCsv')}</button>
                <button className="ghost-btn" onClick={printAttendancePdf}>PDF</button>
                <button className="ghost-btn" onClick={handleRefresh}>{t('refresh')}</button>
              </div>
            </Reveal>
          </>
        )}

        {activeView === 'alertes' && (
          <>
            {/* Alerts */}
            {(function () {
              const alerts = buildAlerts(adminData);
              if (!alerts.length) return <div className="card block"><div className="block-body"><p className="empty">{t('noAlerts')}</p></div></div>;
              return (
                <div className="card block alert-block">
                  <div className="block-head"><h3>{t('alerts')}</h3><span className="pill pills-warn">{alerts.length}</span></div>
                  <div className="block-body">
                    {alerts.map((al, i) => (
                      <div key={i} className={'alert-item alert-' + al.kind}>
                        <strong>{al.title}</strong>
                        {al.rows && al.rows.length > 0 && (
                          <span className="alert-rows">{al.rows.join(' \u00b7 ')}{al.more ? ' ' + al.more : ''}</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Anomalies */}
            {(function () {
              const anomalies = buildAnomalies(pairs, allPeople);
              if (!anomalies.length) return <div className="card block"><div className="block-body"><p className="empty">{t('noAnomalies')}</p></div></div>;
              return (
                <div className="card block anomaly-block">
                  <div className="block-head"><h3>{t('anomalies')}</h3><span className="pill pills-warn">{anomalies.length}</span></div>
                  <div className="block-body">
                    {anomalies.slice(0, 20).map((an, i) => (
                      <div key={i} className={'anomaly-item anomaly-' + an.kind}>
                        <span className="anomaly-name">{an.p ? (an.p.name || an.p.email) : (an.per ? (an.per.name || an.per.email) : '')}</span>
                        <span className="anomaly-detail">{an.detail}</span>
                      </div>
                    ))}
                    {anomalies.length > 20 && <p className="hint">{anomalies.length - 20} {t('otherAnomalies')}</p>}
                  </div>
                </div>
              );
            })()}
          </>
        )}

        {activeView === 'gestion' && (
          <>
            <p className="stat-caption">Gestion</p>
            <EmployeeSection employees={employees} onAdd={handleEmployeeAdd} onDelete={handleEmployeeDelete} onCodeReset={handleCodeReset} onBulkImport={handleBulkImport} onSendCodes={handleSendCodes} />
            <AdminSection admins={admins} onAdd={handleAdminAdd} onRemove={handleAdminRemove} />
            <LeaveSection leaves={leaves} onAdd={handleLeaveAdd} onDelete={handleLeaveDelete} />
            <HolidaySection holidays={holidays} onAdd={handleHolidayAdd} onDelete={handleHolidayDelete} />
            <CorrectionSection onApply={handleCorrection} />
          </>
        )}

        {activeView === 'qr' && (
          <>
            <p className="stat-caption">Acces</p>
            <QRGenerator />
          </>
        )}

        {activeView === 'annonces' && (
          <>
            <Reveal delay={40}>
              <div className="card block">
                <div className="block-head"><h3>{t('publishAnnouncement')}</h3></div>
                <div className="block-body">
                  <form className="ann-form" onSubmit={handleAnnouncementAdd}>
                    <input type="text" placeholder="Titre (optionnel)" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} maxLength={120} />
                    <textarea placeholder="Message..." value={annBody} onChange={(e) => setAnnBody(e.target.value)} maxLength={2000} />
                    <label className="ann-pin-toggle">
                      <input type="checkbox" checked={annPinned} onChange={(e) => setAnnPinned(e.target.checked)} />
                      Epingler en haut (important)
                    </label>
                    <button className="primary-btn range-btn" type="submit">{t('publish')}</button>
                  </form>
                </div>
              </div>
            </Reveal>

            <Reveal delay={40}>
              <div className="card block">
                <div className="block-head">
                  <h3>{t('publishedAnnouncements')}</h3>
                  <span className="pill">{announcements.length}</span>
                </div>
                <div className="block-body">
                  {announcements.length === 0 ? (
                    <p className="empty">{t('noAnnouncements')}</p>
                  ) : (
                    <div className="ann-list">
                      {announcements.map((an) => (
                        <div key={(an.postedOn || 'a') + '|' + (an.title || an.body || '')} className={'ann-item' + (an.pinned ? ' ann-pinned' : '')}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                            <div style={{ flex: 1 }}>
                              {an.pinned && <span className="ann-pin">Epingl&eacute;</span>}
                              {an.title && <h4>{an.title}</h4>}
                              {an.body && <p>{an.body}</p>}
                              {an.postedOn && <span className="ann-meta">{an.postedOn}</span>}
                            </div>
                            <button type="button" className="ghost-btn sm" onClick={() => handleAnnouncementDelete(an)}>{t('delete')}</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </Reveal>

            <Reveal delay={40}>
              <div className="btn-row">
                <button className="ghost-btn" onClick={handleRefresh}>{t('refresh')}</button>
              </div>
            </Reveal>
          </>
        )}

        {activeView === 'aide' && (
          <AdminHelp
            onOpenView={openAdminView}
            onStartTour={() => setTourOpen(true)}
          />
        )}
      </div>

      {tourOpen && (
        <AdminTour
          onOpenView={openAdminView}
          onClose={() => setTourOpen(false)}
        />
      )}

      <ConfirmModal
        isOpen={confirmOpen}
        title={confirmBody.title}
        message={confirmBody.message}
        confirmLabel={confirmBody.confirmLabel}
        danger={confirmBody.danger}
        onConfirm={() => confirmResolveRef.current && confirmResolveRef.current(true)}
        onCancel={() => confirmResolveRef.current && confirmResolveRef.current(false)}
      />
    </div>
  );
}

function EmployeeSection({ employees, onAdd, onDelete, onCodeReset, onBulkImport, onSendCodes }) {
  const { language } = useApp();
  const t = (key) => translate(language, key);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [dept, setDept] = useState('');
  const [role, setRole] = useState('');
  const [phone, setPhone] = useState('');
  const [birth, setBirth] = useState('');
  const [photo, setPhoto] = useState('');
  const [staffId, setStaffId] = useState('');
  const [subjects, setSubjects] = useState('');
  const [classes, setClasses] = useState('');
  const [contract, setContract] = useState('');
  const [shiftStart, setShiftStart] = useState('');
  const [shiftEnd, setShiftEnd] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkMsg, setBulkMsg] = useState('');
  const [bulkLoading, setBulkLoading] = useState(false);

  const handleAdd = async () => {
    if (!name.trim()) { setError(language === 'en' ? 'Enter a name.' : 'Saisissez le nom.'); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setError(t('invalidEmail')); return; }
    if (code.trim() && !/^\d{6}$/.test(code.trim())) { setError(language === 'en' ? 'The code must contain 6 digits.' : 'Le code doit comporter 6 chiffres.'); return; }
    setLoading(true); setError('');
    const data = { name: name.trim(), email: email.trim(), department: dept.trim(), role: role.trim(), phone: phone.trim(), birth: birth || '', photo, shiftStart, shiftEnd, staffId: staffId.trim(), subjects: subjects.trim(), classes: classes.trim(), contract: contract.trim() };
    if (code.trim()) data.code = code.trim();
    await onAdd(data);
    setLoading(false);
    setName(''); setEmail(''); setCode(''); setDept(''); setRole(''); setPhone(''); setBirth(''); setPhoto('');
    setStaffId(''); setSubjects(''); setClasses(''); setContract('');
  };

  const handlePhotoFile = async (file) => {
    if (!file) return;
    try { const data = await compressImage(file); setPhoto(data); }
    catch (err) { setError(err.message); }
  };

  const parseCsvLine = (line) => {
    const out = [];
    let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) {
        if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += c;
      } else if (c === '"') { q = true; }
      else if (c === ',') { out.push(cur); cur = ''; }
      else cur += c;
    }
    out.push(cur);
    return out;
  };

  const handleFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setBulkText(String(reader.result || ''));
    reader.readAsText(file);
  };

  const handleBulk = async () => {
    const rows = bulkText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!rows.length) { setBulkMsg(language === 'en' ? 'Paste or upload a CSV (Name,Email,Department,Start,End,Staff ID,Subjects,Classes,Contract).' : 'Collez ou uploadez un CSV (Nom,Email,Département,Début,Fin,Matricule,Matières,Classes,Contrat).'); return; }
    const parsed = [];
    let skipped = 0;
    rows.forEach((line) => {
      if (/^(nom|name)/i.test(line)) return;
      const cols = parseCsvLine(line).map((c) => c.trim());
      const nm = cols[0] || '';
      const em = (cols[1] || '').toLowerCase();
      const dp = cols[2] || '';
      const ss = cols[3] || '';
      const se = cols[4] || '';
      if (!nm || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { skipped++; return; }
      parsed.push({
        name: nm,
        email: em,
        department: dp,
        shiftStart: ss,
        shiftEnd: se,
        staffId: cols[5] || '',
        subjects: cols[6] || '',
        classes: cols[7] || '',
        contract: cols[8] || ''
      });
    });
    if (!parsed.length) { setBulkMsg(language === 'en' ? 'No valid rows (Name and Email are required).' : 'Aucune ligne valide (il faut au moins Nom et Email).'); return; }
    setBulkLoading(true); setBulkMsg('');
    await onBulkImport(parsed);
    setBulkLoading(false);
    setBulkMsg(language === 'en'
      ? `${parsed.length} row${parsed.length === 1 ? '' : 's'} imported${skipped ? ` (${skipped} skipped).` : '.'}`
      : parsed.length + ' ligne' + (parsed.length > 1 ? 's' : '') + ' traitée' + (parsed.length > 1 ? 's' : '') + (skipped ? ' (' + skipped + ' ignorée' + (skipped > 1 ? 's' : '') + ').' : '.'));
  };

  return (
    <CollapsibleCard title={t('teachers')} count={employees.length + ' ' + t('teachers').toLowerCase()}>
      <p className="hint">{t('staffDetailsHint')}</p>
      <div className="emp-form">
        <label className="range-field">{t('staffName')}<input type="text" placeholder={t('fullName')} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="range-field">{t('staffEmail')}<input type="email" placeholder="you@school.com" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="range-field">{t('personalCodeOptional')}<input type="text" inputMode="numeric" maxLength={6} placeholder={t('optionalCodeAuto')} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} /></label>
        <label className="range-field">{t('staffId')} <span className="opt">({t('optional')})</span><input type="text" placeholder="MAT-001" value={staffId} onChange={(e) => setStaffId(e.target.value)} /></label>
        <label className="range-field">{t('subjects')} <span className="opt">({t('optional')})</span><input type="text" placeholder={language === 'en' ? 'Math, Physics' : 'Maths, Physique'} value={subjects} onChange={(e) => setSubjects(e.target.value)} /></label>
        <label className="range-field">{t('classes')} <span className="opt">({t('optional')})</span><input type="text" placeholder="6e A, 5e B" value={classes} onChange={(e) => setClasses(e.target.value)} /></label>
        <label className="range-field">{t('contract')} <span className="opt">({t('optional')})</span><input type="text" placeholder={language === 'en' ? 'Permanent, Substitute' : 'Titulaire, Vacataire'} value={contract} onChange={(e) => setContract(e.target.value)} /></label>
        <label className="range-field">{t('department')} <span className="opt">({t('optional')})</span><input type="text" placeholder={language === 'en' ? 'Science' : 'Sciences'} value={dept} onChange={(e) => setDept(e.target.value)} /></label>
        <label className="range-field">{t('role')} <span className="opt">({t('optional')})</span><input type="text" placeholder={language === 'en' ? 'Teacher' : 'Professeur'} value={role} onChange={(e) => setRole(e.target.value)} /></label>
        <label className="range-field">{t('phone')} <span className="opt">({t('optional')})</span><input type="tel" placeholder="+233 24 000 0000" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        <label className="range-field">{t('birthDate')} <span className="opt">({t('optional')})</span><input type="date" value={birth} onChange={(e) => setBirth(e.target.value)} /></label>
        <label className="range-field">{t('startTime')} <span className="opt">(HH:MM)</span><input type="time" value={shiftStart} onChange={(e) => setShiftStart(e.target.value)} /></label>
        <label className="range-field">{t('endTime')} <span className="opt">(HH:MM)</span><input type="time" value={shiftEnd} onChange={(e) => setShiftEnd(e.target.value)} /></label>
        <div className="photo-upload">
          <PhotoAvatar name={name} email={email} photo={photo} size={64} />
          <div className="upload-controls">
            <label className="ghost-btn sm file-btn">{t('addPhoto')}<input type="file" accept="image/*" onChange={(e) => handlePhotoFile(e.target.files && e.target.files[0])} /></label>
            {photo && <button type="button" className="photo-clear" onClick={() => setPhoto('')}>{t('removePhoto')}</button>}
          </div>
        </div>
        <button className="ghost-btn range-btn" onClick={handleAdd} disabled={loading}>{loading ? t('addLoading') : t('addTeacher')}</button>
      </div>
      {error && <p className="feedback error">{error}</p>}
      <div className="emp-bulk">
        <p className="hint">Import en masse : collez un tableau ou uploadez un fichier CSV (en-tête facultatif). Format : <b>Nom,Email,Département,Début,Fin,Matricule,Matières,Classes,Contrat</b> — les 4 derniers champs sont facultatifs.</p>
        <div className="bulk-row">
          <textarea rows={5} placeholder={'Nom,Email,Departement,08:00,17:00,MAT-001,Maths,6e A,Titulaire\nAwa Diallo,awa@ecole.com,Sciences,08:00,17:00,MAT-002,Physique,5e B,Vacataire'} value={bulkText} onChange={(e) => setBulkText(e.target.value)} />
          <label className="ghost-btn range-btn file-btn">{t('uploadCsv')}<input type="file" accept=".csv,text/csv" onChange={(e) => handleFile(e.target.files && e.target.files[0])} /></label>
        </div>
        <button className="primary-btn range-btn" onClick={handleBulk} disabled={bulkLoading || !bulkText.trim()}>{bulkLoading ? t('importLoading') : t('bulkImport')}</button>
        {bulkMsg && <p className="hint">{bulkMsg}</p>}
      </div>
      <div className="bulk-row codes-action">
        <p className="hint">{t('sendCodesHint')}</p>
        <button className="ghost-btn range-btn" onClick={onSendCodes}>{t('sendCodesAll')}</button>
      </div>
      <div className="table-wrap emp-table">
        <table>
          <thead><tr><th>{t('name')}</th><th>{t('email')}</th><th>{t('personalCode')}</th><th>{t('staffId')}</th><th>{t('subjects')} / {t('classes')}</th><th>{t('department')}</th><th>{language === 'en' ? 'Schedule' : 'Horaires'}</th><th></th></tr></thead>
          <tbody>
            {employees.length === 0 ? <tr><td className="empty" colSpan={8}>{t('noTeacher')}</td></tr> : employees.map((e) => (
              <tr key={e.email}>
                <td><div className="person-cell"><PhotoAvatar name={e.name} email={e.email} photo={e.photo} /><span className="person-name">{e.name}</span></div></td>
                <td>{e.email}</td><td>••••••</td>
                <td>{e.staffId || '\u2014'}</td>
                <td>{[e.subjects, e.classes].filter(Boolean).join(' \u00b7 ') || '\u2014'}</td>
                <td>{e.department || '\u2014'}</td>
                <td>{(e.shiftStart || e.shiftEnd) ? ((e.shiftStart || '--:--') + ' - ' + (e.shiftEnd || '--:--')) : '\u2014'}</td>
                <td className="row-actions">
                  <button className="ghost-btn sm" onClick={() => onCodeReset(e.email)}>{t('regenerate')}</button>
                  <button className="ghost-btn sm" onClick={() => onDelete(e.email)}>{t('delete')}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </CollapsibleCard>
  );
}

function BiosSection({ employees, onBioUpdate }) {
  const { language } = useApp();
  const t = (key) => translate(language, key);
  const [editing, setEditing] = useState(null);
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();
  const list = query
    ? employees.filter((e) => [e.name, e.email, e.role, e.department, e.phone, e.staffId, e.subjects, e.classes, e.contract].filter(Boolean).join(' ').toLowerCase().includes(query))
    : employees;

  return (
    <CollapsibleCard title={t('directory')} count={employees.length + ' ' + (language === 'en' ? 'profiles' : 'fiches')}>
      <p className="hint">{t('editTeacherHint')}</p>
      <div className="table-tools">
        <div className="search-wrap">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input type="search" placeholder={language === 'en' ? 'Search profiles...' : 'Rechercher une fiche...'} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      {list.length === 0 ? (
        <p className="empty">{t('noProfiles')}</p>
      ) : (
        <div className="bio-grid">
          {list.map((e) => (
            <div className="bio-card" key={e.email}>
              {editing === e.email ? (
                <EmployeeBioEditor emp={e} onSave={(data) => onBioUpdate(data)} onCancel={() => setEditing(null)} />
              ) : (
                <>
                  <div className="bio-top">
                    <PhotoAvatar name={e.name} email={e.email} photo={e.photo} size={54} />
                    <div className="bio-id">
                      <div className="bio-name">{e.name || e.email}</div>
                      {e.role && <div className="bio-role">{e.role}</div>}
                    </div>
                  </div>
                  {e.department && <div className="bio-row"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg><span>{e.department}</span></div>}
                  {e.staffId && <div className="bio-row"><span><b>{t('staffId')}:</b> {e.staffId}</span></div>}
                  {e.subjects && <div className="bio-row"><span><b>{t('subjects')}:</b> {e.subjects}</span></div>}
                  {e.classes && <div className="bio-row"><span><b>{t('classes')}:</b> {e.classes}</span></div>}
                  {e.contract && <div className="bio-row"><span><b>{t('contract')}:</b> {e.contract}</span></div>}
                  {e.phone && <div className="bio-row"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92z"/></svg><span>{e.phone}</span></div>}
                  {e.birth && <div className="bio-row"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg><span>{language === 'en' ? 'Born ' : 'Né(e) le '}{e.birth}</span></div>}
                  <div className="bio-row"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg><span>{e.email}</span></div>
                  {e.shiftStart && <div className="bio-row"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg><span>{e.shiftStart} - {e.shiftEnd || '--:--'}</span></div>}
                  <div className="bio-actions">
                    <button className="ghost-btn sm" onClick={() => setEditing(e.email)}>{t('edit')}</button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </CollapsibleCard>
  );
}

function EmployeeBioEditor({ emp, onSave, onCancel }) {
  const { language } = useApp();
  const t = (key) => translate(language, key);
  const [name, setName] = useState(emp.name || '');
  const [dept, setDept] = useState(emp.department || '');
  const [role, setRole] = useState(emp.role || '');
  const [phone, setPhone] = useState(emp.phone || '');
  const [birth, setBirth] = useState(emp.birth || '');
  const [photo, setPhoto] = useState(emp.photo || '');
  const [stillPhoto, setStillPhoto] = useState(emp.photo || '');
  const [staffId, setStaffId] = useState(emp.staffId || '');
  const [subjects, setSubjects] = useState(emp.subjects || '');
  const [classes, setClasses] = useState(emp.classes || '');
  const [contract, setContract] = useState(emp.contract || '');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const handlePhotoFile = async (file) => {
    if (!file) return;
    try { const data = await compressImage(file); setPhoto(data); setStillPhoto(''); }
    catch (e) { setErr(e.message); }
  };

  const submit = async () => {
    if (!name.trim()) { setErr(language === 'en' ? 'Name is required.' : 'Le nom est requis.'); return; }
    setSaving(true); setErr('');
    await onSave({ email: emp.email, name: name.trim(), department: dept.trim(), role: role.trim(), phone: phone.trim(), birth: birth || '', photo: photo || stillPhoto, staffId: staffId.trim(), subjects: subjects.trim(), classes: classes.trim(), contract: contract.trim() });
    setSaving(false);
    onCancel();
  };

  return (
    <div className="bio-edit">
      <div className="bio-top">
        <PhotoAvatar name={name} email={emp.email} photo={photo || stillPhoto} size={54} />
        <div className="upload-controls">
          <label className="ghost-btn sm file-btn">{t('changePhoto')}<input type="file" accept="image/*" onChange={(e) => handlePhotoFile(e.target.files && e.target.files[0])} /></label>
          {photo && <button type="button" className="photo-clear" onClick={() => { setPhoto(''); setStillPhoto(''); }}>{t('removePhoto')}</button>}
        </div>
      </div>
      <div className="edit-fields">
        <label className="range-field">{t('staffName')}<input type="text" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="range-field">{t('staffId')}<input type="text" value={staffId} onChange={(e) => setStaffId(e.target.value)} /></label>
        <label className="range-field">{t('subjects')}<input type="text" value={subjects} onChange={(e) => setSubjects(e.target.value)} /></label>
        <label className="range-field">{t('classes')}<input type="text" value={classes} onChange={(e) => setClasses(e.target.value)} /></label>
        <label className="range-field">{t('contract')}<input type="text" value={contract} onChange={(e) => setContract(e.target.value)} /></label>
        <label className="range-field">{t('department')}<input type="text" value={dept} onChange={(e) => setDept(e.target.value)} /></label>
        <label className="range-field">{t('role')}<input type="text" value={role} onChange={(e) => setRole(e.target.value)} /></label>
        <label className="range-field">{t('phone')}<input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        <label className="range-field">{t('birthDate')}<input type="date" value={birth} onChange={(e) => setBirth(e.target.value)} /></label>
      </div>
      {err && <p className="feedback error">{err}</p>}
      <div className="bio-actions">
        <button className="primary-btn sm" onClick={submit} disabled={saving}>{saving ? t('saveLoading') : t('saveChanges')}</button>
        <button className="ghost-btn sm" onClick={onCancel} disabled={saving}>{t('cancel')}</button>
      </div>
    </div>
  );
}

function AdminSection({ admins, onAdd, onRemove }) {
  const { language } = useApp();
  const t = (key) => translate(language, key);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleAdd = async () => {
    if (!email.trim()) { setError(language === 'en' ? 'Enter an email address.' : 'Saisissez l\'email.'); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setError(t('invalidEmail')); return; }
    setLoading(true); setError('');
    await onAdd({ name: name.trim(), email: email.trim() });
    setLoading(false);
    setName(''); setEmail('');
  };

  return (
    <CollapsibleCard title={t('administrators')} count={admins.length + ' ' + t('administrators').toLowerCase()}>
      <div className="emp-form">
        <label className="range-field">{t('name')}<input type="text" placeholder={t('fullName')} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="range-field">{t('email')}<input type="email" placeholder="you@school.com" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <button className="ghost-btn range-btn" onClick={handleAdd} disabled={loading}>{loading ? t('addLoading') : t('addAdmin')}</button>
      </div>
      {error && <p className="feedback error">{error}</p>}
      <div className="table-wrap emp-table">
        <table>
          <thead><tr><th>{t('name')}</th><th>{t('email')}</th><th>{t('addedOn')}</th><th></th></tr></thead>
          <tbody>
            {admins.length === 0 ? <tr><td className="empty" colSpan={4}>{t('noAdmins')}</td></tr> : admins.map((a) => (
              <tr key={a.email}><td>{a.name || '\u2014'}</td><td>{a.email}</td><td>{a.addedOn || '\u2014'}</td>
                <td><button className="ghost-btn sm" onClick={() => onRemove(a.email)}>{t('delete')}</button></td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </CollapsibleCard>
  );
}

function LeaveSection({ leaves, onAdd, onDelete }) {
  const { language } = useApp();
  const t = (key) => translate(language, key);
  const [email, setEmail] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleAdd = async () => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setError(t('invalidEmail')); return; }
    if (!start || !end) { setError(t('enterDatesRequired')); return; }
    setLoading(true); setError('');
    await onAdd({ email: email.trim(), start, end: end || start, reason: reason.trim() });
    setLoading(false);
    setEmail(''); setReason('');
  };

  return (
    <CollapsibleCard title={t('leaves')} count={leaves.length + ' ' + (language === 'en' ? 'periods' : 'périodes')}>
      <p className="hint">{t('approvedLeave')}</p>
      <div className="emp-form">
        <label className="range-field">{t('email')}<input type="email" placeholder="you@school.com" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="range-field">{t('from')}<input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
        <label className="range-field">{t('to')}<input type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
        <label className="range-field">{t('reason')} <span className="opt">({t('optional')})</span><input type="text" placeholder={t('leaveExample')} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        <button className="ghost-btn range-btn" onClick={handleAdd} disabled={loading}>{loading ? t('addLoading') : t('add')}</button>
      </div>
      {error && <p className="feedback error">{error}</p>}
      <div className="table-wrap emp-table">
        <table>
          <thead><tr><th>{t('email')}</th><th>{t('from')}</th><th>{t('to')}</th><th>{t('reason')}</th><th></th></tr></thead>
          <tbody>
            {leaves.length === 0 ? <tr><td className="empty" colSpan={5}>{t('noLeaves')}</td></tr> : leaves.map((l) => (
              <tr key={l.email + '|' + l.start + '|' + l.end}><td>{l.email}</td><td>{l.start}</td><td>{l.end}</td><td>{l.reason || '\u2014'}</td>
                <td><button className="ghost-btn sm" onClick={() => onDelete({ email: l.email, start: l.start, end: l.end })}>{t('delete')}</button></td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </CollapsibleCard>
  );
}

function HolidaySection({ holidays, onAdd, onDelete }) {
  const { language } = useApp();
  const t = (key) => translate(language, key);
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleAdd = async () => {
    if (!date) { setError(t('addDateRequired')); return; }
    setLoading(true); setError('');
    await onAdd({ date, name: name.trim() });
    setLoading(false);
    setDate(''); setName('');
  };

  return (
    <CollapsibleCard title={t('holidays')} count={holidays.length + ' ' + (language === 'en' ? 'days' : 'jours')}>
      <div className="emp-form">
        <label className="range-field">{t('holidayDate')}<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="range-field">{t('name')}<input type="text" placeholder={language === 'en' ? 'Labor Day' : 'Fête du travail'} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <button className="ghost-btn range-btn" onClick={handleAdd} disabled={loading}>{loading ? t('addLoading') : t('add')}</button>
      </div>
      {error && <p className="feedback error">{error}</p>}
      <div className="table-wrap emp-table">
        <table>
          <thead><tr><th>{t('date')}</th><th>{t('name')}</th><th></th></tr></thead>
          <tbody>
            {holidays.length === 0 ? <tr><td className="empty" colSpan={3}>{t('noHolidays')}</td></tr> : holidays.map((h) => (
              <tr key={h.date}><td>{h.date}</td><td>{h.name}</td>
                <td><button className="ghost-btn sm" onClick={() => onDelete({ date: h.date })}>{t('delete')}</button></td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </CollapsibleCard>
  );
}

function CorrectionSection({ onApply }) {
  const { language } = useApp();
  const t = (key) => translate(language, key);
  const [email, setEmail] = useState('');
  const [date, setDate] = useState('');
  const [fixMode, setFixMode] = useState('set_out');
  const [inTime, setInTime] = useState('');
  const [outTime, setOutTime] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);

  const handleApply = async () => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setError(t('invalidEmail')); return; }
    if (!date) { setError(t('addDateRequired')); return; }
    if (fixMode !== 'remove_last' && !outTime) { setError(language === 'en' ? 'Enter the check-out time.' : 'Saisissez l\'heure de sortie.'); return; }
    if (fixMode === 'add_pair' && !inTime) { setError(language === 'en' ? 'Enter the check-in time.' : 'Saisissez l\'heure d\'entrée.'); return; }
    setLoading(true); setError(''); setResult('');
    try {
      await onApply({ email: email.trim(), date, fixMode, inTime, out: outTime });
      setResult(t('correctionApplied'));
    } catch (err) { setError(err.message); }
    setLoading(false);
  };

  return (
    <CollapsibleCard title={language === 'en' ? 'Attendance corrections' : 'Corrections de pointage'}>
      <p className="hint">{t('applyCorrectionHint')}</p>
      <div className="emp-form">
        <label className="range-field">{t('email')}<input type="email" placeholder="you@school.com" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="range-field">{t('date')}<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="range-field">{t('correction')}
          <select value={fixMode} onChange={(e) => setFixMode(e.target.value)}>
            <option value="set_out">{t('missedCheckout')}</option>
            <option value="add_pair">{t('fullPair')}</option>
            <option value="remove_last">{t('removeLastAttendance')}</option>
          </select>
        </label>
        {fixMode === 'add_pair' && <label className="range-field">{t('checkIn')} (HH:MM)<input type="time" value={inTime} onChange={(e) => setInTime(e.target.value)} /></label>}
        {fixMode !== 'remove_last' && <label className="range-field">{t('checkOut')} (HH:MM)<input type="time" value={outTime} onChange={(e) => setOutTime(e.target.value)} /></label>}
        <button className="ghost-btn range-btn" onClick={handleApply} disabled={loading}>{loading ? t('applying') : t('apply')}</button>
      </div>
      {error && <p className="feedback error">{error}</p>}
      {result && <p className="hint">{result}</p>}
    </CollapsibleCard>
  );
}
