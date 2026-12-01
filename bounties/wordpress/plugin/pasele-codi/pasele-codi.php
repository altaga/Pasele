<?php
/**
 * Plugin Name:       Pasele CoDi
 * Plugin URI:        https://github.com/altaga/Pasele
 * Description:       Pasarela WooCommerce para cobros CoDi con el API de Pey: QR en checkout, webhook y liberación de acceso/casillero.
 * Version:           1.1.0
 * Requires at least: 6.0
 * Requires PHP:      8.1
 * Author:            Pasele · Hackatón México 2026
 * Author URI:        https://hackatonmexico.com/
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       pasele-codi
 * Domain Path:       /languages
 * WC requires at least: 7.0
 * WC tested up to:   9.6
 */

defined( 'ABSPATH' ) || exit;

define( 'PASELE_CODI_VERSION', '1.1.0' );
define( 'PASELE_CODI_PLUGIN_FILE', __FILE__ );
define( 'PASELE_CODI_PLUGIN_DIR', plugin_dir_path( __FILE__ ) );
define( 'PASELE_CODI_PLUGIN_URL', plugin_dir_url( __FILE__ ) );

/**
 * Compatibilidad HPOS (tablas personalizadas de pedidos).
 */
add_action( 'before_woocommerce_init', static function (): void {
	if ( class_exists( \Automattic\WooCommerce\Utilities\FeaturesUtil::class ) ) {
		\Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility(
			'custom_order_tables',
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

add_action( 'plugins_loaded', static function (): void {
	if ( ! class_exists( 'WC_Payment_Gateway' ) ) {
		return;
	}

	require_once PASELE_CODI_PLUGIN_DIR . 'includes/class-pasele-codi-api.php';
	require_once PASELE_CODI_PLUGIN_DIR . 'includes/class-wc-gateway-pasele-codi.php';
}, 11 );

add_action( 'wp_enqueue_scripts', static function (): void {
	if ( ! function_exists( 'is_checkout' ) ) {
		return;
	}
	if ( ! is_checkout() && ! is_wc_endpoint_url( 'order-pay' ) && ! is_wc_endpoint_url( 'order-received' ) ) {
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
