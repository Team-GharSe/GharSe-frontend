/**
 * The device's location. Resolves to { lat, lng }, or rejects with an Error whose
 * message is safe to show. Works on https:// and on localhost / 127.0.0.1.
 */
export function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("Your browser does not support location."));
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
      (error) => reject(new Error(
        error.code === 1 ? "Location permission was denied."
          : error.code === 3 ? "Finding your location took too long."
            : "Could not find your location.")),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 });
  });
}