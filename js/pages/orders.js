import { h } from "../core/dom.js";
import { isLoggedIn, siteUrl } from "../core/auth.js";
import { formatCurrency, formatDate } from "../core/format.js";
import { STATUS_STEPS, listMyOrders } from "../services/orderService.js";
import { renderHeader } from "../ui/header.js";
import { renderFooter } from "../ui/footer.js";

const root = document.querySelector("#orders .wrap");
const labelOf = (code) => STATUS_STEPS.find((s) => s.code === code)?.label ?? code;

function showState(title, text, ...actions) {
  root.replaceChildren(h("div", { class: "state" }, h("h2", {}, title), h("p", {}, text), actions));
}

function slip(order) {
  return h("li", { class: "slip" },
    h("div", { class: "slip__head" },
      h("span", { class: "slip__id" }, `Order #${order.orderId}`),
      h("span", { class: "badge", "data-status": order.status }, labelOf(order.status))),
    h("p", { class: "slip__date" }, formatDate(order.createdAt)),
    h("ul", { class: "slip__items" }, order.items.map((item) =>
      h("li", {}, `${item.name} × ${item.quantity} (${formatCurrency(item.unitPrice)} each)`))),
    h("a", { class: "slip__link", href: `order-detail.html?id=${encodeURIComponent(order.orderId)}` }, "View order"));
}

async function load() {
  showState("Loading your orders…", "One moment.");
  let orders;
  try {
    orders = await listMyOrders();
  } catch (error) {
    if (error.status === 401) return showSignedOut();
    return showState("We couldn't load your orders", error.message, h("button", { class: "btn", type: "button", onClick: load }, "Try again"));
  }
  if (!orders.length) {
    return showState("No orders yet", "When you buy something, it will show up here.",
      h("a", { class: "btn", href: siteUrl("pages/marketplace/marketplace.html") }, "Browse the wall"));
  }
  root.replaceChildren(
    h("h1", {}, "My orders"),
    h("p", { class: "hand orders__hand" }, "(newest first)"),
    h("ul", { class: "slips", "aria-label": "Your orders" }, orders.map(slip)));
}

function showSignedOut() {
  showState("Log in to see your orders", "Your orders are saved to your account.",
    h("a", { class: "btn", href: siteUrl("pages/auth/login.html?next=pages/buyer/orders.html") }, "Log in"));
}

renderHeader();
renderFooter();
if (isLoggedIn()) load();
else showSignedOut();