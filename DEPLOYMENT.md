# Deploying & Operating Engi Premium (Security Upgrade Guide)

Engi Premium ships as a Vite React Progressive Web App (`dist/`) paired with a Cloudflare Worker (`src/worker.ts` + `server/api.ts`) and a per-student SQLite-backed Cloudflare Durable Object (`StudentDeviceDO`). Together they enforce Firebase ID token verification, Cloudflare KV student approval, ECDSA P-256 single-device registration, single active session per student, replay-protected request proofs, and authenticated delivery of course content and PDFs.

> **Important Security Notice:** Do **not** deploy to production without completing the Cloudflare, Firebase, and GitHub steps below. Changing GitHub visibility and configuring Cloudflare bindings/secrets are manual console actions.

---

## 1. Prerequisites

1. Node.js 20+ (or Bun) installed locally.
2. Cloudflare account with [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/) authenticated (`npx wrangler login`).
3. Firebase project `gen-lang-client-0020743448` (already configured in `firebase-applet-config.json`).

---

## 2. Make the GitHub Repository Private (Manual Action Required)

Because premium course content (`src/content/*`) and source code belong to a commercial course:

1. Open `https://github.com/waleedtanveer56/engi_premium` → **Settings → General → Danger Zone → Change repository visibility → Private**.
2. Review commit history for any previously committed secrets (`ADMIN_API_SECRET`, `ENGI_LICENCE_SECRET`, `YOUTUBE_API_KEY`) and rotate them immediately.
3. Verify `.env`, `.dev.vars`, and service account JSON files remain in `.gitignore`.

---

## 3. Configure Firebase Authentication

In the Firebase Console for `gen-lang-client-0020743448`:

1. Go to **Authentication → Sign-in method** and ensure **Email/Password** is enabled.
2. Add your production `*.workers.dev` and any custom domain to **Authentication → Settings → Authorized domains**.
3. Keep public self-registration closed/controlled by administrator provisioning + KV allowlist approval.

---

## 4. Cloudflare Bindings: KV, Durable Object & Optional Private R2

### 4a. Approved Student Allowlist (`APPROVED_STUDENTS_KV`)

```bash
npx wrangler kv namespace create APPROVED_STUDENTS_KV
```

Set the returned namespace ID in `wrangler.jsonc`:

```jsonc
"kv_namespaces": [
  {
    "binding": "APPROVED_STUDENTS_KV",
    "id": "<YOUR_CLOUDFLARE_KV_NAMESPACE_ID>"
  }
]
```

Existing student approval records (`approved_email:<email>`, `disabled_email:<email>`) are preserved with zero changes.

### 4b. Single-Device Durable Object (`STUDENT_DEVICE_DO`)

`wrangler.jsonc` already configures the SQLite-backed Durable Object binding and `v1` migration:

```jsonc
"durable_objects": {
  "bindings": [
    { "name": "STUDENT_DEVICE_DO", "class_name": "StudentDeviceDO" }
  ]
},
"migrations": [
  { "tag": "v1", "new_sqlite_classes": ["StudentDeviceDO"] }
]
```

Each student gets one strongly consistent Durable Object keyed by their immutable Firebase `uid`. Concurrent registration races are serialized atomically so only one device key can bind.

### 4c. Optional Private PDF Bucket (`PRIVATE_RESOURCES_R2`)

For strongest isolation, move the 7 PDFs out of `public/assets/aistudio/` into a **private** Cloudflare R2 bucket (no public access / no custom public domain):

```bash
npx wrangler r2 bucket create engi-private-resources
# Upload each PDF under the `aistudio/` prefix:
npx wrangler r2 object put engi-private-resources/aistudio/<filename>.pdf --file public/assets/aistudio/<filename>.pdf
```

Uncomment the `r2_buckets` binding in `wrangler.jsonc` pointing `PRIVATE_RESOURCES_R2` to `engi-private-resources`. The Worker automatically serves `aistudio/<key>` from R2 first (falling back to `env.ASSETS` during migration) only after Firebase JWT + KV approval + device proof + session checks succeed, with `Cache-Control: private, no-store`.

---

## 5. Configure Worker Secrets

> **Removed Legacy Secrets:** `ADMIN_API_SECRET` (`x-admin-secret`) and hardcoded demo access codes (`ENGI-DEMO-2026`, `ICAP-ECS-TRIAL`, `ENGI-PREVIEW`) have been **removed** from the codebase. Delete `ADMIN_API_SECRET` from Cloudflare Worker secrets if it was previously configured.

Set runtime secrets directly in Cloudflare (never commit secrets to Git):

```bash
npx wrangler secret put ADMIN_EMAILS            # comma-separated lowercase admin emails
npx wrangler secret put ADMIN_BOOTSTRAP_SECRET  # one-time secret for registering first admin device
npx wrangler secret put ENGI_LICENCE_SECRET     # optional commercial licence codes
npx wrangler secret put YOUTUBE_API_KEY         # optional YouTube Data API v3 key
```

### 5a. First Administrator Device Bootstrap & Recovery

All `/api/admin/*` endpoints require a verified **registered admin device** (cryptographic proof + active session) whenever `DEVICE_ENFORCEMENT_MODE` is not `"off"`:

1. Set `ADMIN_BOOTSTRAP_SECRET` to a high-entropy random string via `npx wrangler secret put ADMIN_BOOTSTRAP_SECRET`.
2. Sign in with an email explicitly listed in `ADMIN_EMAILS` (with fresh login within 15 minutes).
3. On **Register Your Primary Browser**, enter the `ADMIN_BOOTSTRAP_SECRET` once to register your first administrator browser device.
4. The secret is strictly verified server-side, rate-limited, and marked consumed in `StudentDeviceDO` so it cannot be reused until a controlled reset occurs. Rotate or delete `ADMIN_BOOTSTRAP_SECRET` after initial bootstrap if you want extra defense in depth.
5. **Admin Lockout Recovery:** If you lose your registered admin browser key, temporarily set `ADMIN_BOOTSTRAP_SECRET` again only after resetting your own admin `StudentDeviceDO` record (or temporarily flip `DEVICE_ENFORCEMENT_MODE="off"`, perform recovery, then re-enable `"observe"`/`"enforce"`).

---

## 6. Safe Phased Rollout & Existing-Student Migration

Control enforcement via `wrangler.jsonc` `vars` (or Cloudflare Dashboard environment variables):

| Variable | Values | Purpose |
| --- | --- | --- |
| `DEVICE_ENFORCEMENT_MODE` | `off` \| `observe` \| `enforce` | Default `observe` (when unset). Invalid values **fail closed** with HTTP `503`. |
| `REQUIRE_ENROLLMENT_CODE` | `"true"` \| `"false"` | Default `"true"` in `enforce`, `"false"` in `observe`. Invalid values **fail closed** with HTTP `503`. |

> **Fail-Closed Safety:** Typos or unsupported values in `DEVICE_ENFORCEMENT_MODE` or `REQUIRE_ENROLLMENT_CODE`, or missing `STUDENT_DEVICE_DO` when `DEVICE_ENFORCEMENT_MODE="enforce"`, never downgrade security silently. `/api/health` returns `503` with `configValid: false`, and protected endpoints reject requests with `503 SERVER_MISCONFIGURED`.

### Recommended Rollout Order

1. **Stage 1 — `DEVICE_ENFORCEMENT_MODE = "observe"`, `REQUIRE_ENROLLMENT_CODE = "true"`**:
   - Existing approved students keep studying without disruption while administrators keep full device protection on `/api/admin/*`.
   - Already-registered devices are strictly enforced; unregistered students see the **Register This Browser** form (including the single-use activation code field when required) inside **Profile & Settings**.
   - Use **Admin Allowlist → Device Management** to issue one-time activation codes (only salted SHA-256 hashes are stored; copy and send each code privately to the student). Asking students to sign in once before issuing a code ensures strongly consistent storage in `StudentDeviceDO`.
2. **Stage 2 — `DEVICE_ENFORCEMENT_MODE = "enforce"`, `REQUIRE_ENROLLMENT_CODE = "true"`**:
   - Every approved student must register one browser using their valid one-time activation code before accessing `/api/course/*` or `/assets/aistudio/*.pdf`.
   - Sharing credentials with a second device is blocked server-side with `409 DEVICE_ALREADY_REGISTERED` / `403 DEVICE_MISMATCH`.
   - Signing in again replaces any prior active session (`401 SESSION_REPLACED`).

---

## 7. Administrator Device Replacement & Recovery Procedure

When a student switches phones/laptops or clears browser site data:

1. Verify the student's identity out-of-band (e.g., registered phone/email/fee receipt).
2. Sign in to **Admin Allowlist → Device Management**.
3. Click **Reset Device** on the student's row (you will be asked to re-enter your admin password if your sign-in is older than 15 minutes).
   - This unbinds the old public key, invalidates active sessions, clears pending codes, and records an audit event.
   - Course approval and the student's locally stored study progress are preserved.
4. Click **Issue Code** to generate a single-use activation code (shown once) and send it securely to the student.
5. Ask the student to export their JSON backup from **Profile & Settings** before clearing browser storage or switching devices.

---

## 8. Emergency Rollback

If an outage or browser compatibility issue prevents legitimate students from signing in:

1. Set `DEVICE_ENFORCEMENT_MODE = "off"` in Cloudflare Dashboard → Worker → Settings → Variables (or `wrangler.jsonc` + `npx wrangler deploy`).
2. **Do not delete** `APPROVED_STUDENTS_KV` or `StudentDeviceDO` data — all registrations, audit logs, and approvals remain intact.
3. Firebase JWT verification, email verification, KV approval checks, and admin RBAC remain fully enforced even when `DEVICE_ENFORCEMENT_MODE = "off"`.

---

## 9. Build, Test & Verify

```bash
npm install
npm run lint
npm test
npm run validate:vocab
npm run build
npx wrangler deploy
```

### Post-Deploy Verification Checklist

1. `GET /api/health` returns `200` JSON with `"ok": true`.
2. `GET /api/course/bundle` returns `401` (`TOKEN_MISSING`) without credentials.
3. `GET /api/course/lessons` returns `401` (`TOKEN_MISSING`) without credentials.
4. `GET /api/admin/allowlist` returns `401` (`TOKEN_MISSING`) even if a forged `x-admin-secret` header is sent.
5. `GET /assets/aistudio/faqs_390712b9.pdf` returns `401` (`TOKEN_MISSING`) without credentials.
6. Confirm built `dist/assets/*.js` bundles contain no premium lesson/mock/vocabulary content arrays and `dist/sw.js` does not precache `/api/` or `.pdf` files.
7. Confirm Cloudflare Worker Observability/Logs are enabled for `device_proof`, `DEVICE_MISMATCH`, `PROOF_REPLAYED`, and `admin/devices/*` events.
