# Harshith & Nidhi Wedding Portal

A responsive React and Vite wedding portal with guest information, RSVP, gallery, games, live stream, and an admin dashboard.

## Development and deployment

Run `npm install` and `npm run dev` for local development. Run `npm run build` to create the static site in `dist/`. The repository includes a Render static-site configuration with an SPA fallback.

## Data storage and retention

Portal data is currently stored in the browser's `localStorage`. It survives reloads and is synchronized between open tabs on the same origin. Records are not automatically expired; admins can remove invitees, expenses, accounts, photos, game rounds, and RSVP responses through the available management features. Browser data is device- and browser-specific and may also be cleared by browser settings.

The Firebase configuration values in `src/services/firebase.js` are not currently used to connect to Firestore. Shared, cross-device records require a configured cloud database, authentication, and deployed security rules; do not treat browser-local storage as a shared or protected production database.
