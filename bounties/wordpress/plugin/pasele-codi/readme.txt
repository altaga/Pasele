=== Pasele CoDi ===
Contributors: pasele
Tags: woocommerce, codi, mexico, pagos, pey, qr
Requires at least: 6.0
Tested up to: 6.7
Requires PHP: 8.1
Stable tag: 1.1.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Pasarela WooCommerce para cobros CoDi con el API de Pey (Hackatón México 2026).

== Description ==

Pasele CoDi permite cobrar pedidos WooCommerce con un QR CoDi generado por el API de Pey.
Al confirmarse el pago (webhook), el pedido pasa a pagado y se puede emitir un código de casillero.

* Checkout en español (México)
* Compatible con HPOS
* Backend serverless (CDK + Lambda + DynamoDB)
* Sin modo simulado: el cobro sólo se confirma con el webhook real de Pey (firma verificada)

== Installation ==

1. Sube la carpeta `pasele-codi` a `/wp-content/plugins/`
2. Activa el plugin
3. WooCommerce → Ajustes → Pagos → Pasele CoDi
4. Configura la URL base del API desplegado con CDK

== Changelog ==

= 1.1.1 =
* Retirado el modo simulado (mock). Sin credenciales de Pey los cobros fallan con error explícito.
* El QR ya no usa servicios de terceros como respaldo: sólo la librería local o el texto del cobro.

= 1.1.0 =
* Validación de API, solo MXN, código de casillero, UX mejorada

= 1.0.0 =
* Primera versión bounty WordPress
