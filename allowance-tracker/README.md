# Allowance tracker

A simple allowance tracker in Philippine pesos. Set a weekly or monthly allowance, log what you spend by category (food, transport, school, load, other), and see:

- how much you have left
- how much you can spend per day for the rest of the period
- what you spent today
- whether you're spending faster or slower than an even pace

It's one HTML file with no build step. Data is saved in the browser's localStorage, so it stays on the device you use it on.

## Install it like an app

It's a PWA (web app manifest, icons and a service worker), so once it's hosted on an https site it can be added to the home screen and works offline.

- **Android (Chrome):** open the site, tap the three-dot menu, then **Add to Home screen** or **Install app**.
- **iPhone (Safari):** open the site, tap **Share**, then **Add to Home Screen**.

## Run it locally

Any static server works, for example:

```
npx serve .
```

The service worker only registers over https (or localhost).

## Files

- `index.html` – the whole app (HTML, CSS and JS)
- `manifest.webmanifest` – app name, colours and icons
- `sw.js` – caches the app for offline use
- `icon-*.png`, `apple-touch-icon.png` – app icons
