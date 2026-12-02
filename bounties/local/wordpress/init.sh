#!/bin/sh
set -eu

echo "Waiting for WordPress files..."
i=0
while [ ! -f /var/www/html/wp-settings.php ]; do
  i=$((i + 1))
  if [ "$i" -gt 60 ]; then
    echo "WordPress not ready"
    exit 1
  fi
  sleep 2
done

cd /var/www/html

if ! wp core is-installed --allow-root 2>/dev/null; then
  echo "Installing WordPress..."
  wp core install \
    --url="http://127.0.0.1:8085" \
    --title="Pasele WP Local" \
    --admin_user="admin" \
    --admin_password="adminadmin" \
    --admin_email="admin@pasele.local" \
    --skip-email \
    --allow-root
fi

# Pin WooCommerce 9.8.5 (compatible with wordpress:6.7-php8.2-apache; newer WC requires WP 7.0+)
wp plugin install woocommerce --version=9.8.5 --activate --allow-root || true
wp plugin activate pasele-codi --allow-root || true

# Allow http:// to local Docker DNS (wordpress-api) in development only
wp config set PASELE_CODI_ALLOW_HTTP true --raw --allow-root || true

# WooCommerce basic pages / options (idempotent-ish)
wp option update woocommerce_currency 'MXN' --allow-root || true
wp option update woocommerce_onboarding_profile '{"skipped":true}' --format=json --allow-root || true
wp option update woocommerce_coming_soon 'no' --allow-root || true
wp option update woocommerce_task_list_hidden 'yes' --allow-root || true
wp rewrite structure '/%postname%/' --allow-root || true

# Gateway settings (PHP calls API server-side → use Docker DNS name)
wp option update woocommerce_pasele_codi_settings '{"enabled":"yes","title":"Pasele CoDi","description":"Paga con CoDi","api_base_url":"http://wordpress-api:8080"}' --format=json --allow-root || true

echo "WordPress ready: http://127.0.0.1:8085  (admin / adminadmin)"
echo "Pasele CoDi API base (inside Docker): http://wordpress-api:8080"
