export const CORELLIUM_API_KEY = process.env.CORELLIUM_API_KEY || '';
export const CORELLIUM_API_HOST = process.env.CORELLIUM_API_HOST || '';

export const maskKey = (key: string) => (key ? key.slice(0, 4) + '...' + key.slice(-4) : '');
