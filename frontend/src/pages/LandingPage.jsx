import { Link } from 'react-router-dom';
import { useApp } from '../hooks/useApp';
import { translate } from '../i18n';

export default function LandingPage() {
  const { language, cycleLanguage } = useApp();
  const t = (key) => translate(language, key);
  const features = language === 'en' ? [
    { number: '01', title: t('qrAttendance'), description: 'Team members record arrivals and departures with your school QR code.' },
    { number: '02', title: 'A dedicated school space', description: 'Your organization code gives your team access to the right attendance workspace.' },
    { number: '03', title: t('trackingReports'), description: 'View attendance and reports from an administrator dashboard.' },
  ] : [
    { number: '01', title: t('qrAttendance'), description: 'Les membres de votre équipe pointent leur arrivée et leur départ avec le QR code de votre école.' },
    { number: '02', title: t('organizationSpace'), description: 'Votre code organisation permet à votre équipe d’accéder au bon espace de pointage.' },
    { number: '03', title: t('trackingReports'), description: 'Consultez les présences et les rapports depuis un tableau de bord administrateur.' },
  ];
  return (
    <div className="school-landing">
      <header className="school-landing-header">
        <Link className="school-landing-brand" to="/" aria-label="addredance, accueil">
          <img src="/bdj-logo.jpg" alt="" />
          <span>addredance</span>
        </Link>
        <div className="school-landing-header-actions">
          <button className="language-switch" type="button" onClick={cycleLanguage} aria-label={t('language')}>
            {language === 'fr' ? 'FR' : 'EN'}
          </button>
          <Link className="school-landing-login" to="/login">
            {t('teamLogin')}
          </Link>
        </div>
      </header>

      <main>
        <section className="school-landing-hero">
          <div className="school-landing-copy">
            <p className="school-landing-eyebrow">{t('landingEyebrow')}</p>
            <h1>{t('landingTitle')}</h1>
            <p className="school-landing-intro">
              {t('landingIntro')}
            </p>
            <div className="school-landing-actions">
              <Link className="school-landing-primary" to="/signup">
                {t('createSchool')}
                <span aria-hidden="true">→</span>
              </Link>
              <Link className="school-landing-secondary" to="/login">
                {t('alreadyRegistered')}
              </Link>
            </div>
            <p className="school-landing-note">
              {t('landingNote')}
            </p>
          </div>

          <div className="school-landing-preview" aria-label={t('toolsSummary')}>
            <div className="school-preview-top">
              <div>
                <span className="school-preview-label">{t('schoolSpace')}</span>
                <strong>{t('todayAttendance')}</strong>
              </div>
              <span className="school-preview-dot" aria-hidden="true" />
            </div>
            <div className="school-preview-metrics">
              <div><strong>QR</strong><span>{t('simpleCheckIn')}</span></div>
              <div><strong>{language === 'en' ? 'Team' : 'Équipe'}</strong><span>{t('dedicatedAccess')}</span></div>
            </div>
            <div className="school-preview-row">
              <span className="school-preview-check" aria-hidden="true">✓</span>
              <span>{t('centralized')}</span>
            </div>
            <div className="school-preview-row">
              <span className="school-preview-check" aria-hidden="true">✓</span>
              <span>{t('reportsAdmin')}</span>
            </div>
            <div className="school-preview-footer">{t('yourSchoolTracking')}</div>
          </div>
        </section>

        <section className="school-landing-features" aria-labelledby="school-features-heading">
          <div className="school-landing-section-heading">
            <p className="school-landing-eyebrow">{t('featuresEyebrow')}</p>
            <h2 id="school-features-heading">{t('featuresTitle')}</h2>
          </div>
          <div className="school-landing-feature-grid">
            {features.map((feature) => (
              <article className="school-landing-feature" key={feature.number}>
                <span>{feature.number}</span>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="school-landing-bottom">
          <div>
            <p className="school-landing-eyebrow">{t('readyToStart')}</p>
            <h2>{t('createSchoolSpace')}</h2>
            <p>{t('adminEmailNote')}</p>
          </div>
          <Link className="school-landing-primary" to="/signup">
            {t('signupMySchool')}
            <span aria-hidden="true">→</span>
          </Link>
        </section>
      </main>

      <footer className="school-landing-footer">
        <span>© {new Date().getFullYear()} addredance</span>
        <Link to="/login">{t('teamLogin')}</Link>
      </footer>
    </div>
  );
}
