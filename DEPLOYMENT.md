# Deploying Engi Premium to Cloudflare Workers

Engi Premium ships as a deterministic Vite React Progressive Web App (`dist/`) paired with a Cloudflare Worker (`src/worker.ts` + `server/api.ts`) enforcing Firebase ID token verification and Cloudflare KV approved-student access control across all protected APIs and private course PDFs (`/assets/aistudio/*`).

## 1. Prerequisites

1. Node.js 20+ installed locally.
2. A Cloudflare account with [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/) authenticated (`npx wrangler login`).
3. A Firebase project (`firebase-applet-config.json` already configured with project `gen-lang-client-0020743448`).

## 2. Configure Firebase Authentication Providers

In the Firebase Console for project `gen-lang-client-0020743448`:

1. Navigate to **Authentication → Sign-in method**.
2. Enable **Email/Password** (required for administrator-provisioned student login, email verification, and password reset).
3. Add your production `*.workers.dev` or custom domain to **Authentication → Settings → Authorized domains**.

## 3. Create & Bind the Cloudflare KV Allowlist Namespace

Create the KV namespace used to store approved student emails, revoked statuses, and administrator role overrides:

```bash
npx wrangler kv namespace create APPROVED_STUDENTS_KV
```

Update `wrangler.jsonc` with the returned `id`:

```jsonc
"kv_namespaces": [
  {
    "binding": "APPROVED_STUDENTS_KV",
    "id": "<YOUR_CLOUDFLARE_KV_NAMESPACE_ID>"
  }
]
```

## 4. Configure Worker Secrets

Never commit real secrets into `wrangler.jsonc` or Git. Add runtime secrets directly in Cloudflare:

- **Course Administrator Emails (`ADMIN_EMAILS`)**: comma-separated lowercase administrator email addresses authorized to manage the allowlist and enter `/admin`.
- **Bootstrap Admin API Secret (`ADMIN_API_SECRET`)**: optional server-to-server secret (`X-Admin-Secret` header) for seeding the initial allowlist via CLI/CI.
- **Access code verification (`ENGI_LICENCE_SECRET`)**: optional comma-separated production licence codes.
- **Live YouTube playlist sync (`YOUTUBE_API_KEY`)**: optional YouTube Data API v3 key.

```bash
npx wrangler secret put ADMIN_EMAILS
npx wrangler secret put ADMIN_API_SECRET
npx wrangler secret put ENGI_LICENCE_SECRET
npx wrangler secret put YOUTUBE_API_KEY
```

## 5. Build, Test & Deploy

Run the full test suite and production build:

```bash
npm install
npm run build
```

Preview locally with Wrangler or deploy directly to Cloudflare Workers:

```bash
npx wrangler dev
npx wrangler deploy
```

## 6. Post-Deploy Security Verification Checklist

1. Confirm unauthenticated access fails closed:
   - `GET /api/course/bootstrap` returns `401` JSON (`TOKEN_MISSING`).
   - `GET /api/admin/allowlist` returns `401` JSON (`TOKEN_MISSING`).
   - `GET /assets/aistudio/faqs_390712b9.pdf` returns `401` JSON (`TOKEN_MISSING`).
   - `GET /api/health` returns `200` JSON with `"ok": true`.
2. Sign in as an administrator listed in `ADMIN_EMAILS` (with a verified Firebase email) and add approved student emails in **Admin Allowlist**.
3. Verify that unverified or unapproved accounts are blocked at the Email Verification / Access Denied screens, while verified and approved students enter their UID-isolated workspace normally.
