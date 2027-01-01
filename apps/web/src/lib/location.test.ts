import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BrowserLocationError,
  detectBrowserEnvironment,
  shareLocationOnceFromBrowser,
} from './location';

const { rpcMock } = vi.hoisted(() => ({ rpcMock: vi.fn() }));
vi.mock('./supabase', () => ({ supabase: { rpc: rpcMock } }));

const IPAD_UA =
  'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

interface GeoCall {
  success: PositionCallback;
  error: PositionErrorCallback;
  options?: PositionOptions;
}

let calls: GeoCall[] = [];
let impl: (success: PositionCallback, error: PositionErrorCallback, options?: PositionOptions) => void;

function stubEnvironment(
  options: {
    userAgent?: string;
    platform?: string;
    maxTouchPoints?: number;
    standalone?: boolean;
    embedded?: boolean;
    secure?: boolean;
    hasGeolocation?: boolean;
  } = {},
) {
  const self = { marker: 'self' };
  const windowStub = {
    isSecureContext: options.secure ?? true,
    top: options.embedded ? { marker: 'parent' } : self,
    self,
    setTimeout: (handler: TimerHandler, timeout?: number, ...args: unknown[]) =>
      setTimeout(handler, timeout, ...args),
    clearTimeout: (id?: number) => clearTimeout(id),
  };
  vi.stubGlobal('window', windowStub);
  const geolocation =
    options.hasGeolocation === false
      ? undefined
      : {
          getCurrentPosition: (
            success: PositionCallback,
            error?: PositionErrorCallback | null,
            opts?: PositionOptions,
          ) => {
            const errorCallback = error ?? (() => {});
            calls.push({ success, error: errorCallback, options: opts });
            impl(success, errorCallback, opts);
          },
        };
  vi.stubGlobal('navigator', {
    userAgent: options.userAgent ?? 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120 Safari/537.36',
    platform: options.platform ?? 'Linux x86_64',
    maxTouchPoints: options.maxTouchPoints ?? 0,
    standalone: options.standalone,
    geolocation,
  });
}

function makePosition(lat = 52.52, lng = 13.405, accuracy = 15): GeolocationPosition {
  return {
    coords: { latitude: lat, longitude: lng, accuracy },
    timestamp: Date.now(),
  } as unknown as GeolocationPosition;
}

function makeGeoError(code: number): GeolocationPositionError {
  return {
    code,
    message: 'geo error',
    PERMISSION_DENIED: 1,
    POSITION_UNAVAILABLE: 2,
    TIMEOUT: 3,
  } as unknown as GeolocationPositionError;
}

beforeEach(() => {
  calls = [];
  impl = () => {};
  rpcMock.mockReset();
  rpcMock.mockResolvedValue({ data: [], error: null });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('detectBrowserEnvironment', () => {
  it('detects iPadOS desktop user agents, standalone mode and embedded frames', () => {
    stubEnvironment({
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
      platform: 'MacIntel',
      maxTouchPoints: 5,
      standalone: true,
    });
    expect(detectBrowserEnvironment()).toEqual({
      isAppleMobile: true,
      isStandalone: true,
      isEmbedded: false,
      isSecureContext: true,
    });

    stubEnvironment({ userAgent: IPAD_UA, platform: 'iPad', embedded: true, secure: false });
    expect(detectBrowserEnvironment()).toEqual({
      isAppleMobile: true,
      isStandalone: false,
      isEmbedded: true,
      isSecureContext: false,
    });

    stubEnvironment();
    expect(detectBrowserEnvironment()).toEqual({
      isAppleMobile: false,
      isStandalone: false,
      isEmbedded: false,
      isSecureContext: true,
    });
  });
});

describe('shareLocationOnceFromBrowser', () => {
  it('rejects with unsupported when geolocation is missing', async () => {
    stubEnvironment({ hasGeolocation: false });
    await expect(shareLocationOnceFromBrowser()).rejects.toMatchObject({ code: 'unsupported' });
  });

  it('rejects with insecure outside a secure context without asking for a position', async () => {
    stubEnvironment({ secure: false });
    await expect(shareLocationOnceFromBrowser()).rejects.toMatchObject({ code: 'insecure' });
    expect(calls).toHaveLength(0);
  });

  it('starts geolocation synchronously and publishes the fix once', async () => {
    stubEnvironment();
    const promise = shareLocationOnceFromBrowser();
    // The first request must start in the same task as the caller's click.
    expect(calls).toHaveLength(1);
    expect(calls[0].options).toEqual({
      enableHighAccuracy: true,
      timeout: 20_000,
      maximumAge: 60_000,
    });

    calls[0].success(makePosition());
    await expect(promise).resolves.toBeNull();
    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(rpcMock).toHaveBeenCalledWith('publish_web_location', {
      p_lat: 52.52,
      p_lng: 13.405,
      p_accuracy_meters: 15,
    });
  });

  it('retries with low accuracy after a native geolocation timeout', async () => {
    stubEnvironment();
    impl = (success, error) => {
      if (calls.length === 1) error(makeGeoError(3));
      else success(makePosition(52.5, 13.4, 40));
    };
    await expect(shareLocationOnceFromBrowser()).resolves.toBeNull();
    expect(calls).toHaveLength(2);
    expect(calls[1].options).toEqual({
      enableHighAccuracy: false,
      timeout: 12_000,
      maximumAge: 60_000,
    });
    expect(rpcMock).toHaveBeenCalledWith('publish_web_location', {
      p_lat: 52.5,
      p_lng: 13.4,
      p_accuracy_meters: 40,
    });
  });

  it('maps permission errors to denied or embedded without retrying', async () => {
    stubEnvironment();
    impl = (_success, error) => error(makeGeoError(1));
    await expect(shareLocationOnceFromBrowser()).rejects.toMatchObject({
      code: 'denied',
      watchdogExpired: false,
    });
    expect(calls).toHaveLength(1);

    calls = [];
    stubEnvironment({ embedded: true, userAgent: IPAD_UA, platform: 'iPad' });
    impl = (_success, error) => error(makeGeoError(1));
    await expect(shareLocationOnceFromBrowser()).rejects.toMatchObject({
      code: 'embedded',
      watchdogExpired: false,
    });
    expect(calls).toHaveLength(1);
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('does not retry when the permission watchdog expires', async () => {
    vi.useFakeTimers();
    stubEnvironment();
    impl = () => {
      // The user never answers the permission prompt.
    };
    const promise = shareLocationOnceFromBrowser();
    const rejection = expect(promise).rejects.toMatchObject({
      code: 'timeout',
      watchdogExpired: true,
    });
    await vi.advanceTimersByTimeAsync(59_999);
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    await rejection;
    expect(calls).toHaveLength(1);
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('shows stalled after 20 seconds in an iOS home screen app', async () => {
    vi.useFakeTimers();
    stubEnvironment({ userAgent: IPAD_UA, platform: 'iPad', standalone: true });
    impl = () => {
      // iOS home screen apps can swallow the prompt and never call back.
    };
    const promise = shareLocationOnceFromBrowser();
    const rejection = expect(promise).rejects.toMatchObject({
      code: 'stalled',
      watchdogExpired: true,
    });
    await vi.advanceTimersByTimeAsync(19_999);
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    await rejection;
    expect(calls).toHaveLength(1);
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('exposes watchdog state on BrowserLocationError instances', () => {
    const error = new BrowserLocationError('timeout', true);
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe('timeout');
    expect(error.watchdogExpired).toBe(true);
  });
});
