import { h } from "../core/dom.js";
import { siteUrl } from "../core/auth.js";

const column = (title, links) => h("div", {},
  h("h4", {}, title),
  h("ul", {}, links.map(([label, path]) => h("li", {}, h("a", { href: siteUrl(path) }, label)))));

/** Fills <footer class="site-footer"></footer>. Links to real pages only. */
export function renderFooter() {
  const footer = document.querySelector(".site-footer");
  if (!footer) return;
  footer.replaceChildren(h("div", { class: "wrap" },
    h("div", { class: "footer__grid" },
      h("div", {}, h("h4", {}, "GharSe"), h("p", {}, "Home-made goods from makers near you in Mumbai.")),
      column("Buy", [["Explore", "pages/marketplace/marketplace.html"], ["Create a buyer account", "pages/auth/signup.html?role=buyer"]]),
      column("Sell", [["Start selling", "pages/auth/signup.html?role=seller"], ["Log in", "pages/auth/login.html"]])),
    h("p", { class: "footer__word", "aria-hidden": "true" }, "GharSe")));
}