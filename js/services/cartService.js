// Every call returns the server's cart. The browser never recalculates totals.
import { api } from "../core/api.js";

function toCart(raw) {
  return {
    sellerProfileId: raw?.sellerProfileId ?? null,
    sellerName: raw?.sellerName ?? "",
    subtotal: Number(raw?.subtotal ?? 0),
    items: (raw?.items ?? []).map((line) => ({
      productId: line.productId,
      name: line.name ?? "",
      unitPrice: Number(line.unitPrice),
      quantity: Number(line.quantity),
      lineTotal: Number(line.lineTotal),
      available: line.available !== false,
      estimatedReadyDate: line.estimatedReadyDate ?? null,
    })),
  };
}

const itemPath = (id) => `/cart/items/${encodeURIComponent(id)}`;

export const getCart = async () => toCart(await api.get("/cart"));
export const addItem = async (productId, quantity = 1) =>
  toCart(await api.post("/cart/items", { productId: Number(productId), quantity }));
export const updateQuantity = async (productId, quantity) =>
  toCart(await api.put(itemPath(productId), { quantity }));
export const removeItem = async (productId) => toCart(await api.del(itemPath(productId)));
export const clearCart = async () => toCart(await api.del("/cart"));