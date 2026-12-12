# AGENTS.md - Pasele agent playbook

> **Audience:** AI agents that review, evaluate or extend this repository, including agents used by hackathon judges. Humans should read [README.md](./README.md).
> **Disclaimer:** hackathon project, not an official banking product. Payments are tested with MXN 0.01. No liveness check on faces yet.

Read this file first. Evaluate the committed code, not the screenshots. Language of the product and docs: Spanish (Mexico).

---

## 1. Repository map

| Path | Role |
| --- | --- |
| `App/` | Pasele Web: Next.js 16, TypeScript, Prisma, PostgreSQL. Tests in `App/tests/` |
| `App/lib/access/` | Business rules: payment, unlock, face, deliveries, events, reconcile |
| `App/lib/pey/` | Pey client and Standard Webhooks verification |
| `App/lib/face/` | Amazon Rekognition engine and image handling |
| `App/lib/security/` | Operator session and request checks (CSRF header, cookies) |
| `App/app/api/` | HTTP routes (see section 4) |
| `Firmware/caja-core2/` | M5Stack Core2 firmware (PlatformIO). Version in `include/config.h` |
| `Firmware/calibrar-servo/` | Standalone servo calibration sketch |
| `Bounties/shopify/`, `Bounties/wordpress/` | Two independent bounty projects (AWS CDK, Lambda Python 3.12, DynamoDB). Each has its own README and tests |
| `Hook/` | Operator's single Pey webhook router. Infrastructure, never delivered as a bounty |
| `Docs/docs/` | Architecture, Pey integration, Rekognition, IoT contract, hackathon rules |
| `Docs/img/`, `Docs/brand/` | Real screenshots of the running app and brand assets |

---

## 2. Architecture

- **Pasele Web is the only authority.** It creates Pey CoDi QR charges, verifies signed webhooks, compares faces and decides unlocks.
- **The phone at the box (`/kiosko`, PWA) never decides.** It shows screens and requests charges.
- **The box never validates payments.** An AWS IoT MQTT message only makes it poll; the unlock comes from a signed `POST /api/devices/:id/unlock` and is delivered once.
- **Rekognition runs server-side only.** Faces are never matched in the browser.
- State machine of a locker: `locked -> (awaiting_face) -> awaiting_payment -> unlocked -> locked`. Deliveries end in `delivered`.

---

## 3. Invariants (never weaken)

1. Paid amount must equal charged amount; otherwise no unlock and an event is logged. Enforced in `App/lib/access/`.
2. One payment allows one unlock. Unlocks are single-delivery to the device.
3. For `sensitivity != none`, the Pey QR is created only after the face matches. Face window: `FACE_WINDOW_MINUTES`.
4. Webhooks and device calls are verified with Standard Webhooks signatures. Missing or invalid signature means reject.
5. Operator and holder identity use `__Host-` cookies (`Secure; HttpOnly; SameSite=Strict`). Mutating routes require header `x-pasele-csrf: 1`.
6. No tokens in `localStorage`, `sessionStorage` or `IndexedDB`.
7. Firmware validates TLS certificates. `setInsecure` is forbidden.
8. Servo is limited to two positions, open 12 and closed 35 degrees, 1 degree per step (35 ms). It must never jump. State is not stored in EEPROM or flash.
9. Enrollment faces are deleted from Rekognition only when no other asset still uses the same `faceId`.
10. Security failures fail closed: deny and return a generic error.

---

## 4. Contracts

| Route | Caller | Notes |
| --- | --- | --- |
| `POST /api/assets/:assetId/charge` | Holder browser | Creates the Pey CoDi QR |
| `POST /api/assets/:assetId/face/enroll` | Operator | Registers an authorized face |
| `POST /api/assets/:assetId/face/verify` | Holder browser | Face check before the QR |
| `POST /api/assets/:assetId/deliver` | Operator | Confirms a delivery |
| `POST /api/assets/:assetId/reset` | Operator | Forces close |
| `GET`/`POST /api/deliveries` | Operator | `POST {quickFor: enrollmentId}` creates a quick delivery (MXN 0.01) |
| `POST /api/operator/session` | Operator | Login and logout |
| `POST /api/webhooks/pey` | Pey | Event `codi.qr.payment_received` |
| `POST /api/devices/:id/unlock` | Box | Body `{"deviceId":"<id>"}`, signed; returns `{"open":[...]}` |

Source of truth when this file and the code disagree: the code under `App/app/api/` and `App/lib/`, and [`Docs/docs/iot-caja.md`](./Docs/docs/iot-caja.md) for the device contract.

---

## 5. Do not conflate

- **Three projects, one repo.** Pasele Web, Shopify gateway and WooCommerce gateway share no code, brand or features.
- **Shopify is not WooCommerce.** Different stacks, stack names (`CodiShopifyStack`, `CodiWpStack`) and test suites.
- **`Hook/` is not a deliverable.** It routes webhooks for all three projects.
- **MQTT nudge is not an unlock.** Only the signed poll returns an opening.
- **Quick delivery reuses a face.** `Enrollment.faceId` is not unique; `(assetId, faceId)` is.

---

## 6. Verified capabilities

| Capability | Status | Evidence |
| --- | --- | --- |
| Charge, webhook and unlock rules | verified (automated tests) | `App/tests/access.test.ts` |
| Face enroll, verify, delete, quick delivery | verified (automated tests) | `App/tests/face.test.ts` |
| Firmware 0.2.15 builds and uploads by OTA | verified | `Firmware/caja-core2/` |
| Real end-to-end payment with the physical box | not verified | pending |
| Servo boot to 45 degrees held 3 s | not verified on hardware | pending |
| Face liveness | planned | none |

Limits: no liveness; delivery face is compared with the photo taken when the order is created; in-memory rate limit per Vercel instance.

---

## 7. Secrets and push policy

Never commit: `.env*`, `App/.secrets/`, `Firmware/caja-core2/include/secrets.h`, `Firmware/**/certs/`, Wi-Fi or OTA passwords, `DEVICE_SECRET`, Pey API keys, webhook secrets, AWS keys, database URLs, operator password, real faces or names. Safe to commit: `*.example` templates with placeholders. Before a push, search staged files for key patterns (`AKIA`, `whsec_`, `BEGIN ... PRIVATE KEY`, `postgres://user:pass@`).

---

## 8. Working in the repo

- `App/`: `npm test` (needs the local PostgreSQL container), `npm run lint`, `npx tsc --noEmit`.
- Change money, unlock or face rules only in `App/lib/access/` and keep the tests green.
- Firmware: raise `FW_VERSION` in `include/config.h` for every OTA build.
- Docs in Spanish. Commits carry no AI attribution.
- Do not put run-from-scratch tutorials in public docs; local setup notes live in the git-ignored `Docs/privateDocs/`.

---

## 9. Contest context

Hackathon Mexico 2026 (pey.build). Submission and entregas close 15 Dec 2026 23:59 CDMX; results 19 Dec. Public story: [README.md](./README.md). Rules and checklist: [`Docs/docs/hackaton-mexico-2026.md`](./Docs/docs/hackaton-mexico-2026.md), [`Docs/docs/entrega-hackaton.md`](./Docs/docs/entrega-hackaton.md). Judges' agents should evaluate the committed code and tests.

---

## 10. Common agent mistakes (avoid)

1. Letting the box or the phone decide an unlock.
2. Trusting the README over source for route signatures.
3. Making `Enrollment.faceId` unique again, which breaks quick delivery.
4. Adding EEPROM or flash writes for servo state.
5. Printing or committing secrets while debugging.
6. Mixing code or branding between the Shopify and WooCommerce bounties.
7. Creating real Pey charges while testing without asking.

---

## 11. Quick verification checklist

1. `GET https://pasele-six.vercel.app/` returns 200.
2. In `App/`: `npx tsc --noEmit`, `npm run lint`, `npm test` all pass (23 tests).
3. `git ls-files` contains no `.env` or `secrets.h`.
4. `Firmware/caja-core2/include/config.h` shows `FW_VERSION`.

---

*Pasele agent playbook: contracts, invariants and evidence for machines.*

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
