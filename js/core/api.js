// The only file that calls fetch().
import { API_BASE_URL } from "../config.js";
import { getToken, isLoggedIn, logout } from "./auth.js";

const TIMEOUT_MS = 20000;
const FALLBACKS = {
  400: "Please check the details and try again.",
  403: "You don't have permission to do that.",
  404: "We couldn't find what you were looking for.",
  409: "That conflicts with the current state. Please refresh and try again.",
};

export class ApiError extends Error {
  constructor(message, status = 0, body = null) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

function withQuery(path, params = {}) {
  const query = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")
  ).toString();
  return query ? `${path}?${query}` : path;
}

/** Resolves with the response's "data"; rejects with a user-safe ApiError. */
async function request(path, { method = "GET", body } = {}) {
  const isAuthPath = path.startsWith("/auth/");
  const isForm = body instanceof FormData;
  const hadToken = Boolean(getToken());
  const headers = {};

  // An expired token is not sent, so public pages keep working.
  if (!isAuthPath && isLoggedIn()) headers.Authorization = `Bearer ${getToken()}`;
  if (body && !isForm) headers["Content-Type"] = "application/json";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response;
  let json = null;
  try {
    response = await fetch(API_BASE_URL + path, {
      method,
      headers,
      body: !body || isForm ? body : JSON.stringify(body),
      signal: controller.signal,
    });
    json = await response.json().catch(() => null);
  } catch (error) {
    throw new ApiError(error.name === "AbortError"
      ? "The server took too long to respond. Please try again."
      : "Can't reach the server. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 401 && hadToken && !isAuthPath) {
    logout();
    throw new ApiError("Your session has expired. Please log in again.", 401, json);
  }
  if (!response.ok || json?.success === false) {
    const fallback = response.status >= 500
      ? "The server ran into a problem. Please try again shortly."
      : FALLBACKS[response.status] ?? "Something went wrong. Please try again.";
    throw new ApiError(json?.message || fallback, response.status, json);
  }
  if (response.status === 204) return null;
  if (json === null) throw new ApiError("Unexpected response from the server.", response.status);
  return json.data;
}

export const api = {
  get: (path, params) => request(withQuery(path, params)),
  post: (path, body) => request(path, { method: "POST", body }),
  put: (path, body) => request(path, { method: "PUT", body }),
  patch: (path, body) => request(path, { method: "PATCH", body }),
  del: (path) => request(path, { method: "DELETE" }),
};