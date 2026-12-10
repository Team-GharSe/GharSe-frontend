import { h } from "../core/dom.js";
import { getRole, isLoggedIn, siteUrl } from "../core/auth.js";
import { login } from "../services/authService.js";
import { renderHeader } from "../ui/header.js";
import { renderFooter } from "../ui/footer.js";
import { passwordField } from "../ui/passwordField.js";

const root = document.querySelector("#auth .wrap");

/** Accepts only a relative site path like "pages/buyer/orders.html?id=3". Never an outside URL. */
function safeNext(value) {
  if (!value) return "";
  if (!/^[A-Za-z0-9_\-/]+(\.html)?(\?[A-Za-z0-9_=&%-]*)?$/.test(value)) return "";
  if (value.includes("//") || value.includes("..")) return "";
  return value;
}

function destination(role) {
  const next = safeNext(new URLSearchParams(location.search).get("next"));
  if (next) return siteUrl(next);
  return siteUrl(role === "SELLER" ? "pages/seller/dashboard.html" : "pages/marketplace/marketplace.html");
}

function render() {
  const identifier = h("input", { class: "input", id: "identifier", name: "identifier", type: "text", required: true, autocomplete: "username", placeholder: "name@example.com or phone" });
  const password = passwordField({ id: "password", autocomplete: "current-password", placeholder: "Your password" });
  const error = h("p", { class: "pass__error", role: "alert", hidden: true });
  const submit = h("button", { class: "btn", type: "submit" }, "Log in");
  const form = h("form", {},
    error,
    h("label", { class: "field", for: "identifier" }, "Email or phone", identifier),
    h("label", { class: "field", for: "password" }, "Password", password.element),
    submit);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    error.hidden = true;
    submit.disabled = true;
    submit.textContent = "Logging in…";
    try {
      await login(identifier.value.trim(), password.input.value);
      location.href = destination(getRole()); // role comes from the token just stored
    } catch (err) {
      error.textContent = err.message;
      error.hidden = false;
      submit.disabled = false;
      submit.textContent = "Log in";
    }
  });

  root.replaceChildren(
    h("p", { class: "hand auth__hand" }, "(welcome back)"),
    h("section", { class: "pass", "aria-labelledby": "t" },
      h("h1", { id: "t" }, "Log in"),
      h("p", {}, "Pick up where you left off."),
      form,
      h("p", { class: "pass__alt" }, "New here? ", h("a", { href: "signup.html" }, "Create an account"))));
  identifier.focus();
}

renderHeader();
renderFooter();
if (isLoggedIn()) location.replace(destination(getRole()));
else render();