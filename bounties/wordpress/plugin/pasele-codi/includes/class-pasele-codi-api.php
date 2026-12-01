<?php
/**
 * Pasele CoDi — HTTP client for the Pasele WordPress backend (API Gateway).
 *
 * @package Pasele_CoDi
 */

defined( 'ABSPATH' ) || exit;

class Pasele_CoDi_API {

    /** @var string */
    private string $base_url;

    public function __construct( string $base_url ) {
        $this->base_url = rtrim( $base_url, '/' );
    }

    /**
     * POST /charges — create a CoDi QR charge.
     *
     * @param int    $order_id WooCommerce order ID.
     * @param float  $amount   Total in MXN.
     * @param string $concept  Short description (≤40 chars).
     * @return array{chargeId: string, qrString: string, status: string, mock: bool}|WP_Error
     */
    public function create_charge( int $order_id, float $amount, string $concept = '' ) {
        $url  = $this->base_url . '/charges';
        $body = [
            'order_id' => (string) $order_id,
            'amount'   => $amount,
        ];
        if ( $concept ) {
            $body['concept'] = mb_substr( $concept, 0, 40 );
        }

        $response = wp_remote_post( $url, [
            'timeout' => 15,
            'headers' => [ 'Content-Type' => 'application/json' ],
            'body'    => wp_json_encode( $body ),
        ] );

        return $this->parse_response( $response );
    }

    /**
     * GET /charges/{chargeId} — poll charge status.
     *
     * @param string $charge_id UUID returned by create_charge.
     * @return array{chargeId: string, status: string, mock: bool, unlockCode?: string}|WP_Error
     */
    public function get_status( string $charge_id ) {
        $url      = $this->base_url . '/charges/' . urlencode( $charge_id );
        $response = wp_remote_get( $url, [ 'timeout' => 10 ] );
        return $this->parse_response( $response );
    }

    /**
     * POST /charges/{chargeId}/mock-pay — simulate payment (dev only).
     *
     * @param string $charge_id UUID.
     * @return array|WP_Error
     */
    public function mock_pay( string $charge_id ) {
        $url      = $this->base_url . '/charges/' . urlencode( $charge_id ) . '/mock-pay';
        $response = wp_remote_post( $url, [
            'timeout' => 10,
            'headers' => [ 'Content-Type' => 'application/json' ],
            'body'    => '{}',
        ] );
        return $this->parse_response( $response );
    }

    /**
     * POST /charges/{chargeId}/unlock — request unlock code.
     *
     * @param string $charge_id UUID.
     * @return array{unlockCode: string, status: string}|WP_Error
     */
    public function unlock( string $charge_id ) {
        $url      = $this->base_url . '/charges/' . urlencode( $charge_id ) . '/unlock';
        $response = wp_remote_post( $url, [
            'timeout' => 10,
            'headers' => [ 'Content-Type' => 'application/json' ],
            'body'    => '{}',
        ] );
        return $this->parse_response( $response );
    }

    /**
     * Parse wp_remote_* response into an associative array or WP_Error.
     */
    private function parse_response( $response ) {
        if ( is_wp_error( $response ) ) {
            return $response;
        }

        $code = wp_remote_retrieve_response_code( $response );
        $body = wp_remote_retrieve_body( $response );
        $data = json_decode( $body, true );

        if ( $code >= 400 || ! is_array( $data ) ) {
            $msg = $data['error'] ?? "Error HTTP {$code}";
            return new WP_Error( 'pasele_api_error', $msg, [ 'status' => $code ] );
        }

        return $data;
    }
}
