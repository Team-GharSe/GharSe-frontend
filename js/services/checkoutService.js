import { api } from "../core/api.js";

const toNumber = (value, fallback) => {
  if (value === null || value === undefined || value === "") return fallback;
  const n = Number(value);
  return Number.isNaN(n) ? fallback : n;
};

export const FULFILMENT_MODES = ["SELF_DELIVERY", "PICKUP", "POSTAL"];

/** POST /checkout/initiate. Returns the Razorpay order details (amount already in paise). */
export async function initiateCheckout(fulfilmentMode, deliveryAddress) {
  const raw = await api.post("/checkout/initiate", {
    fulfilment_mode: fulfilmentMode,
    delivery_address: deliveryAddress || null,
  });
  return {
    paymentId: toNumber(raw.payment_id, null),
    razorpayOrderId: String(raw.razorpay_order_id || ""),
    razorpayKeyId: String(raw.razorpay_key_id || ""),
    amount: toNumber(raw.amount, 0),
    currency: String(raw.currency || "INR"),
  };
}

/** GET /payments/{id}/status. orderId stays null until the webhook books the order. */
export async function getPaymentStatus(paymentId) {
  const raw = await api.get(`/payments/${encodeURIComponent(paymentId)}/status`);
  return {
    paymentId: toNumber(raw.payment_id, null),
    status: String(raw.status || ""),
    orderId: toNumber(raw.order_id, null),
  };
}