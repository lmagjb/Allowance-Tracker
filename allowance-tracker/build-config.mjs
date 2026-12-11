// Writes firebase-config.js from environment variables at build time,
// so your Firebase settings live in Cloudflare (or Vercel) instead of the repo.
//
// Cloudflare Pages: Build command  node allowance-tracker/build-config.mjs
//                   Build output   allowance-tracker
//
// If the variables aren't set (for example on your own computer), the existing
// firebase-config.js is left as it is.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const env = process.env;
const config = {
  apiKey: env.FIREBASE_API_KEY,
  authDomain: env.FIREBASE_AUTH_DOMAIN,
  projectId: env.FIREBASE_PROJECT_ID,
  storageBucket: env.FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.FIREBASE_MESSAGING_SENDER_ID,
  appId: env.FIREBASE_APP_ID
};
const required = ["apiKey", "authDomain", "projectId", "appId"];
const missing = required.filter(k => !config[k]);

if (missing.length === required.length) {
  console.log("No FIREBASE_* environment variables found; keeping firebase-config.js as it is.");
  process.exit(0);
}
if (missing.length) {
  console.error("Missing environment variables for: " + missing.join(", "));
  process.exit(1);
}
for (const k of Object.keys(config)) if (!config[k]) delete config[k];

const out = join(dirname(fileURLToPath(import.meta.url)), "firebase-config.js");
writeFileSync(out,
  "// Generated at build time from environment variables. Don't edit on the server.\n" +
  "export const firebaseConfig = " + JSON.stringify(config, null, 2) + ";\n" +
  "export const appCheckSiteKey = " + JSON.stringify(env.APPCHECK_SITE_KEY || "") + ";\n");
console.log("Wrote firebase-config.js for project " + config.projectId);
