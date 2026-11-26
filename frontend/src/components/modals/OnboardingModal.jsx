import { useState } from 'react';
import { useApp } from '../../hooks/useApp';
import ProfileModal from './ProfileModal';
import { translate } from '../../i18n';

export default function OnboardingModal({ isOpen, onClose }) {
  const { setOnboarded, language } = useApp();
  const t = (key) => translate(language, key);
  const steps = [
    { title: t('welcomeTitle'), text: t('welcomeText'), btn: t('next') },
    { title: t('profileStepTitle'), text: t('profileStepText'), btn: t('openProfile') },
    { title: t('scanStepTitle'), text: t('scanStepText'), btn: t('getStarted') },
  ];
  const [step, setStep] = useState(0);
  const [showProfile, setShowProfile] = useState(false);

  if (!isOpen) return null;
  const s = steps[step];

  const handleNext = () => {
    if (step === 1) {
      setShowProfile(true);
      return;
    }
    if (step + 1 >= steps.length) {
      setOnboarded();
      onClose();
      return;
    }
    setStep(step + 1);
  };

  const handleDismiss = () => { setOnboarded(); onClose(); };

  return (
    <>
      <div className="modal" role="dialog" aria-modal="true" aria-label={t('welcomeTitle')}>
        <div className="modal-card card">
          <div className="modal-head">
            <span className="brand-mark sm" aria-hidden="true">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20V10"/><path d="M18 20V4"/><path d="M6 20v-4"/></svg>
            </span>
            <div><h3>{s.title}</h3><p className="muted">{s.text}</p></div>
          </div>
          <div className="ob-steps" aria-hidden="true">
            {steps.map((_, i) => (
              <span key={i} className={'ob-dot' + (i === step ? ' on' : '')}></span>
            ))}
          </div>
          <button className="primary-btn" type="button" onClick={handleNext}>{s.btn}</button>
          <button className="ghost-btn" type="button" onClick={handleDismiss}>{t('skip')}</button>
        </div>
      </div>
      <ProfileModal isOpen={showProfile} onClose={() => { setShowProfile(false); setStep(2); }} />
    </>
  );
}
