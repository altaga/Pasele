# Arquitectura Pasele Web

## Capas

- **UI (Next.js App Router):** `/`, `/casilleros`, `/casilleros/[assetId]`, `/ops` (operador)
- **API:** cobros Pey, webhook, verificación y registro facial, sesión de operador, controlador de chapa, eventos
- **Persistencia:** SQLite + Prisma (`App/prisma/dev.db` en local)

## Estados de un casillero

`locked` → `awaiting_payment` → (`awaiting_face`) → `unlocked` → `locked`. Cada estado distinto de `locked` tiene fecha límite.

## Quién puede hacer qué

| Actor | Identificación | Puede |
| --- | --- | --- |
| Titular | Cookie `__Host-` creada al generar el cobro | Ver su QR, verificar su rostro, cerrar su casillero |
| Operador | Contraseña → cookie `__Host-` | Registrar y borrar rostros, cerrar casilleros, ver eventos |
| Chapa | Firma Standard Webhooks con `DEVICE_SECRET` | Recoger aperturas pendientes |
| Pey | Firma Standard Webhooks | Confirmar pagos |

## Límites conocidos

- El descriptor facial se calcula en el navegador y no hay prueba de vida: una foto o un descriptor capturado podrían pasar.
- El límite de peticiones vive en memoria: sirve para una sola instancia.
