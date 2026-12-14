# SHERP4 Phone Tracker

A private, mobile-first inventory tracker for a phone reseller. Track stock, purchase and sale details, per-device expenses, 3uTools diagnostics, photos, and sale profit.

## Stack

- React 19 + TypeScript + Vite 6
- Tailwind CSS 4
- Firebase Auth + Firestore (realtime sync)
- Cloudinary unsigned image uploads
- Deployed as a static SPA on Cloudflare

There is no backend server. OCR/Gemini/Express were removed.

## Local setup

Prerequisites: Node.js 20+ and npm.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy the environment template and fill in your Firebase + Cloudinary values:

   ```bash
   cp .env.example .env.local
   ```

   Never commit `.env.local`.

3. Start the app:

   ```bash
   npm run dev
   ```

   Vite runs at <http://localhost:3000>.

## Firebase setup

1. Create a Firebase project and a Web app.
2. Enable **Authentication → Sign-in method → Google**.
3. Add `localhost` and your production domain under **Authentication → Settings → Authorized domains**.
4. Create a Firestore database.
5. The owner email is hardcoded in [`firestore.rules`](firestore.rules). Change it if you use a different Google account.
6. Deploy the rules:

   ```bash
   npm run deploy:rules
   ```

The app is intentionally single-owner. Do not add multi-user access unless you also update the rules.

## Cloudinary setup

1. Create a Cloudinary account and an **unsigned** upload preset.
2. Restrict the preset to images, a reasonable max size (the app rejects files over 10 MB), and your production domain where Cloudinary supports it.
3. Set `VITE_CLOUDINARY_CLOUD_NAME` and `VITE_CLOUDINARY_UPLOAD_PRESET` in `.env.local`.

The Cloudinary cloud name and preset are visible in the client bundle, which is normal for unsigned uploads. Keep the preset restricted; use signed uploads behind a Worker later if you need tighter control.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start Vite on port 3000 |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Preview the production build |
| `npm run lint` | TypeScript check (`tsc --noEmit`) |
| `npm run clean` | Remove `dist/` |
| `npm run deploy` | Build and deploy static assets with Wrangler |
| `npm run deploy:rules` | Deploy Firestore rules with Firebase CLI |

## Cloudflare deploy

```bash
npm run deploy
```

`wrangler.jsonc` serves `dist/` as a single-page application. Because there is no server, no API routes are deployed.

## Data notes

- Phones are stored in the `phones` collection.
- Per-device expenses are stored in `expenses`.
- `createdAt` is a millisecond timestamp.
- The JSON backup button in Settings downloads `phones` and `expenses`. Use the
  Restore From Backup button to import a backup; records are validated against
  the same invariants Firestore rules enforce, and original document IDs are
  preserved so expense links stay intact.

## PWA

The app is a progressive web app. Vite (`vite-plugin-pwa`) generates a service
worker (`sw.js`) on every production build, caches static assets, and prompts
users to reload when a new version is deployed. Install it from the browser to
run standalone.
