import { h } from "../core/dom.js";
import { api } from "../core/api.js";
import { getRole, isLoggedIn, logout, siteUrl } from "../core/auth.js";
import { getCart } from "../services/cartService.js";

const LINKS = {
  GUEST: [["Explore", "pages/marketplace/marketplace.html"], ["Log in", "pages/auth/login.html"],
    ["Become a buyer", "pages/auth/signup.html?role=buyer"], ["Start selling", "pages/auth/signup.html?role=seller", "cta"]],
  BUYER: [["Explore", "pages/marketplace/marketplace.html"], ["My orders", "pages/buyer/orders.html"],
    ["Cart", "pages/marketplace/cart.html", "cart"]],
  SELLER: [["Dashboard", "pages/seller/dashboard.html"], ["Products", "pages/seller/products.html"],
    ["Orders", "pages/seller/orders.html"], ["Analytics", "pages/seller/analytics.html"], ["Trends", "pages/seller/trends.html"]],
  ADMIN: [["Explore", "pages/marketplace/marketplace.html"]],
};

function navLink([label, path, kind]) {
  const url = siteUrl(path);
  const current = new URL(url).pathname === window.location.pathname && !path.includes("?");
  return h("a", {
    class: `nav__link${kind ? ` nav__link--${kind}` : ""}`,
    href: url,
    "aria-current": current && "page",
  }, label, kind === "cart" && h("span", { class: "nav__count", "data-cart-count": true, hidden: true }, "0"));
}

function accountMenu(role) {
  const menu = h("div", { class: "account__menu", hidden: true },
    role !== "ADMIN" && h("a", { class: "nav__link", href: siteUrl("pages/account/profile.html") }, "My profile"),
    h("button", { class: "nav__link", type: "button", onClick: logout }, "Log out"));
  const trigger = h("button", { class: "nav__link", type: "button", "aria-expanded": "false" }, "Account");
  const setOpen = (open) => {
    menu.hidden = !open;
    trigger.setAttribute("aria-expanded", String(open));
  };
  trigger.addEventListener("click", (e) => { e.stopPropagation(); setOpen(menu.hidden); });
  document.addEventListener("click", () => setOpen(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setOpen(false); });
  greet(trigger, role);
  return h("div", { class: "account" }, trigger, menu);
}

async function greet(trigger, role) {
  try {
    if (role === "SELLER") {
      const { businessName } = await api.get("/seller/me");
      if (businessName) trigger.textContent = businessName;
    } else {
      const { name } = await api.get("/users/me");
      const first = (name ?? "").trim().split(/\s+/)[0];
      if (first) trigger.textContent = `Hi, ${first}`;
    }
  } catch {
    // Keep "Account".
  }
}

/** Re-reads the cart badge from the server. Call after any cart change. */
export async function refreshCartCount({ bump = false } = {}) {
  const badge = document.querySelector("[data-cart-count]");
  if (!badge) return;
  try {
    const { items } = await getCart();
    const total = items.reduce((sum, line) => sum + line.quantity, 0);
    badge.textContent = String(total);
    badge.hidden = total === 0;
    if (bump) {
      const link = badge.parentElement;
      link.classList.remove("bump");
      void link.offsetWidth; // restarts the animation
      link.classList.add("bump");
    }
  } catch {
    badge.hidden = true;
  }
}

/** Fills <header class="site-header"></header>. */
export function renderHeader() {
  const header = document.querySelector(".site-header");
  if (!header) return;
  const role = isLoggedIn() ? getRole() ?? "BUYER" : "GUEST";
  const links = LINKS[role] ?? LINKS.BUYER;

  const nav = h("nav", { class: "nav", id: "siteNav", "aria-label": "Main" },
    links.map(navLink), role !== "GUEST" && accountMenu(role));
  const toggle = h("button", {
    class: "btn btn--paper menu-toggle", type: "button", "aria-controls": "siteNav", "aria-expanded": "false",
    onClick: () => toggle.setAttribute("aria-expanded", String(nav.classList.toggle("is-open"))),
  }, "Menu");

  header.replaceChildren(h("div", { class: "wrap" },
    h("a", { class: "brand", href: siteUrl("index.html") }, h("i", { "aria-hidden": "true" }), "GharSe"),
    toggle, nav));
  if (links === LINKS.BUYER) refreshCartCount();
}