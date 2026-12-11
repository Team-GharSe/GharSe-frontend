import { h } from "../core/dom.js";
import { siteUrl } from "../core/auth.js";
import { checkAccess } from "../core/guard.js";
import { formatCurrency, formatDay } from "../core/format.js";
import { getMyAnalytics } from "../services/sellerService.js";
import { renderHeader } from "../ui/header.js";
import { renderFooter } from "../ui/footer.js";
import { salesBars } from "../ui/salesBars.js";
import { daysAgo, isoDate } from "../core/dates.js";

const root = document.querySelector("#seller .wrap");
let current = null;
let loadId = 0;

function showState(title, text, ...actions) {
  root.replaceChildren(h("div", { class: "state" }, h("h2", {}, title), h("p", {}, text), actions));
}

const from = h("input", { class: "input", id: "from", type: "date", required: true, value: daysAgo(29) });
const to = h("input", { class: "input", id: "to", type: "date", required: true, value: isoDate(new Date()) });
const alertBox = h("p", { class: "notice", role: "alert", hidden: true });
const exportBtn = h("button", { class: "btn btn--paper", type: "button", disabled: true, onClick: exportCsv }, "Export CSV");
const revenue = h("p", { class: "stat__value" }, "—");
const orders = h("p", { class: "stat__value" }, "—");
const units = h("p", { class: "stat__value" }, "—");
const chart = h("div", {});
const ledger = h("div", {});

function problem() {
  if (!from.value || !to.value) return "Choose both dates.";
  if (from.value > to.value) return "The From date must be on or before the To date.";
  return "";
}

async function load() {
  const issue = problem();
  alertBox.textContent = issue;
  alertBox.hidden = !issue;
  if (issue) return;
  const mine = ++loadId;
  try {
    const data = await getMyAnalytics(from.value, to.value);
    if (mine !== loadId) return; // a newer request is on its way
    current = data;
    draw(data);
  } catch (error) {
    if (mine !== loadId) return;
    current = null;
    exportBtn.disabled = true;
    alertBox.textContent = error.message;
    alertBox.hidden = false;
  }
}

function draw(d) {
  revenue.textContent = formatCurrency(d.revenue);
  orders.textContent = String(d.orders);
  units.textContent = String(d.unitsSold);
  chart.replaceChildren(salesBars(d.daily, "Daily revenue for the chosen dates"));
  ledger.replaceChildren(d.daily.length
    ? h("div", { class: "table-wrap" }, h("table", { class: "ledger" },
      h("caption", { class: "sr-only" }, "Daily breakdown"),
      h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Date"), h("th", { scope: "col", class: "num" }, "Orders"), h("th", { scope: "col", class: "num" }, "Revenue"))),
      h("tbody", {}, d.daily.map((r) => h("tr", {}, h("td", {}, formatDay(r.date)), h("td", { class: "num" }, String(r.orders)), h("td", { class: "num" }, formatCurrency(r.revenue))))),
      h("tfoot", {}, h("tr", {}, h("td", {}, "Total"), h("td", { class: "num" }, String(d.orders)), h("td", { class: "num" }, formatCurrency(d.revenue))))))
    : h("p", { class: "none" }, "No orders in this period."));
  exportBtn.disabled = false;
}

/** The CSV is built from what is on screen: no sums are made here. */
function exportCsv() {
  if (!current) return;
  const rows = [["Date", "Orders", "Revenue (INR)"], ...current.daily.map((r) => [r.date, r.orders, r.revenue]),
    [], ["Total", current.orders, current.revenue], ["Units sold", current.unitsSold, ""]];
  const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = h("a", { href: url, download: `analytics_${current.from}_to_${current.to}.csv` });
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function render() {
  const quick = (label, days) => h("button", { class: "chip", type: "button", onClick: () => {
    from.value = daysAgo(days - 1);
    to.value = isoDate(new Date());
    load();
  } }, label);
  const form = h("form", { class: "range", novalidate: true },
    h("div", { class: "range__quick" }, quick("Last 7 days", 7), quick("Last 30 days", 30), quick("Last 90 days", 90)),
    h("label", { class: "field", for: "from" }, "From", from),
    h("label", { class: "field", for: "to" }, "To", to),
    h("button", { class: "btn", type: "submit" }, "Show"), exportBtn);
  form.addEventListener("submit", (event) => { event.preventDefault(); load(); });

  root.replaceChildren(
    h("h1", {}, "Analytics"),
    h("p", { class: "hand seller__hand" }, "(every order placed in the dates you pick)"),
    form, alertBox,
    h("div", { class: "stats" },
      h("div", { class: "stat" }, h("p", { class: "stat__label" }, "Revenue"), revenue),
      h("div", { class: "stat" }, h("p", { class: "stat__label" }, "Orders"), orders),
      h("div", { class: "stat" }, h("p", { class: "stat__label" }, "Units sold"), units)),
    h("section", { class: "panel" }, h("h2", {}, "Sales by day"), chart),
    h("section", { class: "panel" }, h("h2", {}, "Daily breakdown"), ledger));
  load();
}

renderHeader();
renderFooter();
const access = checkAccess("SELLER");
if (access === "ok") render();
else if (access === "guest") showState("Log in to see analytics", "This area is for sellers.",
  h("a", { class: "btn", href: siteUrl("pages/auth/login.html?next=pages/seller/analytics.html") }, "Log in"));
else showState("This area is for sellers", "Open a store to see analytics.", h("a", { class: "btn", href: siteUrl("pages/auth/login.html") }, "Log in"));