// The hang-tag product card, shared by every page that lists products.
import { h } from "../core/dom.js";
import { siteUrl } from "../core/auth.js";
import { formatCurrency } from "../core/format.js";

const TILTS = [-2.2, 1.6, -0.8, 2.4, -1.5, 0.9];
const HEIGHTS = [190, 230, 170, 210];

function distanceText(km) {
  if (km === null) return null;
  return km < 1 ? "under 1 km" : `${Math.round(km)} km`;
}

/** onAdd(productId, button) is optional; without it there is no add button. */
export function productTag(product, index = 0, { onAdd, mini = false } = {}) {
  const href = `${siteUrl("pages/marketplace/product.html")}?id=${encodeURIComponent(product.id)}`;
  const type = product.fulfilmentType === "MADE_TO_ORDER" ? "made to order" : "ready stock";
  const image = product.imageUrl && h("img", { src: product.imageUrl, alt: "", loading: "lazy" });
  image?.addEventListener("error", () => image.remove());

  return h("article", {
    class: mini ? "tag tag--mini" : "tag",
    "data-tone": (product.categoryId ?? 0) % 5,
    style: `--r:${TILTS[index % TILTS.length]}deg;${mini ? "" : `--h:${HEIGHTS[index % HEIGHTS.length]}px`}`,
  },
    h("i", { class: "tag__pin", "aria-hidden": "true" }),
    product.isVerified && h("span", { class: "sticker sticker--teal" }, "Verified"),
    h("a", { class: "tag__media", href, tabindex: "-1", "aria-hidden": "true" }, image),
    h("span", { class: "stamp" }, formatCurrency(product.price)),
    h("div", { class: "tag__body" },
      h("h3", {}, h("a", { href }, product.name)),
      h("p", { class: "tag__maker" }, product.sellerName),
      !mini && h("p", { class: "tag__note" }, product.inStock ? type : "sold out for now"),
      !mini && product.reviewCount > 0 && h("p", { class: "tag__maker" },
        `★ ${product.averageRating.toFixed(1)} (${product.reviewCount})`),
      !mini && h("div", { class: "tag__row" },
        h("span", { class: "chip-label" }, distanceText(product.distanceKm) ?? product.categoryName),
        onAdd && product.inStock && h("button", {
          class: "add", type: "button", "aria-label": `Add ${product.name} to cart`,
          onClick: (e) => onAdd(product.id, e.currentTarget),
        }, "+"))));
}

export function emptyTag(index = 0) {
  return h("article", { class: "tag tag--empty", style: `--r:${TILTS[index % TILTS.length]}deg` },
    h("i", { class: "tag__pin", "aria-hidden": "true" }),
    h("div", { class: "tag__body" }, h("p", { class: "tag__note" }, "this spot is waiting for a maker")));
}