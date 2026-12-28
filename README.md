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

- Login uses `POST /api/login` with `remember_me` enabled. The API sets the session lifetime. “Remember email address” controls only the email shown on the login form.
- Protected requests include `Authorization: Bearer <token>`.
- A 401 clears the token and returns the user to the login form. A 403 is displayed as access denied.
- Logout calls `POST /api/logout` and clears the local session.
- The API enforces permissions. Login returns the role, and saved sessions are checked with `GET /api/me` before the workspace opens.

## User roles

In **Users → Add User**, enter the email and initial password, optionally add a name, and select a role. Editor is the default. The API supports listing and creating accounts. Super Admin cannot be assigned through this form.

| Role | Website content | Users, activity log and visitor analytics |
| --- | --- | --- |
| Admin, Super Admin | View, add, edit, delete | Yes |
| Editor | View, add, edit, delete | No |
| Product Manager | No access | No |
| Product Encoder | View, add | No |
| Viewer | View | No |

These permissions apply to Service Pages, Content Sections, Gallery Images, Service Images, Employees and Social Reels. Replacing an existing image and reordering reels both require edit access.

The Super Admin sidebar separates **Admin**, **Main Page** and **Products**. Super Admin has read-only access to the catalog and product tables.

Product Managers go directly to `/administrator/products`. Their workspace shows a read-only Product Catalog and five editable tables for categories, items, guides, variants and prices. They can add and edit rows. Existing keys and QR slugs stay fixed. The main dashboard and website content endpoints reject Product Manager sessions.

## Available scripts

```powershell
npm run dev      # Start the Vite development server
npm run build    # Create a production build
npm run preview  # Preview the production build
npm run lint     # Run ESLint
node --test      # Check role permissions
```
