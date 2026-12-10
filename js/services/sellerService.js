import { api } from "../core/api.js";
import { setToken } from "../core/auth.js";

const toNumber = (value, fallback = 0) => {
  const n = Number(value);
  return value === null || value === undefined || value === "" || Number.isNaN(n) ? fallback : n;
};

/** Public profile: id, businessName, latitude, longitude, averageRating, reviewCount. */
export const getSeller = (id) => api.get(`/seller/${encodeURIComponent(id)}`);

/** The signed-in seller's own store. */
export async function getMyStore() {
  const raw = await api.get("/seller/me");
  return { id: raw.id, businessName: String(raw.businessName || ""), latitude: toNumber(raw.latitude, null), longitude: toNumber(raw.longitude, null) };
}

/** POST /seller/profile. The response carries a new token whose role is SELLER. */
export async function createStore({ businessName, latitude, longitude }) {
  const result = await api.post("/seller/profile", { businessName, latitude, longitude });
  setToken(result.token);
  return result;
}

/** Sales for the last 30 days. All numbers come from the server. */
export async function getMyAnalytics() {
  const raw = await api.get("/seller/me/analytics");
  return {
    from: raw.from || null,
    to: raw.to || null,
    revenue: toNumber(raw.revenue),
    orders: toNumber(raw.orders),
    unitsSold: toNumber(raw.unitsSold),
    daily: (Array.isArray(raw.daily) ? raw.daily : []).map((d) => ({ date: d.date, orders: toNumber(d.orders), revenue: toNumber(d.revenue) })),
  };
}

/** Made-to-order work the seller has committed to. */
export async function getBacklog() {
  const list = await api.get("/seller/me/backlog");
  return (Array.isArray(list) ? list : []).map((item) => ({
    productId: item.productId,
    name: String(item.productName || ""),
    unitsCommitted: toNumber(item.unitsCommitted),
    clearDate: item.estimatedClearDate || null,
  }));
}

/** The seller's orders, as the server sends them. */
export async function getMyOrders() {
  const list = await api.get("/seller/me/orders");
  return (Array.isArray(list) ? list : []).map((raw) => ({
    orderId: raw.orderId,
    status: String(raw.status || ""),
    createdAt: raw.createdAt || null,
    items: (Array.isArray(raw.items) ? raw.items : []).map((item) => ({ quantity: toNumber(item.quantity) })),
  }));
}

/** How many of the seller's listings are live. */
export async function countActiveProducts() {
  const list = await api.get("/seller/me/products");
  return (Array.isArray(list) ? list : []).filter((p) => p.active !== false).length;
}