=== Pasele CoDi ===
Contributors: pasele
Tags: woocommerce, codi, mexico, pagos, pey, qr
Requires at least: 6.5
Tested up to: 6.7
Requires PHP: 8.1
Stable tag: 1.3.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Pasarela WooCommerce para cobros CoDi (QR). Conecta tu tienda con el backend Pasele desplegado en tu cuenta AWS, que usa tu propia llave de comercio de Pey.

== Description ==

Pasele CoDi cobra pedidos WooCommerce con un QR CoDi generado por el backend de tu comercio.
El plugin solo necesita dos datos: la URL del backend (salida del despliegue CDK) y tu llave de comercio `psl_live_…`.

* Compatible con **WooCommerce Checkout Blocks** (predeterminado en WooCommerce moderno) y Checkout clásico
* Compatible con **HPOS** (almacenamiento de pedidos de alto rendimiento)
* Declara dependencia nativa `Requires Plugins: woocommerce`
* Checkout en español (México), solo MXN (configurable)
* La llave de comercio se guarda cifrada (libsodium) y nunca se muestra de nuevo
* Sin `<script>` inline en el HTML de checkout (compatible con CSP estricta y WordPress Plugin Check)
* Registro estructurado opcional en WooCommerce → Estado → Registros (`wc_get_logger`, sin llaves)
* Aplica pagos confirmados por el backend también si el cliente cierra la página (Action Scheduler cada 5 minutos)
* Sin modo simulado: el pedido solo pasa a pagado cuando el backend confirma el cobro con Pey
* Código de acceso (casillero) solo después de confirmar el pago

== Requirements ==

* WordPress 6.5 o superior y WooCommerce 8.5 o superior (con Action Scheduler activo, incluido en WooCommerce)
* PHP 8.1 o superior con la extensión sodium (libsodium)
* URL base `https` del backend desplegado en tu cuenta AWS
* Llave de comercio `psl_live_…` emitida por tu backend

== Installation ==

1. Sube la carpeta `pasele-codi` a `/wp-content/plugins/` y activa el plugin.
2. Ve a WooCommerce → Ajustes → Pagos → Pasele CoDi.
3. Pega la **URL del backend** (`https://…/prod`, sin barra final).
4. Pega la **llave de comercio** y guarda. El plugin verifica la conexión con el backend al guardar.
5. Activa el método de pago.

Si el backend responde pero indica que la llave de Pey no está cargada, los cobros fallarán hasta que la cargues en AWS Secrets Manager.

== Frequently Asked Questions ==

= ¿Dónde guardo mi llave de Pey? =

La llave de Pey vive en AWS Secrets Manager de tu cuenta, no en WordPress. WordPress solo guarda tu llave de comercio Pasele, cifrada.

= ¿Puedo probar sin Pey? =

No. El plugin no simula pagos. Sin llave de Pey real el backend responde con error explícito.

= ¿Cuándo se marca un pedido como pagado? =

Solo cuando el webhook de Pey confirma el cobro en tu backend (firma verificada, monto coincidente). El plugin revisa ese estado cada 3 segundos mientras el cliente ve el QR, y un job cada 5 minutos aplica los pagos confirmados a pedidos de las últimas 24 horas, aunque el cliente haya cerrado la página.

= ¿Qué pasa si Pey no entrega el webhook? =

El pedido queda en espera. El plugin no marca pagos por su cuenta: no tiene forma de confirmar un cobro sin el backend y Pey.

== Hooks para desarrolladores ==

Acciones:

* `pasele_codi_charge_created` — `( WC_Order $order, string $charge_id, string $qr_string )` — cobro creado, pedido en espera.
* `pasele_codi_paid` — `( WC_Order $order, array $data )` — pedido marcado como pagado (una sola vez).
* `pasele_codi_unlocked` — `( WC_Order $order, string $unlock_code )` — código de acceso entregado (una sola vez).

Filtros:

* `pasele_codi_concept` — `( string $concept, WC_Order $order )` — concepto enviado a Pey (máximo 40 caracteres).

Ejemplo, notificar a un sistema externo cuando el pedido se paga:

`add_action( 'pasele_codi_paid', function ( $order, $data ) { /* tu integración */ }, 10, 2 );`

Para webhooks salientes de pedidos hacia otras herramientas, WooCommerce ya incluye WooCommerce → Ajustes → Avanzado → Webhooks (evento `order.updated`), sin código adicional.

== Changelog ==

= 1.3.0 =
* Integración oficial con WooCommerce Cart & Checkout Blocks (`AbstractPaymentMethodType` + `registerPaymentMethod` en `assets/js/pasele-codi-blocks.js`) y declaración `cart_checkout_blocks`.
* Encabezado nativo `Requires Plugins: woocommerce` (WordPress 6.5+) y texto sugerido en Herramientas → Privacidad (`wp_add_privacy_policy_content`).
* Eliminado el `<script>` inline en la página de agradecimiento: configuración pasada vía atributos `data-*` (compatible con CSP estricta y Plugin Check).
* Protección SSRF en producción con `wp_safe_remote_*` y cabecera `Idempotency-Key` en creación de cobros.
* Registro estructurado opcional vía `wc_get_logger()` (sin credenciales) y reemplazo de `wc_reduce_stock_levels()` por `wc_maybe_reduce_stock_levels()`.
* Estilos actualizados a tokens OKLCH, propiedades lógicas CSS y accesibilidad WCAG 2.2 AA (`:focus-visible`, objetivos táctiles ≥44px, `prefers-reduced-motion`).

= 1.2.0 =
* Motor de cobros rediseñado: el plugin ya no conoce la llave de Pey; solo usa la llave de comercio Pasele y la URL del backend.
* Llave de comercio cifrada con libsodium; nunca se devuelve al navegador ni aparece en los ajustes.
* Verificación de conexión al guardar (`/whoami`).
* Polling y desbloqueo con nonce y clave del pedido de WooCommerce (los visitantes sin sesión solo ven sus propios pedidos).
* El código de acceso ya no viaja en la consulta de estado; solo se pide tras confirmar el pago.
* Job de Action Scheduler (cada 5 minutos) que aplica pagos ya confirmados por el backend a pedidos de 24 horas.
* Reintentos del cliente reutilizan el cobro existente en lugar de crear otro.
* Hooks: `pasele_codi_charge_created`, `pasele_codi_paid`, `pasele_codi_unlocked`, filtro `pasele_codi_concept`.
* Eliminado el modo simulado y el botón de simular pago.

= 1.1.1 =
* Retirado el modo simulado. Sin credenciales de Pey los cobros fallan con error explícito.
* El QR ya no usa servicios de terceros: solo la librería local o el texto del cobro.

= 1.1.0 =
* Validación de API, solo MXN, código de casillero, UX mejorada.

= 1.0.0 =
* Primera versión bounty WordPress.
