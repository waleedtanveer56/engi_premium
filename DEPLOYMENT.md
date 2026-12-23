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

### 4c. Private PDF Storage (`PRIVATE_RESOURCES_R2`) vs Public GitHub Exposure

The repository currently includes these **7 PDF files** under `public/assets/aistudio/`:

1. `aptis_general_-_practice_test_answer_key_writing_777f661e.pdf`
2. `Core-Inventory-Posters-2018-update_65584df3.pdf`
3. `EAQUALS_British_Council_Core_Curriculum_April2011_f539167e.pdf`
4. `English-Communication-Skills-Syllabus_22a860e2.pdf`
5. `faqs_390712b9.pdf`
6. `practice-test-english-communication-course_c1df6634.pdf`
7. `pub-british-council-eaquals-core-inventoryv2_0b72774f.pdf`

> **Important Distinction:** Cloudflare Worker route protection blocks unauthenticated HTTP requests to `https://<your-worker-domain>/assets/aistudio/*.pdf` at runtime, **not** direct access to a public GitHub repository. Make the GitHub repository **Private** (Section 2) and, for strongest runtime isolation, move these 7 PDFs out of `public/assets/aistudio/` into a **private** Cloudflare R2 bucket (no public access / no custom public domain):

```bash
npx wrangler r2 bucket create engi-private-resources
# Upload each of the 7 PDFs under the `aistudio/` prefix:
npx wrangler r2 object put engi-private-resources/aistudio/aptis_general_-_practice_test_answer_key_writing_777f661e.pdf --file public/assets/aistudio/aptis_general_-_practice_test_answer_key_writing_777f661e.pdf
npx wrangler r2 object put engi-private-resources/aistudio/Core-Inventory-Posters-2018-update_65584df3.pdf --file public/assets/aistudio/Core-Inventory-Posters-2018-update_65584df3.pdf
npx wrangler r2 object put engi-private-resources/aistudio/EAQUALS_British_Council_Core_Curriculum_April2011_f539167e.pdf --file public/assets/aistudio/EAQUALS_British_Council_Core_Curriculum_April2011_f539167e.pdf
npx wrangler r2 object put engi-private-resources/aistudio/English-Communication-Skills-Syllabus_22a860e2.pdf --file public/assets/aistudio/English-Communication-Skills-Syllabus_22a860e2.pdf
npx wrangler r2 object put engi-private-resources/aistudio/faqs_390712b9.pdf --file public/assets/aistudio/faqs_390712b9.pdf
npx wrangler r2 object put engi-private-resources/aistudio/practice-test-english-communication-course_c1df6634.pdf --file public/assets/aistudio/practice-test-english-communication-course_c1df6634.pdf
npx wrangler r2 object put engi-private-resources/aistudio/pub-british-council-eaquals-core-inventoryv2_0b72774f.pdf --file public/assets/aistudio/pub-british-council-eaquals-core-inventoryv2_0b72774f.pdf
```

Uncomment the `r2_buckets` binding in `wrangler.jsonc` pointing `PRIVATE_RESOURCES_R2` to `engi-private-resources`. The Worker automatically serves `aistudio/<key>` from R2 first (falling back to `env.ASSETS` during migration) only after Firebase JWT + KV approval + device proof + session checks succeed, with `Cache-Control: private, no-store`.

---

## 5. Configure Worker Secrets

> **Removed Legacy Secrets:** `ADMIN_API_SECRET` (`x-admin-secret`) and hardcoded demo access codes (`ENGI-DEMO-2026`, `ICAP-ECS-TRIAL`, `ENGI-PREVIEW`) have been **removed** from the codebase. Delete `ADMIN_API_SECRET` from Cloudflare Worker secrets if it was previously configured.

Set runtime secrets directly in Cloudflare (never commit secrets to Git):

```bash
npx wrangler secret put ADMIN_EMAILS                # comma-separated lowercase admin emails
npx wrangler secret put ADMIN_BOOTSTRAP_SECRET      # temporary one-time secret for first admin device
npx wrangler secret put ADMIN_BOOTSTRAP_EXPIRES_AT  # required future ISO-8601 UTC timestamp (e.g. 2026-12-30T00:00:00Z)
npx wrangler secret put ENGI_LICENCE_SECRET         # optional commercial licence codes
npx wrangler secret put YOUTUBE_API_KEY             # optional YouTube Data API v3 key
```

### 5a. First Administrator Device Bootstrap, Expiry & Recovery

All `/api/admin/*` endpoints require a verified **registered admin device** (cryptographic proof + active session) whenever `REQUIRE_ADMIN_DEVICE` is `"true"` (default), **even if** student `DEVICE_ENFORCEMENT_MODE` is `"observe"` or `"off"`. All `/api/admin/allowlist` writes (single or bulk `POST` approvals and `DELETE` revocations) and sensitive device mutations also require fresh sign-in (`auth_time` within 15 minutes).

1. Set **both** `ADMIN_BOOTSTRAP_SECRET` (high-entropy random string) and `ADMIN_BOOTSTRAP_EXPIRES_AT` (short future ISO-8601 timestamp or epoch milliseconds) via `npx wrangler secret put`. If `ADMIN_BOOTSTRAP_SECRET` is set without a valid unexpired `ADMIN_BOOTSTRAP_EXPIRES_AT`, bootstrap fails closed with `403 BOOTSTRAP_EXPIRED`.
2. Sign in with an already-verified email listed in `ADMIN_EMAILS` (with fresh login within 15 minutes). No extra email verification step is sent or required when `email_verified` is already `true` in Firebase Auth.
3. On **Register Your Primary Browser**, enter `ADMIN_BOOTSTRAP_SECRET` once to register your first administrator browser device.
4. Attempts are counted atomically inside `StudentDeviceDO` **before** comparing the secret (maximum **5 attempts per 15 minutes**, concurrent-safe). Secrets are never logged or stored.
5. Once bootstrapped, `StudentDeviceDO` marks the bootstrap consumed so it cannot be reused. **Rotate or delete** both `ADMIN_BOOTSTRAP_SECRET` and `ADMIN_BOOTSTRAP_EXPIRES_AT` after initial setup for defense in depth.
6. **Admin Lockout Recovery:** Turning student `DEVICE_ENFORCEMENT_MODE="off"` does **not** weaken admin device enforcement while `REQUIRE_ADMIN_DEVICE="true"`. To recover a lost admin browser key:
   - Delete or reset only the affected admin account's `StudentDeviceDO` record using Cloudflare tooling, or temporarily set `REQUIRE_ADMIN_DEVICE="false"` during an active maintenance window,
   - Set a fresh `ADMIN_BOOTSTRAP_SECRET` and short `ADMIN_BOOTSTRAP_EXPIRES_AT`,
   - Re-register the new admin browser immediately,
   - Restore `REQUIRE_ADMIN_DEVICE="true"` and delete `ADMIN_BOOTSTRAP_SECRET` / `ADMIN_BOOTSTRAP_EXPIRES_AT`.

---

## 6. Safe Phased Rollout & Existing-Student Migration

Control enforcement via `wrangler.jsonc` `vars` (or Cloudflare Dashboard environment variables):

| Variable | Values | Purpose |
| --- | --- | --- |
| `DEVICE_ENFORCEMENT_MODE` | `off` \| `observe` \| `enforce` | Student device enforcement mode (default `observe`). Does **not** disable admin device checks. Invalid values **fail closed** with HTTP `503`. |
| `REQUIRE_ENROLLMENT_CODE` | `"true"` \| `"false"` | Default `"true"` in `enforce`, `"false"` in `observe`. Invalid values **fail closed** with HTTP `503`. |
| `REQUIRE_ADMIN_DEVICE` | `"true"` \| `"false"` | Default `"true"`. Independent of `DEVICE_ENFORCEMENT_MODE` so student `off`/`observe` never weakens `/api/admin/*`. Invalid values **fail closed** with HTTP `503`. |

> **Fail-Closed Safety:** Typos or unsupported values in `DEVICE_ENFORCEMENT_MODE`, `REQUIRE_ENROLLMENT_CODE`, or `REQUIRE_ADMIN_DEVICE`, or missing `STUDENT_DEVICE_DO` when `DEVICE_ENFORCEMENT_MODE="enforce"` or `REQUIRE_ADMIN_DEVICE="true"`, never downgrade security silently. `/api/health` returns `503` with `configValid: false`, and protected endpoints reject requests with `503 SERVER_MISCONFIGURED`.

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
3. Firebase JWT verification, email verification, KV approval checks, admin RBAC, and **admin device enforcement** (while `REQUIRE_ADMIN_DEVICE = "true"`) remain fully enforced even when `DEVICE_ENFORCEMENT_MODE = "off"`.

---

## 9. Build, Test & Verify

```bash
bun install --frozen-lockfile
bun run lint
bun run test
bun run validate:vocab
bun run build
bun run deploy:dry-run
bun run deploy
```

### Post-Deploy Verification Checklist

1. `GET /api/health` returns `200` JSON with `"ok": true` and `"requireAdminDevice": true`.
2. `GET /api/course/bundle` returns `401` (`TOKEN_MISSING`) without credentials.
3. `GET /api/course/lessons` returns `401` (`TOKEN_MISSING`) without credentials.
4. `GET /api/admin/allowlist` returns `401` (`TOKEN_MISSING`) even if a forged `x-admin-secret` header is sent.
5. `GET /assets/aistudio/faqs_390712b9.pdf` (and the other 6 PDFs) returns `401` (`TOKEN_MISSING`) without credentials.
6. Confirm built `dist/assets/*.js` bundles contain no premium lesson/mock/vocabulary content arrays and no bootstrap secrets/timestamps, and `dist/sw.js` does not precache `/api/` or `.pdf` files.
7. Confirm Cloudflare Worker Observability/Logs are enabled for `device_proof`, `DEVICE_MISMATCH`, `PROOF_REPLAYED`, `admin_bootstrap_*`, and `admin/devices/*` events.
