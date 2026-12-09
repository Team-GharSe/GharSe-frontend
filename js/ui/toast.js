import { h } from "../core/dom.js";

export function showToast(message, type = "info") {
  let stack = document.querySelector(".toasts");
  if (!stack) {
    stack = h("div", { class: "toasts", role: "status", "aria-live": "polite" });
    document.body.append(stack);
  }
  const toast = h("div", { class: `toast toast--${type}` }, message);
  stack.append(toast);
  setTimeout(() => toast.remove(), 3500);
}