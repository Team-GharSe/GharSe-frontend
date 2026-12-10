import { h } from "../core/dom.js";
import { getRole, isLoggedIn, siteUrl } from "../core/auth.js";
import { login, register } from "../services/authService.js";
import { renderHeader } from "../ui/header.js";
import { renderFooter } from "../ui/footer.js";
import { passwordField } from "../ui/passwordField.js";

const root = document.querySelector("#auth .wrap");
const PHONE = /^\+?[0-9]{10,15}$/;

const afterSignup = (wantsToSell) =>
  siteUrl(wantsToSell ? "pages/seller/onboarding.html" : "pages/marketplace/marketplace.html");

function roleOption(value, title, hint, checked) {
  return h("label", { class: "role" },
    h("input", { type: "radio", name: "role", value, checked }), h("span", {}, title), h("small", {}, hint));
}

function render() {
  const preset = new URLSearchParams(location.search).get("role");
  const name = h("input", { class: "input", id: "name", type: "text", required: true, maxlength: "100", autocomplete: "name", placeholder: "Anita Sharma" });
  const phone = h("input", { class: "input", id: "phone", type: "tel", required: true, maxlength: "16", autocomplete: "tel", placeholder: "9876543210" });
  const email = h("input", { class: "input", id: "email", type: "email", autocomplete: "email", placeholder: "name@example.com" });
  const password = passwordField({ id: "password", autocomplete: "new-password", placeholder: "Create a password" });
  const phoneError = h("span", { class: "field__error", role: "alert", hidden: true }, "Enter 10 to 15 digits, optionally starting with +.");
  const error = h("p", { class: "pass__error", role: "alert", hidden: true });
  const submit = h("button", { class: "btn", type: "submit" }, "Create account");

  const form = h("form", { novalidate: true },
    error,
    h("fieldset", { class: "roles" }, h("legend", {}, "I want to…"),
      roleOption("buyer", "Discover & buy", "Order from makers", preset !== "seller"),
      roleOption("seller", "Start selling", "Open your own stall", preset === "seller")),
    h("label", { class: "field", for: "name" }, "Full name", name),
    h("label", { class: "field", for: "phone" }, "Phone number", phone, phoneError),
    h("label", { class: "field", for: "email" }, h("span", {}, "Email ", h("span", { class: "field__hint" }, "(optional)")), email),
    h("label", { class: "field", for: "password" }, "Password", password.element),
    submit);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    error.hidden = true;
    const phoneValue = phone.value.trim().replace(/[\s-]/g, "");
    const badPhone = !PHONE.test(phoneValue);
    phoneError.hidden = !badPhone;
    phone.setAttribute("aria-invalid", String(badPhone));
    if (!name.value.trim() || !password.input.value || badPhone) {
      error.textContent = "Please fill in your name, a valid phone number and a password.";
      error.hidden = false;
      return;
    }
    if (email.value && !email.checkValidity()) {
      error.textContent = "That email address doesn't look right.";
      error.hidden = false;
      return;
    }
    const wantsToSell = form.querySelector('input[name="role"]:checked').value === "seller";
    submit.disabled = true;
    submit.textContent = "Creating account…";
    try {
      // No role is sent: the server decides it. Sellers set up their store next.
      await register({ name: name.value.trim(), phone: phoneValue, email: email.value.trim(), password: password.input.value });
      if (!isLoggedIn()) await login(phoneValue, password.input.value);
      location.href = afterSignup(wantsToSell);
    } catch (err) {
      error.textContent = err.message;
      error.hidden = false;
      submit.disabled = false;
      submit.textContent = "Create account";
    }
  });

  root.replaceChildren(
    h("p", { class: "hand auth__hand" }, "(takes a minute)"),
    h("section", { class: "pass", "aria-labelledby": "t" },
      h("h1", { id: "t" }, "Create account"),
      h("p", {}, "Join GharSe to buy from, or sell as, a Mumbai home maker."),
      form,
      h("p", { class: "pass__alt" }, "Already have an account? ", h("a", { href: "login.html" }, "Log in"))));
}

renderHeader();
renderFooter();
if (isLoggedIn()) location.replace(siteUrl(getRole() === "SELLER" ? "pages/seller/dashboard.html" : "pages/marketplace/marketplace.html"));
else render();