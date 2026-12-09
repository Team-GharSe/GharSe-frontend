import { h } from "../core/dom.js";
import { getRole, siteUrl } from "../core/auth.js";
import { formatDay } from "../core/format.js";
import { getCategories, getEta, getReviews, searchProducts } from "../services/productService.js";
import { getSeller } from "../services/sellerService.js";
import { renderHeader } from "../ui/header.js";
import { renderFooter } from "../ui/footer.js";
import { emptyTag, productTag } from "../ui/tag.js";
import { addToCart } from "../ui/addToCart.js";
import { showToast } from "../ui/toast.js";

const $ = (id) => document.getElementById(id);
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- hero ---------- */

/** Lets the hero tags be picked up and moved. A drag never counts as a click. */
function makeDraggable(tag) {
  let start = null;
  let offset = { x: 0, y: 0 };
  let moved = false;
  tag.addEventListener("pointerdown", (e) => {
    start = { x: e.clientX - offset.x, y: e.clientY - offset.y };
    moved = false;
  });
  tag.addEventListener("pointermove", (e) => {
    if (!start) return;
    const next = { x: e.clientX - start.x, y: e.clientY - start.y };
    if (!moved && Math.hypot(next.x - offset.x, next.y - offset.y) < 6) return;
    if (!moved) tag.setPointerCapture(e.pointerId);
    moved = true;
    offset = next;
    tag.classList.add("is-held");
    tag.style.translate = `${offset.x}px ${offset.y}px`;
  });
  const release = () => { start = null; tag.classList.remove("is-held"); };
  tag.addEventListener("pointerup", release);
  tag.addEventListener("pointercancel", release);
  tag.addEventListener("click", (e) => { if (moved) e.preventDefault(); }, true);
}

function renderHero(products) {
  const tags = [0, 1, 2].map((i) => (products[i] ? productTag(products[i], i, { mini: true }) : emptyTag(i)));
  tags.forEach(makeDraggable);
  $("heroTags").replaceChildren(...tags);
}

/* ---------- ready-by board ---------- */

function flap(kind, text, width) {
  const chars = [...text.slice(0, width).padEnd(width)];
  return h("span", { class: `flap flap--${kind}`, "aria-hidden": "true" },
    chars.map((c, n) => h("i", { style: `--n:${n}` }, c)));
}

function readiness(eta) {
  if (eta?.estimatedReadyDate) {
    const today = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local
    const when = eta.estimatedReadyDate === today ? "today" : formatDay(eta.estimatedReadyDate);
    return { when, status: "to order" };
  }
  if (eta?.inStock) return { when: "now", status: `${eta.quantityRemaining} left` };
  if (eta) return { when: "-", status: "sold out" };
  return { when: "-", status: "ask" }; // the estimate could not be loaded
}

async function renderBoard(products) {
  const newest = products.slice(0, 5);
  if (!newest.length) {
    $("boardRows").replaceChildren(h("li", { class: "board__none" }, "Nothing on the stove yet."));
    return;
  }
  const etas = await Promise.all(newest.map((p) => getEta(p.id).catch(() => null)));
  $("boardRows").replaceChildren(...newest.map((product, i) => {
    const { when, status } = readiness(etas[i]);
    return h("li", {}, h("a", {
      class: "board__row",
      href: `${siteUrl("pages/marketplace/product.html")}?id=${encodeURIComponent(product.id)}`,
    },
      h("span", { class: "sr-only" }, `${product.name} by ${product.sellerName}. Ready: ${when}. ${status}.`),
      flap("when", when, 6), flap("what", product.name, 14), flap("who", product.sellerName, 10), flap("status", status, 8)));
  }));
}

/* ---------- categories: finder, marquee, shelf ---------- */

const SHAPES = [
  ["", "150px", "150px", "var(--orange)", "50%"],
  ["shape--pot", "130px", "150px", "var(--terracotta)", "50% 50% 24px 24px / 44% 44% 24px 24px"],
  ["", "100px", "150px", "var(--teal)", "14px"],
  ["shape--jar", "110px", "130px", "var(--butter)", "16px"],
  ["", "140px", "110px", "var(--sage)", "140px 140px 18px 18px / 110px 110px 18px 18px"],
  ["shape--gift", "120px", "120px", "var(--peach)", "12px"],
  ["", "90px", "150px", "var(--chilli)", "45px"],
];

function shelfThing(category, i) {
  const [shape, w, height, colour, radius] = SHAPES[i % SHAPES.length];
  return h("a", {
    class: "thing",
    href: `${siteUrl("pages/marketplace/marketplace.html")}?category_id=${encodeURIComponent(category.id)}`,
    style: `--w:${w};--h:${height};--c:${colour};--br:${radius};--r:${[-3, 2, -1.5, 3][i % 4]}deg;--d:${(i % 5) * 90}ms`,
  }, h("span", { class: `thing__shape ${shape}` }), h("span", { class: "thing__label" }, category.name));
}

function renderCategories(categories) {
  $("statCategories").textContent = categories.length;
  $("finderCategory").append(...categories.map((c) => h("option", { value: c.id }, c.name.toLowerCase())));
  // The list is doubled so the marquee loops without a gap.
  $("marquee").replaceChildren(...[...categories, ...categories].map((c) => h("span", {}, c.name)));
  const half = Math.ceil(categories.length / 2);
  $("shelfTop").replaceChildren(...categories.slice(0, half).map(shelfThing));
  $("shelfBottom").replaceChildren(...categories.slice(half).map((c, i) => shelfThing(c, i + half)));
}

/* ---------- fresh tags ---------- */

function renderFresh(products) {
  const tags = products.slice(0, 6).map((p, i) => productTag(p, i, { onAdd: addToCart }));
  while (tags.length < 3) tags.push(emptyTag(tags.length));
  $("freshTags").replaceChildren(...tags);
}

/* ---------- lane map ---------- */

// Makers work from home, so coordinates are rounded (about 1 km) before use.
const rough = (value) => Math.round(Number(value) * 100) / 100;

function kmBetween(from, to) {
  const east = (to.lng - from.lng) * 111 * Math.cos((from.lat * Math.PI) / 180);
  const north = (to.lat - from.lat) * 111;
  return { east, north, total: Math.hypot(east, north) };
}

async function loadMakers(products) {
  const ids = [...new Set(products.map((p) => p.sellerId))].slice(0, 5);
  const profiles = await Promise.all(ids.map((id) => getSeller(id).catch(() => null)));
  return profiles.filter((s) => s && s.latitude !== null && s.longitude !== null).map((s) => ({
    ...s,
    point: { lat: rough(s.latitude), lng: rough(s.longitude) },
    latest: products.find((p) => p.sellerId === s.id),
  }));
}

function showMaker(maker, here) {
  const km = here && kmBetween(here, maker.point).total;
  $("pinCard").replaceChildren(
    ...[
      here && h("span", { class: "sticker sticker--red" }, km < 1.5 ? "very close" : `about ${Math.round(km)} km`),
      h("h3", {}, maker.businessName),
      maker.reviewCount > 0 && h("p", {}, `★ ${Number(maker.averageRating).toFixed(1)} · ${maker.reviewCount} reviews`),
      maker.latest && h("p", { class: "hand" }, `latest: ${maker.latest.name}`),
      h("a", { class: "btn", href: `${siteUrl("pages/marketplace/seller-store.html")}?id=${encodeURIComponent(maker.id)}` }, "See their tags →"),
    ].filter(Boolean));
}

function drawMap(makers, here) {
  $("here").hidden = !here && makers.length > 0;
  if (!makers.length) {
    $("pinCard").replaceChildren(h("h3", {}, "No makers yet"), h("p", {}, "The first pin on this lane could be yours."));
    return;
  }
  // Centre on the buyer if known, otherwise on the middle of the makers.
  const average = (key) => makers.reduce((sum, m) => sum + m.point[key], 0) / makers.length;
  const centre = here ?? { lat: average("lat"), lng: average("lng") };
  const offsets = makers.map((m) => kmBetween(centre, m.point));
  const scale = Math.max(2, ...offsets.map((o) => Math.max(Math.abs(o.east), Math.abs(o.north))));
  const clamp = (v) => Math.min(88, Math.max(12, v));

  const pins = makers.map((maker, i) => {
    // The small per-pin nudge keeps makers with the same rounded spot apart.
    const x = clamp(50 + (offsets[i].east / scale) * 36 + (i - 2) * 3);
    const y = clamp(52 - (offsets[i].north / scale) * 34 + (i % 2) * 6);
    const pin = h("button", {
      class: "pin", type: "button", "aria-label": maker.businessName, "aria-pressed": String(i === 0),
      style: `left:${x}%;top:${y}%;--d:${i * 120}ms`,
      onClick: () => {
        pins.forEach((p) => p.setAttribute("aria-pressed", String(p === pin)));
        showMaker(maker, here);
      },
    }, h("b", {}, maker.businessName.charAt(0).toUpperCase()));
    return pin;
  });
  $("pins").replaceChildren(...pins);
  showMaker(makers[0], here);
}

async function renderMap(products) {
  const makers = await loadMakers(products);
  drawMap(makers, null);

  const button = $("locate");
  button.addEventListener("click", () => {
    if (!navigator.geolocation) return showToast("Your browser can't share a location.", "error");
    button.disabled = true;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        drawMap(makers, { lat: coords.latitude, lng: coords.longitude });
        button.hidden = true;
      },
      () => {
        button.disabled = false;
        showToast("We couldn't get your location.", "error");
      },
      { timeout: 10000, maximumAge: 300000 });
  });
}

/* ---------- notes: real reviews, or how it works ---------- */

const note = (text, by) => h("figure", { class: "note" }, h("blockquote", {}, text), h("figcaption", {}, by));

async function renderNotes(products) {
  const reviewed = products.filter((p) => p.reviewCount > 0).slice(0, 4);
  const lists = await Promise.all(reviewed.map((p) => getReviews(p.id).catch(() => [])));
  const reviews = lists.flatMap((list, i) => list
    .filter((r) => r.comment)
    .slice(0, 2)
    .map((r) => note(`“${r.comment.slice(0, 140)}${r.comment.length > 140 ? "…" : ""}”`,
      `${r.reviewerName}, ★ ${r.rating} on ${reviewed[i].name}`)));

  const enough = reviews.length >= 3;
  $("notesTitle").textContent = enough ? "Overheard on the lane" : "How the lane works";
  $("notes").replaceChildren(...(enough ? reviews.slice(0, 4) : [
    note("Pick something. One maker per cart, so each order has one pair of hands behind it.", "Step 1"),
    note("Pay online through Razorpay.", "Step 2"),
    note("Follow your order from confirmed to delivered.", "Step 3"),
  ]));
}

/* ---------- motion ---------- */

function setUpMotion() {
  const main = $("main");
  // Page colour follows the section in the middle of the screen.
  const tint = new IntersectionObserver((entries) => entries.forEach((entry) => {
    if (entry.isIntersecting) main.dataset.bg = entry.target.dataset.bg;
  }), { rootMargin: "-50% 0px -50% 0px" });
  document.querySelectorAll("[data-bg]:not(main)").forEach((section) => tint.observe(section));

  const slideIn = new IntersectionObserver((entries) => entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add("is-in");
    slideIn.unobserve(entry.target);
  }), { threshold: 0.3 });
  slideIn.observe($("shelfTop"));
  slideIn.observe($("shelfBottom"));

  if (reducedMotion) return;
  // The marquee speeds up, and reverses, with scrolling.
  let lastY = scrollY;
  let settle;
  addEventListener("scroll", () => {
    const speed = scrollY - lastY;
    lastY = scrollY;
    const rate = Math.sign(speed || 1) * Math.min(6, 1 + Math.abs(speed) / 12);
    const [animation] = $("marquee").getAnimations();
    if (!animation) return;
    animation.playbackRate = rate;
    clearTimeout(settle);
    settle = setTimeout(() => { animation.playbackRate = 1; }, 200);
  }, { passive: true });
}

/* ---------- start ---------- */

function showLoadError(id, message) {
  $(id).replaceChildren(h("div", { class: "state" }, h("p", {}, message),
    h("button", { class: "btn", type: "button", onClick: () => location.reload() }, "Try again")));
}

async function loadCategories() {
  try {
    renderCategories(await getCategories());
  } catch (error) {
    showLoadError("shelfTop", error.message);
  }
}

/** One search feeds the hero, board, fresh tags, map and notes. */
async function loadProducts() {
  let result;
  try {
    result = await searchProducts({ sort: "newest", pageSize: 50 });
  } catch (error) {
    showLoadError("freshTags", error.message);
    $("boardRows").replaceChildren(h("li", { class: "board__none" }, "The board is unavailable."));
    $("pinCard").replaceChildren(h("p", {}, "The map is unavailable."));
    $("locate").hidden = true;
    return renderNotes([]);
  }
  const { items, totalItems } = result;
  $("statProducts").textContent = totalItems;
  renderHero(items);
  renderFresh(items);
  await Promise.all([renderBoard(items), renderMap(items), renderNotes(items)]);
}

renderHeader();
renderFooter();
if (getRole() === "SELLER") {
  $("sellLink").href = siteUrl("pages/seller/product-form.html");
  $("sellLink").textContent = "Pin a new tag →";
}
setUpMotion();
loadCategories();
loadProducts();