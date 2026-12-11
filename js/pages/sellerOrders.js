import { h } from "../core/dom.js";
import { siteUrl } from "../core/auth.js";
import { checkAccess } from "../core/guard.js";
import { formatCurrency, formatDate } from "../core/format.js";
import { getMyOrders, setOrderStatus } from "../services/sellerService.js";
import { MODE_LABELS, STATUS_STEPS } from "../services/orderService.js";
import { renderHeader } from "../ui/header.js";
import { renderFooter } from "../ui/footer.js";
import { showModal } from "../ui/modal.js";
import { showToast } from "../ui/toast.js";

const root = document.querySelector("#seller .wrap");
// What the seller can do next. The server enforces this chain; the page only offers the next step.
const NEXT = {
  CONFIRMED: { status: "IN_PRODUCTION", action: "Start production" },
  IN_PRODUCTION: { status: "READY", action: "Mark ready" },
  READY: { status: "OUT_FOR_DELIVERY", action: "Mark out for delivery" },
  OUT_FOR_DELIVERY: { status: "DELIVERED", action: "Mark delivered" },
};
const labelOf = (code) => STATUS_STEPS.find((s) => s.code === code)?.label ?? code;

let filter = ""; // "" = all
let orders = [];
let loadId = 0; // ignore answers from an older request
let busyId = null;

const listBox = h("div", {});
const alertBox = h("p", { class: "notice", role: "alert", hidden: true });
const count = h("p", { "aria-live": "polite" });

function showState(title, text, ...actions) {
  root.replaceChildren(h("div", { class: "state" }, h("h2", {}, title), h("p", {}, text), actions));
}

function ticket(order) {
  const next = NEXT[order.status];
  return h("li", { class: `ticket${busyId === order.orderId ? " is-busy" : ""}` },
    h("div", { class: "ticket__head" },
      h("span", { class: "ticket__id" }, `Order #${order.orderId}`),
      h("span", { class: "badge", "data-status": order.status }, labelOf(order.status))),
    h("p", { class: "ticket__meta" }, `${formatDate(order.createdAt)} · Buyer #${order.buyerId}${order.fulfilmentMode ? ` · ${MODE_LABELS[order.fulfilmentMode] || order.fulfilmentMode}` : ""}`),
    order.deliveryAddress && h("p", { class: "ticket__meta" }, `Deliver to: ${order.deliveryAddress}`),
    h("ul", { class: "ticket__lines" }, order.items.map((i) => h("li", {}, `${i.name} — ${formatCurrency(i.unitPrice)} × ${i.quantity}`))),
    next
      ? h("button", { class: "btn", type: "button", onClick: () => confirmAdvance(order, next) }, next.action)
      : h("p", { class: "ticket__done" }, "Completed"));
}

function drawList() {
  count.textContent = orders.length ? `${orders.length} ${orders.length === 1 ? "order" : "orders"}` : "";
  listBox.replaceChildren(orders.length
    ? h("ul", { class: "tickets" }, orders.map(ticket))
    : h("div", { class: "state" }, h("h2", {}, "No orders here yet"), h("p", {}, "New orders appear once buyers check out.")));
}

function confirmAdvance(order, next) {
  showModal({
    title: `Move order #${order.orderId} to "${labelOf(next.status)}"?`,
    message: "This can't be undone.",
    actions: [{ label: "Yes, move it", onClick: () => advance(order, next.status) }, { label: "Not yet" }],
  });
}

async function advance(order, status) {
  busyId = order.orderId;
  alertBox.hidden = true;
  drawList();
  try {
    await setOrderStatus(order.orderId, status);
    showToast("Order updated.", "success");
  } catch (error) {
    alertBox.textContent = error.message;
    alertBox.hidden = false;
  } finally {
    busyId = null;
    load(); // always re-read, so the page shows what the server now says
  }
}

async function load() {
  const mine = ++loadId;
  try {
    const result = await getMyOrders(filter);
    if (mine !== loadId) return;
    orders = result;
    drawList();
  } catch (error) {
    if (mine !== loadId) return;
    count.textContent = "";
    listBox.replaceChildren(h("div", { class: "state" }, h("h2", {}, "We couldn't load your orders"), h("p", {}, error.message),
      h("button", { class: "btn", type: "button", onClick: load }, "Try again")));
  }
}

function render() {
  const chip = (value, label) => h("button", {
    class: "chip", type: "button", "aria-pressed": String(filter === value),
    onClick: (e) => {
      filter = value;
      e.currentTarget.parentElement.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", "false"));
      e.currentTarget.setAttribute("aria-pressed", "true");
      load();
    },
  }, label);
  root.replaceChildren(
    h("h1", {}, "Incoming orders"),
    h("p", { class: "hand seller__hand" }, "(move each one along as you go)"),
    h("div", { class: "chips", role: "group", "aria-label": "Filter by status" },
      chip("", "All"), STATUS_STEPS.map((s) => chip(s.code, s.label))),
    h("div", { class: "bar" }, count, h("button", { class: "btn btn--paper", type: "button", onClick: load }, "Refresh")),
    alertBox, listBox);
  listBox.replaceChildren(h("p", { class: "none" }, "Loading orders…"));
  load();
}

renderHeader();
renderFooter();
const access = checkAccess("SELLER");
if (access === "ok") render();
else if (access === "guest") showState("Log in to see your orders", "This area is for sellers.",
  h("a", { class: "btn", href: siteUrl("pages/auth/login.html?next=pages/seller/orders.html") }, "Log in"));
else showState("This area is for sellers", "Open a store to receive orders.", h("a", { class: "btn", href: siteUrl("pages/seller/onboarding.html") }, "Open a store"));