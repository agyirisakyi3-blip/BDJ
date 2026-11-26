import { useEffect, useState } from 'react';
import { useApp } from '../../hooks/useApp';

export default function ScanSuccess({ show, action, time, name }) {
  const { language } = useApp();
  const [visible, setVisible] = useState(false);
  const [fade, setFade] = useState(false);
  const [prevShow, setPrevShow] = useState(show);

  if (show && !prevShow) {
    setVisible(true);
    setFade(false);
  }
  if (show !== prevShow) setPrevShow(show);

  useEffect(() => {
    if (!show) return;
    const t1 = setTimeout(() => setFade(true), 1200);
    const t2 = setTimeout(() => setVisible(false), 1700);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [show, action, time]);

  if (!visible) return null;

  const first = String(name || '').trim().split(/\s+/)[0] || '';
  let title;
  if (action === 'Check-in') title = language === 'en' ? (first ? 'Welcome back, ' + first + '!' : 'Checked in') : (first ? 'Bon retour, ' + first + '!' : 'Pointé');
  else if (action === 'Check-out') title = language === 'en' ? (first ? 'Goodbye, ' + first + '!' : 'Checked out') : (first ? 'Au revoir, ' + first + '!' : 'Sorti');
  else if (action === 'Break-out') title = language === 'en' ? 'Enjoy your break!' : 'Bonne pause !';
  else title = language === 'en' ? 'Back to work!' : 'On reprend !';

  return (
    <div className={'scan-success' + (fade ? ' fade' : '')} role="status" aria-live="assertive">
      <div className="scan-success-inner">
        <span className="scan-success-check" aria-hidden="true">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
        </span>
        <span className="scan-success-title">{title}</span>
        <span className="scan-success-time">{time || ''}</span>
      </div>
    </div>
  );
}
