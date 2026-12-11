# Allowance tracker

A simple allowance tracker in Philippine pesos. Each person creates an account, sets a weekly or monthly allowance, and logs what they spend by category (food, transport, school, load, other). The app shows:

- how much is left
- how much they can spend per day for the rest of the period
- what they spent today
- whether they're spending faster or slower than an even pace

It's plain HTML, CSS and JavaScript with no build step. Sign-in uses Firebase Authentication and the data is stored in Cloud Firestore, so it follows the user to any device. It's a PWA, so it installs on a phone like an app and opens offline.

## How the data is protected

- **Sign-in is required.** Nothing loads until a user signs in. Accounts use email and password (or Google).
- **Email must be verified.** New email accounts get a verification link and can't open the app until they click it. The security rules check this too, so it can't be skipped from the browser.
- **Each user sees only their own data.** Data is stored under `users/{uid}`, and `firestore.rules` lets only that signed-in user read or write it. Every other path is denied.
- **Writes are validated on the server.** The rules only accept the expected fields, types and limits (for example, an amount above ₱0 and up to ₱1,000,000, a known category, a note of 80 characters or fewer).
- **Passwords:** at least 8 characters with a letter and a number. Turn on Firebase's password policy (below) so the server enforces it too.
- **The Firebase config is not a secret.** `firebase-config.js` holds values that every Firebase web app sends to the browser. The security rules are what protect the data, and App Check (optional) stops other sites and scripts from using your project.
- **Security headers** (`vercel.json` for Vercel, `_headers` for Cloudflare Pages) set a strict Content Security Policy, HTTPS-only (HSTS), no framing, and no camera, microphone or location access.
- **User text is never inserted as HTML**, so a note can't run code on the page.

## Setup

### 1. Create the Firebase project

1. Go to the [Firebase console](https://console.firebase.google.com) and create a project (Google Analytics is not needed).
2. **Add a web app:** Project settings > General > Your apps > the `</>` icon. Copy the `firebaseConfig` values into `firebase-config.js`.
3. **Turn on sign-in:** Build > Authentication > Get started > Sign-in method. Enable **Email/Password**, and **Google** if you want the Google button.
4. **Password policy:** Authentication > Settings > Password policy. Require at least 8 characters with letters and numbers, and set it to **Require enforcement**.
5. **Email enumeration protection:** Authentication > Settings > User actions. Make sure it's on, so the sign-in form doesn't reveal which emails have accounts.
6. **Authorized domains:** Authentication > Settings > Authorized domains. Add the domain where you host the app (for example `your-app.vercel.app`). `localhost` is already there for testing.
7. **Create the database:** Build > Firestore Database > Create database, pick a location close to you (for example `asia-southeast1`), and start in **production mode**.

### 2. Deploy the security rules

Either way works:

- **Console:** Firestore Database > Rules, paste the contents of `firestore.rules`, and click **Publish**.
- **Firebase CLI**, from this folder:
  ```
  npm install -g firebase-tools
  firebase login
  firebase use --add
  firebase deploy --only firestore:rules
  ```

Don't skip this step. Without these rules the app either can't load data (production mode) or leaves it open to anyone (test mode).

### 3. Optional: App Check

App Check makes Firebase accept requests only from your own site.

1. Create a reCAPTCHA v3 key in the [reCAPTCHA admin console](https://www.google.com/recaptcha/admin) for your domain.
2. In Firebase: Build > App Check > Apps, register the web app with reCAPTCHA v3 and paste the secret key there.
3. Put the **site key** in `appCheckSiteKey` in `firebase-config.js` and deploy.
4. Once requests show as verified in the App Check dashboard, click **Enforce** for Cloud Firestore and Authentication.

### 4. Host it

The site needs HTTPS for sign-in, offline mode and installing. The app files are in the `allowance-tracker/` folder of this repo.

Keep your Firebase settings in the host's environment variables instead of committing them. At build time, `build-config.mjs` writes them into `firebase-config.js`. Leave `firebase-config.js` in the repo with its placeholders.

| Variable | Where it comes from |
|---|---|
| `FIREBASE_API_KEY` | `apiKey` in your Firebase web config |
| `FIREBASE_AUTH_DOMAIN` | `authDomain` |
| `FIREBASE_PROJECT_ID` | `projectId` |
| `FIREBASE_STORAGE_BUCKET` | `storageBucket` |
| `FIREBASE_MESSAGING_SENDER_ID` | `messagingSenderId` |
| `FIREBASE_APP_ID` | `appId` |
| `APPCHECK_SITE_KEY` | optional, your reCAPTCHA v3 site key |

These values still reach the browser, because a web app needs them to talk to Firebase. Environment variables keep them out of your repo; the security rules are what protect the data.

**Cloudflare Workers (Workers Builds):** connect this repo in Workers & Pages > Create application > Import a repository. `wrangler.jsonc` at the repo root tells Cloudflare to serve the `allowance-tracker` folder.
- Build command: `node allowance-tracker/build-config.mjs`
- Deploy command: `npx wrangler deploy`
- Build variables: add the variables above under Settings > Build > Variables and secrets, then retry the build

`_headers` adds the security headers, and `.assetsignore` keeps the setup files off the live site.

**Cloudflare Pages:** Workers & Pages > Create application > Pages > Import an existing Git repository > pick this repo.
- Production branch: `main`
- Build command: `node allowance-tracker/build-config.mjs`
- Build output directory: `allowance-tracker`
- Environment variables: add the ones above (Settings > Variables and Secrets after the first deploy, then redeploy)

`_headers` adds the security headers.

**Vercel:** import the repo, set Root Directory to `allowance-tracker`, Framework Preset **Other**, Build Command `node build-config.mjs`, Output Directory `.`, and add the variables above under Settings > Environment Variables. `vercel.json` adds the security headers.

After the first deploy, add the site's address (for example `your-app.your-name.workers.dev` or `your-app.pages.dev`) to Firebase: Authentication > Settings > Authorized domains.

If you use a custom `authDomain`, add it to `frame-src` in the Content Security Policy in `vercel.json` and `_headers`.

### Run it locally

```
npx serve allowance-tracker
```

Then open the address it prints. The offline service worker only runs over HTTPS, but sign-in works on `localhost`.

## Install it like an app

- **Android (Chrome):** open the site, tap the three-dot menu, then **Install app** or **Add to Home screen**.
- **iPhone (Safari):** open the site, tap **Share**, then **Add to Home Screen**. In the installed app on iPhone, use email sign-in if the Google button doesn't open.

## Files

- `index.html`: the page and styles
- `app.js`: sign-in, data and the tracker logic
- `firebase-config.js`: your Firebase web app settings (filled in at build time)
- `build-config.mjs`: writes `firebase-config.js` from environment variables
- `firestore.rules`: who can read and write what
- `firebase.json`: lets the Firebase CLI deploy the rules
- `manifest.webmanifest`, `sw.js`, icons: install and offline support
- `vercel.json`, `_headers`: security headers for hosting

## Data layout

```
users/{uid}                 amount, period ("weekly" | "monthly"), start ("YYYY-MM-DD")
users/{uid}/entries/{id}    amt, cat, note, date ("YYYY-MM-DD"), ts (milliseconds)
```
