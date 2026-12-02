# TechnoShine Admin

Temporary React/Vite admin portal using the existing PHP API authentication and dashboard counts endpoints.

## Run locally with the online API

1. `API_PROXY_TARGET` is set in `.env.local` to `https://www.technoshineph.com/api/admin.php`, the API endpoint verified to return JSON.
2. Run `npm run dev` and open the local Vite URL.
3. Sign in with an account already configured by the API.

Vite proxies local `/api/admin.php` requests to the configured endpoint, allowing the browser to use the API session cookie without cross-origin requests. The password is sent only to the API and is not saved by this app.

The API host must execute PHP and return JSON from `/api/admin.php`. The PHP source is in `public/api/admin.php`; it is copied into Vite's output under the same path for the documented cPanel deployment. The API checks for `technoshine-db.php` in the parent of `/api`, inside `/api`, then two levels above `/api`. Keep credentials out of Git and block direct HTTP access if the file is inside the webroot. Direct cross-origin browser requests are not supported because the API does not return CORS headers.

## Password recovery

The API creates the `password_resets` table automatically. To send recovery codes, configure an SMTP account in PHP on the API host. Either set `TECHNOSHINE_SMTP_HOST`, `TECHNOSHINE_SMTP_PORT`, `TECHNOSHINE_SMTP_SECURITY` (`tls` or `ssl`), `TECHNOSHINE_SMTP_USER`, `TECHNOSHINE_SMTP_PASS`, and `TECHNOSHINE_SMTP_FROM`, or create `technoshine-mail.php` outside the deployed webroot using `technoshine-mail.example.php` as a template. Optional sender display name: `TECHNOSHINE_SMTP_FROM_NAME`.

For cPanel, keep `technoshine-mail.php` in the account home directory above the deployed webroot. The API checks that location first, then checks the webroot/API folders as fallbacks; remove any duplicate config files from those fallback locations so they cannot shadow the account-home config. For local PHP development, keep it outside the repository and webroot. Do not put SMTP credentials in `.env`, frontend code, `public/`, or Git. The PHP host must have OpenSSL and PDO MySQL enabled and use an SMTP server that supports `AUTH LOGIN` over TLS or SSL.

Verification codes are stored only as `password_hash()` values, expire after 10 minutes, and allow up to five attempts. Code requests are limited to three per 15 minutes, with at least one minute between requests. A verified code grants a random, short-lived reset authorization; only its SHA-256 hash is stored server-side. Password updates require 12–72 bytes with lowercase, uppercase, a number, and a special character. Resetting the password invalidates the authorization and all existing admin sessions.

## Project structure

- `src/components/` — login and dashboard UI
- `src/services/api.js` — API requests and session handling
- `src/App.jsx` — session and page state
- `public/api/admin.php` — PHP API, deployed alongside the frontend assets
