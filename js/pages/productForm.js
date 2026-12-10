import { h } from "../core/dom.js";
import { siteUrl } from "../core/auth.js";
import { checkAccess } from "../core/guard.js";
import { compressImage } from "../core/image.js";
import { getCategories } from "../services/productService.js";
import { createProduct, getMyProducts, removePhoto, updateProduct, uploadPhotos } from "../services/sellerProductService.js";
import { renderHeader } from "../ui/header.js";
import { renderFooter } from "../ui/footer.js";
import { showModal } from "../ui/modal.js";
import { showToast } from "../ui/toast.js";

const root = document.querySelector("#seller .wrap");
const params = new URLSearchParams(location.search);
const editId = params.get("id");
const MAX_PHOTOS = 3;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const UNITS = [["1", "Minutes"], ["60", "Hours"], ["1440", "Days"]];

let product = null; // the listing being edited, if any
let photos = [];
let saving = false;
let uploading = false;

function showState(title, text, ...actions) {
  root.replaceChildren(h("div", { class: "state" }, h("h2", {}, title), h("p", {}, text), actions));
}

const num = (text) => {
  const t = String(text).trim();
  const n = Number(t);
  return t === "" || Number.isNaN(n) ? null : n;
};

/** 120 -> {amount: 2, unit: "60"}, 1440 -> {amount: 1, unit: "1440"}. */
function splitMinutes(total) {
  if (!total) return { amount: "", unit: "1" };
  if (total % 1440 === 0) return { amount: total / 1440, unit: "1440" };
  if (total % 60 === 0) return { amount: total / 60, unit: "60" };
  return { amount: total, unit: "1" };
}

function build(categories) {
  const errors = {}; // field key -> error element
  const fields = {};
  const err = (key) => (errors[key] = h("span", { class: "err", role: "alert" }));
  const input = (key, props) => (fields[key] = h("input", { class: "input", id: key, name: key, ...props }));
  const labelled = (key, text, control) => h("label", { class: "field", for: key }, text, control, err(key));

  const name = input("name", { type: "text", maxlength: "150", placeholder: "For example, Mango pickle, 500 g" });
  const description = (fields.description = h("textarea", { class: "input", id: "description", name: "description", maxlength: "5000", placeholder: "What is it made from? How is it made?" }));
  const price = input("price", { type: "number", min: "0.01", step: "0.01", placeholder: "0.00", inputmode: "decimal" });
  const category = (fields.categoryId = h("select", { class: "input", id: "categoryId", name: "categoryId" },
    h("option", { value: "" }, "Choose a category"), categories.map((c) => h("option", { value: String(c.id) }, c.name))));

  const radio = (value, title, hint) => h("label", { class: "choice" }, h("input", { type: "radio", name: "fulfilmentType", value }), h("span", {}, title, h("small", {}, hint)));
  const readyRadio = radio("READY_STOCK", "Ready stock", "Made already, a set number in stock");
  const madeRadio = radio("MADE_TO_ORDER", "Made to order", "Made after someone orders");
  const types = [readyRadio, madeRadio];

  const stock = input("inventoryQty", { type: "number", min: "0", step: "1", placeholder: "0" });
  const time = input("productionTime", { type: "number", min: "1", step: "1", placeholder: "2" });
  const unit = (fields.productionTimeUnit = h("select", { class: "input", id: "productionTimeUnit", "aria-label": "Time unit" }, UNITS.map(([v, l]) => h("option", { value: v }, l))));
  const stockRow = h("div", { hidden: true }, labelled("inventoryQty", "Items in stock", stock));
  const madeRow = h("div", { hidden: true }, h("label", { class: "field", for: "productionTime" }, "Time needed to make one unit", h("span", { class: "pair" }, time, unit), err("productionTime")));

  const self = h("input", { type: "checkbox", id: "supportsSelfDelivery" });
  const pickup = h("input", { type: "checkbox", id: "supportsPickup" });
  const postal = h("input", { type: "checkbox", id: "supportsPostal" });
  const radius = input("deliveryRadiusKm", { type: "number", min: "0.1", step: "0.1", placeholder: "5", inputmode: "decimal" });
  const radiusRow = h("div", { hidden: true }, labelled("deliveryRadiusKm", "Delivery radius (km)", radius));
  const check = (control, title) => h("label", { class: "choice" }, control, h("span", {}, title));

  const selectedType = () => types.map((t) => t.querySelector("input")).find((r) => r.checked)?.value ?? "";
  const sync = () => {
    stockRow.hidden = selectedType() !== "READY_STOCK";
    madeRow.hidden = selectedType() !== "MADE_TO_ORDER";
    radiusRow.hidden = !self.checked;
  };
  types.forEach((t) => t.querySelector("input").addEventListener("change", sync));
  self.addEventListener("change", sync);

  const formError = h("p", { class: "formerr", role: "alert", hidden: true });
  const submit = h("button", { class: "btn", type: "submit" }, editId ? "Save changes" : "Save product");
  const form = h("form", { novalidate: true },
    formError,
    labelled("name", "Product name", name),
    labelled("description", "Description", description),
    labelled("price", "Price (₹)", price),
    labelled("categoryId", "Category", category),
    h("fieldset", { class: "set" }, h("legend", {}, "How is it fulfilled?"), readyRadio, madeRadio, err("fulfilmentType"), stockRow, madeRow),
    h("fieldset", { class: "set" }, h("legend", {}, "How can buyers get it?"),
      check(self, "I deliver it myself"), check(pickup, "Buyers pick it up"), check(postal, "I send it by post"), radiusRow),
    h("div", { class: "actions" }, submit, h("a", { class: "btn btn--paper", href: "products.html" }, "Cancel")));

  form.addEventListener("input", (e) => clearError(e.target.name || e.target.id));
  form.addEventListener("change", (e) => clearError(e.target.name || e.target.id));
  function clearError(key) {
    errors[key] && (errors[key].textContent = "");
    fields[key]?.removeAttribute("aria-invalid");
  }

  /** The body the server expects. Empty number inputs become null. */
  function read() {
    const type = selectedType();
    const amount = num(time.value);
    const selfDelivery = self.checked;
    return {
      name: name.value.trim(),
      description: description.value.trim(),
      price: num(price.value),
      categoryId: num(category.value),
      fulfilmentType: type || null,
      inventoryQty: type === "READY_STOCK" && num(stock.value) !== null ? Math.trunc(num(stock.value)) : null,
      productionTimeMinutesPerUnit: type === "MADE_TO_ORDER" && amount !== null ? Math.round(amount * Number(unit.value)) : null,
      supportsSelfDelivery: selfDelivery,
      supportsPickup: pickup.checked,
      supportsPostal: postal.checked,
      deliveryRadiusKm: selfDelivery ? num(radius.value) : null,
    };
  }

  /** Mirrors the server's rules, so mistakes show next to the field. The server still decides. */
  function validate(p) {
    const found = {};
    if (!p.name) found.name = "Enter a product name.";
    if (p.price === null || !(p.price >= 0.01)) found.price = "Enter a price of at least ₹0.01.";
    if (p.categoryId === null) found.categoryId = "Choose a category.";
    if (!p.fulfilmentType) found.fulfilmentType = "Choose how this product is fulfilled.";
    else if (p.fulfilmentType === "READY_STOCK" && (p.inventoryQty === null || p.inventoryQty < 0)) found.inventoryQty = "Enter how many are in stock (0 or more).";
    else if (p.fulfilmentType === "MADE_TO_ORDER" && !(p.productionTimeMinutesPerUnit >= 1)) found.productionTime = "Enter a whole time of at least 1 minute.";
    if (p.supportsSelfDelivery && !(p.deliveryRadiusKm >= 0.1)) found.deliveryRadiusKm = "Enter a delivery radius of at least 0.1 km.";
    return found;
  }

  function fill(p) {
    name.value = p.name;
    description.value = p.description;
    price.value = p.price;
    category.value = p.categoryId === null ? "" : String(p.categoryId);
    types.forEach((t) => { const r = t.querySelector("input"); r.checked = r.value === p.fulfilmentType; });
    stock.value = p.inventoryQty ?? "";
    const split = splitMinutes(p.minutesPerUnit);
    time.value = split.amount;
    unit.value = split.unit;
    self.checked = p.supportsSelfDelivery;
    pickup.checked = p.supportsPickup;
    postal.checked = p.supportsPostal;
    radius.value = p.deliveryRadiusKm ?? "";
    sync();
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (saving) return;
    Object.values(errors).forEach((el) => { el.textContent = ""; });
    form.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
    formError.hidden = true;
    const payload = read();
    const found = validate(payload);
    if (Object.keys(found).length) {
      for (const [key, message] of Object.entries(found)) {
        errors[key].textContent = message;
        fields[key]?.setAttribute("aria-invalid", "true");
      }
      formError.textContent = "Please fix the marked fields.";
      formError.hidden = false;
      return form.querySelector('[aria-invalid="true"]')?.focus();
    }
    saving = true;
    submit.disabled = true;
    submit.textContent = "Saving…";
    try {
      if (editId) {
        await updateProduct(editId, payload);
        location.href = siteUrl("pages/seller/products.html");
      } else {
        const created = await createProduct(payload);
        // Stay in edit mode so photos can be added straight away.
        location.href = siteUrl(`pages/seller/product-form.html?id=${encodeURIComponent(created.id)}&saved=1`);
      }
    } catch (error) {
      saving = false;
      submit.disabled = false;
      submit.textContent = editId ? "Save changes" : "Save product";
      formError.textContent = error.message; // the server sends one combined message
      formError.hidden = false;
    }
  });

  return { form, fill };
}

/* ---------- photos ---------- */

function photoCard() {
  const grid = h("div", { class: "photos" });
  const error = h("p", { class: "err", role: "alert" });
  const pick = h("input", { type: "file", accept: PHOTO_TYPES.join(","), multiple: true, hidden: true });
  const add = h("label", { class: "btn btn--paper" }, "Add photos", pick);

  const draw = () => {
    pick.disabled = uploading || photos.length >= MAX_PHOTOS;
    add.setAttribute("aria-disabled", String(pick.disabled));
    grid.replaceChildren(...(photos.length ? photos.map((photo) => h("div", { class: "photo" },
      h("img", { src: photo.url, alt: "Product photo" }),
      h("button", { type: "button", onClick: () => confirmRemovePhoto(photo) }, "Remove"))) : [h("p", {}, "No photos yet.")]));
  };

  function confirmRemovePhoto(photo) {
    showModal({
      title: "Remove this photo?",
      message: "It will no longer show on your product.",
      actions: [{ label: "Yes, remove it", onClick: async () => {
        error.textContent = "";
        try {
          photos = (await removePhoto(editId, photo.id)).photos;
          showToast("Photo removed.", "success");
        } catch (err) { error.textContent = err.message; }
        draw();
      } }, { label: "Keep it" }],
    });
  }

  pick.addEventListener("change", async () => {
    const files = [...pick.files];
    pick.value = "";
    if (!files.length || uploading) return;
    if (photos.length + files.length > MAX_PHOTOS) return (error.textContent = `A product can have at most ${MAX_PHOTOS} photos. You have ${photos.length} already.`);
    if (files.some((f) => !PHOTO_TYPES.includes(f.type))) return (error.textContent = "Photos must be JPEG, PNG or WebP.");
    if (files.some((f) => f.size > MAX_PHOTO_BYTES)) return (error.textContent = "Each photo must be 5 MB or smaller.");
    error.textContent = "";
    uploading = true;
    draw();
    try {
      const ready = await Promise.all(files.map((f) => compressImage(f)));
      photos = (await uploadPhotos(editId, ready)).photos;
      showToast("Photos added.", "success");
    } catch (err) {
      error.textContent = err.message;
    } finally {
      uploading = false;
      draw();
    }
  });

  draw();
  return h("section", { class: "formcard", "aria-labelledby": "ph" },
    h("h2", { id: "ph" }, "Photos"),
    h("p", { class: "panel__sub" }, `Up to ${MAX_PHOTOS}. JPEG, PNG or WebP, 5 MB or smaller each.`),
    grid, error, add);
}

/* ---------- start ---------- */

async function load() {
  showState("Loading…", "One moment.");
  let categories;
  try {
    categories = await getCategories();
    if (editId) {
      product = (await getMyProducts()).find((p) => String(p.id) === String(editId)) ?? null;
      if (!product) return showState("We couldn't find that product", "It isn't in your store.", h("a", { class: "btn", href: "products.html" }, "Your products"));
    }
  } catch (error) {
    return showState("We couldn't load the form", error.message, h("button", { class: "btn", type: "button", onClick: load }, "Try again"));
  }
  const { form, fill } = build(categories);
  if (product) { fill(product); photos = product.photos; }
  root.replaceChildren(
    h("h1", {}, editId ? "Edit product" : "Add product"),
    h("p", { class: "hand seller__hand" }, editId ? "(change anything, then save)" : "(tell buyers what you make)"),
    h("section", { class: "formcard", "aria-label": "Product details" }, form),
    editId ? photoCard() : h("section", { class: "formcard" }, h("h2", {}, "Photos"), h("p", {}, "Save the product first, then you can add photos.")));
  if (params.get("saved") === "1") showToast("Product saved. You can add photos now.", "success");
}

renderHeader();
renderFooter();
const access = checkAccess("SELLER");
if (access === "ok") load();
else if (access === "guest") showState("Log in first", "This area is for sellers.", h("a", { class: "btn", href: siteUrl("pages/auth/login.html") }, "Log in"));
else showState("This area is for sellers", "Open a store to list products.", h("a", { class: "btn", href: siteUrl("pages/seller/onboarding.html") }, "Open a store"));