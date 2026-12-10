import { h } from "../core/dom.js";

/** A password input with a show/hide button. Returns { element, input }. */
export function passwordField({ id, autocomplete, placeholder }) {
  const input = h("input", { class: "input", id, name: id, type: "password", required: true, autocomplete, placeholder });
  const toggle = h("button", { class: "btn btn--paper", type: "button", "aria-pressed": "false" }, "Show");
  toggle.addEventListener("click", () => {
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    toggle.textContent = show ? "Hide" : "Show";
    toggle.setAttribute("aria-pressed", String(show));
  });
  return { input, element: h("span", { class: "pw" }, input, toggle) };
}