import { h } from "../core/dom.js";
import { getRole, isLoggedIn, siteUrl } from "../core/auth.js";
import { getPosition } from "../core/geo.js";
import { createStore } from "../services/sellerService.js";
import { renderHeader } from "../ui/header.js";
import { renderFooter } from "../ui/footer.js";
import { showToast } from "../ui/toast.js";

const root = document.querySelector("#seller .wrap");
const STEPS = ["Name", "Location", "Check"];
let step = 0;
let busy = false;

const name = h("input", { class: "input", id: "bname", type: "text", maxlength: "150", required: true, autocomplete: "organization", placeholder: "Anita's Kitchen" });
const lat = h("input", { class: "input", id: "lat", type: "text", inputmode: "decimal", placeholder: "19.076000" });
const lng = h("input", { class: "input", id: "lng", type: "text", inputmode: "decimal", placeholder: "72.877700" });
const locateStatus = h("p", { class: "setup__status", role: "status" });
const error = h("p", { class: "setup__error", role: "alert", hidden: true });
const reviewBox = h("div", { class: "review" });
const heading = h("h1", { id: "ot" });
const lead = h("p", {});
const stepList = h("ol", { class: "steps", "aria-label": "Progress" }, STEPS.map((label) => h("li", {}, label)));
const back = h("button", { class: "btn btn--paper", type: "button" }, "Back");
const next = h("button", { class: "btn", type: "submit" });

/** { lat, lng } rounded to the 6 decimals the database keeps, or null (and shows why). */
function readCoords() {
  const latText = lat.value.trim();
  const lngText = lng.value.trim();
  const la = Number(latText);
  const ln = Number(lngText);
  if (!latText || !lngText || !Number.isFinite(la) || !Number.isFinite(ln)) {
    show("Please share your location or enter both latitude and longitude.");
    return null;
  }
  if (la < -90 || la > 90 || ln < -180 || ln > 180) {
    show("Those coordinates are out of range. Latitude is between -90 and 90, longitude between -180 and 180.");
    return null;
  }
  return { lat: Number(la.toFixed(6)), lng: Number(ln.toFixed(6)) };
}

function show(message) {
  error.textContent = message || "";
  error.hidden = !message;
}

async function locate(button) {
  button.disabled = true;
  locateStatus.textContent = "Finding your location…";
  try {
    const pos = await getPosition();
    lat.value = pos.lat.toFixed(6);
    lng.value = pos.lng.toFixed(6);
    locateStatus.textContent = "Location captured. You can adjust the numbers if needed.";
  } catch (err) {
    locateStatus.textContent = `${err.message} Enter it by hand instead.`;
  } finally {
    button.disabled = false;
  }
}

function go(to) {
  step = to;
  show("");
  const panes = [
    [h("label", { class: "field", for: "bname" }, "Business name", name)],
    [h("button", { class: "btn btn--paper", type: "button", onClick: (e) => locate(e.currentTarget) }, "Use my current location"),
      locateStatus,
      h("div", { class: "setup__pair" },
        h("label", { class: "field", for: "lat" }, "Latitude", lat),
        h("label", { class: "field", for: "lng" }, "Longitude", lng))],
    [reviewBox],
  ];
  const titles = [
    ["What's your store called?", "This is the name buyers see on your tags."],
    ["Where do you cook?", "Pick the spot buyers should collect from, or a nearby corner. It sets your place on the map."],
    ["Ready to open?", "Check these, then open your store."],
  ];
  heading.textContent = titles[step][0];
  lead.textContent = titles[step][1];
  if (step === 2) {
    const c = readCoords();
    reviewBox.replaceChildren(h("span", {}, `Store: ${name.value.trim()}`), h("span", {}, `Latitude: ${c?.lat ?? "-"}`), h("span", {}, `Longitude: ${c?.lng ?? "-"}`));
  }
  [...stepList.children].forEach((li, i) => {
    li.classList.toggle("is-done", i < step);
    if (i === step) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
  });
  back.hidden = step === 0;
  next.textContent = step === 2 ? "Open my store" : "Continue";
  form.replaceChildren(error, ...panes[step], h("div", { class: "setup__actions" }, back, next));
  (form.querySelector("input") || next).focus();
}

const form = h("form", { novalidate: true });
back.addEventListener("click", () => go(step - 1));
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy) return;
  if (step === 0) {
    if (name.value.trim().length < 2) return show("Please enter your business name (at least 2 characters).");
    return go(1);
  }
  if (step === 1) return readCoords() && go(2);
  const c = readCoords();
  if (!c) return go(1);
  busy = true;
  next.disabled = true;
  next.textContent = "Opening your store…";
  try {
    await createStore({ businessName: name.value.trim(), latitude: c.lat, longitude: c.lng });
    showToast("Your store is ready.", "success");
    location.href = siteUrl("pages/seller/dashboard.html");
  } catch (err) {
    busy = false;
    next.disabled = false;
    next.textContent = "Open my store";
    show(err.message);
  }
});

renderHeader();
renderFooter();
if (!isLoggedIn()) {
  root.replaceChildren(h("div", { class: "state" }, h("h2", {}, "Log in to open a store"), h("p", {}, "Create an account first, then set up your store."),
    h("a", { class: "btn", href: siteUrl("pages/auth/signup.html?role=seller") }, "Create an account")));
} else if (getRole() === "SELLER") {
  location.replace(siteUrl("pages/seller/dashboard.html"));
} else {
  root.replaceChildren(h("section", { class: "setup", "aria-labelledby": "ot" }, stepList, heading, lead, form));
  go(0);
}