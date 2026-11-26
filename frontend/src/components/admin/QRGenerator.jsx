import { useState, useRef, useCallback } from 'react';
import { useApp } from '../../hooks/useApp';
import { translate } from '../../i18n';

// Vendored locally so it satisfies the production CSP (`script-src 'self'`).
const QR_LIB_URL = '/qrcode.min.js';

function loadQrLib() {
  if (typeof window.QRCode !== 'undefined') return Promise.resolve();
  const existing = document.querySelector('script[src="' + QR_LIB_URL + '"]');
  if (existing) {
    if (existing.dataset.loaded === 'true') return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout')), 10000);
      existing.addEventListener('load', () => { clearTimeout(timer); existing.dataset.loaded = 'true'; resolve(); });
      existing.addEventListener('error', () => { clearTimeout(timer); reject(new Error('load failed')); });
    });
  }
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = QR_LIB_URL;
    s.async = true;
    const timer = setTimeout(() => { s.remove(); reject(new Error('timeout')); }, 10000);
    s.onload = () => { clearTimeout(timer); s.dataset.loaded = 'true'; resolve(); };
    s.onerror = () => { clearTimeout(timer); s.remove(); reject(new Error('load failed')); };
    document.head.appendChild(s);
  });
}

export default function QRGenerator() {
  const { config, language } = useApp();
  const t = useCallback((key) => translate(language, key), [language]);
  const [secret, setSecret] = useState('');
  const [tenant, setTenant] = useState(config.DEFAULT_TENANT || '');
  const [error, setError] = useState('');
  const [generated, setGenerated] = useState(false);
  const [loading, setLoading] = useState(false);
  const qrInstance = useRef(null);
  const qrContainerRef = useRef(null);

  const generate = useCallback(async () => {
    setError('');
    if (!secret.trim()) {
      setError(language === 'en' ? 'Enter the secret token.' : 'Saisissez le token secret.');
      return;
    }
    setLoading(true);
    try {
      await loadQrLib();
    } catch {
      setError(t('qrLoadError'));
      setLoading(false);
      return;
    }
    if (typeof window.QRCode === 'undefined') {
      setError(t('qrLoadError'));
      setLoading(false);
      return;
    }

    const text = tenant.trim() ? tenant.trim() + '|' + secret.trim() : secret.trim();
    const container = qrContainerRef.current;
    if (!container) { setLoading(false); return; }

    while (container.firstChild) container.removeChild(container.firstChild);
    try {
      qrInstance.current = new window.QRCode(container, {
        text: text,
        width: 256,
        height: 256,
        correctLevel: window.QRCode.CorrectLevel.H,
      });
      setGenerated(true);
    } catch (err) {
      setError(t('qrGenerateError') + ' ' + err.message);
    }
    setLoading(false);
  }, [secret, tenant, t, language]);

  const download = () => {
    const canvas = qrContainerRef.current?.querySelector('canvas');
    if (!canvas) return;
    const a = document.createElement('a');
    a.download = 'qr-addredance-' + (tenant.trim() || 'ecole') + '.png';
    a.href = canvas.toDataURL('image/png');
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const print = () => {
    const canvas = qrContainerRef.current?.querySelector('canvas');
    if (!canvas) return;
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(
      '<html><head><title>QR Code - addredance</title>' +
      '<style>body{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;margin:0;font-family:sans-serif;background:#fff}' +
      'img{width:300px;height:300px}h2{margin-bottom:8px}p{color:#666;margin-top:4px}</style></head><body>' +
      '<h2>addredance</h2>' +
      '<img src="' + canvas.toDataURL('image/png') + '" />' +
      '<p>' + t('scanToCheckIn') + '</p>' +
      '</body></html>'
    );
    win.document.close();
    setTimeout(() => { win.print(); win.close(); }, 500);
  };

  return (
    <div className="card block">
      <div className="block-head collapsible">
        <h3>{t('permanentQr')}</h3>
      </div>
      <div className="block-body">
        <p className="hint">
          {t('qrDescription')}
        </p>
        <div className="emp-form">
          <label className="range-field">
            {t('secretToken')}
            <input
              type="text"
              placeholder={t('pasteQrSecret')}
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && generate()}
            />
          </label>
          <label className="range-field">
            {t('schoolCode')} <span className="opt">({t('optional')})</span>
            <input
              type="text"
              placeholder="ex. addredance"
              value={tenant}
              onChange={(e) => setTenant(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && generate()}
            />
          </label>
          <button className="ghost-btn range-btn" onClick={generate} disabled={loading}>
            {loading ? t('generating') : t('generateQr')}
          </button>
        </div>
        {error && <p className="feedback error">{error}</p>}
        <div style={generated ? { textAlign: 'center', marginTop: '16px' } : { display: 'none' }}>
          <div ref={qrContainerRef} style={{ display: 'inline-block', padding: '16px', background: '#fff', borderRadius: '16px' }} />
          <p className="hint" style={{ marginTop: '8px' }}>
            {t('permanentQrNotice')}
          </p>
          <div className="btn-row" style={{ justifyContent: 'center', marginTop: '12px' }}>
            <button className="ghost-btn" onClick={download}>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              <span>{t('downloadPng')}</span>
            </button>
            <button className="ghost-btn" onClick={print}>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
              <span>{t('print')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
