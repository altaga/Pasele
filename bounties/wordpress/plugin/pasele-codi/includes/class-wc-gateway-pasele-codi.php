<?php
/**
 * Pasarela WooCommerce — Pasele CoDi (QR Pey).
 *
 * @package Pasele_CoDi
 */

defined( 'ABSPATH' ) || exit;

class WC_Gateway_Pasele_CoDi extends WC_Payment_Gateway {

	private Pasele_CoDi_API $api;

	public function __construct() {
		$this->id                 = 'pasele_codi';
		$this->icon               = '';
		$this->has_fields         = false;
		$this->method_title       = __( 'Pasele CoDi', 'pasele-codi' );
		$this->method_description = __(
			'Cobros CoDi con el API de Pey: el cliente paga con QR y el pedido se confirma al llegar el webhook. Ideal para casilleros, pickup y comercios en México.',
			'pasele-codi'
		);
		$this->supports           = [ 'products' ];

		$this->init_form_fields();
		$this->init_settings();

		$this->title       = $this->get_option( 'title', __( 'Pago con CoDi (QR)', 'pasele-codi' ) );
		$this->description = $this->get_option(
			'description',
			__( 'Paga escaneando un código QR desde tu aplicación bancaria. Sin comisión por transferencia CoDi.', 'pasele-codi' )
		);
		$this->enabled     = $this->get_option( 'enabled', 'no' );

		$this->api = new Pasele_CoDi_API( (string) $this->get_option( 'api_base_url', '' ) );

		add_action(
			'woocommerce_update_options_payment_gateways_' . $this->id,
			[ $this, 'process_admin_options' ]
		);
		add_action( 'woocommerce_thankyou_' . $this->id, [ $this, 'thankyou_page' ] );
		add_action( 'woocommerce_email_before_order_table', [ $this, 'email_instructions' ], 10, 3 );

		add_action( 'wp_ajax_pasele_codi_poll', [ $this, 'ajax_poll_status' ] );
		add_action( 'wp_ajax_nopriv_pasele_codi_poll', [ $this, 'ajax_poll_status' ] );
		add_action( 'wp_ajax_pasele_codi_mock_pay', [ $this, 'ajax_mock_pay' ] );
		add_action( 'wp_ajax_nopriv_pasele_codi_mock_pay', [ $this, 'ajax_mock_pay' ] );
		add_action( 'wp_ajax_pasele_codi_unlock', [ $this, 'ajax_unlock' ] );
		add_action( 'wp_ajax_nopriv_pasele_codi_unlock', [ $this, 'ajax_unlock' ] );
	}

	public function init_form_fields(): void {
		$this->form_fields = [
			'enabled'      => [
				'title'   => __( 'Activar', 'pasele-codi' ),
				'type'    => 'checkbox',
				'label'   => __( 'Habilitar Pasele CoDi en el checkout', 'pasele-codi' ),
				'default' => 'no',
			],
			'title'        => [
				'title'       => __( 'Título', 'pasele-codi' ),
				'type'        => 'text',
				'description' => __( 'Nombre visible para el cliente.', 'pasele-codi' ),
				'default'     => __( 'Pago con CoDi (QR)', 'pasele-codi' ),
				'desc_tip'    => true,
			],
			'description'  => [
				'title'       => __( 'Descripción', 'pasele-codi' ),
				'type'        => 'textarea',
				'description' => __( 'Texto bajo el método de pago.', 'pasele-codi' ),
				'default'     => __( 'Paga escaneando un código QR desde tu aplicación bancaria.', 'pasele-codi' ),
			],
			'api_base_url' => [
				'title'       => __( 'URL base del API', 'pasele-codi' ),
				'type'        => 'url',
				'description' => __(
					'Backend CDK (API Gateway) o stack local Docker. En Docker use <code>http://wordpress-api:8080</code>. En el navegador/host: <code>http://127.0.0.1:4102</code>.',
					'pasele-codi'
				),
				'default'     => '',
				'placeholder' => 'https://xxxx.execute-api.us-east-1.amazonaws.com',
			],
			'mock_note'    => [
				'title'       => __( 'Nota modo demo', 'pasele-codi' ),
				'type'        => 'text',
				'description' => __( 'Se muestra si el backend responde mock=true. Vacío = ocultar.', 'pasele-codi' ),
				'default'     => __( 'Demo Hackatón: puedes usar «Simular pago» debajo del QR.', 'pasele-codi' ),
			],
			'require_mxn'  => [
				'title'   => __( 'Solo MXN', 'pasele-codi' ),
				'type'    => 'checkbox',
				'label'   => __( 'Ocultar el método si la moneda de la tienda no es MXN', 'pasele-codi' ),
				'default' => 'yes',
			],
		];
	}

	/**
	 * Oculta la pasarela si no hay API o la moneda no es MXN.
	 */
	public function is_available(): bool {
		if ( ! parent::is_available() ) {
			return false;
		}
		if ( ! $this->api->is_configured() ) {
			return false;
		}
		if ( 'yes' === $this->get_option( 'require_mxn', 'yes' ) ) {
			$currency = function_exists( 'get_woocommerce_currency' ) ? get_woocommerce_currency() : '';
			if ( $currency && 'MXN' !== strtoupper( $currency ) ) {
				return false;
			}
		}
		return true;
	}

	public function process_admin_options(): void {
		parent::process_admin_options();
		$this->api = new Pasele_CoDi_API( (string) $this->get_option( 'api_base_url', '' ) );

		if ( ! $this->api->is_configured() ) {
			WC_Admin_Settings::add_error(
				__( 'Guarda una URL base del API válida (http/https) para que Pasele CoDi funcione.', 'pasele-codi' )
			);
			return;
		}

		$health = $this->api->health();
		if ( is_wp_error( $health ) ) {
			WC_Admin_Settings::add_error(
				sprintf(
					/* translators: %s: error */
					__( 'No se pudo verificar el API: %s', 'pasele-codi' ),
					$health->get_error_message()
				)
			);
			return;
		}

		WC_Admin_Settings::add_message( __( 'API Pasele alcanzado correctamente.', 'pasele-codi' ) );
	}

	public function process_payment( $order_id ): array {
		$order = wc_get_order( $order_id );
		if ( ! $order ) {
			wc_add_notice( __( 'Pedido no encontrado.', 'pasele-codi' ), 'error' );
			return [ 'result' => 'failure' ];
		}

		$amount  = (float) $order->get_total();
		$concept = mb_substr(
			sprintf(
				/* translators: %s: order number */
				__( 'Pasele · Pedido %s', 'pasele-codi' ),
				$order->get_order_number()
			),
			0,
			40
		);

		$result = $this->api->create_charge( (int) $order_id, $amount, $concept );
		if ( is_wp_error( $result ) ) {
			wc_add_notice(
				sprintf(
					/* translators: %s: error */
					__( 'No se pudo crear el cobro CoDi: %s', 'pasele-codi' ),
					$result->get_error_message()
				),
				'error'
			);
			return [ 'result' => 'failure' ];
		}

		$charge_id = sanitize_text_field( (string) ( $result['chargeId'] ?? '' ) );
		$qr_string = (string) ( $result['qrString'] ?? $result['qrData'] ?? '' );

		if ( '' === $charge_id || '' === $qr_string ) {
			wc_add_notice( __( 'El API no devolvió chargeId/qrString.', 'pasele-codi' ), 'error' );
			return [ 'result' => 'failure' ];
		}

		$order->update_meta_data( '_pasele_charge_id', $charge_id );
		$order->update_meta_data( '_pasele_qr_string', $qr_string );
		$order->update_meta_data( '_pasele_mock', ! empty( $result['mock'] ) ? 'yes' : 'no' );
		$order->update_status(
			'on-hold',
			sprintf(
				/* translators: %s: charge id */
				__( 'Esperando pago CoDi. chargeId: %s', 'pasele-codi' ),
				$charge_id
			)
		);
		$order->save();

		wc_reduce_stock_levels( $order_id );
		if ( WC()->cart ) {
			WC()->cart->empty_cart();
		}

		return [
			'result'   => 'success',
			'redirect' => $this->get_return_url( $order ),
		];
	}

	public function thankyou_page( $order_id ): void {
		$order = wc_get_order( $order_id );
		if ( ! $order ) {
			return;
		}

		$charge_id = (string) $order->get_meta( '_pasele_charge_id' );
		$qr_string = (string) $order->get_meta( '_pasele_qr_string' );
		$is_mock   = 'yes' === $order->get_meta( '_pasele_mock' );
		$mock_note = (string) $this->get_option( 'mock_note', '' );

		if ( '' === $charge_id || '' === $qr_string ) {
			return;
		}

		if ( $order->is_paid() ) {
			$unlock = (string) $order->get_meta( '_pasele_unlock_code' );
			echo '<div class="pasele-codi-paid">';
			echo '<p><strong>' . esc_html__( 'Pago CoDi recibido', 'pasele-codi' ) . '</strong></p>';
			if ( $unlock ) {
				echo '<p class="pasele-codi-unlock">' . esc_html__( 'Código de acceso', 'pasele-codi' ) . ': <code>' . esc_html( $unlock ) . '</code></p>';
			}
			echo '</div>';
			return;
		}

		$nonce = wp_create_nonce( 'pasele_codi_' . (int) $order_id );
		?>
		<section id="pasele-codi-pay" class="pasele-codi-wrapper" aria-live="polite">
			<p class="pasele-codi-brand"><?php echo esc_html__( 'Pasele', 'pasele-codi' ); ?></p>
			<h3><?php echo esc_html__( 'Escanea el QR para pagar con CoDi', 'pasele-codi' ); ?></h3>
			<div id="pasele-qr-container" role="img" aria-label="<?php echo esc_attr__( 'Código QR CoDi', 'pasele-codi' ); ?>"></div>
			<p class="pasele-codi-amount">
				<?php echo esc_html__( 'Total', 'pasele-codi' ); ?>:
				<strong><?php echo wp_kses_post( wc_price( (float) $order->get_total(), [ 'currency' => $order->get_currency() ] ) ); ?></strong>
			</p>
			<p id="pasele-codi-status" class="pasele-codi-status"><?php echo esc_html__( 'Esperando pago…', 'pasele-codi' ); ?></p>
			<?php if ( $is_mock && $mock_note ) : ?>
				<p class="pasele-codi-mock-note"><?php echo esc_html( $mock_note ); ?></p>
				<button type="button" class="button pasele-codi-mock-btn" id="pasele-mock-pay">
					<?php echo esc_html__( 'Simular pago', 'pasele-codi' ); ?>
				</button>
			<?php endif; ?>
			<div id="pasele-codi-unlock-wrap" class="pasele-codi-unlock-wrap" hidden>
				<button type="button" class="button button-primary" id="pasele-unlock-btn">
					<?php echo esc_html__( 'Obtener código de casillero', 'pasele-codi' ); ?>
				</button>
				<p class="pasele-codi-unlock" id="pasele-unlock-code" hidden></p>
			</div>
		</section>
		<script>
			window.paseleCoDiConfig = {
				chargeId: <?php echo wp_json_encode( $charge_id ); ?>,
				qrString: <?php echo wp_json_encode( $qr_string ); ?>,
				isMock: <?php echo $is_mock ? 'true' : 'false'; ?>,
				ajaxUrl: <?php echo wp_json_encode( admin_url( 'admin-ajax.php' ) ); ?>,
				nonce: <?php echo wp_json_encode( $nonce ); ?>,
				orderId: <?php echo (int) $order_id; ?>,
				i18n: {
					waiting: <?php echo wp_json_encode( __( 'Esperando pago…', 'pasele-codi' ) ); ?>,
					paid: <?php echo wp_json_encode( __( '¡Pago recibido!', 'pasele-codi' ) ); ?>,
					expired: <?php echo wp_json_encode( __( 'Tiempo de espera agotado. Recarga si ya pagaste.', 'pasele-codi' ) ); ?>,
					unlockLabel: <?php echo wp_json_encode( __( 'Código de acceso', 'pasele-codi' ) ); ?>,
					simulating: <?php echo wp_json_encode( __( 'Simulando…', 'pasele-codi' ) ); ?>
				}
			};
		</script>
		<?php
	}

	public function email_instructions( $order, $sent_to_admin, $plain_text = false ): void {
		if ( ! $order instanceof WC_Order ) {
			return;
		}
		if ( $this->id !== $order->get_payment_method() || $sent_to_admin || $order->is_paid() ) {
			return;
		}
		$msg = __( 'Tu pedido espera el pago CoDi. Abre el enlace del pedido y escanea el QR con tu banca.', 'pasele-codi' );
		if ( $plain_text ) {
			echo "\n" . esc_html( $msg ) . "\n";
			return;
		}
		echo '<p><strong>' . esc_html( $msg ) . '</strong></p>';
	}

	public function ajax_poll_status(): void {
		$order_id = absint( $_REQUEST['order_id'] ?? 0 );
		$this->assert_ajax_order( $order_id );

		$order     = wc_get_order( $order_id );
		$charge_id = sanitize_text_field( (string) ( $_REQUEST['charge_id'] ?? '' ) );
		$stored    = (string) $order->get_meta( '_pasele_charge_id' );

		if ( '' === $charge_id || ! hash_equals( $stored, $charge_id ) ) {
			wp_send_json_error( [ 'message' => __( 'Cobro no válido para este pedido.', 'pasele-codi' ) ], 403 );
		}

		$data = $this->api->get_status( $charge_id );
		if ( is_wp_error( $data ) ) {
			wp_send_json_error( [ 'message' => $data->get_error_message() ], 502 );
		}

		$status = (string) ( $data['status'] ?? 'pending' );
		if ( in_array( $status, [ 'paid', 'unlocked' ], true ) && ! $order->is_paid() ) {
			$txn = sanitize_text_field( (string) ( $data['transactionId'] ?? $charge_id ) );
			$order->payment_complete( $txn );
			$order->add_order_note(
				sprintf(
					/* translators: %s: transaction id */
					__( 'Pago CoDi confirmado. transactionId: %s', 'pasele-codi' ),
					$txn
				)
			);
		}

		if ( ! empty( $data['unlockCode'] ) ) {
			$order->update_meta_data( '_pasele_unlock_code', sanitize_text_field( (string) $data['unlockCode'] ) );
			$order->save();
		}

		wp_send_json_success( $data );
	}

	public function ajax_mock_pay(): void {
		$order_id = absint( $_REQUEST['order_id'] ?? 0 );
		$this->assert_ajax_order( $order_id );
		$order     = wc_get_order( $order_id );
		$charge_id = (string) $order->get_meta( '_pasele_charge_id' );
		if ( 'yes' !== $order->get_meta( '_pasele_mock' ) ) {
			wp_send_json_error( [ 'message' => __( 'Simulación solo disponible en modo mock.', 'pasele-codi' ) ], 403 );
		}
		$result = $this->api->mock_pay( $charge_id );
		if ( is_wp_error( $result ) ) {
			wp_send_json_error( [ 'message' => $result->get_error_message() ], 502 );
		}
		wp_send_json_success( $result );
	}

	public function ajax_unlock(): void {
		$order_id = absint( $_REQUEST['order_id'] ?? 0 );
		$this->assert_ajax_order( $order_id );
		$order     = wc_get_order( $order_id );
		$charge_id = (string) $order->get_meta( '_pasele_charge_id' );

		$result = $this->api->unlock( $charge_id );
		if ( is_wp_error( $result ) ) {
			wp_send_json_error( [ 'message' => $result->get_error_message() ], 502 );
		}

		$code = sanitize_text_field( (string) ( $result['unlockCode'] ?? '' ) );
		if ( $code ) {
			$order->update_meta_data( '_pasele_unlock_code', $code );
			$order->add_order_note(
				sprintf(
					/* translators: %s: unlock code */
					__( 'Código de casillero Pasele: %s', 'pasele-codi' ),
					$code
				)
			);
			$order->save();
		}

		wp_send_json_success( $result );
	}

	private function assert_ajax_order( int $order_id ): void {
		if ( $order_id <= 0 ) {
			wp_send_json_error( [ 'message' => __( 'Pedido inválido.', 'pasele-codi' ) ], 400 );
		}
		check_ajax_referer( 'pasele_codi_' . $order_id, 'nonce' );
		$order = wc_get_order( $order_id );
		if ( ! $order || $this->id !== $order->get_payment_method() ) {
			wp_send_json_error( [ 'message' => __( 'Pedido no encontrado.', 'pasele-codi' ) ], 404 );
		}
	}
}
