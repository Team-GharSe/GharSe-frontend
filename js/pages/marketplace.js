import { h } from "../core/dom.js";
import { getCategories, searchProducts } from "../services/productService.js";
import { renderHeader } from "../ui/header.js";
import { renderFooter } from "../ui/footer.js";
import { productTag } from "../ui/tag.js";
import { addToCart } from "../ui/addToCart.js";
import { showToast } from "../ui/toast.js";

const PAGE_SIZE = 12;
const SORTS = ["recommended", "newest", "price_asc", "price_desc"];
const SEARCH_DELAY_MS = 350;
const $ = (id) => document.getElementById(id);

const state = { q: "", categoryId: "", sort: "recommended", minPrice: "", maxPrice: "", near: null, radiusKm: 10, page: 1 };
let latestRequest = 0; // ignores answers that arrive out of order
let typingTimer;

/* ---------- address bar <-> state ---------- */

const cleanNumber = (value) => {
  const n = Number(value);
  return value !== null && value !== "" && Number.isFinite(n) && n >= 0 ? String(n) : "";
};

function readUrl() {
  const params = new URLSearchParams(location.search);
  state.q = (params.get("q") ?? "").trim();
  state.categoryId = params.get("category_id") ?? "";
  state.sort = SORTS.includes(params.get("sort")) ? params.get("sort") : "recommended";
  state.minPrice = cleanNumber(params.get("min_price"));
  state.maxPrice = cleanNumber(params.get("max_price"));
  const radius = Number(params.get("radius_km"));
  if (radius >= 2 && radius <= 20) state.radiusKm = Math.round(radius);
  state.page = Math.max(1, parseInt(params.get("page"), 10) || 1);
  return params.get("near") === "1"; // asked for "near me" from the home page
}

function writeUrl() {
  const params = new URLSearchParams();
  if (state.q) params.set("q", state.q);
  if (state.categoryId) params.set("category_id", state.categoryId);
  if (state.sort !== "recommended") params.set("sort", state.sort);
  if (state.minPrice !== "") params.set("min_price", state.minPrice);
  if (state.maxPrice !== "") params.set("max_price", state.maxPrice);
  if (state.near) { params.set("near", "1"); params.set("radius_km", state.radiusKm); }
  if (state.page > 1) params.set("page", state.page);
  const query = params.toString();
  history.replaceState(null, "", location.pathname + (query ? `?${query}` : ""));
}

/* ---------- controls ---------- */

function syncControls() {
  $("q").value = state.q;
  $("sort").value = state.sort;
  $("minPrice").value = state.minPrice;
  $("maxPrice").value = state.maxPrice;
  $("radius").value = state.radiusKm;
  $("radiusOut").textContent = `${state.radiusKm} km`;
  $("nearBtn").setAttribute("aria-pressed", String(Boolean(state.near)));
  $("radiusLabel").hidden = !state.near;
  document.querySelectorAll("#chips .chip").forEach((chip) =>
    chip.setAttribute("aria-pressed", String(chip.dataset.id === state.categoryId)));
}

function renderChips(categories) {
  const chip = (id, label) => h("button", {
    class: "chip", type: "button", "data-id": id, "aria-pressed": "false",
    onClick: () => { state.categoryId = id; state.page = 1; syncControls(); search(); },
  }, label);
  $("chips").replaceChildren(chip("", "Everything"), ...categories.map((c) => chip(String(c.id), c.name)));
  // A category id the API doesn't know is dropped.
  if (state.categoryId && !categories.some((c) => String(c.id) === state.categoryId)) state.categoryId = "";
}

function onFilterInput(debounce) {
  state.q = $("q").value.trim();
  state.sort = $("sort").value;
  state.minPrice = cleanNumber($("minPrice").value);
  state.maxPrice = cleanNumber($("maxPrice").value);
  state.page = 1;
  clearTimeout(typingTimer);
  if (debounce) typingTimer = setTimeout(search, SEARCH_DELAY_MS);
  else search();
}

function clearFilters() {
  clearTimeout(typingTimer);
  Object.assign(state, { q: "", categoryId: "", sort: "recommended", minPrice: "", maxPrice: "", near: null, page: 1 });
  syncControls();
  search();
}

/* ---------- near me ---------- */

function toggleNear() {
  if (state.near) {
    state.near = null;
    state.page = 1;
    syncControls();
    return search();
  }
  if (!navigator.geolocation) return showToast("Your browser can't share a location.", "error");
  const button = $("nearBtn");
  button.disabled = true;
  button.textContent = "Locating…";
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      state.near = { lat: Number(coords.latitude.toFixed(5)), lng: Number(coords.longitude.toFixed(5)) };
      state.page = 1;
      done();
      search();
    },
    (error) => {
      done();
      showToast(error.code === 1
        ? "Location permission was denied. Allow it in your browser to find makers near you."
        : error.code === 3 ? "Finding your location took too long. Please try again." : "We couldn't get your location.", "error");
      search();
    },
    { timeout: 10000, maximumAge: 300000 });
  function done() {
    button.disabled = false;
    button.textContent = "Near me";
    syncControls();
  }
}

/* ---------- search and render ---------- */

function problem() {
  if (state.minPrice !== "" && state.maxPrice !== "" && Number(state.minPrice) > Number(state.maxPrice)) {
    return "The minimum price can't be higher than the maximum price.";
  }
  return "";
}

async function search() {
  const message = problem();
  $("filterError").textContent = message;
  $("filterError").hidden = !message;
  if (message) return;

  writeUrl();
  const request = ++latestRequest;
  setLoading(true);
  let result;
  try {
    result = await searchProducts({
      q: state.q, categoryId: state.categoryId, minPrice: state.minPrice, maxPrice: state.maxPrice,
      lat: state.near?.lat, lng: state.near?.lng, radiusKm: state.near ? state.radiusKm : "",
      sort: state.sort === "recommended" ? "" : state.sort, // the server's default
      page: state.page, pageSize: PAGE_SIZE,
    });
  } catch (error) {
    if (request !== latestRequest) return;
    setLoading(false);
    return showState("We couldn't load products", error.message, "Try again", search);
  }
  if (request !== latestRequest) return;
  setLoading(false);

  // Asked for a page past the end (an old link, or the filters shrank the list).
  if (!result.items.length && state.page > result.totalPages) {
    state.page = result.totalPages;
    return search();
  }
  render(result);
}

function setLoading(on) {
  $("tags").classList.toggle("is-loading", on);
  $("tags").setAttribute("aria-busy", String(on));
  if (on && !$("tags").children.length) $("count").textContent = "pinning tags up…";
}

function showState(title, text, buttonLabel, onClick) {
  $("count").textContent = "";
  $("tags").replaceChildren();
  $("pager").hidden = true;
  $("status").replaceChildren(h("div", { class: "state" },
    h("h2", {}, title), h("p", {}, text), h("button", { class: "btn", type: "button", onClick }, buttonLabel)));
}

function render(result) {
  $("status").replaceChildren();
  if (!result.items.length) {
    return showState("Nothing pinned here yet.", "Try a different search, or remove some filters.", "Clear filters", clearFilters);
  }
  const first = (result.page - 1) * result.pageSize + 1;
  const last = first + result.items.length - 1;
  $("count").textContent = `Showing ${first}–${last} of ${result.totalItems} ${result.totalItems === 1 ? "tag" : "tags"}` +
    (state.near && state.sort === "recommended" ? ", nearest first" : "");
  $("tags").replaceChildren(...result.items.map((product, i) => productTag(product, i, { onAdd: addToCart })));
  renderPager(result);
}

function renderPager({ page, totalPages }) {
  $("pager").hidden = totalPages <= 1;
  if (totalPages <= 1) return;
  const go = (target) => () => {
    state.page = target;
    search();
    $("results").scrollIntoView({ block: "start" });
  };
  $("pager").replaceChildren(
    h("button", { class: "btn btn--paper", type: "button", disabled: page <= 1, onClick: go(page - 1) }, "← Previous"),
    h("span", {}, `Page ${page} of ${totalPages}`),
    h("button", { class: "btn btn--paper", type: "button", disabled: page >= totalPages, onClick: go(page + 1) }, "Next →"));
}

/* ---------- start ---------- */

async function start() {
  renderHeader();
  renderFooter();
  const wantsNear = readUrl();

  $("filters").addEventListener("submit", (e) => e.preventDefault());
  $("q").addEventListener("input", () => onFilterInput(true));
  $("minPrice").addEventListener("input", () => onFilterInput(true));
  $("maxPrice").addEventListener("input", () => onFilterInput(true));
  $("sort").addEventListener("change", () => onFilterInput(false));
  $("nearBtn").addEventListener("click", toggleNear);
  $("clear").addEventListener("click", clearFilters);
  $("radius").addEventListener("input", () => { $("radiusOut").textContent = `${$("radius").value} km`; });
  $("radius").addEventListener("change", () => {
    state.radiusKm = Number($("radius").value);
    state.page = 1;
    search();
  });
  // Stops the mouse wheel from changing a focused number box.
  document.addEventListener("wheel", (e) => {
    if (e.target instanceof HTMLInputElement && e.target.type === "number" && e.target === document.activeElement) e.preventDefault();
  }, { passive: false });

  try {
    renderChips(await getCategories());
  } catch {
    renderChips([]); // search still works without the chips
  }
  syncControls();
  if (wantsNear) toggleNear(); // searches once the location is known, or fails and searches anyway
  else search();
}

start();