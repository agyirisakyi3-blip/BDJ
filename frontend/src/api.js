import CONFIG from './config';

const ORG_CODE_STORAGE_KEY = 'att.orgcode.v1';

export function getSavedOrgCode() {
  try {
    return (localStorage.getItem(ORG_CODE_STORAGE_KEY) || '').trim().toLowerCase();
  } catch {
    return '';
  }
}

export function saveOrgCode(value) {
  const code = String(value || '').trim().toLowerCase();
  try {
    if (code) localStorage.setItem(ORG_CODE_STORAGE_KEY, code);
    else localStorage.removeItem(ORG_CODE_STORAGE_KEY);
  } catch {}
  return code;
}

export function isConfigured() {
  const url = CONFIG.API_URL;
  if (/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(url) &&
      url.indexOf('YOUR_SCRIPT_ID') === -1) return true;
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/exec(\?|$)/.test(url);
}

export function api(body, tenant = '') {
  if (!isConfigured()) {
    return Promise.reject(new Error("L'application n'est pas encore configuree. Consultez la banniere de configuration."));
  }
  const payload = { ...body };
  if (payload.tenant === undefined && tenant) payload.tenant = tenant;
  return fetch(CONFIG.API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
  })
    .then((r) => {
      if (!r.ok) throw new Error('Erreur serveur (' + r.status + ').');
      return r.text();
    })
    .then((txt) => {
      try { return JSON.parse(txt); }
      catch { throw new Error('Reponse inattendue du serveur.'); }
    })
    .catch((e) => {
      if (!navigator.onLine || e instanceof TypeError) {
        const ne = new Error('Erreur reseau');
        ne.offline = true;
        throw ne;
      }
      throw e;
    });
}
