import { h } from "../core/dom.js";
import { isLoggedIn, siteUrl } from "../core/auth.js";
import { getMe, updateMe } from "../services/userService.js";
import { renderHeader } from "../ui/header.js";
import { renderFooter } from "../ui/footer.js";
import { showToast } from "../ui/toast.js";

const root = document.querySelector("#profile .wrap");
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
let saved = null; // last values loaded or saved, for "Undo changes"

function showState(title, text, ...actions) {
  root.replaceChildren(h("div", { class: "state" }, h("h2", {}, title), h("p", {}, text), actions));
}

function render() {
  const name = h("input", { class: "input", id: "name", type: "text", maxlength: "100", required: true, autocomplete: "name" });
  const email = h("input", { class: "input", id: "email", type: "email", maxlength: "150", autocomplete: "email" });
  const address = h("textarea", { class: "input", id: "address", maxlength: "255", autocomplete: "street-address" });
  const phone = h("input", { class: "input", id: "phone", type: "tel", readonly: true });
  const error = h("p", { class: "card__error", role: "alert", hidden: true });
  const role = h("span", { class: "card__role" });
  const save = h("button", { class: "btn", type: "submit" }, "Save changes");
  const undo = h("button", { class: "btn btn--paper", type: "button" }, "Undo changes");

  const fill = (user) => {
    name.value = user.name;
    email.value = user.email;
    address.value = user.addressText;
    phone.value = user.phone;
    role.textContent = user.role === "SELLER" ? "Signed in as a seller" : "Signed in as a buyer";
  };
  const problem = () => {
    if (!name.value.trim()) return "Please enter your name.";
    if (email.value.trim() && !EMAIL.test(email.value.trim())) return "Please enter a valid email address.";
    return "";
  };

  undo.addEventListener("click", () => { fill(saved); error.hidden = true; });
  const form = h("form", { novalidate: true },
    error,
    h("label", { class: "field", for: "name" }, "Full name", name),
    h("label", { class: "field", for: "email" }, "Email (optional)", email),
    h("label", { class: "field", for: "address" }, "Address (optional)", address),
    h("label", { class: "field", for: "phone" }, "Phone number", phone,
      h("span", { class: "field__hint" }, "Phone numbers can't be changed here yet.")),
    h("div", { class: "card__actions" }, save, undo));

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const issue = problem();
    error.textContent = issue;
    error.hidden = !issue;
    if (issue) return;
    save.disabled = true;
    save.textContent = "Saving…";
    try {
      saved = await updateMe({ name: name.value.trim(), email: email.value.trim(), addressText: address.value.trim() });
      fill(saved);
      showToast("Profile saved.", "success");
    } catch (err) {
      error.textContent = err.message;
      error.hidden = false;
    } finally {
      save.disabled = false;
      save.textContent = "Save changes";
    }
  });

  fill(saved);
  root.replaceChildren(
    h("p", { class: "hand profile__hand" }, "(your details)"),
    h("section", { class: "card", "aria-labelledby": "t" }, h("h1", { id: "t" }, "My profile"), role, form));
}

async function load() {
  showState("Loading your profile…", "One moment.");
  try {
    saved = await getMe();
  } catch (error) {
    if (error.status === 401) return showSignedOut();
    return showState("We couldn't load your profile", error.message, h("button", { class: "btn", type: "button", onClick: load }, "Try again"));
  }
  render();
}

function showSignedOut() {
  showState("Log in to see your profile", "Your details are saved to your account.",
    h("a", { class: "btn", href: siteUrl("pages/auth/login.html?next=pages/account/profile.html") }, "Log in"));
}

renderHeader();
renderFooter();
if (isLoggedIn()) load();
else showSignedOut();