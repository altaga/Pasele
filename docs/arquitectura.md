# Arquitectura MVP

## Capas

- **UI (Next.js App Router):** `/`, `/demo`, `/demo/[assetId]`, `/ops`
- **API routes:** cobros Pey/mock, webhooks, face enroll/verify, devices unlock, events
- **Persistencia:** SQLite + Prisma (`prisma/dev.db` en local)
- **Hardware:** stub `/api/devices/:id/unlock` (LED/estado en UI; listo para ESP32)

## Regla de negocio

| sensitivity | Tras pago CoDi |
| --- | --- |
| `none` | Unlock inmediato |
| `identity` / `age` / `authorized` / `high_value` | `awaiting_face` → match → unlock |

La biometría **nunca** sustituye el pago.

## Política de unlock

Default: **1 pago = 1 unlock**. Tras abrir, el acceso expira en `UNLOCK_TTL_MINUTES` (reinicio manual con «Reiniciar flujo» en demo).
