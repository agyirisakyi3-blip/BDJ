import { memo } from 'react';
import { useApp } from '../../hooks/useApp';
import { translate } from '../../i18n';

export default memo(function RecentActivity() {
  const { profile, recent, recentLoading, language } = useApp();
  const t = (key) => translate(language, key);
  if (!profile) return null;

  return (
    <section className="card block" id="recent-card">
      <div className="block-head">
        <h3>{t('recentActivity')}</h3>
      </div>
      <ul className="recent-list">
        {recentLoading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <li key={i} className="sk-row">
              <span className="sk sk-dot"></span>
              <div className="sk-wrap">
                <span className="sk sk-line"></span>
                <span className="sk sk-line short"></span>
              </div>
            </li>
          ))
        ) : recent.length > 0 ? (
          recent.map((r, i) => (
            <li key={i}>
              <span className={'recent-dot ' + (r.action === 'Check-in' ? 'in' : 'out')}></span>
              <span className="recent-main">
                <span className="recent-top">{r.date}</span>
                <span className="recent-meta">{(r.office || t('school')) + ' \u00b7 ' + r.time}</span>
              </span>
              <span className={'tag ' + (r.action === 'Check-in' ? 'in' : 'out')}>
                {r.action === 'Check-in' ? t('entry') : t('exit')}
              </span>
            </li>
          ))
        ) : null}
      </ul>
      {!recentLoading && recent.length === 0 && (
        <p className="hint">{t('noAttendanceYet')}</p>
      )}
    </section>
  );
});
