import { h } from "../core/dom.js";
import { siteUrl } from "../core/auth.js";
import { checkAccess } from "../core/guard.js";
import { daysAgo, isoDate } from "../core/dates.js";
import { formatCurrency, formatDay } from "../core/format.js";
import { getMyAnalytics } from "../services/sellerService.js";
import { renderHeader } from "../ui/header.js";
import { renderFooter } from "../ui/footer.js";

const root = document.querySelector("#seller .wrap");
const METRICS = {
  revenue: { label: "Revenue", format: formatCurrency },
  orders: { label: "Orders", format: (n) => String(n) },
};
let metric = "revenue";
let data = null;
let loadId = 0;

function showState(title, text, ...actions) {
  root.replaceChildren(h("div", { class: "state" }, h("h2", {}, title), h("p", {}, text), actions));
}

const from = h("input", { class: "input", id: "from", type: "date", required: true, value: daysAgo(29) });
const to = h("input", { class: "input", id: "to", type: "date", required: true, value: isoDate(new Date()) });
const alertBox = h("p", { class: "notice", role: "alert", hidden: true });
const summary = h("p", { class: "summary", "aria-live": "polite" });
const best = h("p", { class: "best", hidden: true });
const chart = h("div", { class: "trend" });
const switchBox = h("div", { class: "switch", role: "group", "aria-label": "Chart shows" });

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
    const result = await getMyAnalytics(from.value, to.value);
    if (mine !== loadId) return;
    data = result;
    draw();
  } catch (error) {
    if (mine !== loadId) return;
    data = null;
    chart.replaceChildren();
    summary.textContent = "";
    best.hidden = true;
    alertBox.textContent = error.message;
    alertBox.hidden = false;
  }
}

function draw() {
  const m = METRICS[metric];
  summary.textContent = `Total revenue ${formatCurrency(data.revenue)} from ${data.orders} order(s).`; // the server's totals
  switchBox.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.metric === metric)));

  const days = data.daily;
  if (!days.length) {
    best.hidden = true;
    return chart.replaceChildren(h("p", { class: "none" }, "No sales in this period."));
  }
  // Display scale and the "best day" marker only pick from the server's rows; nothing is summed.
  const max = Math.max(...days.map((d) => d[metric]), 0);
  const top = max > 0 ? days.find((d) => d[metric] === max) : null;
  best.hidden = !top;
  if (top) best.textContent = `Best day: ${formatDay(top.date)} (${m.format(top[metric])})`;

  chart.replaceChildren(h("div", { class: "trend__cols", role: "list", "aria-label": `${m.label} per day` }, days.map((d) => {
    const value = d[metric];
    const pct = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 2;
    return h("div", {
      class: "col", role: "listitem", tabindex: "0",
      "aria-label": `${formatDay(d.date)}: ${m.format(value)}`,
      "data-zero": value === 0 ? "" : null, "data-best": d === top ? "" : null,
    },
    h("div", { class: "col__bar", style: `height:${pct}%`, "data-value": m.format(value) }),
    h("span", { class: "col__label" }, formatDay(d.date).replace(/ \d{4}$/, "")));
  })));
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
    h("button", { class: "btn", type: "submit" }, "Show"));
  form.addEventListener("submit", (event) => { event.preventDefault(); load(); });

  switchBox.replaceChildren(...Object.entries(METRICS).map(([key, m]) =>
    h("button", { type: "button", "data-metric": key, "aria-pressed": String(key === metric), onClick: () => { metric = key; if (data) draw(); } }, m.label)));

  root.replaceChildren(
    h("h1", {}, "Sales trends"),
    h("p", { class: "hand seller__hand" }, "(hover or tab to a bar for its value)"),
    form, alertBox, summary, switchBox, best,
    h("section", { class: "panel" }, chart));
  load();
}

renderHeader();
renderFooter();
const access = checkAccess("SELLER");
if (access === "ok") render();
else if (access === "guest") showState("Log in to see trends", "This area is for sellers.",
  h("a", { class: "btn", href: siteUrl("pages/auth/login.html?next=pages/seller/trends.html") }, "Log in"));
else showState("This area is for sellers", "Open a store to see trends.", h("a", { class: "btn", href: siteUrl("pages/seller/onboarding.html") }, "Open a store"));