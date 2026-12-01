<?php
/**
 * Plugin Name:       Pasele CoDi — Pago con QR
 * Plugin URI:        https://github.com/altaga/Pasele
 * Description:       Pasarela de pago CoDi para WooCommerce. Genera un QR CoDi vía el API de Pey y marca el pedido como pagado automáticamente al recibir el webhook.
 * Version:           1.0.0
 * Requires at least: 6.0
 * Requires PHP:      8.0
 * Author:            Pasele
 * Author URI:        https://github.com/altaga/Pasele
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       pasele-codi
 * Domain Path:       /languages
 * WC requires at least: 7.0
 * WC tested up to:   9.4
 */

defined( 'ABSPATH' ) || exit;

define( 'PASELE_CODI_VERSION', '1.0.0' );
define( 'PASELE_CODI_PLUGIN_DIR', plugin_dir_path( __FILE__ ) );
define( 'PASELE_CODI_PLUGIN_URL', plugin_dir_url( __FILE__ ) );

/**
 * Declare HPOS compatibility.
 */
add_action( 'before_woocommerce_init', function () {
    if ( class_exists( \Automattic\WooCommerce\Utilities\FeaturesUtil::class ) ) {
        \Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility(
            'custom_order_tables',
            __FILE__,
            true
        );
    }
} );

/**
 * Register the payment gateway with WooCommerce.
 */
add_filter( 'woocommerce_payment_gateways', function ( array $gateways ): array {
    $gateways[] = 'WC_Gateway_Pasele_CoDi';
    return $gateways;
} );

/**
 * Load gateway class after WooCommerce is ready.
 */
add_action( 'plugins_loaded', function () {
    if ( ! class_exists( 'WC_Payment_Gateway' ) ) {
        return;
    }

    require_once PASELE_CODI_PLUGIN_DIR . 'includes/class-pasele-codi-api.php';
    require_once PASELE_CODI_PLUGIN_DIR . 'includes/class-wc-gateway-pasele-codi.php';
} );

/**
 * Enqueue frontend assets on the thank-you / pay page.
 */
add_action( 'wp_enqueue_scripts', function () {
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
        'qrcode-lib',
        PASELE_CODI_PLUGIN_URL . 'assets/js/qrcode.min.js',
        [],
        '1.0.0',
        true
    );

    wp_enqueue_script(
        'pasele-codi-checkout',
        PASELE_CODI_PLUGIN_URL . 'assets/js/pasele-codi-checkout.js',
        [ 'jquery', 'qrcode-lib' ],
        PASELE_CODI_VERSION,
        true
    );
} );

/**
 * Settings link in the Plugins table.
 */
add_filter( 'plugin_action_links_' . plugin_basename( __FILE__ ), function ( array $links ): array {
    $url  = admin_url( 'admin.php?page=wc-settings&tab=checkout&section=pasele_codi' );
    $link = '<a href="' . esc_url( $url ) . '">' . esc_html__( 'Configuración', 'pasele-codi' ) . '</a>';
    array_unshift( $links, $link );
    return $links;
} );
