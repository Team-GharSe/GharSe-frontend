import { api } from "../core/api.js";
import { setToken } from "../core/auth.js";

/** POST /auth/login. identifier is an email or a phone number. Stores the token. */
export async function login(identifier, password) {
  const data = await api.post("/auth/login", { identifier, password });
  setToken(data.token);
  return data;
}

/** POST /auth/register. Stores the token if the server returns one. */
export async function register({ name, phone, email, password }) {
  const data = await api.post("/auth/register", {
    name,
    phone,
    email: email || null, // never "": email has a UNIQUE index
    password,
  });
  if (data?.token) setToken(data.token);
  return data;
}