# TechnoShine Admin Portal

The TechnoShine admin frontend is a React and Vite application that connects to the Technoshine REST API over HTTP.

## Run locally

1. Install dependencies with `npm install`.
2. Set `VITE_API_BASE_URL=http://127.0.0.1:8000` in `.env.local`.
3. Start the frontend with `npm run dev`, then open the Vite URL (normally `http://localhost:5173`).
4. Sign in with an account already provisioned by the API.

The API must allow the frontend's exact local origin through CORS. Common allowed local ports include 3000, 5173, and 5500. If Vite uses a different port, configure that exact scheme and origin in the API's `CORS_ALLOWED_ORIGINS` setting and restart the API. Do not use wildcard origins.

`VITE_API_BASE_URL` is the API origin only, without a trailing slash or `/api` path. It can be set for another environment at build time; no production URL or credentials are bundled in the source.

## Authentication and data access

- Login uses `POST /api/login`. When “Remember me on this device” is selected, the token and user are saved in browser local storage and restored after a page refresh; otherwise the token remains in memory only. The API controls token expiration based on the user's role and `remember_me`.
- Protected requests include `Authorization: Bearer <token>`.
- A 401 clears the token and returns the user to the login form. A 403 is displayed as access denied.
- Logout calls `POST /api/logout` and clears the local session.
- Admin/editor content is accessed through the API endpoints. The frontend does not connect directly to a database.
- Image fields store URLs or paths; the API does not provide file uploads.
- Users and visitor analytics are only requested/displayed for admin accounts. Admins can create user accounts with an initial password; the API hashes it and never returns it. The API remains responsible for authorization.

## Available scripts

```powershell
npm run dev      # Start the Vite development server
npm run build    # Create a production build
npm run preview  # Preview the production build
npm run lint     # Run ESLint
```
