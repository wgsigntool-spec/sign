// Where the Apps Script web app lives. Local dev server answers on /api.
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
export const API_URL = LOCAL ? '/api' : 'https://script.google.com/macros/s/AKfycby5dI6sMBIp2kb2wiMjmQnvM27XGLg8t5k0h_Z6FUePMH3wtdM8g6ascPH3oySqqcyc/exec';
export const APP_URL = new URL('.', location.href).href;
