// Google Analytics + Firebase Performance Monitoring for the live site.
//
// Switched on only when VITE_FIREBASE_MEASUREMENT_ID is set and the site is
// not running against the local emulators (tests never send data). Both SDKs
// load in the background after the page is up, so they never slow it down.
// track() calls made before they are ready are queued, and are no-ops when
// telemetry is off.
const queue = [];
let analytics = null;
let logEventFn = null;
let started = false;

const idle = (fn) =>
  typeof window !== "undefined" && "requestIdleCallback" in window
    ? window.requestIdleCallback(fn, { timeout: 4000 })
    : setTimeout(fn, 1500);

export const telemetryEnabled = (config, useEmulators) =>
  Boolean(config?.measurementId) && !useEmulators && typeof window !== "undefined";

/** Starts Performance Monitoring and Analytics for the given Firebase app (once). */
export const initTelemetry = (app, { config, useEmulators }) => {
  if (started || !telemetryEnabled(config, useEmulators)) return;
  started = true;
  idle(async () => {
    try {
      // Page-load timings, network request latency (Firestore, Storage, the
      // Cloud Function) and slow frames, broken down by device and country.
      const { getPerformance } = await import("firebase/performance");
      getPerformance(app);
    } catch (error) {
      console.warn("Performance Monitoring not started", error);
    }
    try {
      const { isSupported, getAnalytics, logEvent } = await import("firebase/analytics");
      if (!(await isSupported())) return;
      analytics = getAnalytics(app);
      logEventFn = logEvent;
      queue.splice(0).forEach(([name, params]) => logEvent(analytics, name, params));
    } catch (error) {
      console.warn("Analytics not started", error);
    }
  });
};

/** Records a usage event, e.g. track("media_play", { media_type: "video" }). */
export const track = (name, params = {}) => {
  if (!started) return;
  if (analytics && logEventFn) logEventFn(analytics, name, params);
  else if (queue.length < 100) queue.push([name, params]);
};
