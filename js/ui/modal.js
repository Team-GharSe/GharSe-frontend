import { h } from "../core/dom.js";

/**
 * actions: [{ label, href }] or [{ label, onClick }]. The first is the main one.
 * Escape and a click outside close it.
 */
export function showModal({ title, message, actions }) {
  const dialog = h("dialog", { class: "modal" });
  const buttons = actions.map(({ label, href, onClick }, i) => {
    const cls = i === 0 ? "btn" : "btn btn--paper";
    return href
      ? h("a", { class: cls, href }, label)
      : h("button", { class: cls, type: "button", onClick: () => { dialog.close(); onClick?.(); } }, label);
  });
  dialog.append(h("h3", {}, title), h("p", {}, message), h("div", { class: "modal__actions" }, buttons));
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}