const CONFIG = {
  API_URL: ((import.meta.env && import.meta.env.VITE_API_URL) || '').trim(),
  APP_NAME: 'addredance',
  DEFAULT_TENANT: '',
};

export default CONFIG;