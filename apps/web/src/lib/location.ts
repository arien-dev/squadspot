import { mapLocation, type LocationFix } from './domain';
import { supabase } from './supabase';

export type BrowserLocationErrorCode = 'unsupported' | 'denied' | 'unavailable' | 'timeout';

export class BrowserLocationError extends Error {
  constructor(public readonly code: BrowserLocationErrorCode) {
    super(code);
    this.name = 'BrowserLocationError';
  }
}

function requestBrowserPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new BrowserLocationError('unsupported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve(position),
      (geoError) => {
        if (geoError.code === geoError.PERMISSION_DENIED) {
          reject(new BrowserLocationError('denied'));
        } else if (geoError.code === geoError.TIMEOUT) {
          reject(new BrowserLocationError('timeout'));
        } else {
          reject(new BrowserLocationError('unavailable'));
        }
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  });
}

/**
 * Shares the current browser position once through publish_web_location.
 * Returns null when sharing is paused or the user is in no squad.
 */
export async function shareLocationOnceFromBrowser(): Promise<LocationFix | null> {
  const position = await requestBrowserPosition();
  const accuracy = Number.isFinite(position.coords.accuracy)
    ? Math.min(10_000, Math.max(0, position.coords.accuracy))
    : 0;

  const { data, error } = await supabase.rpc('publish_web_location', {
    p_lat: position.coords.latitude,
    p_lng: position.coords.longitude,
    p_accuracy_meters: accuracy,
  });
  if (error) throw error;

  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== 'object') return null;
  const record = row as Record<string, unknown>;
  return mapLocation(String(record.uid ?? ''), record);
}
