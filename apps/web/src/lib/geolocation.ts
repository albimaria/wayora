/** One-off position from the browser, with friendly error messages. */
export function getCurrentPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      reject(new Error("This browser can't share its location."));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, (error) => reject(new Error(geolocationErrorMessage(error))), {
      enableHighAccuracy: true,
      timeout: 20_000,
      maximumAge: 30_000,
    });
  });
}

export function geolocationErrorMessage(error: GeolocationPositionError): string {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return "Location permission is blocked. Allow location for this site in your browser settings, then try again.";
    case error.POSITION_UNAVAILABLE:
      return "Your location isn't available right now. Check that location (GPS) is turned on.";
    default:
      return "Getting your location took too long. Please try again.";
  }
}
