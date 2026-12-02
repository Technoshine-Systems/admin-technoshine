# TechnoShine Admin Portal

A modern administration portal for TechnoShine Stonecare & Restoration. It is built with React and Vite and connects to a PHP API for authentication, password recovery, and website statistics.

## Features

- Secure admin sign-in with remember-me support
- PHP session-based authentication
- Forgot-password and OTP verification flow
- Short-lived, validated password-reset authorization
- Website dashboard statistics:
  - Live and total visitors
  - Page views
  - Employees
  - Services
  - Gallery images
  - Content sections
  - Testimonials
- Automatic session logout
- Responsive React interface

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | React 19 and Vite 8 |
| Styling | CSS |
| Notifications | Sonner |
| Backend API | PHP 8 and PDO MySQL |
| Database | MySQL or MariaDB |
| Hosting | cPanel, shared hosting, or a local PHP server |

## Project Structure

```text
admin-technoshine/
├── public/
│   └── api/
│       └── admin.php       # PHP API and authentication endpoint
├── src/
│   ├── components/         # Login, password reset, and dashboard UI
│   ├── services/api.js     # API requests and session handling
│   ├── App.jsx
│   └── main.jsx
├── .env.example            # Frontend environment template
├── package.json
└── vite.config.js          # Vite development API proxy
```

## Requirements

### Frontend

- Node.js 20 or newer
- npm, included with Node.js

### PHP API

- PHP 8.1 or newer
- PHP extensions:
  - `pdo_mysql`
  - `openssl`
- MySQL or MariaDB
- An SMTP server for password-reset emails

Make sure PDO MySQL and OpenSSL are enabled on the PHP server.

## Installation

### 1. Clone the repository

```powershell
git clone https://github.com/jakebartolay/admin-technoshine.git
cd admin-technoshine
```

### 2. Install Node dependencies

```powershell
npm install
```

### 3. Configure the API URL

Copy the example environment file:

```powershell
Copy-Item .env.example .env.local
```

Update `.env.local` if the API uses a different endpoint:

```dotenv
API_PROXY_TARGET=https://www.technoshineph.com/api/admin.php
```

The Vite development proxy forwards `/api/admin.php` requests to the configured `API_PROXY_TARGET`. This allows browser session cookies to work through the local Vite origin.

Do not place database or SMTP passwords in `.env.local`, frontend source code, or Git.

### 4. Start the development server

```powershell
npm run dev
```

Open the local URL shown in the terminal, usually:

```text
http://localhost:5173
```

Sign in using an administrator account that already exists in the API database.

## Database Configuration

The API uses MySQL or MariaDB through PDO MySQL. Database credentials can be supplied through environment variables or a PHP configuration file.

Create `technoshine-db.php` outside the Git repository in one of the locations checked by the API:

```text
<webroot-parent>/technoshine-db.php
<webroot>/api/technoshine-db.php
<two-levels-above-api>/technoshine-db.php
```

Example `technoshine-db.php`:

```php
<?php
return [
    'host' => '127.0.0.1',
    'name' => 'technoshine_data',
    'user' => 'database_username',
    'pass' => 'database_password',
];
```

Database profiles are also supported:

```php
<?php
return [
    'active' => 'production',
    'profiles' => [
        'local' => [
            'host' => '127.0.0.1',
            'name' => 'technoshine_data',
            'user' => 'root',
            'pass' => '',
        ],
        'production' => [
            'host' => 'localhost',
            'name' => 'cpanel_database_name',
            'user' => 'cpanel_database_user',
            'pass' => 'database_password',
        ],
    ],
];
```

Select a profile with `TECHNOSHINE_DB_PROFILE`.

Database credentials can alternatively be supplied using these PHP environment variables:

```text
TECHNOSHINE_DB_HOST
TECHNOSHINE_DB_NAME
TECHNOSHINE_DB_USER
TECHNOSHINE_DB_PASS
TECHNOSHINE_DB_PROFILE
```

Do not place database configuration inside `public/`, and never commit credential files to Git.

## SMTP Configuration for Password Recovery

The API creates and uses a `password_resets` table. SMTP settings are required to send verification codes.

### Option 1: PHP Environment Variables

```text
TECHNOSHINE_SMTP_HOST
TECHNOSHINE_SMTP_PORT
TECHNOSHINE_SMTP_SECURITY
TECHNOSHINE_SMTP_USER
TECHNOSHINE_SMTP_PASS
TECHNOSHINE_SMTP_FROM
TECHNOSHINE_SMTP_FROM_NAME
```

Example:

```text
TECHNOSHINE_SMTP_PORT=587
TECHNOSHINE_SMTP_SECURITY=tls
```

The SMTP security value must be `tls` or `ssl`.

### Option 2: PHP Configuration File

Create `technoshine-mail.php` using this template:

```php
<?php
return [
    'host' => 'smtp.example.com',
    'port' => 587,
    'security' => 'tls',
    'username' => 'smtp-user@example.com',
    'password' => 'smtp-password',
    'from_email' => 'admin@example.com',
    'from_name' => 'TechnoShine Stonecare & Restoration',
];
```

For cPanel, the recommended location is the account home directory, above the deployed public webroot.

Password-reset protections include:

- Verification codes expire after 10 minutes
- A maximum of 5 verification attempts
- A maximum of 3 code requests per 15 minutes
- A minimum of 1 minute between code requests
- Short-lived, one-time reset authorization
- Password resets invalidate existing admin sessions

## Create a Production Build

Build the frontend:

```powershell
npm run build
```

Production files are generated in:

```text
dist/
```

The build output includes `public/api/admin.php`.

Preview the production build locally:

```powershell
npm run preview
```

## cPanel Deployment

### 1. Build the project

```powershell
npm run build
```

### 2. Upload the contents of `dist/`

Upload everything inside `dist/` to the domain's public directory, for example:

```text
public_html/
```

The deployment should contain:

```text
public_html/index.html
public_html/assets/
public_html/api/admin.php
```

### 3. Place PHP configuration outside the public directory

Place:

- `technoshine-db.php` in the account home directory or a parent of the public webroot
- `technoshine-mail.php` in the account home directory, above the public webroot

Never place credentials in the public directory or commit them to Git.

### 4. Select PHP and enable extensions

In cPanel **MultiPHP Manager** or **Select PHP Version**:

- Use PHP 8.1 or newer
- Enable `pdo_mysql`
- Enable `openssl`

### 5. Configure the database

Create a MySQL database and database user in cPanel, grant the required privileges, and update `technoshine-db.php`.

After deployment, verify the API endpoint:

```text
https://www.technoshineph.com/api/admin.php?action=me
```

CORS headers are not required when the frontend and PHP API are deployed on the same domain.

## Available Scripts

```powershell
npm run dev      # Start the Vite development server
npm run build    # Create a production build
npm run preview  # Preview the production build locally
npm run lint     # Run ESLint
```

## Password Requirements

A new password must:

- Be between 12 and 72 bytes
- Contain a lowercase letter
- Contain an uppercase letter
- Contain a number
- Contain a special character

## Security Notes

- Database and SMTP credentials must never be committed to Git
- The API uses `Vary: Cookie` and cache-control headers
- Password-reset codes are stored using `password_hash()`
- Server-side reset authorization is stored as a SHA-256 hash
- Existing admin sessions are invalidated after a password reset
- Local `*.local` files and secret PHP configuration files are excluded in `.gitignore`

## Troubleshooting

### The server returns HTML instead of JSON

Check that:

- PHP is enabled on the server
- `API_PROXY_TARGET` is correct
- `public/api/admin.php` was uploaded to `public_html/api/admin.php`

### Cannot connect to the database

Check that:

- The database host, name, user, and password are correct
- The database user has the required privileges
- `pdo_mysql` is enabled

### Password-reset code is not received

Check:

- SMTP host, port, and security
- SMTP username and password
- `from_email` and sender settings
- cPanel email account settings and server logs

### Vite cannot connect to the API

Make sure `.env.local` contains the correct endpoint:

```dotenv
API_PROXY_TARGET=https://www.technoshineph.com/api/admin.php
```

Restart the Vite server after changing the environment file.
