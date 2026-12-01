<?php
/**
 * WooCommerce Payment Gateway — Pasele CoDi (QR Pey).
 *
 * @package Pasele_CoDi
 */

defined( 'ABSPATH' ) || exit;

class WC_Gateway_Pasele_CoDi extends WC_Payment_Gateway {

    /** @var Pasele_CoDi_API */
    private Pasele_CoDi_API $api;

    public function __construct() {
        $this->id                 = 'pasele_codi';
        $this->icon               = '';
        $this->has_fields         = false;
        $this->method_title       = 'Pasele CoDi';
        $this->method_description = 'Acepta pagos con CoDi (QR Banxico) vía el API de Pey. El cliente escanea un código QR desde su app bancaria y el pedido se marca como pagado automáticamente.';

        $this->supports = [ 'products' ];

        $this->init_form_fields();
        $this->init_settings();

        $this->title       = $this->get_option( 'title', 'Pago con CoDi (QR)' );
        $this->description = $this->get_option( 'description', 'Paga escaneando un código QR desde tu aplicación bancaria.' );
        $this->enabled     = $this->get_option( 'enabled', 'yes' );

        $api_base  = $this->get_option( 'api_base_url', '' );
        $this->api = new Pasele_CoDi_API( $api_base );

        add_action( 'woocommerce_update_options_payment_gateways_' . $this->id, [ $this, 'process_admin_options' ] );
        add_action( 'woocommerce_thankyou_' . $this->id, [ $this, 'thankyou_page' ] );
        add_action( 'woocommerce_email_before_order_table', [ $this, 'email_instructions' ], 10, 3 );

        add_action( 'wp_ajax_pasele_codi_poll',        [ $this, 'ajax_poll_status' ] );
        add_action( 'wp_ajax_nopriv_pasele_codi_poll', [ $this, 'ajax_poll_status' ] );
    }

    /* ─── Admin settings ───────────────────────────────────────── */

    public function init_form_fields(): void {
        $this->form_fields = [
            'enabled'      => [
                'title'   => 'Activar / Desactivar',
                'type'    => 'checkbox',
                'label'   => 'Habilitar Pasele CoDi como método de pago',
                'default' => 'yes',
            ],
            'title'        => [
                'title'       => 'Título',
                'type'        => 'text',
                'description' => 'Nombre que ve el cliente en checkout.',
                'default'     => 'Pago con CoDi (QR)',
                'desc_tip'    => true,
            ],
            'description'  => [
                'title'       => 'Descripción',
                'type'        => 'textarea',
                'description' => 'Texto que ve el cliente al seleccionar este método.',
                'default'     => 'Paga escaneando un código QR desde tu aplicación bancaria.',
            ],
            'api_base_url' => [
                'title'       => 'URL Base del API',
                'type'        => 'url',
                'description' => 'URL del API Gateway desplegado por CDK (ej. <code>https://abc123.execute-api.us-east-1.amazonaws.com/prod</code>).',
                'default'     => '',
                'placeholder' => 'https://xxxxxxx.execute-api.us-east-1.amazonaws.com/prod',
            ],
            'mock_note'    => [
                'title'       => 'Nota modo mock',
                'type'        => 'text',
                'description' => 'Texto que aparece debajo del QR cuando el backend opera en modo simulado (MOCK_PAYMENTS=true). Déjalo vacío para ocultarlo.',
                'default'     => '⚠️ Modo demo — el pago se simula automáticamente.',
            ],
        ];
    }

    /* ─── Checkout flow ────────────────────────────────────────── */

    /**
     * Process payment: create charge via API, store chargeId in order meta,
     * and redirect to the thank-you page where the QR is shown.
     */
    public function process_payment( $order_id ): array {
        $order   = wc_get_order( $order_id );
        $amount  = (float) $order->get_total();
        $concept = mb_substr( 'Pasele · Orden #' . $order_id, 0, 40 );

        $result = $this->api->create_charge( $order_id, $amount, $concept );

        if ( is_wp_error( $result ) ) {
            wc_add_notice( 'Error al crear cobro CoDi: ' . $result->get_error_message(), 'error' );
            return [ 'result' => 'failure' ];
        }

        $order->update_meta_data( '_pasele_charge_id', sanitize_text_field( $result['chargeId'] ) );
        $order->update_meta_data( '_pasele_qr_string', sanitize_text_field( $result['qrString'] ) );
        $order->update_meta_data( '_pasele_mock', ! empty( $result['mock'] ) ? 'yes' : 'no' );
        $order->update_status( 'on-hold', 'Esperando pago CoDi — chargeId: ' . $result['chargeId'] );
        $order->save();

        wc_reduce_stock_levels( $order_id );
        WC()->cart->empty_cart();

        return [
            'result'   => 'success',
            'redirect' => $this->get_return_url( $order ),
        ];
    }

    /* ─── Thank-you page — render QR + poll script ─────────────── */

    public function thankyou_page( int $order_id ): void {
        $order     = wc_get_order( $order_id );
        $charge_id = $order->get_meta( '_pasele_charge_id' );
        $qr_string = $order->get_meta( '_pasele_qr_string' );
        $is_mock   = $order->get_meta( '_pasele_mock' ) === 'yes';
        $mock_note = $this->get_option( 'mock_note', '' );
        $api_base  = rtrim( $this->get_option( 'api_base_url', '' ), '/' );

        if ( ! $charge_id || ! $qr_string ) {
            return;
        }

        if ( $order->is_paid() ) {
            echo '<div class="pasele-codi-paid"><p>✅ <strong>¡Pago recibido!</strong></p></div>';
            return;
        }

        ?>
        <div id="pasele-codi-pay" class="pasele-codi-wrapper">
            <h3>Escanea el código QR para pagar con CoDi</h3>
            <div id="pasele-qr-container"></div>
            <p class="pasele-codi-amount">
                Total: <strong>$<?php echo esc_html( number_format( (float) $order->get_total(), 2 ) ); ?> MXN</strong>
            </p>
            <p id="pasele-codi-status" class="pasele-codi-status">Esperando pago…</p>
            <?php if ( $is_mock && $mock_note ) : ?>
                <p class="pasele-codi-mock-note"><?php echo esc_html( $mock_note ); ?></p>
            <?php endif; ?>
        </div>
        <script>
            document.addEventListener('DOMContentLoaded', function () {
                window.paseleCoDiConfig = {
                    chargeId:  <?php echo wp_json_encode( $charge_id ); ?>,
                    qrString:  <?php echo wp_json_encode( $qr_string ); ?>,
                    apiBase:   <?php echo wp_json_encode( $api_base ); ?>,
                    isMock:    <?php echo wp_json_encode( $is_mock ); ?>,
                    ajaxUrl:   <?php echo wp_json_encode( admin_url( 'admin-ajax.php' ) ); ?>,
                    nonce:     <?php echo wp_json_encode( wp_create_nonce( 'pasele_codi_poll' ) ); ?>,
                    orderId:   <?php echo (int) $order_id; ?>
                };
            });
        </script>
        <?php
    }

    /* ─── Email instructions ───────────────────────────────────── */

    public function email_instructions( WC_Order $order, bool $sent_to_admin, bool $plain_text = false ): void {
        if ( $this->id !== $order->get_payment_method() || $sent_to_admin || $order->is_paid() ) {
            return;
        }
        if ( $plain_text ) {
            echo "\nTu pedido está en espera de pago CoDi. Escanea el QR en la página de tu pedido.\n";
        } else {
            echo '<p><strong>Tu pedido está en espera de pago CoDi.</strong> Escanea el QR en la página de tu pedido para completar la compra.</p>';
        }
    }

    /* ─── AJAX: poll charge status ────────────────────────────── */

    public function ajax_poll_status(): void {
        check_ajax_referer( 'pasele_codi_poll', 'nonce' );

        $charge_id = sanitize_text_field( $_GET['charge_id'] ?? '' );
        $order_id  = absint( $_GET['order_id'] ?? 0 );

        if ( ! $charge_id || ! $order_id ) {
            wp_send_json_error( [ 'message' => 'Parámetros faltantes.' ], 400 );
        }

        $data = $this->api->get_status( $charge_id );

        if ( is_wp_error( $data ) ) {
            wp_send_json_error( [ 'message' => $data->get_error_message() ], 502 );
        }

        $status = $data['status'] ?? 'pending';

        if ( in_array( $status, [ 'paid', 'unlocked' ], true ) ) {
            $order = wc_get_order( $order_id );
            if ( $order && ! $order->is_paid() ) {
                $order->payment_complete( $data['chargeId'] ?? '' );
                $order->add_order_note( 'Pago CoDi confirmado — transactionId: ' . ( $data['transactionId'] ?? 'N/A' ) );
            }
        }

        wp_send_json_success( $data );
    }
}
