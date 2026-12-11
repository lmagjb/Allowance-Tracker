// Firebase web app settings. On Cloudflare or Vercel, set the FIREBASE_* environment
// variables instead and build-config.mjs fills this file in at build time.
// For testing on your own computer you can paste the values here, but don't commit them.
// Firebase console > Project settings > General > Your apps > Web app > SDK setup and configuration > Config.
//
// These values are not secrets. Every Firebase web app ships them to the browser.
// What protects your users' data is firestore.rules (and App Check, if you turn it on).
export const firebaseConfig = {
  apiKey: "PASTE_API_KEY",
  authDomain: "PASTE_PROJECT_ID.firebaseapp.com",
  projectId: "PASTE_PROJECT_ID",
  storageBucket: "PASTE_PROJECT_ID.appspot.com",
  messagingSenderId: "PASTE_SENDER_ID",
  appId: "PASTE_APP_ID"
};

// Optional: reCAPTCHA v3 site key for Firebase App Check. Leave as is to skip App Check.
export const appCheckSiteKey = "PASTE_RECAPTCHA_V3_SITE_KEY";
