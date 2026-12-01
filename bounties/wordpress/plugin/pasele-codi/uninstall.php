<?php
/**
 * Limpieza al desinstalar el plugin (no al desactivar).
 *
 * @package Pasele_CoDi
 */

defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

delete_option( 'woocommerce_pasele_codi_settings' );
