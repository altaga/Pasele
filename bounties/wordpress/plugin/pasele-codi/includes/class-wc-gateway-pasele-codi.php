<?php
/**
 * Pasarela WooCommerce — cobros CoDi (QR) vía backend del comercio.
 *
 * Hooks públicos (extensión):
 *  - do_action( 'pasele_codi_charge_created', WC_Order $order, string $charge_id, string $qr_string )
 *  - do_action( 'pasele_codi_paid', WC_Order $order, array $data )
 *  - do_action( 'pasele_codi_unlocked', WC_Order $order, string $unlock_code )
 *  - apply_filters( 'pasele_codi_concept', string $concept, WC_Order $order )
 *
 * @package Pasele_CoDi
 */

defined( 'ABSPATH' ) || exit;

class WC_Gateway_Pasele_CoDi extends WC_Payment_Gateway {

	public const ID = 'pasele_codi';

	private const AJAX_NONCE_PREFIX = 'pasele_codi_';

	private ?Pasele_CoDi_API $api = null;

	public function __construct() {
		$this->id                 = self::ID;
		$this->icon               = '';
		$this->has_fields         = false;
		$this->method_title       = __( 'Pasele CoDi', 'pasele-codi' );
		$this->method_description = __(
			'Cobros CoDi con QR. Los cobros se crean y se verifican en el backend de tu comercio, con tu propia API key de Pey.',
			'pasele-codi'
		);
		$this->supports = [ 'products' ];

		$this->init_form_fields();
		$this->init_settings();

		$this->title       = (string) $this->get_option( 'title', __( 'Pago con CoDi (QR)', 'pasele-codi' ) );
		$this->description = (string) $this->get_option(
			'description',
			__( 'Paga escaneando un código QR desde tu aplicación bancaria.', 'pasele-codi' )
		);
		$this->enabled = (string) $this->get_option( 'enabled', 'no' );

		add_action( 'woocommerce_update_options_payment_gateways_' . $this->id, [ $this, 'process_admin_options' ] );
		add_action( 'woocommerce_thankyou_' . $this->id, [ $this, 'thankyou_page' ] );
		add_action( 'woocommerce_email_before_order_table', [ $this, 'email_instructions' ], 10, 3 );

		add_action( 'wp_ajax_pasele_codi_poll', [ $this, 'ajax_poll_status' ] );
		add_action( 'wp_ajax_nopriv_pasele_codi_poll', [ $this, 'ajax_poll_status' ] );
		add_action( 'wp_ajax_pasele_codi_unlock', [ $this, 'ajax_unlock' ] );
		add_action( 'wp_ajax_nopriv_pasele_codi_unlock', [ $this, 'ajax_unlock' ] );
	}

	// ── Ajustes ─────────────────────────────────────────────────────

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
				'title'       => __( 'URL del backend', 'pasele-codi' ),
				'type'        => 'pasele_url',
				'description' => __( 'URL base de la API desplegada en tu cuenta AWS (salida del stack CDK, sin barra final). Debe usar https.', 'pasele-codi' ),
				'default'     => '',
				'placeholder' => 'https://xxxx.execute-api.<region>.amazonaws.com/prod',
			],
			'api_key'      => [
				'title'       => __( 'Llave de comercio', 'pasele-codi' ),
				'type'        => 'pasele_secret',
				'description' => __( 'Llave psl_live_… que generaste con el comando de emisión. Se guarda cifrada y nunca se muestra de nuevo.', 'pasele-codi' ),
				'default'     => '',
			],
			'require_mxn'  => [
				'title'   => __( 'Solo MXN', 'pasele-codi' ),
				'type'    => 'checkbox',
				'label'   => __( 'Ocultar el método si la moneda de la tienda no es MXN', 'pasele-codi' ),
				'default' => 'yes',
			],
			'debug_log'    => [
				'title'       => __( 'Registro de diagnóstico', 'pasele-codi' ),
				'type'        => 'checkbox',
				'label'       => __( 'Guardar eventos de cobro en WooCommerce → Estado → Registros (nunca registra llaves)', 'pasele-codi' ),
				'default'     => 'no',
			],
		];
	}

	/**
	 * Campo de URL: validado con la misma regla que usa el cliente (https; http solo en desarrollo).
	 *
	 * @param string $key   Clave del campo.
	 * @param mixed  $value Valor enviado.
	 */
	public function validate_pasele_url_field( $key, $value ): string {
		$raw = is_string( $value ) ? trim( $value ) : '';
		if ( '' === $raw ) {
			return '';
		}
		$valid = Pasele_CoDi_API::validate_base_url( $raw );
		if ( is_wp_error( $valid ) ) {
			$this->add_error( $valid->get_error_message() );
			return (string) $this->get_option( 'api_base_url', '' );
		}
		return $valid;
	}

	public function generate_pasele_url_html( $key, $data ): string {
		return $this->generate_text_html( $key, $data );
	}

	/**
	 * Campo de llave: nunca se muestra el valor. Se guarda cifrado fuera de los ajustes.
	 *
	 * @param string $key   Clave del campo.
	 * @param mixed  $value Valor enviado.
	 */
	public function validate_pasele_secret_field( $key, $value ): string {
		$raw = is_string( $value ) ? trim( $value ) : '';
		if ( '' === $raw ) {
			return '';
		}
		if ( ! Pasele_CoDi_Secrets::available() ) {
			$this->add_error( __( 'Este sitio no tiene libsodium o las sales AUTH_KEY/SECURE_AUTH_KEY. La llave no se guardó.', 'pasele-codi' ) );
			return '';
		}
		if ( ! preg_match( '/^psl_(live|test)_[A-Za-z0-9_-]{43}$/', $raw ) ) {
			$this->add_error( __( 'El formato de la llave de comercio no es válido.', 'pasele-codi' ) );
			return '';
		}
		if ( ! Pasele_CoDi_Secrets::store_api_key( $raw ) ) {
			$this->add_error( __( 'No se pudo guardar la llave de comercio.', 'pasele-codi' ) );
		}
		return ''; // El valor real vive cifrado en su propia opción.
	}

	public function generate_pasele_secret_html( $key, $data ): string {
		$field_id = $this->get_field_key( $key );
		$has_key  = Pasele_CoDi_Secrets::has_api_key();
		$status   = $has_key
			? __( 'Llave guardada (cifrada). Escribe una nueva solo si quieres reemplazarla.', 'pasele-codi' )
			: __( 'Aún no hay llave guardada.', 'pasele-codi' );

		ob_start();
		?>
		<tr valign="top">
			<th scope="row" class="titledesc">
				<label for="<?php echo esc_attr( $field_id ); ?>"><?php echo esc_html( (string) $data['title'] ); ?></label>
			</th>
			<td class="forminp">
				<input
					type="password"
					class="input-text regular-input"
					name="<?php echo esc_attr( $field_id ); ?>"
					id="<?php echo esc_attr( $field_id ); ?>"
					value=""
					autocomplete="new-password"
					spellcheck="false"
					placeholder="psl_live_…"
				/>
				<p class="description"><?php echo esc_html( (string) $data['description'] ); ?></p>
				<p class="description"><strong><?php echo esc_html( $status ); ?></strong></p>
			</td>
		</tr>
		<?php
		return (string) ob_get_clean();
	}

	/**
	 * Guarda los ajustes y verifica la conexión real con el backend.
	 */
	public function process_admin_options() {
		$saved = parent::process_admin_options();
		$this->api = null;

		$api = $this->build_api();
		if ( ! $api->is_configured() ) {
			WC_Admin_Settings::add_error(
				__( 'Indica la URL del backend (https) y la llave de comercio para activar Pasele CoDi.', 'pasele-codi' )
			);
			return $saved;
		}

		$who = $api->whoami();
		if ( is_wp_error( $who ) ) {
			WC_Admin_Settings::add_error(
				/* translators: %s: error */
				sprintf( __( 'No se pudo verificar la conexión: %s', 'pasele-codi' ), $who->get_error_message() )
			);
			return $saved;
		}

		WC_Admin_Settings::add_message( __( 'Conexión verificada con el backend.', 'pasele-codi' ) );
		if ( empty( $who['peyConfigured'] ) ) {
			WC_Admin_Settings::add_error(
				__( 'El backend responde, pero aún no tiene la llave de Pey cargada en Secrets Manager. Los cobros fallarán hasta cargarla.', 'pasele-codi' )
			);
		}
		return $saved;
	}

	public function is_available(): bool {
		if ( ! parent::is_available() ) {
			return false;
		}
		if ( ! $this->build_api()->is_configured() ) {
			return false;
		}
		if ( 'yes' === $this->get_option( 'require_mxn', 'yes' ) && function_exists( 'get_woocommerce_currency' ) ) {
			$currency = strtoupper( (string) get_woocommerce_currency() );
			if ( '' !== $currency && 'MXN' !== $currency ) {
				return false;
			}
		}
		return true;
	}

	private function build_api(): Pasele_CoDi_API {
		if ( null === $this->api ) {
			$this->api = new Pasele_CoDi_API(
				(string) $this->get_option( 'api_base_url', '' ),
				Pasele_CoDi_Secrets::get_api_key()
			);
		}
		return $this->api;
	}

	/**
	 * Registro estructurado en WooCommerce (wc_get_logger). Nunca escribe llaves ni tokens.
	 *
	 * @param array<string,scalar> $context Datos no sensibles (order_id, charge_id, status).
	 */
	private function log( string $level, string $message, array $context = [] ): void {
		if ( 'error' !== $level && 'yes' !== $this->get_option( 'debug_log', 'no' ) ) {
			return;
		}
		if ( ! function_exists( 'wc_get_logger' ) ) {
			return;
		}
		$logger = wc_get_logger();
		$ctx    = array_merge( [ 'source' => 'pasele-codi' ], $context );
		if ( method_exists( $logger, $level ) ) {
			$logger->{$level}( $message, $ctx );
		} else {
			$logger->info( $message, $ctx );
		}
	}

	// ── Checkout ────────────────────────────────────────────────────

	public function process_payment( $order_id ): array {
		$order = wc_get_order( $order_id );
		if ( ! $order ) {
			wc_add_notice( __( 'Pedido no encontrado.', 'pasele-codi' ), 'error' );
			return [ 'result' => 'failure' ];
		}

		// Reintento del cliente: si el pedido ya tiene un cobro vivo, no se crea otro.
		if ( '' !== (string) $order->get_meta( '_pasele_charge_id' ) && ! $order->is_paid() ) {
			return [ 'result' => 'success', 'redirect' => $this->get_return_url( $order ) ];
		}

		$total = (float) $order->get_total();
		if ( $total <= 0 ) {
			wc_add_notice( __( 'El monto del pedido debe ser mayor a cero para cobrar con CoDi.', 'pasele-codi' ), 'error' );
			return [ 'result' => 'failure' ];
		}

		$concept = (string) apply_filters(
			'pasele_codi_concept',
			/* translators: %s: order number */
			sprintf( __( 'Pedido %s', 'pasele-codi' ), $order->get_order_number() ),
			$order
		);

		$result = $this->build_api()->create_charge( (int) $order_id, $total, $concept );
		if ( is_wp_error( $result ) ) {
			$this->log(
				'error',
				'Error al crear cobro CoDi: ' . $result->get_error_code(),
				[ 'order_id' => (int) $order_id ]
			);
			wc_add_notice(
				/* translators: %s: error */
				sprintf( __( 'No se pudo crear el cobro CoDi: %s', 'pasele-codi' ), $result->get_error_message() ),
				'error'
			);
			return [ 'result' => 'failure' ];
		}

		$charge_id = sanitize_text_field( (string) ( $result['chargeId'] ?? '' ) );
		$qr_string = (string) ( $result['qrString'] ?? '' );
		if ( '' === $charge_id || '' === $qr_string ) {
			$this->log( 'error', 'Backend devolvió cobro incompleto', [ 'order_id' => (int) $order_id ] );
			wc_add_notice( __( 'El backend no devolvió el cobro completo.', 'pasele-codi' ), 'error' );
			return [ 'result' => 'failure' ];
		}

		$order->update_meta_data( '_pasele_charge_id', $charge_id );
		$order->update_meta_data( '_pasele_qr_string', $qr_string );
		$order->update_status(
			'on-hold',
			/* translators: %s: charge id */
			sprintf( __( 'Esperando pago CoDi. Cobro: %s', 'pasele-codi' ), $charge_id )
		);
		$order->save();

		if ( function_exists( 'wc_maybe_reduce_stock_levels' ) ) {
			wc_maybe_reduce_stock_levels( $order_id );
		}
		if ( WC()->cart ) {
			WC()->cart->empty_cart();
		}

		$this->log(
			'info',
			'Cobro CoDi creado',
			[ 'order_id' => (int) $order_id, 'charge_id' => $charge_id ]
		);

		do_action( 'pasele_codi_charge_created', $order, $charge_id, $qr_string );

		return [ 'result' => 'success', 'redirect' => $this->get_return_url( $order ) ];
	}

	public function thankyou_page( $order_id ): void {
		$order = wc_get_order( $order_id );
		if ( ! $order ) {
			return;
		}
		$charge_id = (string) $order->get_meta( '_pasele_charge_id' );
		$qr_string = (string) $order->get_meta( '_pasele_qr_string' );
		if ( '' === $charge_id || '' === $qr_string ) {
			return;
		}

		if ( $order->is_paid() ) {
			echo '<div class="pasele-codi-paid"><p><strong>' . esc_html__( 'Pago CoDi recibido', 'pasele-codi' ) . '</strong></p></div>';
			return;
		}

		$nonce = wp_create_nonce( self::AJAX_NONCE_PREFIX . (int) $order_id );
		$i18n  = wp_json_encode(
			[
				'waiting'       => __( 'Esperando pago…', 'pasele-codi' ),
				'paid'          => __( '¡Pago recibido!', 'pasele-codi' ),
				'expired'       => __( 'Tiempo de espera agotado. Recarga la página si ya pagaste.', 'pasele-codi' ),
				'error'         => __( 'No se pudo consultar el estado. Reintentando…', 'pasele-codi' ),
				'unlockLabel'   => __( 'Código de acceso', 'pasele-codi' ),
				'unlockPending' => __( 'El código aún no está disponible.', 'pasele-codi' ),
			]
		);
		?>
		<section
			id="pasele-codi-pay"
			class="pasele-codi-wrapper"
			aria-live="polite"
			data-charge-id="<?php echo esc_attr( $charge_id ); ?>"
			data-qr-string="<?php echo esc_attr( $qr_string ); ?>"
			data-ajax-url="<?php echo esc_url( admin_url( 'admin-ajax.php' ) ); ?>"
			data-nonce="<?php echo esc_attr( $nonce ); ?>"
			data-order-id="<?php echo esc_attr( (string) (int) $order_id ); ?>"
			data-order-key="<?php echo esc_attr( (string) $order->get_order_key() ); ?>"
			data-i18n="<?php echo esc_attr( (string) $i18n ); ?>"
		>
			<h3><?php echo esc_html__( 'Escanea el QR para pagar con CoDi', 'pasele-codi' ); ?></h3>
			<div id="pasele-qr-container" role="img" aria-label="<?php echo esc_attr__( 'Código QR CoDi', 'pasele-codi' ); ?>"></div>
			<p class="pasele-codi-amount">
				<?php echo esc_html__( 'Total', 'pasele-codi' ); ?>:
				<strong><?php echo wp_kses_post( wc_price( (float) $order->get_total(), [ 'currency' => $order->get_currency() ] ) ); ?></strong>
			</p>
			<p id="pasele-codi-status" class="pasele-codi-status"><?php echo esc_html__( 'Esperando pago…', 'pasele-codi' ); ?></p>
			<div id="pasele-codi-unlock-wrap" class="pasele-codi-unlock-wrap" hidden>
				<button type="button" class="button button-primary" id="pasele-unlock-btn">
					<?php echo esc_html__( 'Obtener código de acceso', 'pasele-codi' ); ?>
				</button>
				<p class="pasele-codi-unlock" id="pasele-unlock-code" hidden></p>
			</div>
		</section>
		<?php
	}

	public function email_instructions( $order, $sent_to_admin, $plain_text = false ): void {
		if ( ! $order instanceof WC_Order ) {
			return;
		}
		if ( self::ID !== $order->get_payment_method() || $sent_to_admin || $order->is_paid() ) {
			return;
		}
		$msg = __( 'Tu pedido espera el pago CoDi. Abre el enlace del pedido y escanea el QR con tu banca.', 'pasele-codi' );
		if ( $plain_text ) {
			echo "\n" . esc_html( $msg ) . "\n";
			return;
		}
		echo '<p><strong>' . esc_html( $msg ) . '</strong></p>';
	}

	// ── AJAX (visitantes sin sesión incluidos) ──────────────────────

	/**
	 * Valida la petición: nonce por pedido, clave del pedido de WooCommerce (secreto que
	 * solo tiene el comprador) y que el cobro coincida con el del pedido.
	 */
	private function authorize_order_request( int $order_id ): WC_Order {
		if ( $order_id <= 0 ) {
			wp_send_json_error( [ 'message' => __( 'Pedido inválido.', 'pasele-codi' ) ], 400 );
		}
		if ( ! check_ajax_referer( self::AJAX_NONCE_PREFIX . $order_id, 'nonce', false ) ) {
			wp_send_json_error( [ 'message' => __( 'Sesión de pago expirada. Recarga la página.', 'pasele-codi' ) ], 403 );
		}
		$order = wc_get_order( $order_id );
		if ( ! $order || self::ID !== $order->get_payment_method() ) {
			wp_send_json_error( [ 'message' => __( 'Pedido no encontrado.', 'pasele-codi' ) ], 404 );
		}
		$order_key = sanitize_text_field( wp_unslash( (string) ( $_REQUEST['order_key'] ?? '' ) ) );
		if ( '' === $order_key || ! hash_equals( (string) $order->get_order_key(), $order_key ) ) {
			wp_send_json_error( [ 'message' => __( 'No autorizado para este pedido.', 'pasele-codi' ) ], 403 );
		}
		return $order;
	}

	private function requested_charge_id( WC_Order $order ): string {
		$charge_id = sanitize_text_field( wp_unslash( (string) ( $_REQUEST['charge_id'] ?? '' ) ) );
		$stored    = (string) $order->get_meta( '_pasele_charge_id' );
		if ( '' === $stored || '' === $charge_id || ! hash_equals( $stored, $charge_id ) ) {
			wp_send_json_error( [ 'message' => __( 'Cobro no válido para este pedido.', 'pasele-codi' ) ], 403 );
		}
		return $stored;
	}

	public function ajax_poll_status(): void {
		$order_id  = absint( $_REQUEST['order_id'] ?? 0 );
		$order     = $this->authorize_order_request( $order_id );
		$charge_id = $this->requested_charge_id( $order );

		$data = $this->build_api()->get_status( $charge_id );
		if ( is_wp_error( $data ) ) {
			wp_send_json_error( [ 'message' => $data->get_error_message() ], 502 );
		}

		if ( $this->is_paid_status( (string) ( $data['status'] ?? '' ) ) ) {
			$this->mark_order_paid( $order, $data );
		}

		// El código de casillero nunca viaja por el polling: solo lo entrega ajax_unlock().
		unset( $data['unlockCode'], $data['unlockToken'] );
		wp_send_json_success( $data );
	}

	public function ajax_unlock(): void {
		$order_id  = absint( $_REQUEST['order_id'] ?? 0 );
		$order     = $this->authorize_order_request( $order_id );
		$charge_id = $this->requested_charge_id( $order );

		if ( ! $order->is_paid() ) {
			wp_send_json_error( [ 'message' => __( 'El pago aún no está confirmado.', 'pasele-codi' ) ], 409 );
		}

		$result = $this->build_api()->unlock( $charge_id );
		if ( is_wp_error( $result ) ) {
			wp_send_json_error( [ 'message' => $result->get_error_message() ], 502 );
		}

		$code = sanitize_text_field( (string) ( $result['unlockCode'] ?? '' ) );
		if ( '' !== $code && '' === (string) $order->get_meta( '_pasele_unlock_code' ) ) {
			$order->update_meta_data( '_pasele_unlock_code', $code );
			$order->save();
			do_action( 'pasele_codi_unlocked', $order, $code );
		}

		wp_send_json_success( [ 'unlockCode' => $code, 'status' => 'unlocked' ] );
	}

	// ── Confirmación de pago (usada por el polling y por la reconciliación) ──

	private function is_paid_status( string $status ): bool {
		return in_array( $status, [ 'paid', 'unlocked' ], true );
	}

	/**
	 * Marca el pedido pagado una sola vez y dispara el hook público.
	 *
	 * @param array<string,mixed> $data Respuesta del backend.
	 */
	public function mark_order_paid( WC_Order $order, array $data ): void {
		if ( $order->is_paid() ) {
			return;
		}
		$txn = sanitize_text_field( (string) ( $data['transactionId'] ?? $order->get_meta( '_pasele_charge_id' ) ) );
		$order->payment_complete( $txn );
		$order->add_order_note(
			/* translators: %s: transaction id */
			sprintf( __( 'Pago CoDi confirmado. transactionId: %s', 'pasele-codi' ), $txn )
		);
		$this->log(
			'info',
			'Pedido marcado como pagado por CoDi',
			[ 'order_id' => $order->get_id(), 'transaction_id' => $txn ]
		);
		do_action( 'pasele_codi_paid', $order, $data );
	}

	/**
	 * Aplica en WooCommerce un pago ya confirmado en el backend (por webhook) para un pedido
	 * pendiente, sin depender de que el navegador siga abierto.
	 */
	public function reconcile_order( WC_Order $order ): void {
		$charge_id = (string) $order->get_meta( '_pasele_charge_id' );
		if ( '' === $charge_id || $order->is_paid() ) {
			return;
		}
		$data = $this->build_api()->get_status( $charge_id );
		if ( is_wp_error( $data ) ) {
			return;
		}
		if ( $this->is_paid_status( (string) ( $data['status'] ?? '' ) ) ) {
			$this->mark_order_paid( $order, $data );
		}
	}
}
