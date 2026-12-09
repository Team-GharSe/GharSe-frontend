import { api } from "../core/api.js";
import { API_BASE_URL } from "../config.js";

/** "/uploads/x.jpg" -> full URL on the API server. */
export function assetUrl(path) {
  return path ? new URL(path, API_BASE_URL).href : null;
}

function toSummary(raw) {
  return {
    id: raw.id,
    name: raw.name ?? "",
    price: Number(raw.price),
    categoryId: raw.categoryId,
    categoryName: raw.categoryName ?? "",
    sellerId: raw.sellerProfileId ?? raw.sellerId,
    sellerName: raw.sellerName ?? "",
    fulfilmentType: raw.fulfilmentType,
    inStock: raw.inStock !== false,
    imageUrl: assetUrl(raw.imageUrl),
    isVerified: raw.verified === true,
    averageRating: Number(raw.averageRating ?? 0),
    reviewCount: raw.reviewCount ?? 0,
    distanceKm: raw.distanceKm ?? null,
  };
}

const productPath = (id) => `/products/${encodeURIComponent(id)}`;

export async function searchProducts({ q, categoryId, minPrice, maxPrice, lat, lng, radiusKm, sort, page = 1, pageSize = 12 } = {}) {
  const data = await api.get("/products/search", {
    q, category_id: categoryId, min_price: minPrice, max_price: maxPrice,
    lat, lng, radius_km: radiusKm, sort, page, page_size: pageSize,
  });
  return {
    items: data.items.map(toSummary),
    page: data.page,
    pageSize: data.pageSize,
    totalItems: data.totalItems,
    totalPages: Math.max(1, Math.ceil(data.totalItems / data.pageSize)),
  };
}

export const getCategories = () => api.get("/categories");

/** Ready stock: { inStock, quantityRemaining }. Made to order: { estimatedReadyDate }. */
export const getEta = (id) => api.get(`${productPath(id)}/eta`);

export const getReviews = (id) => api.get(`${productPath(id)}/reviews`);


function toDetail(raw) {
  const summary = toSummary(raw);
  const photos = (raw.images ?? []).map((image) => assetUrl(image.imageUrl)).filter(Boolean);
  return {
    ...summary,
    description: raw.description ?? "",
    photos: photos.length ? photos : summary.imageUrl ? [summary.imageUrl] : [],
    supportsSelfDelivery: raw.supportsSelfDelivery === true,
    supportsPickup: raw.supportsPickup === true,
    supportsPostal: raw.supportsPostal === true,
    deliveryRadiusKm: raw.deliveryRadiusKm == null ? null : Number(raw.deliveryRadiusKm),
    minutesPerUnit: raw.productionTimeMinutesPerUnit ?? null,
  };
}

export const getProduct = async (id) => toDetail(await api.get(productPath(id)));