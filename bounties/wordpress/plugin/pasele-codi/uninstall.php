<?php
/**
 * Limpieza al desinstalar el plugin (no al desactivar).
 *
 * Borra ajustes y la llave de comercio cifrada. No borra metadatos de pedidos
 * (_pasele_charge_id, etc.) para conservar el historial contable de la tienda.
 *
 * @package Pasele_CoDi
 */

defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

delete_option( 'woocommerce_pasele_codi_settings' );
delete_option( 'pasele_codi_api_key_enc' );
