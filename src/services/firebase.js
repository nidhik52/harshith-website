// Single Firebase initialisation point for the whole app.
// Configuration comes from Vite environment variables (see .env.example).
import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, connectAuthEmulator } from "firebase/auth";
import {
  initializeFirestore,
  getFirestore,
  connectFirestoreEmulator,
  persistentLocalCache,
  persistentMultipleTabManager,
  memoryLocalCache
} from "firebase/firestore";
import { getStorage, connectStorageEmulator } from "firebase/storage";
import { getFunctions, connectFunctionsEmulator } from "firebase/functions";
import { initTelemetry } from "./telemetry";

const env = import.meta.env;

export const FIREBASE_CONFIG = {
  apiKey: env.VITE_FIREBASE_API_KEY || "",
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || "",
  projectId: env.VITE_FIREBASE_PROJECT_ID || "",
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || "",
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: env.VITE_FIREBASE_APP_ID || "",
  // Google Analytics (optional): enables Analytics + Performance Monitoring.
  ...(env.VITE_FIREBASE_MEASUREMENT_ID ? { measurementId: env.VITE_FIREBASE_MEASUREMENT_ID } : {})
};

export const USE_EMULATORS = env.VITE_USE_FIREBASE_EMULATORS === "true";

// Firestore database ID. Projects can use the "(default)" database or a named one.
export const FIRESTORE_DATABASE_ID = env.VITE_FIRESTORE_DATABASE_ID || "(default)";

// Region of the Cloud Function that mirrors membership into sign-in tokens.
export const FUNCTIONS_REGION = env.VITE_FUNCTIONS_REGION || "asia-south1";

// Guests sign in with a short username; it is mapped to a synthetic e-mail
// address so it can be stored as a Firebase Authentication e-mail/password user.
export const GUEST_EMAIL_DOMAIN =
  env.VITE_GUEST_EMAIL_DOMAIN || "guests.harshith-nidhi-wedding.web.app";

export const isFirebaseConfigured = () =>
  Boolean(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId && FIREBASE_CONFIG.appId);

let services = null;

const createFirestore = (app) => {
  try {
    // Offline cache keeps the site readable during short network drops.
    const canPersist = typeof window !== "undefined" && "indexedDB" in window && !USE_EMULATORS;
    return initializeFirestore(
      app,
      {
        localCache: canPersist
          ? persistentLocalCache({ tabManager: persistentMultipleTabManager() })
          : memoryLocalCache(),
        ignoreUndefinedProperties: true
      },
      FIRESTORE_DATABASE_ID
    );
  } catch {
    // Already initialised (e.g. hot reload) – reuse the existing instance.
    return getFirestore(app, FIRESTORE_DATABASE_ID);
  }
};

export const getFirebase = () => {
  if (services) return services;
  if (!isFirebaseConfigured()) {
    throw new Error("Firebase is not configured. Set the VITE_FIREBASE_* variables.");
  }
  const app = getApps().length ? getApp() : initializeApp(FIREBASE_CONFIG);
  const auth = getAuth(app);
  const db = createFirestore(app);
  const storage = getStorage(app);
  const functions = getFunctions(app, FUNCTIONS_REGION);

  if (USE_EMULATORS) {
    const host = env.VITE_FIREBASE_EMULATOR_HOST || "127.0.0.1";
    connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(db, host, 8080);
    connectStorageEmulator(storage, host, 9199);
    connectFunctionsEmulator(functions, host, 5001);
  }

  services = { app, auth, db, storage, functions };
  initTelemetry(app, { config: FIREBASE_CONFIG, useEmulators: USE_EMULATORS });
  return services;
};

// Converts a guest username (or an e-mail address) into the auth e-mail.
export const toAuthEmail = (identifier) => {
  const value = String(identifier || "").trim().toLowerCase();
  if (value.includes("@")) return value;
  return `${value}@${GUEST_EMAIL_DOMAIN}`;
};

export const usernameFromEmail = (email) => {
  const value = String(email || "").toLowerCase();
  const suffix = `@${GUEST_EMAIL_DOMAIN}`;
  return value.endsWith(suffix) ? value.slice(0, -suffix.length) : value;
};
