/**
 * Pasele CoDi — registro del método de pago en WooCommerce Checkout Block.
 *
 * Sin paso de compilación requerido: consume las APIs globales registradas por
 * WooCommerce Blocks (`wc-blocks-registry`, `wc-settings`, `wp-element`, `wp-html-entities`).
 * Incluye tanto `content` (comprador) como `edit` (editor de bloques).
 */
(function () {
  "use strict";

  if (
    !window.wc ||
    !window.wc.wcBlocksRegistry ||
    !window.wc.wcSettings ||
    !window.wp ||
    !window.wp.element
  ) {
    return;
  }

  var registerPaymentMethod = window.wc.wcBlocksRegistry.registerPaymentMethod;
  var getSetting = window.wc.wcSettings.getSetting;
  var createElement = window.wp.element.createElement;
  var decodeEntities =
    window.wp.htmlEntities && window.wp.htmlEntities.decodeEntities
      ? window.wp.htmlEntities.decodeEntities
      : function (v) {
          return String(v || "");
        };

  var settings = getSetting("pasele_codi_data", {});
  var labelText = decodeEntities(settings.title || "Pago con CoDi (QR)");
  var descriptionText = decodeEntities(
    settings.description ||
      "Paga escaneando un código QR desde tu aplicación bancaria."
  );

  function Label() {
    return createElement(
      "span",
      { className: "pasele-codi-block-label" },
      labelText
    );
  }

  function Content() {
    return createElement(
      "p",
      { className: "pasele-codi-block-desc" },
      descriptionText
    );
  }

  registerPaymentMethod({
    name: "pasele_codi",
    paymentMethodId: "pasele_codi",
    label: createElement(Label, null),
    ariaLabel: labelText,
    content: createElement(Content, null),
    edit: createElement(Content, null),
    canMakePayment: function () {
      return true;
    },
    supports: {
      features: Array.isArray(settings.supports)
        ? settings.supports
        : ["products"],
    },
  });
})();
