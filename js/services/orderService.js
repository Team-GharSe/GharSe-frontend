import { api } from "../core/api.js";

export const STATUS_STEPS = [
  { code: "CONFIRMED", label: "Confirmed" },
  { code: "IN_PRODUCTION", label: "In production" },
  { code: "READY", label: "Ready" },
  { code: "OUT_FOR_DELIVERY", label: "Out for delivery" },
  { code: "DELIVERED", label: "Delivered" },
];

export const MODE_LABELS = { SELF_DELIVERY: "Delivered by the maker", PICKUP: "Pickup", POSTAL: "Sent by post" };

const toNumber = (value, fallback = 0) => {
  const n = Number(value);
  return value === null || value === undefined || value === "" || Number.isNaN(n) ? fallback : n;
};

function toItem(raw) {
  return {
    orderItemId: raw.orderItemId,
    productId: raw.productId,
    name: String(raw.productNameSnapshot || ""),
    unitPrice: toNumber(raw.priceSnapshot),
    quantity: toNumber(raw.quantity),
  };
}

function toOrder(raw) {
  return {
    orderId: raw.orderId,
    status: String(raw.status || ""),
    fulfilmentMode: String(raw.fulfilmentModeSelected || ""),
    deliveryAddress: raw.deliveryAddressSnapshot || "",
    createdAt: raw.createdAt || null,
    items: Array.isArray(raw.items) ? raw.items.map(toItem) : [],
  };
}

/** GET /orders/me (the server sorts newest first). */
export async function listMyOrders() {
  const data = await api.get("/orders/me");
  return Array.isArray(data) ? data.map(toOrder) : [];
}

/** GET /orders/{id}. The server checks the order belongs to you. */
export async function getOrder(orderId) {
  return toOrder(await api.get(`/orders/${encodeURIComponent(orderId)}`));
}

/** POST /order-items/{id}/review. The server decides ownership, DELIVERED and one-per-item. */
export function submitReview(orderItemId, rating, comment) {
  return api.post(`/order-items/${encodeURIComponent(orderItemId)}/review`, {
    rating: Number(rating),
    comment: comment || null,
  });
}