import { UserFacingError } from './errors';
import { supabase } from './supabase';

export type BrowserShareFailure =
  | 'unsupported'
  | 'insecure'
  | 'denied'
  | 'timeout'
  | 'failed';

export interface BrowserShareResult {
  ok: boolean;
  failure?: BrowserShareFailure;
}

function getPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 15_000,
      maximumAge: 0,
    });
  });
}

/**
 * Shares the current browser location once via the publish_location_once RPC.
 * The server marks the row as a browser share and expires it after one hour.
 */
export async function shareLocationOnce(): Promise<BrowserShareResult> {
  if (!('geolocation' in navigator)) return { ok: false, failure: 'unsupported' };
  if (!window.isSecureContext) return { ok: false, failure: 'insecure' };

  let position: GeolocationPosition;
  try {
    position = await getPosition();
  } catch (cause) {
    const code = (cause as { code?: number } | null)?.code;
    if (code === 1) return { ok: false, failure: 'denied' };
    if (code === 3) return { ok: false, failure: 'timeout' };
    return { ok: false, failure: 'failed' };
  }

  const accuracy = Number.isFinite(position.coords.accuracy)
    ? Math.min(10000, Math.max(0, position.coords.accuracy))
    : 0;

  const { error } = await supabase.rpc('publish_location_once', {
    p_lat: position.coords.latitude,
    p_lng: position.coords.longitude,
    p_accuracy_meters: accuracy,
  });
  if (error) {
    if (error.message === 'Du bist in keinem Squad.') {
      throw new UserFacingError('Du bist in keinem Squad.');
    }
    throw error;
  }
  return { ok: true };
}
