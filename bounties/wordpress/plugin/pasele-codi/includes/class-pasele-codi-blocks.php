<?php
/**
 * Integración con WooCommerce Cart & Checkout Blocks (estándar 2026).
 *
 * El Checkout por bloques (predeterminado en WooCommerce moderno) renderiza
 * métodos de pago desde el registro JS en lugar de `payment_fields()`.
 * Esta clase expone los metadatos públicos y registra el script del bloque;
 * el procesamiento real sigue viviendo en `WC_Gateway_Pasele_CoDi`.
 *
 * @package Pasele_CoDi
 */

defined( 'ABSPATH' ) || exit;

use Automattic\WooCommerce\Blocks\Payments\Integrations\AbstractPaymentMethodType;

final class Pasele_CoDi_Blocks extends AbstractPaymentMethodType {

	/**
	 * Debe coincidir exactamente con WC_Gateway_Pasele_CoDi::ID.
	 *
	 * @var string
	 */
	protected $name = WC_Gateway_Pasele_CoDi::ID;

	private ?WC_Gateway_Pasele_CoDi $gateway = null;

	public function initialize(): void {
		$this->settings = get_option( 'woocommerce_' . $this->name . '_settings', [] );
		if ( ! is_array( $this->settings ) ) {
			$this->settings = [];
		}

		if ( function_exists( 'WC' ) && WC()->payment_gateways() ) {
			$gateways = WC()->payment_gateways()->payment_gateways();
			if ( isset( $gateways[ $this->name ] ) && $gateways[ $this->name ] instanceof WC_Gateway_Pasele_CoDi ) {
				$this->gateway = $gateways[ $this->name ];
			}
		}
	}

	public function is_active(): bool {
		if ( null !== $this->gateway ) {
			return $this->gateway->is_available();
		}

		if ( 'yes' !== (string) $this->get_setting( 'enabled', 'no' ) ) {
			return false;
		}
		if ( ! Pasele_CoDi_Secrets::has_api_key() ) {
			return false;
		}
		$url = (string) $this->get_setting( 'api_base_url', '' );
		if ( is_wp_error( Pasele_CoDi_API::validate_base_url( $url ) ) ) {
			return false;
		}
		if ( 'yes' === (string) $this->get_setting( 'require_mxn', 'yes' ) && function_exists( 'get_woocommerce_currency' ) ) {
			$currency = strtoupper( (string) get_woocommerce_currency() );
			if ( '' !== $currency && 'MXN' !== $currency ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * @return string[]
	 */
	public function get_payment_method_script_handles(): array {
		$handle = 'pasele-codi-blocks';

		wp_register_script(
			$handle,
			PASELE_CODI_PLUGIN_URL . 'assets/js/pasele-codi-blocks.js',
			[ 'wc-blocks-registry', 'wc-settings', 'wp-element', 'wp-html-entities' ],
			PASELE_CODI_VERSION,
			true
		);

		if ( function_exists( 'wp_set_script_translations' ) ) {
			wp_set_script_translations( $handle, 'pasele-codi', PASELE_CODI_PLUGIN_DIR . 'languages' );
		}

		return [ $handle ];
	}

	/**
	 * Metadatos públicos para el Checkout Block (nunca incluir llaves ni URLs internas).
	 *
	 * @return array<string,mixed>
	 */
	public function get_payment_method_data(): array {
		$title       = (string) $this->get_setting( 'title', __( 'Pago con CoDi (QR)', 'pasele-codi' ) );
		$description = (string) $this->get_setting(
			'description',
			__( 'Paga escaneando un código QR desde tu aplicación bancaria.', 'pasele-codi' )
		);
		$supports    = null !== $this->gateway ? array_values( (array) $this->gateway->supports ) : [ 'products' ];

		return [
			'title'       => $title,
			'description' => $description,
			'supports'    => $supports,
		];
	}
}
