import { UserFacingError } from './errors';
import { supabase } from './supabase';

export interface BrowserPosition {
  lat: number;
  lng: number;
  accuracyMeters: number;
}

/** Asks the browser once for the current position. */
export function requestBrowserLocation(): Promise<BrowserPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new UserFacingError('err.geoUnsupported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracyMeters: Number.isFinite(position.coords.accuracy)
            ? Math.min(10000, Math.max(0, position.coords.accuracy))
            : 0,
        });
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          reject(new UserFacingError('err.geoDenied'));
        } else {
          reject(new UserFacingError('err.geoUnavailable'));
        }
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  });
}

/** Publishes a single location fix through the `share_location_once` RPC. */
export async function shareLocationOnce(position: BrowserPosition): Promise<void> {
  const { data, error } = await supabase.rpc('share_location_once', {
    p_lat: position.lat,
    p_lng: position.lng,
    p_accuracy_meters: position.accuracyMeters,
  });
  if (error) throw error;
  const rows = Array.isArray(data) ? data : data ? [data] : [];
  if (rows.length === 0) throw new UserFacingError('err.shareOnce');
}
