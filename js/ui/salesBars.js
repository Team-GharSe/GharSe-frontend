import { h } from "../core/dom.js";
import { formatCurrency, formatDay } from "../core/format.js";

/** Bars for [{date, revenue}]. Heights are only a display scale; the numbers come from the server. */
export function salesBars(daily, label = "Daily revenue") {
  if (!daily.length) return h("p", { class: "none" }, "Sales will chart here once orders come in.");
  const max = Math.max(...daily.map((d) => d.revenue), 1);
  return h("div", {},
    h("div", { class: "bars", role: "img", "aria-label": label }, daily.map((d) =>
      h("i", { style: `height:${Math.max(3, Math.round((d.revenue / max) * 100))}%`, title: `${formatDay(d.date)}: ${formatCurrency(d.revenue)}`, "data-zero": d.revenue === 0 ? "" : null }))),
    h("div", { class: "bars__axis" }, h("span", {}, formatDay(daily[0].date)), h("span", {}, formatDay(daily[daily.length - 1].date))));
}