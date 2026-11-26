import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../hooks/useApp';
import { getSavedOrgCode, saveOrgCode } from '../api';
import { translate } from '../i18n';

export default function EmployeeLogin() {
  const { apiCall, login, showFeedback, language, cycleLanguage } = useApp();
  const t = (key) => translate(language, key);
  const [orgCode, setOrgCode] = useState(getSavedOrgCode);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');

  const handleResend = async () => {
    if (!email.trim()) { setError(language === 'en' ? 'Enter your work email to receive your code.' : 'Saisissez votre email professionnel pour recevoir votre code.'); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setError(t('invalidEmail')); return; }
    setResending(true);
    setError('');
    try {
      const res = await apiCall({ action: 'employee_code_resend', email: email.trim(), tenant: orgCode || undefined });
      if (!res.ok) throw new Error(res.message || 'Echec');
      showFeedback('success', res.message || t('codeSent'));
    } catch (err) {
      setError(err.message || t('unableSendCode'));
    }
    setResending(false);
  };

  const handleSignIn = async () => {
    if (!email.trim()) { setError(t('enterWorkEmail')); return; }
    if (!code.trim()) { setError(t('enterPersonalCode')); return; }
    if (!/^\d{6}$/.test(code.trim())) { setError(t('codeMustBeSixDigits')); return; }
    setLoading(true);
    setError('');
    try {
      const res = await apiCall({ action: 'user_login', email: email.trim(), code: code.trim(), tenant: orgCode || undefined });
      if (!res.ok) throw new Error(res.message || 'Echec');
      if (res.user) {
        await login(res.user, res.sessionToken);
        showFeedback('success', 'Bienvenue, ' + (res.user.name || '') + '.');
      }
    } catch (err) {
      setError(err.message || t('unableSignIn'));
    }
    setLoading(false);
  };

  return (
    <div className="emp-login-wrap">
      <div className="emp-login-bg" aria-hidden="true">
        <span className="emp-orb emp-orb-1"></span>
        <span className="emp-orb emp-orb-2"></span>
        <span className="emp-orb emp-orb-3"></span>
        <span className="emp-grid"></span>
        <span className="grain"></span>
      </div>

      <div className="emp-login-card">
        <button className="language-switch emp-language-switch" type="button" onClick={cycleLanguage} aria-label={t('language')}>
          {language === 'fr' ? 'FR' : 'EN'}
        </button>
        <div className="emp-login-brand">
          <span className="emp-login-logo">
            <img src="/bdj-logo.jpg" alt="Logo BDJ" />
          </span>
          <h3>addredance</h3>
          <p>{t('loginIntro')}</p>
        </div>

        <div className="emp-login-form">
          <label>{t('organizationCode')}</label>
          <div className="emp-input-wrap">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/></svg>
            <input
              type="text"
              aria-label={t('organizationCode')}
              autoComplete="off"
              placeholder="ex. acme"
              value={orgCode}
              onChange={(e) => setOrgCode(saveOrgCode(e.target.value.replace(/[^a-z0-9-]/gi, '').slice(0, 24)))}
              onKeyDown={(e) => e.key === 'Enter' && handleSignIn()}
            />
          </div>
          <p className="emp-hint">{t('organizationCodeHint')}</p>
          <label>{t('professionalEmail')}</label>
          <div className="emp-input-wrap">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
            <input
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="vous@organisation.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSignIn()}
            />
          </div>

          <label>{t('personalCode')}</label>
          <div className="emp-input-wrap">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              placeholder="6 chiffres"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              onKeyDown={(e) => e.key === 'Enter' && handleSignIn()}
            />
          </div>
          <p className="emp-hint">{t('personalCodeHint')}</p>
          <button className="emp-resend-link" type="button" onClick={handleResend} disabled={resending}>
            {resending ? t('sending') : t('resendCode')}
          </button>
          {error && <p className="feedback error">{error}</p>}
          <button className="emp-cta" type="button" onClick={handleSignIn} disabled={loading}>
            <span>{loading ? t('signingIn') : t('signIn')}</span>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
          </button>
        </div>

        <p className="emp-foot">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          {t('protectedAccess')}
        </p>

        <Link className="emp-signup-cta" to="/signup">
          {t('createOrganization')}
        </Link>
        <Link className="emp-signup-cta emp-admin-cta" to="/admin">
          {t('adminLogin')}
        </Link>
      </div>
    </div>
  );
}