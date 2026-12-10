import { h } from "../core/dom.js";
import { isLoggedIn, siteUrl } from "../core/auth.js";
import { formatCurrency, formatDate } from "../core/format.js";
import { MODE_LABELS, STATUS_STEPS, getOrder, submitReview } from "../services/orderService.js";
import { renderHeader } from "../ui/header.js";
import { renderFooter } from "../ui/footer.js";
import { showToast } from "../ui/toast.js";

const root = document.querySelector("#orders .wrap");
const params = new URLSearchParams(location.search);
const orderId = params.get("id");

function showState(title, text, ...actions) {
  root.replaceChildren(h("div", { class: "state" }, h("h2", {}, title), h("p", {}, text), actions));
}

const ratingOptions = [["", "Choose 1 to 5"], ["5", "5 - Excellent"], ["4", "4 - Good"], ["3", "3 - Okay"], ["2", "2 - Poor"], ["1", "1 - Very poor"]];

function reviewForm(item) {
  const rating = h("select", { class: "input", id: `r${item.orderItemId}`, name: "rating", required: true },
    ratingOptions.map(([value, label]) => h("option", { value }, label)));
  const comment = h("textarea", { class: "input", id: `c${item.orderItemId}`, name: "comment", maxlength: "1000" });
  const error = h("p", { class: "review__error", role: "alert", hidden: true });
  const button = h("button", { class: "btn", type: "submit" }, "Submit review");
  const form = h("form", { class: "review", novalidate: true },
    h("label", { class: "field", for: rating.id }, "Your rating", rating),
    h("label", { class: "field", for: comment.id }, "Comment (optional)", comment),
    error, button);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    error.hidden = true;
    if (!rating.value) {
      error.textContent = "Choose a rating from 1 to 5.";
      error.hidden = false;
      return;
    }
    button.disabled = true;
    try {
      await submitReview(item.orderItemId, rating.value, comment.value.trim());
      showToast("Thanks for your review.", "success");
      form.replaceWith(h("p", { class: "review__done" }, "You have reviewed this item."));
    } catch (err) {
      // 409 means this item is already reviewed; the server's message says so
      error.textContent = err.message;
      error.hidden = false;
      button.disabled = false;
    }
  });
  return form;
}

function render(order) {
  const current = STATUS_STEPS.findIndex((s) => s.code === order.status);
  const delivered = order.status === "DELIVERED";
  root.replaceChildren(
    h("a", { class: "orders__back", href: "orders.html" }, "← All orders"),
    h("h1", {}, `Order #${order.orderId}`),
    params.get("placed") === "1" && h("p", { class: "placed", role: "status" }, "Payment received. Your order is placed."),
    h("ol", { class: "track", "aria-label": "Order progress" }, STATUS_STEPS.map((step, i) =>
      h("li", { class: i < current || (delivered && i === current) ? "is-done" : i === current ? "is-current" : "", "aria-current": i === current ? "step" : null }, step.label))),
    h("section", { class: "paper", "aria-label": "Order details" },
      h("div", { class: "meta" },
        h("span", {}, `Placed ${formatDate(order.createdAt)}`),
        h("span", {}, MODE_LABELS[order.fulfilmentMode] || ""),
        order.deliveryAddress && h("span", {}, `To: ${order.deliveryAddress}`)),
      h("div", {}, order.items.map((item) =>
        h("div", { class: "oitem" },
          h("p", { class: "oitem__name" }, item.name),
          h("p", { class: "oitem__qty" }, `${item.quantity} × ${formatCurrency(item.unitPrice)}`),
          delivered && reviewForm(item))))));
}

async function load() {
  if (!orderId) return showState("No order chosen", "Pick one from your orders.", h("a", { class: "btn", href: "orders.html" }, "My orders"));
  showState("Loading your order…", "One moment.");
  try {
    render(await getOrder(orderId));
  } catch (error) {
    if (error.status === 401) return showSignedOut();
    const missing = error.status === 404 || error.status === 403;
    showState(missing ? "We couldn't find that order" : "We couldn't load this order", error.message,
      missing ? h("a", { class: "btn", href: "orders.html" }, "My orders") : h("button", { class: "btn", type: "button", onClick: load }, "Try again"));
  }
}

function showSignedOut() {
  showState("Log in to see this order", "Your orders are saved to your account.",
    h("a", { class: "btn", href: siteUrl(`pages/auth/login.html?next=pages/buyer/order-detail.html?id=${encodeURIComponent(orderId || "")}`) }, "Log in"));
}

renderHeader();
renderFooter();
if (isLoggedIn()) load();
else showSignedOut();