import { h } from "../core/dom.js";
import { siteUrl } from "../core/auth.js";
import { checkAccess } from "../core/guard.js";
import { formatCurrency, formatDate, formatDay } from "../core/format.js";
import { countActiveProducts, getBacklog, getMyAnalytics, getMyOrders, getMyStore } from "../services/sellerService.js";
import { renderHeader } from "../ui/header.js";
import { renderFooter } from "../ui/footer.js";

const root = document.querySelector("#seller .wrap");
const STATUS = { CONFIRMED: "Confirmed", IN_PRODUCTION: "In production", READY: "Ready", OUT_FOR_DELIVERY: "Out for delivery", DELIVERED: "Delivered" };

function showState(title, text, ...actions) {
  root.replaceChildren(h("div", { class: "state" }, h("h2", {}, title), h("p", {}, text), actions));
}

const stat = (label, valueEl) => h("div", { class: "stat" }, h("p", { class: "stat__label" }, label), valueEl);
const panel = (title, sub, body, ...extra) =>
  h("section", { class: "panel" }, h("h2", {}, title), sub && h("p", { class: "panel__sub" }, sub), body, extra);

/** Runs a loader; on failure shows a small message in place instead of breaking the page. */
async function fill(target, message, work) {
  try {
    target.replaceChildren(...[await work()].flat());
  } catch {
    target.replaceChildren(h("p", { class: "none" }, message));
  }
}

function bars(daily) {
  if (!daily.length) return h("p", { class: "none" }, "Sales will chart here once orders come in.");
  const max = Math.max(...daily.map((d) => d.revenue), 1); // display scale only
  return h("div", {},
    h("div", { class: "bars", role: "img", "aria-label": "Daily revenue for the last 30 days" }, daily.map((d) =>
      h("i", { style: `height:${Math.max(3, Math.round((d.revenue / max) * 100))}%`, title: `${formatDay(d.date)}: ${formatCurrency(d.revenue)}`, "data-zero": d.revenue === 0 ? "" : null }))),
    h("div", { class: "bars__axis" }, h("span", {}, formatDay(daily[0].date)), h("span", {}, formatDay(daily[daily.length - 1].date))));
}

function render(store) {
  const revenue = h("p", { class: "stat__value" }, "—");
  const units = h("p", { class: "stat__value" }, "—");
  const active = h("p", { class: "stat__value" }, "—");
  const chart = h("div", {}, h("p", { class: "none" }, "Loading…"));
  const backlog = h("div", {}, h("p", { class: "none" }, "Loading…"));
  const recent = h("div", {}, h("p", { class: "none" }, "Loading…"));

  root.replaceChildren(
    h("h1", {}, store.businessName || "Your store"),
    h("p", { class: "hand seller__hand" }, "(your stall, last 30 days)"),
    h("div", { class: "stats" }, stat("Revenue", revenue), stat("Units sold", units), stat("Live products", active)),
    panel("Sales", "Day by day. The server works out every number.", chart,
      h("p", {}, h("a", { class: "panel__link", href: "analytics.html" }, "Full analytics"))),
    panel("Production backlog", "Made-to-order items you've committed to, and when they should clear.", backlog),
    panel("Recent orders", null, recent));

  getMyAnalytics().then((a) => {
    revenue.textContent = formatCurrency(a.revenue);
    units.textContent = String(a.unitsSold);
    chart.replaceChildren(bars(a.daily));
  }).catch(() => {
    chart.replaceChildren(h("p", { class: "none" }, "Sales couldn't be loaded."));
  });
  countActiveProducts().then((n) => { active.textContent = String(n); }).catch(() => {});

  fill(backlog, "Backlog couldn't be loaded.", async () => {
    const items = await getBacklog();
    if (!items.length) return h("p", { class: "none" }, "No made-to-order items in production.");
    return h("ul", { class: "rows" }, items.map((item) => h("li", { class: "row" },
      h("span", { class: "row__main" }, `${item.name} · ${item.unitsCommitted} unit(s) committed`),
      item.clearDate && h("span", { class: "badge" }, `Clears ${formatDate(item.clearDate)}`))));
  });

  fill(recent, "Recent orders couldn't be loaded.", async () => {
    const orders = (await getMyOrders()).slice(0, 5);
    if (!orders.length) return h("p", { class: "none" }, "Sales appear here once orders come in.");
    return [h("ul", { class: "rows" }, orders.map((o) => h("li", { class: "row" },
      h("span", { class: "row__main" }, `Order #${o.orderId} · ${formatDate(o.createdAt)} · ${o.items.reduce((n, i) => n + i.quantity, 0)} item(s)`),
      h("span", { class: "badge" }, STATUS[o.status] || o.status)))),
    h("p", {}, h("a", { class: "panel__link", href: "orders.html" }, "Manage orders"))];
  });
}

async function load() {
  showState("Loading your store…", "One moment.");
  try {
    render(await getMyStore());
  } catch (error) {
    if (error.status === 404) {
      return showState("Your store isn't set up yet", "Finish setting it up to start selling.",
        h("a", { class: "btn", href: "onboarding.html" }, "Set up my store"));
    }
    showState("We couldn't load your store", error.message, h("button", { class: "btn", type: "button", onClick: load }, "Try again"));
  }
}

renderHeader();
renderFooter();
const access = checkAccess("SELLER");
if (access === "ok") load();
else if (access === "guest") showState("Log in to open your dashboard", "This area is for sellers.",
  h("a", { class: "btn", href: siteUrl("pages/auth/login.html?next=pages/seller/dashboard.html") }, "Log in"));
else showState("This area is for sellers", "Open a store to see your dashboard.",
  h("a", { class: "btn", href: siteUrl("pages/seller/onboarding.html") }, "Open a store"));