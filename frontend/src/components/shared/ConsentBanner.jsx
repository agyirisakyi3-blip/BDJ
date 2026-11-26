import { useApp } from '../../hooks/useApp';
import { translate } from '../../i18n';

export default function ConsentBanner() {
  const { consent, setConsent, language } = useApp();
  const t = (key) => translate(language, key);
  if (consent) return null;
  return (
    <div className="consent-banner">
      <p>{t('consentText')}</p>
      <div className="consent-actions">
        <button className="primary-btn" onClick={() => setConsent(true)}>{t('accept')}</button>
        <button className="ghost-btn" onClick={() => setConsent(false)}>{t('decline')}</button>
      </div>
    </div>
  );
}
