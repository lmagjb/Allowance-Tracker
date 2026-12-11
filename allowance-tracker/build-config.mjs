// Writes config.js from environment variables at build time, so your Supabase
// settings live in Cloudflare (or Vercel) instead of the repo.
//
// Cloudflare: Build command  node allowance-tracker/build-config.mjs
//
// If the variables aren't set (for example on your own computer), the existing
// config.js is left as it is.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const url = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
const key = (process.env.SUPABASE_PUBLISHABLE_KEY || "").trim();

if (!url && !key) {
  console.log("No SUPABASE_* environment variables found; keeping config.js as it is.");
  process.exit(0);
}
if (!url || !key) {
  console.error("Set both SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.");
  process.exit(1);
}
if (!/^https:\/\/\S+$/i.test(url)) {
  console.error("SUPABASE_URL must start with https://");
  process.exit(1);
}
// Refuse keys that bypass Row Level Security. They must never reach a browser.
const looksSecret = key.startsWith("sb_secret_") || (() => {
  try { return JSON.parse(Buffer.from(key.split(".")[1] || "", "base64url").toString()).role === "service_role"; } catch { return false; }
})();
if (looksSecret) {
  console.error("SUPABASE_PUBLISHABLE_KEY is a secret key. Use the publishable key (sb_publishable_...) instead, and rotate the secret key in Supabase since it may have been exposed.");
  process.exit(1);
}

const out = join(dirname(fileURLToPath(import.meta.url)), "config.js");
writeFileSync(out,
  "// Generated at build time from environment variables.\n" +
  "export const SUPABASE_URL = " + JSON.stringify(url) + ";\n" +
  "export const SUPABASE_PUBLISHABLE_KEY = " + JSON.stringify(key) + ";\n");
console.log("Wrote config.js for " + url);
