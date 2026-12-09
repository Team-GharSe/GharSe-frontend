import { h } from "../core/dom.js";
import { siteUrl } from "../core/auth.js";
import { searchProducts } from "../services/productService.js";
import { getSeller } from "../services/sellerService.js";
import { renderHeader } from "../ui/header.js";
import { renderFooter } from "../ui/footer.js";
import { emptyTag, productTag } from "../ui/tag.js";
import { addToCart } from "../ui/addToCart.js";

const root = document.getElementById("store");
const marketUrl = siteUrl("pages/marketplace/marketplace.html");
const backLink = h("a", { class: "back", href: marketUrl }, "← back to the wall");
const MAX_PAGES = 20; // a safety stop: 20 x 50 products

function showState(title, text, action) {
  root.replaceChildren(backLink, h("div", { class: "state" }, h("h2", {}, title), h("p", {}, text), action));
}

/**
 * The API has no "this maker's products" call yet (GH-INT-002), so this reads the
 * newest products page by page and keeps the ones from this seller.
 */
async function productsFor(sellerId) {
  const mine = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const result = await searchProducts({ sort: "newest", page, pageSize: 50 });
    mine.push(...result.items.filter((product) => String(product.sellerId) === String(sellerId)));
    if (page >= result.totalPages) break;
  }
  return mine;
}

async function start() {
  renderHeader();
  renderFooter();
  const id = new URLSearchParams(location.search).get("id");
  const toWall = h("a", { class: "btn", href: marketUrl }, "Back to the wall");
  if (!id) return showState("Nobody here.", "This link is missing a maker.", toWall);

  let seller;
  try {
    seller = await getSeller(id);
  } catch (error) {
    if (error.status === 404) return showState("This maker isn't on the wall.", "They may no longer be on GharSe.", toWall);
    return showState("We couldn't load this store", error.message,
      h("button", { class: "btn", type: "button", onClick: () => location.reload() }, "Try again"));
  }

  document.title = `${seller.businessName}: GharSe`;
  const rated = seller.reviewCount > 0 && seller.averageRating != null;
  const products = h("div", { id: "storeProducts" }, h("p", {}, "Loading tags…"));
  root.replaceChildren(backLink,
    h("aside", { class: "maker-card" },
      h("span", { class: "sticker sticker--red", style: "--r:8deg" }, "home maker"),
      h("h1", {}, seller.businessName),
      h("p", {}, rated
        ? `★ ${Number(seller.averageRating).toFixed(1)} · ${seller.reviewCount} ${seller.reviewCount === 1 ? "review" : "reviews"}`
        : "No reviews yet")),
    h("h2", { class: "store__title" }, "Tags from this maker"),
    products);

  try {
    const list = await productsFor(seller.id);
    products.replaceChildren(list.length
      ? h("div", { class: "tags" }, list.map((product, i) => productTag(product, i, { onAdd: addToCart })))
      : h("div", { class: "tags" }, emptyTag(0)));
  } catch (error) {
    products.replaceChildren(h("p", {}, "This maker's products couldn't be loaded right now."));
  }
}

start();