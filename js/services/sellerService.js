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

/** Sales between two yyyy-MM-dd dates (default: the last 30 days). All numbers come from the server. */
export async function getMyAnalytics(from, to) {
  const raw = await api.get("/seller/me/analytics", from && to ? { from, to } : undefined);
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

/** The seller's orders, newest first as the server sends them. Optional status filter. */
export async function getMyOrders(status) {
  const list = await api.get("/seller/me/orders", status ? { status } : undefined);
  return (Array.isArray(list) ? list : []).map((raw) => ({
    orderId: raw.orderId,
    buyerId: raw.buyerId,
    status: String(raw.status || ""),
    fulfilmentMode: String(raw.fulfilmentModeSelected || ""),
    deliveryAddress: raw.deliveryAddressSnapshot || "",
    createdAt: raw.createdAt || null,
    items: (Array.isArray(raw.items) ? raw.items : []).map((item) => ({
      name: String(item.productNameSnapshot || ""),
      unitPrice: toNumber(item.priceSnapshot),
      quantity: toNumber(item.quantity),
    })),
  }));
}

/** PATCH /orders/{id}/status. The server only accepts the next step in the chain. */
export function setOrderStatus(orderId, status) {
  return api.patch(`/orders/${encodeURIComponent(orderId)}/status`, { status });
}

/** How many of the seller's listings are live. */
export async function countActiveProducts() {
  const list = await api.get("/seller/me/products");
  return (Array.isArray(list) ? list : []).filter((p) => p.active !== false).length;
}