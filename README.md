# GharSe frontend

The web front end for GharSe, a marketplace for home makers in Mumbai. Plain HTML, CSS and JavaScript (ES modules). There is no build step and no framework.

The backend is a separate Spring Boot project. This site talks to it at `http://localhost:8080/v1` (see `js/config.js`).

## Run it

1. Start the backend (it must be running for any page to show data).
2. Open this folder in VS Code and start **Live Server** on port **5500**.
3. Visit `http://localhost:5500/`.

Use Live Server or another local web server. Opening the files directly (`file://`) will not work, because ES modules need a server. The backend only allows requests from `localhost:5500` or `127.0.0.1:5500`.

## Folder layout

​```
index.html                  Home
pages/
  auth/                     login, signup
  marketplace/              marketplace, product, seller-store, cart, checkout
  buyer/                    orders, order-detail
  account/                  profile
  seller/                   onboarding, dashboard, products, product-form,
                            orders, analytics, trends
css/
  tokens.css                colours, fonts, spacing (the design tokens)
  base.css                  reset, page basics
  components.css            buttons, tags, fields, badges, empty states
  chrome.css                header, footer, toasts, modal
  pages/                    one file per page or group of pages
js/
  config.js                 the API address (the only place it is written)
  core/                     api (the only fetch caller), auth, dom, format,
                            dates, geo, guard, image
  services/                 one file per backend area; map server data to
                            what the pages use
  ui/                       header, footer, toast, modal, tag, addToCart,
                            passwordField, salesBars
  pages/                    one script per page
​```

A page script imports from `core`, `services` and `ui`. Services never touch the page, and `core/api.js` is the only file that calls `fetch`.

## Rules the code follows

- **The server owns the numbers.** Prices, totals, revenue and statuses come from the API. The browser only displays them (bar heights are a display scale only).
- **No `innerHTML`.** Pages are built with `h()` from `core/dom.js`, which inserts text as text.
- **Payment is confirmed by polling** `GET /payments/{id}/status`. The payment window's own success callback is never trusted.
- **One seller per cart.** Adding from a second seller offers to clear the cart first.
- **Guards only choose what to show.** The server checks access on every request.
- **The token** is in `localStorage` under `gharse_token`. An expired token is not sent, and a 401 while logged in signs you out.
- **Seller locations** are shown approximately on the home page map.

## Look and feel

The design comes from the demo pages and the visual direction notes: paper and sticker shapes, three fonts (Bagel Fat One for headlines, Caveat for handwriting, DM Sans for text, DM Mono for data), slight tilts, and gentle motion that stops when the visitor prefers reduced motion. Colours and sizes live in `css/tokens.css`.

## Known limits (backend work, not frontend)

- Sellers cannot buy (`GH-INT-001`). The frontend blocks it; the backend would allow it.
- Seller order cards show "Buyer #id" because the API sends no buyer name (`GH-FE-003`).
- The seller store page loads the catalogue page by page to find one seller's products (`GH-INT-002`).
- The order page cannot tell which items are already reviewed (`GH-INT-003`); the server refuses a second review and the page shows its message.
- The API address is fixed to localhost (`GH-CFG-003`).
- The token is kept in `localStorage` (`GH-SEC-006`).

See `GharSe_Issue_Register.csv` for the full list.