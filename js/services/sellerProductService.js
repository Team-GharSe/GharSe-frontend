import { api } from "../core/api.js";
import { assetUrl } from "./productService.js";

const toNumber = (value, fallback = null) => {
  const n = Number(value);
  return value === null || value === undefined || value === "" || Number.isNaN(n) ? fallback : n;
};

/** One of the seller's own listings (active or removed). */
function toListing(raw) {
  const photos = (Array.isArray(raw.images) ? raw.images : [])
    .map((image) => ({ id: image.id ?? null, url: assetUrl(image.imageUrl), order: image.displayOrder ?? 0 }))
    .filter((photo) => photo.url)
    .sort((a, b) => a.order - b.order);
  return {
    id: raw.id,
    name: String(raw.name || ""),
    description: String(raw.description || ""),
    price: toNumber(raw.price, 0),
    categoryId: raw.categoryId ?? null,
    categoryName: String(raw.categoryName || ""),
    fulfilmentType: String(raw.fulfilmentType || ""),
    inventoryQty: toNumber(raw.inventoryQty),
    minutesPerUnit: toNumber(raw.productionTimeMinutesPerUnit),
    supportsSelfDelivery: raw.supportsSelfDelivery === true,
    supportsPickup: raw.supportsPickup === true,
    supportsPostal: raw.supportsPostal === true,
    deliveryRadiusKm: toNumber(raw.deliveryRadiusKm),
    active: raw.active !== false,
    imageUrl: assetUrl(raw.imageUrl),
    photos,
  };
}

const path = (id) => `/products/${encodeURIComponent(id)}`;

/** GET /seller/me/products: active and removed. */
export async function getMyProducts() {
  const list = await api.get("/seller/me/products");
  return (Array.isArray(list) ? list : []).map(toListing);
}

/** POST /products. Returns the new listing. */
export async function createProduct(payload) {
  return toListing(await api.post("/products", payload));
}

/** PUT /products/{id}. */
export async function updateProduct(id, payload) {
  return toListing(await api.put(path(id), payload));
}

/** DELETE /products/{id}: a soft delete (the server sets active to false). */
export function removeProduct(id) {
  return api.del(path(id));
}

/** POST /products/{id}/photos, multipart field "files". Returns the updated listing. */
export async function uploadPhotos(id, files) {
  const form = new FormData();
  for (const file of files) form.append("files", file);
  return toListing(await api.post(`${path(id)}/photos`, form));
}

/** DELETE /products/{id}/photos/{photoId}. Returns the updated listing. */
export async function removePhoto(id, photoId) {
  return toListing(await api.del(`${path(id)}/photos/${encodeURIComponent(photoId)}`));
}