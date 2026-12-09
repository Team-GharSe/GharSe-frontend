const TOKEN_KEY = "gharse_token";

/** Site root, worked out from this file's own location (js/core/). */
export const siteUrl = (path = "") => new URL("../../" + path, import.meta.url).href;

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);

function readClaims() {
  const token = getToken();
  if (!token) return null;
  try {
    return JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
  } catch {
    return null;
  }
}

/** A garbled or expired token counts as logged out. */
export function isLoggedIn() {
  const claims = readClaims();
  return Boolean(claims) && !(claims.exp && claims.exp * 1000 <= Date.now());
}

/** Only picks what to show. The server enforces access on every request. */
export const getRole = () => (isLoggedIn() ? readClaims().role ?? null : null);

export function logout() {
  localStorage.removeItem(TOKEN_KEY);
  window.location.href = siteUrl("index.html");
}