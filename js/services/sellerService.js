import { api } from "../core/api.js";

/** Public profile: id, businessName, latitude, longitude, averageRating, reviewCount. */
export const getSeller = (id) => api.get(`/seller/${encodeURIComponent(id)}`);