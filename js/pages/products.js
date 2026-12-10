import { h } from "../core/dom.js";
import { siteUrl } from "../core/auth.js";
import { checkAccess } from "../core/guard.js";
import { formatCurrency } from "../core/format.js";
import { getMyProducts, removeProduct } from "../services/sellerProductService.js";
import { renderHeader } from "../ui/header.js";
import { renderFooter } from "../ui/footer.js";
import { showModal } from "../ui/modal.js";
import { showToast } from "../ui/toast.js";

const root = document.querySelector("#seller .wrap");
let products = [];
let showing = "live"; // "live" | "removed"

function showState(title, text, ...actions) {
  root.replaceChildren(h("div", { class: "state" }, h("h2", {}, title), h("p", {}, text), actions));
}

/** One stock line, from the server's own fields. */
function stockText(p) {
  if (p.fulfilmentType === "MADE_TO_ORDER") {
    return p.minutesPerUnit === null ? "Made to order" : `Made to order, about ${p.minutesPerUnit} min per item`;
  }
  if (p.fulfilmentType === "READY_STOCK") return p.inventoryQty === null ? "Ready stock" : `${p.inventoryQty} in stock`;
  return "";
}

function confirmRemove(product) {
  showModal({
    title: `Remove "${product.name}"?`,
    message: "Buyers will no longer see it. It moves to the Removed tab.",
    actions: [
      { label: "Yes, remove it", onClick: () => remove(product) },
      { label: "Keep it" },
    ],
  });
}

async function remove(product) {
  try {
    await removeProduct(product.id);
  } catch (error) {
    return showToast(error.message, "error");
  }
  product.active = false;
  showToast("Product removed.", "success");
  render();
}

function card(p) {
  return h("li", { class: `item${p.active ? "" : " is-removed"}` },
    h("div", { class: "item__photo" }, p.imageUrl ? h("img", { src: p.imageUrl, alt: p.name }) : p.categoryName || "No photo yet"),
    h("h2", {}, p.name),
    h("p", { class: "item__meta" }, p.categoryName),
    h("p", { class: "item__price" }, formatCurrency(p.price)),
    h("p", { class: "item__meta" }, stockText(p)),
    h("div", { class: "item__actions" },
      h("a", { class: "btn btn--paper", href: `product-form.html?id=${encodeURIComponent(p.id)}` }, "Edit"),
      p.active && h("button", { class: "btn btn--paper", type: "button", onClick: () => confirmRemove(p) }, "Remove")));
}

function render() {
  const live = products.filter((p) => p.active);
  const removed = products.filter((p) => !p.active);
  const shown = showing === "live" ? live : removed;
  const tab = (key, label, count) => h("button", {
    class: "tab", type: "button", role: "tab", "aria-selected": String(showing === key),
    onClick: () => { showing = key; render(); },
  }, `${label} (${count})`);

  root.replaceChildren(
    h("div", { class: "toolbar" },
      h("div", {}, h("h1", {}, "Your products"), h("p", { class: "hand seller__hand" }, `(${products.length} in total)`)),
      h("a", { class: "btn", href: "product-form.html" }, "Add product")),
    h("div", { class: "tabs", role: "tablist" }, tab("live", "Live", live.length), tab("removed", "Removed", removed.length)),
    shown.length
      ? h("ul", { class: "mine" }, shown.map(card))
      : h("div", { class: "state" },
        h("h2", {}, showing === "live" ? "No live products" : "No removed products"),
        h("p", {}, showing === "live" ? "Add your first product and buyers can find it on the wall." : "Products you remove will appear here."),
        showing === "live" && h("a", { class: "btn", href: "product-form.html" }, "Add product")));
}

async function load() {
  showState("Loading your products…", "One moment.");
  try {
    products = await getMyProducts();
  } catch (error) {
    return showState("We couldn't load your products", error.message, h("button", { class: "btn", type: "button", onClick: load }, "Try again"));
  }
  render();
}

renderHeader();
renderFooter();
const access = checkAccess("SELLER");
if (access === "ok") load();
else if (access === "guest") showState("Log in to see your products", "This area is for sellers.",
  h("a", { class: "btn", href: siteUrl("pages/auth/login.html?next=pages/seller/products.html") }, "Log in"));
else showState("This area is for sellers", "Open a store to list products.", h("a", { class: "btn", href: siteUrl("pages/seller/onboarding.html") }, "Open a store"));