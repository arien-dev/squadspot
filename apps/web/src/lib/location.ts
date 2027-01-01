import { mapLocation, type LocationFix } from './domain';
import { supabase } from './supabase';

export type BrowserLocationErrorCode =
  | 'unsupported'
  | 'insecure'
  | 'denied'
  | 'embedded'
  | 'unavailable'
  | 'timeout'
  | 'stalled';

export class BrowserLocationError extends Error {
  constructor(
    public readonly code: BrowserLocationErrorCode,
    /** True when our own watchdog fired, not a native geolocation timeout. */
    public readonly watchdogExpired = false,
  ) {
    super(code);
    this.name = 'BrowserLocationError';
  }
}

export interface BrowserEnvironment {
  /** iPhone, iPad or iPod touch (including iPadOS with desktop user agent). */
  isAppleMobile: boolean;
  /** Page runs as a home screen / standalone web app. */
  isStandalone: boolean;
  /** Page is embedded in an iframe (for example a preview panel). */
  isEmbedded: boolean;
  /** False on plain HTTP origins other than localhost. */
  isSecureContext: boolean;
}

export function detectBrowserEnvironment(): BrowserEnvironment {
  if (typeof navigator === 'undefined') {
    return { isAppleMobile: false, isStandalone: false, isEmbedded: false, isSecureContext: true };
  }
  const userAgent = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const touchPoints = typeof navigator.maxTouchPoints === 'number' ? navigator.maxTouchPoints : 0;
  // iPadOS 13+ requests desktop sites and reports "MacIntel" with touch.
  const isIPadOS = platform === 'MacIntel' && touchPoints > 1;
  const isAppleMobile = /iPad|iPhone|iPod/i.test(userAgent) || isIPadOS;

  const navigatorStandalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const mediaStandalone =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;

  let isEmbedded = false;
  if (typeof window !== 'undefined') {
    try {
      isEmbedded = window.top !== window.self;
    } catch {
      // Cross-origin parent: accessing window.top throws.
      isEmbedded = true;
    }
  }

  return {
    isAppleMobile,
    isStandalone: navigatorStandalone || mediaStandalone,
    isEmbedded,
    isSecureContext: typeof window === 'undefined' || window.isSecureContext !== false,
  };
}

// A permission prompt that never appears (iOS home screen app with "Ask Next
// Time") makes getCurrentPosition hang forever, so every request is guarded by
// our own watchdog. The normal watchdog also covers a slow user reading the
// prompt; the standalone watchdog is shorter because the browser tab is known
// to swallow the prompt in that mode.
const PERMISSION_WATCHDOG_MS = 60_000;
const STANDALONE_WATCHDOG_MS = 20_000;
const HIGH_ACCURACY_TIMEOUT_MS = 20_000;
const LOW_ACCURACY_TIMEOUT_MS = 12_000;

function geolocationFailure(
  geoError: GeolocationPositionError,
  environment: BrowserEnvironment,
): BrowserLocationError {
  if (geoError.code === geoError.PERMISSION_DENIED) {
    // A cross-origin iframe without allow="geolocation" rejects immediately
    // and never shows a permission dialog. Treat that as an embedding problem
    // so the UI can offer to open the page directly.
    return new BrowserLocationError(environment.isEmbedded ? 'embedded' : 'denied');
  }
  if (geoError.code === geoError.TIMEOUT) {
    return new BrowserLocationError('timeout');
  }
  return new BrowserLocationError('unavailable');
}

function getPositionWithWatchdog(
  options: PositionOptions,
  watchdogMs: number,
  watchdogCode: BrowserLocationErrorCode,
  environment: BrowserEnvironment,
): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let watchdog: number | null = null;
    const finish = (complete: () => void) => {
      if (settled) return;
      settled = true;
      if (watchdog !== null) window.clearTimeout(watchdog);
      complete();
    };

    watchdog = window.setTimeout(() => {
      finish(() => reject(new BrowserLocationError(watchdogCode, true)));
    }, watchdogMs);

    try {
      navigator.geolocation.getCurrentPosition(
        (position) => finish(() => resolve(position)),
        (geoError) => finish(() => reject(geolocationFailure(geoError, environment))),
        options,
      );
    } catch {
      finish(() => reject(new BrowserLocationError('unavailable')));
    }
  });
}

async function requestBrowserPosition(environment: BrowserEnvironment): Promise<GeolocationPosition> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new BrowserLocationError('unsupported');
  }
  if (!environment.isSecureContext) {
    throw new BrowserLocationError('insecure');
  }

  // iOS/iPadOS Safari only shows the permission dialog when the request starts
  // synchronously inside the user gesture. The caller invokes this function
  // directly from the click handler, so the first getCurrentPosition call below
  // runs in the same task as the tap.
  const appleStandalone = environment.isAppleMobile && environment.isStandalone;
  const watchdogMs = appleStandalone ? STANDALONE_WATCHDOG_MS : PERMISSION_WATCHDOG_MS;
  const watchdogCode: BrowserLocationErrorCode = appleStandalone ? 'stalled' : 'timeout';

  try {
    return await getPositionWithWatchdog(
      { enableHighAccuracy: true, timeout: HIGH_ACCURACY_TIMEOUT_MS, maximumAge: 60_000 },
      watchdogMs,
      watchdogCode,
      environment,
    );
  } catch (cause) {
    if (!(cause instanceof BrowserLocationError)) throw cause;
    // Indoor or cold GPS fixes often time out with high accuracy. Retry once
    // with Wi-Fi/cell positioning instead of leaving the user without a fix.
    // Never retry after our own watchdog fired: the permission prompt may still
    // be open, and a second request would start outside the user gesture.
    if (
      cause.code === 'unavailable' ||
      (cause.code === 'timeout' && !cause.watchdogExpired)
    ) {
      return getPositionWithWatchdog(
        { enableHighAccuracy: false, timeout: LOW_ACCURACY_TIMEOUT_MS, maximumAge: 60_000 },
        LOW_ACCURACY_TIMEOUT_MS + 5_000,
        cause.code === 'timeout' ? 'timeout' : 'unavailable',
        environment,
      );
    }
    throw cause;
  }
}

async function publishBrowserPosition(position: GeolocationPosition): Promise<LocationFix | null> {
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

/**
 * Shares the current browser position once through publish_web_location.
 * Returns null when sharing is paused or the user is in no squad.
 *
 * The geolocation request is started synchronously (before the first await)
 * so it stays inside the tap/click gesture, as iOS/iPadOS Safari requires for
 * its permission dialog.
 */
export function shareLocationOnceFromBrowser(): Promise<LocationFix | null> {
  const environment = detectBrowserEnvironment();
  const position = requestBrowserPosition(environment);
  return position.then((fix) => publishBrowserPosition(fix));
}
