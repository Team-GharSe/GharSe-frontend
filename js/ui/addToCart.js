// The one "add to cart" entry point. The server enforces the same rules.
import { getRole, isLoggedIn, logout, siteUrl } from "../core/auth.js";
import { addItem, clearCart } from "../services/cartService.js";
import { refreshCartCount } from "./header.js";
import { showModal } from "./modal.js";
import { showToast } from "./toast.js";

const buyerSignup = () => siteUrl("pages/auth/signup.html?role=buyer");

export async function addToCart(productId, button, quantity = 1) {
  if (!isLoggedIn()) {
    showModal({
      title: "Log in to shop",
      message: "Create a buyer account or log in to add items to your cart and check out.",
      actions: [{ label: "Create buyer account", href: buyerSignup() }, { label: "Log in", href: siteUrl("pages/auth/login.html") }],
    });
    return;
  }
  if (getRole() === "SELLER") {
    showModal({
      title: "Switch to a buyer account",
      message: "Seller accounts can't purchase items. Log out and use a buyer account to shop.",
      actions: [{ label: "Log out", onClick: logout }, { label: "Create buyer account", href: buyerSignup() }],
    });
    return;
  }
  if (getRole() === "ADMIN") {
    showToast("Admin accounts can't purchase items.", "error");
    return;
  }

  const add = async (message) => {
    await addItem(productId, quantity);
    showToast(message, "success");
    await refreshCartCount({ bump: true }); // GH-FE-001
  };

  if (button) button.disabled = true;
  try {
    await add("Added to cart.");
  } catch (error) {
    if (error.status !== 409) {
      showToast(error.message, "error");
    } else {
      // The cart holds another seller's items.
      showModal({
        title: "Start a new cart?",
        message: error.message,
        actions: [
          {
            label: "Clear cart and add",
            onClick: async () => {
              try {
                await clearCart();
                await add("Cart cleared. Item added.");
              } catch (e) {
                showToast(e.message, "error");
                refreshCartCount();
              }
            },
          },
          { label: "Keep my cart" },
        ],
      });
    }
  } finally {
    if (button) button.disabled = false;
  }
}