import { useApp } from '../../hooks/useApp';
import { translate } from '../../i18n';

export default function HelpModal({ isOpen, onClose }) {
  const { language } = useApp();
  const t = (key) => translate(language, key);
  if (!isOpen) return null;
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={t('help')}>
      <div className="modal-card card">
        <div className="modal-head">
          <span className="brand-mark sm" aria-hidden="true">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
          </span>
          <div><h3>{t('help')}</h3><p className="muted">{t('howToUse')}</p></div>
        </div>
        <div className="help-section"><h4>1. {t('setupProfile')}</h4><p>{t('setupProfileHelp')}</p></div>
        <div className="help-section"><h4>2. {t('scanQr')}</h4><p>{t('scanQrHelp')}</p></div>
        <div className="help-section"><h4>3. {t('automaticAttendance')}</h4><ul><li><b>{t('firstScan')}</b> = {language === 'en' ? 'Check-in' : 'Entrée (check-in)'}</li><li><b>{t('secondScan')}</b> = {language === 'en' ? 'Check-out' : 'Sortie (check-out)'}</li><li>{t('timeDisplayed')}</li></ul></div>
        <div className="help-section"><h4>4. {t('viewHistory')}</h4><p>{t('historyHelp')}</p></div>
        <div className="help-section"><h4>5. {t('offlineMode')}</h4><p>{t('offlineHelp')}</p></div>
        <div className="help-section"><h4>{t('faq')}</h4>
          <p><b>Q: {t('scannerQuestion')}</b><br/>A: {t('scannerAnswer')}</p>
          <p><b>Q: {t('forgotCheckOutQuestion')}</b><br/>A: {t('forgotCheckOutAnswer')}</p>
          <p><b>Q: {t('privacyQuestion')}</b><br/>A: {t('privacyAnswer')}</p>
        </div>
        <button className="primary-btn" type="button" onClick={onClose} style={{ width: '100%', marginTop: 6 }}>{t('close')}</button>
      </div>
    </div>
  );
}
