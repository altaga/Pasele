# Guía de prueba — Bounty WordPress

## Opción A · Docker (recomendada)

```bash
docker compose -f bounties/local/docker-compose.yml up --build
```

| Superficie | URL / credencial |
| --- | --- |
| WordPress | http://127.0.0.1:8085 |
| wp-admin | `admin` / `adminadmin` |
| API health | http://127.0.0.1:4102/health |

### Configurar pasarela

1. Plugins: WooCommerce + **Pasele CoDi** activos.
2. WooCommerce → Ajustes → Pagos → Pasele CoDi → activar.
3. URL base del API (desde el contenedor WP): `http://wordpress-api:8080`  
   (desde el host/navegador hacia el API: `http://127.0.0.1:4102`).
4. Guardar → debe aparecer «API Pasele alcanzado correctamente».

### Smoke API (sin UI)

```powershell
$API = "http://127.0.0.1:4102"
$r = Invoke-RestMethod -Method POST -Uri "$API/charges" `
  -ContentType "application/json" `
  -Body '{"order_id":"1001","amount":1.5,"concept":"Pedido demo"}'
$id = $r.chargeId
Invoke-RestMethod -Method POST -Uri "$API/charges/$id/mock-pay"
Invoke-RestMethod -Uri "$API/charges/$id"
Invoke-RestMethod -Method POST -Uri "$API/charges/$id/unlock"
```

Éxito: `unlockCode` de 8 hex mayúsculas y `status=unlocked`.

### Smoke checkout

1. Producto simple MXN → checkout → **Pago con CoDi (QR)**.
2. Thank-you muestra QR + «Esperando pago…» + **Simular pago**.
3. Tras simular: «¡Pago recibido!» → **Obtener código de casillero**.
4. Pedido en admin: pagado + nota con código.

## Opción B · CDK + WP propio

1. Deploy `PaseleWpBountyStack` → `ApiUrl` / `WebhookUrl`.
2. Zip `plugin/pasele-codi` → instalar en WP.
3. Pegar `ApiUrl` en ajustes.
4. Registrar webhook Pey con evento `codi.qr.payment_received`.

## Checklist jueces

- [ ] Plugin declara HPOS
- [ ] Solo aparece con MXN (si la opción está activa)
- [ ] QR local (qrcode.js) sin depender del CDN salvo fallback
- [ ] Poll AJAX con nonce
- [ ] Mock-pay oculto si no es mock
- [ ] Unlock idempotente (segundo click no regenera)

## Fallos frecuentes

| Síntoma | Causa |
| --- | --- |
| Método no aparece | Moneda ≠ MXN o URL API vacía |
| Error al guardar ajustes | Contenedor WP no resuelve `wordpress-api` |
| Poll 403 | Nonce / charge_id no coincide con meta |
| mock-pay 403 en API | `MOCK_PAYMENTS=false` |
