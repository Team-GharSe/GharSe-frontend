import { h } from "../core/dom.js";
import { isLoggedIn, siteUrl } from "../core/auth.js";
import { formatCurrency, formatDate } from "../core/format.js";
import { clearCart, getCart, removeItem, updateQuantity } from "../services/cartService.js";
import { renderHeader, refreshCartCount } from "../ui/header.js";
import { renderFooter } from "../ui/footer.js";
import { showModal } from "../ui/modal.js";
import { showToast } from "../ui/toast.js";

const MAX_QUANTITY = 1000; // the server's limit
const root = document.querySelector("#cart .wrap");
let cart = null;
let busy = false;

/* ---------- states ---------- */

function showState(title, text, ...actions) {
  root.replaceChildren(h("div", { class: "state" }, h("h2", {}, title), h("p", {}, text), actions));
}

const browseLink = () => h("a", { class: "btn", href: siteUrl("pages/marketplace/marketplace.html") }, "Browse the wall");

/* ---------- changes (one at a time) ---------- */

async function change(work, doneMessage) {
  if (busy) return;
  busy = true;
  document.querySelector(".receipt")?.classList.add("is-busy");
  try {
    cart = await work();
    if (doneMessage) showToast(doneMessage, "success");
    refreshCartCount();
  } catch (error) {
    showToast(error.message, "error");
  } finally {
    busy = false;
    render(); // always redraw, so a failed change puts the old number back
  }
}

function setQuantity(line, value) {
  const quantity = Math.floor(Number(value));
  if (!Number.isFinite(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    showToast(`Choose between 1 and ${MAX_QUANTITY}. To drop the item, use remove.`, "error");
    return render();
  }
  if (quantity !== line.quantity) change(() => updateQuantity(line.productId, quantity));
}

function confirmClear() {
  showModal({
    title: "Empty the cart?",
    message: "Everything on this receipt will be removed.",
    actions: [
      { label: "Yes, empty it", onClick: () => change(clearCart, "Cart emptied.") },
      { label: "Keep it" },
    ],
  });
}

/* ---------- drawing ---------- */

function lineRow(line) {
  const gone = !line.available;
  const input = h("input", { type: "number", min: "1", max: String(MAX_QUANTITY), value: String(line.quantity), disabled: gone, "aria-label": `Quantity of ${line.name}` });
  input.addEventListener("change", () => setQuantity(line, input.value));
  input.addEventListener("wheel", (e) => { if (document.activeElement === input) e.preventDefault(); }, { passive: false });
  const ready = formatDate(line.estimatedReadyDate);

  return h("li", { class: `line${gone ? " is-gone" : ""}` },
    h("div", { class: "line__name" },
      h("span", {}, line.name),
      h("small", {}, `${formatCurrency(line.unitPrice)} each`),
      ready && h("small", {}, `ready by about ${ready}`),
      gone && h("small", { class: "line__warn" }, "No longer available. Remove it to check out.")),
    h("div", { class: "qty", role: "group", "aria-label": `Quantity for ${line.name}` },
      h("button", { type: "button", "aria-label": "One fewer", disabled: gone || line.quantity <= 1, onClick: () => setQuantity(line, line.quantity - 1) }, "−"),
      input,
      h("button", { type: "button", "aria-label": "One more", disabled: gone || line.quantity >= MAX_QUANTITY, onClick: () => setQuantity(line, line.quantity + 1) }, "+")),
    h("span", { class: "line__price" }, formatCurrency(line.lineTotal)),
    h("button", { class: "line__remove", type: "button", onClick: () => change(() => removeItem(line.productId), "Item removed.") }, "remove"));
}

function render() {
  if (!cart || !cart.items.length) {
    return showState("Nothing on the receipt yet.", "Find something you like on the wall.", browseLink());
  }
  const blocked = cart.items.some((line) => !line.available); // GH-FE-002
  root.replaceChildren(
    h("p", { class: "hand cart__hand" }, "(your till receipt)"),
    h("section", { class: "receipt", "aria-labelledby": "cartTitle" },
      h("h1", { id: "cartTitle" }, "Your cart"),
      cart.sellerName && h("p", { class: "receipt__from" }, `From ${cart.sellerName}. One maker per cart.`),
      h("hr"),
      h("ul", { "aria-label": "Items in your cart" }, cart.items.map(lineRow)),
      h("hr"),
      h("div", { class: "sum" }, h("span", {}, "Subtotal"), h("span", {}, formatCurrency(cart.subtotal))),
      h("p", { class: "receipt__fine" }, "Delivery and payment are confirmed at checkout."),
      blocked && h("p", { class: "receipt__warn", role: "alert" }, "Remove the unavailable items to continue."),
      blocked
        ? h("button", { class: "btn", type: "button", disabled: true }, "Check out")
        : h("a", { class: "btn", href: siteUrl("pages/marketplace/checkout.html") }, "Check out"),
      h("button", { class: "btn btn--paper", type: "button", onClick: confirmClear }, "Empty cart")));
}

/* ---------- start ---------- */

async function load() {
  showState("Loading your cart…", "One moment.");
  try {
    cart = await getCart();
  } catch (error) {
    if (error.status === 401) return showSignedOut();
    return showState("We couldn't load your cart", error.message,
      h("button", { class: "btn", type: "button", onClick: load }, "Try again"));
  }
  render();
}

function showSignedOut() {
  showState("Log in to see your cart", "Your cart is saved to your account.",
    h("a", { class: "btn", href: siteUrl("pages/auth/login.html") }, "Log in"));
}

renderHeader();
renderFooter();
if (isLoggedIn()) load();
else showSignedOut();