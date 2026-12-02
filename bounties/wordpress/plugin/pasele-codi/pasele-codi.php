<?php
/**
 * Plugin Name:       Pasele CoDi
 * Plugin URI:        https://github.com/altaga/Pasele
 * Description:       Pasarela WooCommerce para cobros CoDi (QR). Conecta tu tienda con el backend Pasele desplegado en tu cuenta AWS, que usa tu propia llave de comercio de Pey.
 * Version:           1.3.0
 * Requires at least: 6.5
 * Requires PHP:      8.1
 * Requires Plugins:  woocommerce
 * Author:            Pasele · Hackatón México 2026
 * Author URI:        https://hackatonmexico.com/
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       pasele-codi
 * Domain Path:       /languages
 * WC requires at least: 8.5
 * WC tested up to:   9.8
 */

defined( 'ABSPATH' ) || exit;

define( 'PASELE_CODI_VERSION', '1.3.0' );
define( 'PASELE_CODI_PLUGIN_FILE', __FILE__ );
define( 'PASELE_CODI_PLUGIN_DIR', plugin_dir_path( __FILE__ ) );
define( 'PASELE_CODI_PLUGIN_URL', plugin_dir_url( __FILE__ ) );

/**
 * Compatibilidad oficial WooCommerce: HPOS y Cart/Checkout Blocks.
 */
add_action( 'before_woocommerce_init', static function (): void {
	if ( class_exists( \Automattic\WooCommerce\Utilities\FeaturesUtil::class ) ) {
		\Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility(
			'custom_order_tables',
			PASELE_CODI_PLUGIN_FILE,
			true
		);
		\Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility(
			'cart_checkout_blocks',
			PASELE_CODI_PLUGIN_FILE,
			true
		);
	}
} );

/**
 * Aviso si WooCommerce no está activo.
 */
add_action( 'admin_notices', static function (): void {
	if ( class_exists( 'WooCommerce' ) ) {
		return;
	}
	if ( ! current_user_can( 'activate_plugins' ) ) {
		return;
	}
	echo '<div class="notice notice-error"><p>';
	echo esc_html__( 'Pasele CoDi requiere WooCommerce activo para funcionar.', 'pasele-codi' );
	echo '</p></div>';
} );

add_filter( 'woocommerce_payment_gateways', static function ( array $gateways ): array {
	$gateways[] = 'WC_Gateway_Pasele_CoDi';
	return $gateways;
} );

/**
 * Carga idempotente de clases núcleo cuando WooCommerce ya está disponible.
 */
function pasele_codi_load_core(): bool {
	if ( ! class_exists( 'WC_Payment_Gateway' ) ) {
		return false;
	}

	require_once PASELE_CODI_PLUGIN_DIR . 'includes/class-pasele-codi-secrets.php';
	require_once PASELE_CODI_PLUGIN_DIR . 'includes/class-pasele-codi-api.php';
	require_once PASELE_CODI_PLUGIN_DIR . 'includes/class-wc-gateway-pasele-codi.php';
	require_once PASELE_CODI_PLUGIN_DIR . 'includes/class-pasele-codi-reconciler.php';

	return true;
}

add_action( 'plugins_loaded', static function (): void {
	if ( ! pasele_codi_load_core() ) {
		return;
	}

	Pasele_CoDi_Reconciler::register();
}, 11 );

/**
 * Registro del método de pago en WooCommerce Checkout Blocks.
 *
 * Nota de orden de hooks: `woocommerce_blocks_loaded` puede dispararse en
 * `plugins_loaded` prioridad 10 (antes que nuestra carga en prioridad 11), por lo
 * que diferimos la comprobación de clases a `woocommerce_blocks_payment_method_type_registration`.
 */
add_action( 'woocommerce_blocks_loaded', static function (): void {
	if ( ! class_exists( \Automattic\WooCommerce\Blocks\Payments\Integrations\AbstractPaymentMethodType::class ) ) {
		return;
	}
	add_action(
		'woocommerce_blocks_payment_method_type_registration',
		static function ( \Automattic\WooCommerce\Blocks\Payments\PaymentMethodRegistry $registry ): void {
			if ( ! pasele_codi_load_core() ) {
				return;
			}
			require_once PASELE_CODI_PLUGIN_DIR . 'includes/class-pasele-codi-blocks.php';
			$registry->register( new Pasele_CoDi_Blocks() );
		}
	);
} );

/**
 * Texto sugerido para la política de privacidad de WordPress (Herramientas → Privacidad).
 */
add_action( 'admin_init', static function (): void {
	if ( ! function_exists( 'wp_add_privacy_policy_content' ) ) {
		return;
	}
	$content = '<p>' . esc_html__(
		'Al elegir Pago con CoDi (Pasele), esta tienda envía el número de pedido, el monto en MXN y el concepto del pedido al backend de cobros CoDi operado por el comercio para generar el código QR y confirmar el pago con Pey. No se recopilan ni almacenan datos de tarjeta bancaria.',
		'pasele-codi'
	) . '</p>';
	wp_add_privacy_policy_content( 'Pasele CoDi', wp_kses_post( $content ) );
} );

/**
 * Activación/desactivación: el job de reconciliación se gestiona con Action Scheduler.
 */
register_deactivation_hook( __FILE__, static function (): void {
	if ( function_exists( 'as_unschedule_all_actions' ) ) {
		as_unschedule_all_actions( 'pasele_codi_reconcile', [], 'pasele-codi' );
	}
} );

add_action( 'wp_enqueue_scripts', static function (): void {
	if ( ! function_exists( 'is_order_received_page' ) ) {
		return;
	}
	if ( ! is_order_received_page() && ! is_checkout_pay_page() ) {
		return;
	}

	wp_enqueue_style(
		'pasele-codi',
		PASELE_CODI_PLUGIN_URL . 'assets/css/pasele-codi.css',
		[],
		PASELE_CODI_VERSION
	);

	wp_enqueue_script(
		'pasele-codi-qrcode',
		PASELE_CODI_PLUGIN_URL . 'assets/js/qrcode.min.js',
		[],
		'1.0.0',
		true
	);

	wp_enqueue_script(
		'pasele-codi-checkout',
		PASELE_CODI_PLUGIN_URL . 'assets/js/pasele-codi-checkout.js',
		[ 'pasele-codi-qrcode' ],
		PASELE_CODI_VERSION,
		true
	);
} );

add_filter(
	'plugin_action_links_' . plugin_basename( PASELE_CODI_PLUGIN_FILE ),
	static function ( array $links ): array {
		$url  = admin_url( 'admin.php?page=wc-settings&tab=checkout&section=pasele_codi' );
		$link = '<a href="' . esc_url( $url ) . '">' . esc_html__( 'Configuración', 'pasele-codi' ) . '</a>';
		array_unshift( $links, $link );
		return $links;
	}
);
