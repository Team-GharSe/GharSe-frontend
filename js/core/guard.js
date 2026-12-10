import { getRole, isLoggedIn } from "./auth.js";

/**
 * Page guard. Returns "ok", "guest" (not logged in) or "wrong-role".
 * It only decides what to show: the server enforces access on every request.
 */
export function checkAccess(role) {
  if (!isLoggedIn()) return "guest";
  return getRole() === role ? "ok" : "wrong-role";
}