import { h } from "../core/dom.js";
import { siteUrl } from "../core/auth.js";
import { formatCurrency, formatDate } from "../core/format.js";
import { getEta, getProduct, getReviews } from "../services/productService.js";
import { renderHeader } from "../ui/header.js";
import { renderFooter } from "../ui/footer.js";
import { addToCart } from "../ui/addToCart.js";

const root = document.getElementById("product");
const marketUrl = siteUrl("pages/marketplace/marketplace.html");
const backLink = h("a", { class: "back", href: marketUrl }, "← back to the wall");

/* ---------- states ---------- */

function showState(title, text, action) {
  root.replaceChildren(backLink, h("div", { class: "state" }, h("h2", {}, title), h("p", {}, text), action));
}

/* ---------- gallery ---------- */

function gallery(product) {
  const main = h("div", { class: "photo__main" });
  const thumbs = h("div", { class: "thumbs" });
  const show = (index) => {
    const fallback = () => main.replaceChildren(product.categoryName || "handmade");
    if (!product.photos.length) return fallback();
    const image = h("img", { src: product.photos[index], alt: product.name });
    image.addEventListener("error", fallback);
    main.replaceChildren(image);
    thumbs.querySelectorAll(".thumb").forEach((thumb, i) => thumb.setAttribute("aria-pressed", String(i === index)));
  };
  if (product.photos.length > 1) {
    thumbs.append(...product.photos.map((url, i) => h("button", {
      class: "thumb", type: "button", "aria-label": `Show photo ${i + 1}`, "aria-pressed": "false", onClick: () => show(i),
    }, h("img", { src: url, alt: "" }))));
  }
  show(0);
  return h("div", { class: "photo" }, main, thumbs);
}

/* ---------- details ---------- */

function duration(minutes) {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} hr${rest ? ` ${rest} min` : ""}`;
}

function checklist(product) {
  const rows = [];
  if (product.supportsSelfDelivery) {
    rows.push(`Delivered by the maker${product.deliveryRadiusKm !== null ? ` within ${product.deliveryRadiusKm} km` : ""}`);
  }
  if (product.supportsPickup) rows.push("Pick it up from the maker");
  if (product.supportsPostal) rows.push("Sent by post");
  if (product.fulfilmentType === "MADE_TO_ORDER" && product.minutesPerUnit !== null) {
    rows.push(`Made to order: about ${duration(product.minutesPerUnit)} per item`);
  }
  return rows.length ? h("ul", { class: "checklist" }, rows.map((row) => h("li", {}, row))) : null;
}

function quantityBox() {
  const input = h("input", { type: "number", min: "1", max: "99", value: "1", inputmode: "numeric", "aria-label": "Quantity" });
  const clamp = (value) => Math.min(Number(input.max), Math.max(1, Math.floor(Number(value)) || 1));
  const step = (by) => () => { input.value = clamp(Number(input.value) + by); };
  input.addEventListener("change", () => { input.value = clamp(input.value); });
  input.addEventListener("wheel", (e) => { if (document.activeElement === input) e.preventDefault(); }, { passive: false });
  const box = h("div", { class: "qty" },
    h("button", { type: "button", "aria-label": "One fewer", onClick: step(-1) }, "−"), input,
    h("button", { type: "button", "aria-label": "One more", onClick: step(1) }, "+"));
  return { box, input, clamp };
}

function render(product) {
  const quantity = quantityBox();
  const addButton = h("button", { class: "btn", type: "button" }, "Add to cart");
  addButton.addEventListener("click", () => addToCart(product.id, addButton, quantity.clamp(quantity.input.value)));
  const availability = h("p", { class: "availability" }, "Checking availability…");

  const sellerName = product.sellerName || "an independent maker";
  const maker = product.sellerId == null
    ? sellerName
    : h("a", { href: `${siteUrl("pages/marketplace/seller-store.html")}?id=${encodeURIComponent(product.sellerId)}` }, sellerName);

  root.replaceChildren(backLink,
    h("div", { class: "detail__grid" },
      gallery(product),
      h("div", { class: "info" },
        h("i", { class: "tag__pin", "aria-hidden": "true" }),
        h("span", { class: "sticker" }, product.categoryName || "Handmade"),
        product.isVerified && h("span", { class: "sticker sticker--teal" }, "Verified"),
        h("h1", {}, product.name),
        h("p", { class: "info__maker" }, "Made by ", maker),
        h("p", { class: "info__rating" }, product.reviewCount > 0
          ? [`★ ${product.averageRating.toFixed(1)} `, h("small", {}, `(${product.reviewCount} ${product.reviewCount === 1 ? "review" : "reviews"})`)]
          : h("small", {}, "No reviews yet")),
        h("p", { class: "price" }, formatCurrency(product.price)),
        availability,
        h("p", { class: "info__desc" }, product.description || "Made by hand, at home."),
        checklist(product),
        h("div", { class: "buy" }, quantity.box, addButton))),
    h("section", { class: "reviews", "aria-labelledby": "reviewsTitle" },
      h("h2", { id: "reviewsTitle" }, "What buyers wrote"),
      h("div", { id: "reviews" }, h("p", { class: "reviews__none" }, "Loading reviews…"))));

  const block = (label) => {
    addButton.disabled = true;
    addButton.textContent = label;
    quantity.box.querySelectorAll("button, input").forEach((control) => { control.disabled = true; });
    availability.classList.add("is-out");
  };
  if (!product.inStock) {
    availability.textContent = "Sold out for now";
    block("Sold out");
  }
  loadEta(product, availability, quantity, block);
  loadReviews(product.id);
}

async function loadEta(product, availability, quantity, block) {
  try {
    const eta = await getEta(product.id);
    if (product.fulfilmentType === "MADE_TO_ORDER" || eta.estimatedReadyDate) {
      const date = formatDate(eta.estimatedReadyDate);
      availability.textContent = date ? `Made to order. Ready by about ${date}.` : "Made to order. The ready date is confirmed at checkout.";
    } else if (eta.inStock === false) {
      availability.textContent = "Sold out for now";
      block("Sold out");
    } else {
      availability.textContent = eta.quantityRemaining != null ? `In stock: ${eta.quantityRemaining} left` : "In stock";
      if (eta.quantityRemaining > 0) quantity.input.max = String(Math.min(99, eta.quantityRemaining));
    }
  } catch {
    availability.textContent = "Availability is confirmed at checkout.";
  }
}

async function loadReviews(productId) {
  const box = document.getElementById("reviews");
  let reviews;
  try {
    reviews = await getReviews(productId);
  } catch {
    return box.replaceChildren(h("p", { class: "reviews__none" }, "Reviews couldn't be loaded right now."));
  }
  if (!reviews.length) {
    return box.replaceChildren(h("p", { class: "reviews__none" }, "No reviews yet. They appear once a buyer has received this product."));
  }
  box.replaceChildren(h("div", { class: "reviews__list" }, reviews.map((review) => {
    const stars = Math.max(0, Math.min(5, Math.round(review.rating)));
    return h("figure", { class: "review" },
      h("div", { class: "review__stars", role: "img", "aria-label": `${stars} out of 5` }, "★".repeat(stars) + "☆".repeat(5 - stars)),
      review.comment && h("blockquote", {}, review.comment),
      h("figcaption", {}, [review.reviewerName, formatDate(review.createdAt)].filter(Boolean).join(" · ")));
  })));
}

/* ---------- start ---------- */

async function start() {
  renderHeader();
  renderFooter();
  const id = new URLSearchParams(location.search).get("id");
  const toWall = h("a", { class: "btn", href: marketUrl }, "Back to the wall");
  if (!id) return showState("Nothing pinned here.", "This link is missing a product.", toWall);
  try {
    const product = await getProduct(id);
    document.title = `${product.name}: GharSe`;
    render(product);
  } catch (error) {
    if (error.status === 404) return showState("This tag has come down.", "The product may have been removed.", toWall);
    showState("We couldn't load this product", error.message, h("button", { class: "btn", type: "button", onClick: () => location.reload() }, "Try again"));
  }
}

start();