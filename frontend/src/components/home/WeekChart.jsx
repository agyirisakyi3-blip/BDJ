import { memo } from 'react';
import { useApp } from '../../hooks/useApp';
import { fmtHours, dayLabel, todayStr } from '../../utils';
import { translate } from '../../i18n';

export default memo(function WeekChart() {
  const { profile, week, weekLoading, language } = useApp();
  const t = (key) => translate(language, key);
  if (!profile) return null;

  if (weekLoading) {
    return (
      <section className="card block" id="week-card">
        <div className="block-head"><h3>{t('lastSevenDays')}</h3></div>
        <div className="week-chart">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="week-col"><span className="sk sk-bar"></span></div>
          ))}
        </div>
      </section>
    );
  }

  const hasData = week.some((d) => d.hours > 0);
  const max = Math.max(...week.map((d) => d.hours || 0), 0);
  const today = todayStr();

  return (
    <section className="card block" id="week-card">
      <div className="block-head"><h3>{t('lastSevenDays')}</h3></div>
      <div className="week-chart" role="img" aria-label={t('hoursPerDay')}>
        {week.map((d, i) => (
          d.working === false ? (
            <div key={i} className="week-col week-col-off">
              <span className="week-val">{dayLabel(d.date, language)}</span>
              <div className="week-bar-wrap">
                <div className="week-bar zero week-bar-off" title={d.date + ': ' + t('weekend')} />
              </div>
              <span className="week-label">{d.date === today ? t('today') : t('weekend')}</span>
            </div>
          ) : (
            <div key={i} className="week-col">
              <span className="week-val">{d.hours > 0 ? fmtHours(d.hours) : ''}</span>
              <div className="week-bar-wrap">
                <div
                  className={'week-bar' + (d.hours > 0 ? '' : ' zero')}
                  title={d.date + ': ' + (d.hours > 0 ? fmtHours(d.hours) : (language === 'en' ? 'no attendance' : 'pas de pointage'))}
                  style={d.hours > 0 ? { height: Math.max(8, Math.round((d.hours / max) * 100)) + '%' } : {}}
                />
              </div>
              <span className="week-label">{d.date === today ? t('today') : dayLabel(d.date, language)}</span>
            </div>
          )
        ))}
      </div>
      {!hasData && <p className="hint">{t('noRecentWeek')}</p>}
    </section>
  );
});
