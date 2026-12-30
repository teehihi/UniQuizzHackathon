// Check local expiry for UX only. Only the server authenticates a session.
export function isTokenCurrent(token, now = Date.now()) {
  if (typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some(part => !part)) return false;
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '=')));
    return Number.isFinite(payload?.exp) && payload.exp * 1000 > now;
  } catch {
    return false;
  }
}

export function getAuthToken() {
  const token = localStorage.getItem('token');
  if (!token || isTokenCurrent(token)) return token;
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  return null;
}

export const getAuthHeaders = () => {
  const token = getAuthToken();
  return token ? { Authorization: 'Bearer ' + token } : {};
};

export const isAuthenticated = () => !!getAuthToken();
