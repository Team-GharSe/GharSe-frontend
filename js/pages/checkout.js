import { h } from "../core/dom.js";
import { isLoggedIn, siteUrl } from "../core/auth.js";
import { formatCurrency } from "../core/format.js";
import { getCart } from "../services/cartService.js";
import { getPaymentStatus, initiateCheckout } from "../services/checkoutService.js";
import { renderHeader, refreshCartCount } from "../ui/header.js";
import { renderFooter } from "../ui/footer.js";

/*
 * Flow: cart (server totals, display only) -> choose mode/address ->
 * POST /checkout/initiate -> Razorpay -> poll the payment status.
 * Razorpay's own success callback is NEVER trusted: only the poll
 * decides when the order exists.
 */
const POLL_INTERVAL_MS = 2000;
const POLL_ATTEMPTS = 30; // about one minute
const root = document.querySelector("#checkout .wrap");
let cart = null;
let busy = false;
let errorBox = null;
let payButton = null;

const MODES = [
  { value: "SELF_DELIVERY", label: "Delivered by the maker", needsAddress: true },
  { value: "PICKUP", label: "I'll pick it up", needsAddress: false },
  { value: "POSTAL", label: "Sent by post", needsAddress: true },
];

function showState(title, text, ...actions) {
  root.replaceChildren(h("div", { class: "state" }, h("h2", {}, title), h("p", {}, text), actions));
}

/* ---------- form ---------- */

function render() {
  const unavailable = cart.items.some((line) => !line.available); // GH-FE-002
  const form = h("form", { novalidate: true });
  const address = h("textarea", { class: "input", id: "address", name: "address", rows: "3", maxlength: "255", autocomplete: "street-address" });
  const addressError = h("p", { class: "pay__error", role: "alert", hidden: true });
  const addressField = h("label", { class: "field", for: "address" }, "Delivery address", address, addressError);
  errorBox = h("p", { class: "pay__error", role: "alert", hidden: true });
  payButton = h("button", { class: "btn", type: "submit", disabled: unavailable }, "Pay now");

  const modeInputs = MODES.map((m, i) => h("input", { type: "radio", name: "mode", value: m.value, checked: i === 0 }));
  const selected = () => MODES.find((m) => m.value === form.querySelector('input[name="mode"]:checked').value);
  const syncAddress = () => { addressField.hidden = !selected().needsAddress; };
  modeInputs.forEach((input) => input.addEventListener("change", syncAddress));

  form.append(
    h("fieldset", { class: "modes" },
      h("legend", { class: "sr-only" }, "How would you like to receive it?"),
      MODES.map((m, i) => h("label", { class: "mode" }, modeInputs[i], m.label))),
    addressField,
    errorBox,
    payButton);
  syncAddress();
  address.addEventListener("input", () => { addressError.hidden = true; });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (busy) return;
    const mode = selected();
    const text = address.value.trim();
    addressError.hidden = true;
    if (mode.needsAddress && !text) {
      addressError.textContent = "Enter an address, or choose pickup.";
      addressError.hidden = false;
      return address.focus();
    }
    startPayment(mode.value, mode.needsAddress ? text : "");
  });

  root.replaceChildren(
    h("p", { class: "hand cart__hand" }, "(almost there)"),
    h("section", { class: "receipt pay", "aria-labelledby": "payTitle" },
      h("h1", { id: "payTitle" }, "Checkout"),
      cart.sellerName && h("p", { class: "receipt__from" }, `From ${cart.sellerName}`),
      h("hr"),
      h("ul", { "aria-label": "Order summary" }, cart.items.map((line) =>
        h("li", { class: "item" }, h("span", {}, `${line.name} × ${line.quantity}`), h("strong", {}, formatCurrency(line.lineTotal))))),
      h("hr"),
      h("div", { class: "sum" }, h("span", {}, "Subtotal"), h("span", {}, formatCurrency(cart.subtotal))),
      h("p", { class: "receipt__fine" }, "The final amount is confirmed by the payment provider."),
      unavailable && h("p", { class: "receipt__warn", role: "alert" },
        "An item in your cart is no longer available. ", h("a", { href: siteUrl("pages/marketplace/cart.html") }, "Fix your cart"), " to continue.")),
    h("section", { class: "receipt pay" }, h("h2", {}, "How would you like to receive it?"), form));
}

function setBusy(on) {
  busy = on;
  if (payButton) {
    payButton.disabled = on || cart.items.some((line) => !line.available);
    payButton.textContent = on ? "Opening payment…" : "Pay now";
  }
}

function showError(message) {
  if (!errorBox) return;
  errorBox.textContent = message || "";
  errorBox.hidden = !message;
}

/* ---------- payment ---------- */

async function startPayment(mode, address) {
  setBusy(true);
  showError("");
  let order;
  try {
    order = await initiateCheckout(mode, address);
  } catch (error) {
    setBusy(false);
    return showError(error.message || "Checkout couldn't start. Please try again.");
  }
  if (typeof window.Razorpay === "undefined") {
    setBusy(false);
    return showError("The payment service couldn't load. Check your connection and try again.");
  }

  const rzp = new window.Razorpay({
    key: order.razorpayKeyId,
    amount: order.amount, // already in paise from the server
    currency: order.currency,
    order_id: order.razorpayOrderId,
    name: "GharSe",
    description: "Your order",
    handler: () => { // UI feedback only; the poll confirms the order
      showWaiting();
      pollUntilBooked(order.paymentId);
    },
    modal: {
      ondismiss: () => {
        setBusy(false);
        showError("Payment was cancelled. Your cart is unchanged.");
      },
    },
    theme: { color: "#2f6f5e" },
  });
  rzp.on("payment.failed", (response) => {
    const reason = response?.error?.description || "The payment didn't go through.";
    setBusy(false);
    showError(`${reason} Your cart is unchanged; you can try again.`);
  });
  rzp.open();
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function pollUntilBooked(paymentId) {
  for (let i = 0; i < POLL_ATTEMPTS; i++) {
    try {
      const status = await getPaymentStatus(paymentId);
      if (status.status === "SUCCESS" && status.orderId) {
        refreshCartCount();
        location.href = siteUrl(`pages/buyer/order-detail.html?id=${encodeURIComponent(status.orderId)}&placed=1`);
        return;
      }
      if (status.status === "FAILED" || status.status === "REFUNDED") {
        return showState("Payment didn't complete", "Your cart is unchanged.",
          h("a", { class: "btn", href: siteUrl("pages/marketplace/cart.html") }, "Back to cart"));
      }
    } catch {
      // a failed poll is simply retried
    }
    await sleep(POLL_INTERVAL_MS);
  }
  showState("Your payment is being confirmed",
    "This is taking longer than usual. Your order will appear in My Orders once the payment is confirmed. Check back in a few minutes.",
    h("a", { class: "btn", href: siteUrl("pages/buyer/orders.html") }, "View my orders"));
}

function showWaiting() {
  showState("Confirming your payment…", "Please keep this page open.");
  root.firstElementChild.classList.add("waiting");
}

/* ---------- start ---------- */

async function load() {
  showState("Loading checkout…", "One moment.");
  try {
    cart = await getCart();
  } catch (error) {
    if (error.status === 401) return showSignedOut();
    return showState("We couldn't load your cart", error.message, h("button", { class: "btn", type: "button", onClick: load }, "Try again"));
  }
  if (!cart.items.length) {
    return showState("Your cart is empty", "Add something first.",
      h("a", { class: "btn", href: siteUrl("pages/marketplace/marketplace.html") }, "Browse the wall"));
  }
  render();
}

function showSignedOut() {
  showState("Log in to check out", "Your cart is saved to your account.",
    h("a", { class: "btn", href: siteUrl("pages/auth/login.html") }, "Log in"));
}

renderHeader();
renderFooter();
if (isLoggedIn()) load();
else showSignedOut();