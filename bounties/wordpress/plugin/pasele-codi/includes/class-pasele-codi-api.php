<?php
/**
 * Cliente HTTP hacia el backend Pasele (API Gateway / local).
 *
 * @package Pasele_CoDi
 */

defined( 'ABSPATH' ) || exit;

class Pasele_CoDi_API {

	private string $base_url;

	public function __construct( string $base_url ) {
		$this->base_url = untrailingslashit( trim( $base_url ) );
	}

	public function is_configured(): bool {
		return (bool) preg_match( '#^https?://#i', $this->base_url );
	}

	/**
	 * @return array{ok?:bool}|WP_Error
	 */
	public function health() {
		return $this->request( 'GET', '/health' );
	}

	/**
	 * @return array{chargeId:string,qrString:string,status:string,mock?:bool}|WP_Error
	 */
	public function create_charge( int $order_id, float $amount, string $concept = '' ) {
		$body = [
			'order_id' => (string) $order_id,
			'amount'   => round( $amount, 2 ),
		];
		if ( $concept !== '' ) {
			$body['concept'] = mb_substr( $concept, 0, 40 );
		}
		return $this->request( 'POST', '/charges', $body );
	}

	/**
	 * @return array{chargeId:string,status:string,unlockCode?:string,transactionId?:string}|WP_Error
	 */
	public function get_status( string $charge_id ) {
		return $this->request( 'GET', '/charges/' . rawurlencode( $charge_id ) );
	}

	/**
	 * @return array|WP_Error
	 */
	public function mock_pay( string $charge_id ) {
		return $this->request( 'POST', '/charges/' . rawurlencode( $charge_id ) . '/mock-pay', [] );
	}

	/**
	 * @return array{unlockCode?:string,status?:string}|WP_Error
	 */
	public function unlock( string $charge_id ) {
		return $this->request( 'POST', '/charges/' . rawurlencode( $charge_id ) . '/unlock', [] );
	}

	/**
	 * @param array<string,mixed>|null $body
	 * @return array<string,mixed>|WP_Error
	 */
	private function request( string $method, string $path, ?array $body = null ) {
		if ( ! $this->is_configured() ) {
			return new WP_Error(
				'pasele_api_config',
				__( 'Configura la URL base del API en Ajustes → Pagos → Pasele CoDi.', 'pasele-codi' )
			);
		}

		$args = [
			'timeout' => 15,
			'headers' => [
				'Accept'       => 'application/json',
				'Content-Type' => 'application/json',
				'User-Agent'   => 'PaseleCoDi-WooCommerce/' . PASELE_CODI_VERSION,
			],
		];

		$url = $this->base_url . $path;

		if ( 'GET' === strtoupper( $method ) ) {
			$response = wp_remote_get( $url, $args );
		} else {
			$args['body'] = wp_json_encode( $body ?? new stdClass() );
			$response     = wp_remote_post( $url, $args );
		}

		return $this->parse_response( $response );
	}

	/**
	 * @param array|WP_Error $response
	 * @return array<string,mixed>|WP_Error
	 */
	private function parse_response( $response ) {
		if ( is_wp_error( $response ) ) {
			return new WP_Error(
				'pasele_api_http',
				sprintf(
					/* translators: %s: error message */
					__( 'No se pudo contactar el API Pasele: %s', 'pasele-codi' ),
					$response->get_error_message()
				)
			);
		}

		$code = (int) wp_remote_retrieve_response_code( $response );
		$raw  = (string) wp_remote_retrieve_body( $response );
		$data = json_decode( $raw, true );

		if ( ! is_array( $data ) ) {
			return new WP_Error(
				'pasele_api_json',
				sprintf(
					/* translators: %d: HTTP status */
					__( 'Respuesta inválida del API (HTTP %d).', 'pasele-codi' ),
					$code
				),
				[ 'status' => $code ]
			);
		}

		if ( $code >= 400 ) {
			$msg = isset( $data['error'] ) ? (string) $data['error'] : sprintf( 'HTTP %d', $code );
			return new WP_Error( 'pasele_api_error', $msg, [ 'status' => $code, 'body' => $data ] );
		}

		return $data;
	}
}
