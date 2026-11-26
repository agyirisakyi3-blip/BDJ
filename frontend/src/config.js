const CONFIG = {
  API_URL:
    ((import.meta.env && import.meta.env.VITE_API_URL) || '').trim() ||
    'https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec',
  APP_NAME: 'addredance',
  DEFAULT_TENANT: '',
};

export default CONFIG;