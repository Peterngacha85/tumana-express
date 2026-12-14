import { useEffect, useRef, useState } from 'react';

export interface Fix {
  lat: number;
  lng: number;
  heading: number | null;
  speed: number | null;
}

const toFix = ({ coords }: GeolocationPosition): Fix => ({
  lat: coords.latitude,
  lng: coords.longitude,
  heading: Number.isFinite(coords.heading) ? coords.heading : null,
  speed: coords.speed,
});

const explain = (err: GeolocationPositionError) =>
  err.code === err.PERMISSION_DENIED
    ? 'Location is blocked for this site. Allow it in your browser settings, then try again.'
    : 'We cannot find your location. Turn on location on your phone.';

/** Asks for permission if needed. Rejects with a message the rider can act on. */
export const currentFix = () =>
  new Promise<Fix>((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('This browser cannot share your location. Try Chrome.'));
    navigator.geolocation.getCurrentPosition(
      (position) => resolve(toFix(position)),
      (err) => reject(new Error(explain(err))),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    );
  });

/**
 * Follows the phone's position while `active` and hands it to `send` every `everyMs`, also when
 * standing still. `send` returns false when it could not send, and is then asked again a second later.
 */
export function useLocationSharing(active: boolean, everyMs: number, send: (fix: Fix) => boolean) {
  const [fix, setFix] = useState<Fix | null>(null);
  const [problem, setProblem] = useState('');
  const latest = useRef<Fix | null>(null);
  const lastSent = useRef(0);
  const current = useRef(send);
  useEffect(() => {
    current.current = send;
  });

  useEffect(() => {
    if (!active) return;
    const update = (next: Fix | null, message: string) => {
      latest.current = next;
      setFix(next);
      setProblem(message);
    };
    const watch = navigator.geolocation.watchPosition(
      (position) => update(toFix(position), ''),
      // An old position is not sent on: to the customer it would look like the rider has stopped.
      (err) => update(null, explain(err)),
      { enableHighAccuracy: true, maximumAge: 2000 },
    );
    return () => {
      navigator.geolocation.clearWatch(watch);
      update(null, '');
      lastSent.current = 0;
    };
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      if (!latest.current || Date.now() - lastSent.current < everyMs) return;
      if (current.current(latest.current)) lastSent.current = Date.now();
    }, 1000);
    return () => clearInterval(timer);
  }, [active, everyMs]);

  return { fix, problem };
}

/** Keeps the screen on: a phone that goes to sleep stops sharing its position. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const request = async () => {
      if (document.hidden) return;
      // Refused when the battery is low. Everything else still works, so nothing to report.
      const granted = await navigator.wakeLock.request('screen').catch(() => null);
      if (stopped) void granted?.release();
      else lock = granted;
    };
    void request();
    // The browser drops the lock whenever the page is hidden.
    document.addEventListener('visibilitychange', request);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', request);
      void lock?.release();
    };
  }, [active]);
}
