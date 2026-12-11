# Allowance tracker

A simple allowance tracker in Philippine pesos. Each person creates an account, sets a weekly or monthly allowance, and logs what they spend by category (food, transport, school, load, other). The app shows:

- how much is left
- how much they can spend per day for the rest of the period
- what they spent today
- whether they're spending faster or slower than an even pace

It's plain HTML, CSS and JavaScript with no framework. Sign-in and data use [Supabase](https://supabase.com) (Auth + Postgres), so entries follow the user to any device. It's a PWA, so it installs on a phone like an app and the app itself opens offline.

## How the data is protected

- **Sign-in is required.** Nothing loads until a user signs in with email and password.
- **Email must be confirmed.** New accounts get a confirmation link and can't sign in until they open it.
- **Each user sees only their own rows.** `supabase/schema.sql` turns on Row Level Security for both tables, and every policy checks that the row belongs to the signed-in user. Visitors who aren't signed in can't read or write anything.
- **The database checks every write.** Amounts must be above ₱0 (up to ₱1,000,000 per entry), categories must be one of the five, notes are 80 characters or fewer, and dates must be real dates.
- **Only the publishable key ships to the browser.** It's meant to be public, because Row Level Security decides what it can reach. The build refuses to run if a secret key (`sb_secret_...` or `service_role`) is put in its place.
- **Passwords:** at least 8 characters with a letter and a number, checked in the app. Set the same rule in Supabase (below) so the server enforces it too.
- **Security headers** (`_headers` for Cloudflare, `vercel.json` for Vercel) set a strict Content Security Policy that only allows this site and your Supabase project, HTTPS-only (HSTS), no framing, and no camera, microphone or location access.
- **The Supabase library is bundled** in `vendor/`, so no outside script runs on the page.
- **User text is never inserted as HTML**, so a note can't run code on the page.
- **Signing out** clears this device's saved copy of your data.

## Setup

### 1. Create the Supabase project

1. Sign up at [supabase.com](https://supabase.com) and create a project. Pick a region close to you (for example Southeast Asia, Singapore) and save the database password somewhere safe.
2. **Create the tables:** SQL Editor > New query, paste all of `supabase/schema.sql`, and click **Run**.
3. **Password rules:** Authentication > Sign In / Providers > Email. Keep **Confirm email** on, set the minimum password length to 8, and require letters and digits.
4. **Site URL:** Authentication > URL Configuration. Set **Site URL** to your live address (for example `https://allowance-tracker.your-name.workers.dev`) and add the same address under **Redirect URLs**. Confirmation and password reset links use it.
5. **Get your keys:** click **Connect** at the top of the project. Copy the **Project URL** and the **publishable key** (`sb_publishable_...`). Never use the secret key in this app.

### 2. Email sending (needed for other people to sign up)

Supabase's built-in email only sends to members of your Supabase team, and only 2 emails an hour. That's enough to test with your own email. Before other people can create accounts, connect a free email service under Authentication > Emails > SMTP Settings (for example Resend or Brevo), or turn off **Confirm email** (not recommended).

### 3. Host it

The site needs HTTPS for sign-in, offline mode and installing. The app files are in the `allowance-tracker/` folder of this repo.

Keep your Supabase settings in the host's build variables instead of committing them. At build time, `build-config.mjs` writes them into `config.js`. Leave `config.js` in the repo with its placeholders.

| Build variable | Value |
|---|---|
| `SUPABASE_URL` | your Project URL, like `https://abcd1234.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | your publishable key, `sb_publishable_...` |

**Cloudflare Workers (Workers Builds):** connect this repo in Workers & Pages. `wrangler.jsonc` at the repo root tells Cloudflare to serve the `allowance-tracker` folder.
- Build command: `node allowance-tracker/build-config.mjs`
- Deploy command: `npx wrangler deploy`
- Settings > Build > Variables and secrets: add the two variables above, then retry the build

`_headers` adds the security headers, and `.assetsignore` keeps the setup files off the live site.

**Vercel:** import the repo, set Root Directory to `allowance-tracker`, Framework Preset **Other**, Build Command `node build-config.mjs`, Output Directory `.`, and add the two variables under Settings > Environment Variables. `vercel.json` adds the security headers.

### Run it locally

Paste your URL and publishable key into `config.js` (don't commit them), then:

```
npx serve allowance-tracker
```

Add `http://localhost:3000` to Supabase's Redirect URLs if you test sign-up locally.

## Install it like an app

- **Android (Chrome):** open the site, tap the three-dot menu, then **Install app** or **Add to Home screen**.
- **iPhone (Safari):** open the site, tap **Share**, then **Add to Home Screen**.

Open the email confirmation link in the same browser you signed up in.

## Files

- `index.html`: the page and styles
- `app.js`: sign-in, data and the tracker logic
- `config.js`: your Supabase URL and publishable key (filled in at build time)
- `build-config.mjs`: writes `config.js` from build variables and blocks secret keys
- `supabase/schema.sql`: tables, checks and Row Level Security policies
- `vendor/`: the Supabase JavaScript library (MIT license)
- `manifest.webmanifest`, `sw.js`, icons: install and offline support
- `_headers`, `vercel.json`: security headers for hosting

## Data layout

```
settings   user_id, amount, period ('weekly' | 'monthly'), start (date)
entries    id, user_id, amt, cat, note, date, created_at
```
