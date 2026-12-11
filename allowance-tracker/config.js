// Supabase settings. On Cloudflare or Vercel, set the SUPABASE_URL and
// SUPABASE_PUBLISHABLE_KEY build variables instead; build-config.mjs fills this
// file in at build time. For testing on your own computer you can paste the
// values here, but don't commit them.
//
// Use the publishable key (sb_publishable_...). It is safe in a browser because
// Row Level Security decides what it can reach. NEVER put the secret key
// (sb_secret_...) or the service_role key here.
export const SUPABASE_URL = "PASTE_PROJECT_URL";
export const SUPABASE_PUBLISHABLE_KEY = "PASTE_PUBLISHABLE_KEY";
