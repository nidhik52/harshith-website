import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/rules/**/*.test.js", "tests/integration/**/*.test.js"],
    testTimeout: 30000,
    hookTimeout: 60000,
    fileParallelism: false,
    env: {
      VITE_FIREBASE_API_KEY: "demo-api-key",
      VITE_FIREBASE_AUTH_DOMAIN: "demo-wedding-rules.firebaseapp.com",
      VITE_FIREBASE_PROJECT_ID: "demo-wedding-rules",
      VITE_FIREBASE_STORAGE_BUCKET: "demo-wedding-rules.appspot.com",
      VITE_FIREBASE_APP_ID: "1:000000000000:web:demo",
      VITE_USE_FIREBASE_EMULATORS: "true",
      // Same database the rules and the function are generated for (see test:rules).
      VITE_FIRESTORE_DATABASE_ID: "(default)"
    }
  }
});
