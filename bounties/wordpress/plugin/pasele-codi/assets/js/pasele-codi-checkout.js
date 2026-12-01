/**
 * Pasele CoDi — thank-you page: render QR and poll payment status.
 *
 * Expects `window.paseleCoDiConfig` set by the gateway's thankyou_page():
 *   { chargeId, qrString, apiBase, isMock, ajaxUrl, nonce, orderId }
 */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    var cfg = window.paseleCoDiConfig;
    if (!cfg || !cfg.chargeId) return;

    renderQR(cfg.qrString);
    poll(cfg, 0);
  }

  function renderQR(data) {
    var container = document.getElementById('pasele-qr-container');
    if (!container || !data) return;

    if (typeof QRCode !== 'undefined') {
      new QRCode(container, {
        text: data,
        width: 220,
        height: 220,
        colorDark: '#1a1a2e',
        colorLight: '#ffffff',
        correctLevel: QRCode.CorrectLevel.M,
      });
      return;
    }

    // Fallback if local qrcode lib failed to load
    var img = document.createElement('img');
    img.alt = 'QR CoDi';
    img.width = 220;
    img.height = 220;
    img.src =
      'https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=' +
      encodeURIComponent(data);
    container.appendChild(img);
  }

  function poll(cfg, attempts) {
    var MAX_ATTEMPTS = 120;
    var INTERVAL_MS  = 3000;

    if (attempts >= MAX_ATTEMPTS) {
      setStatus('El tiempo de espera expiró. Recarga la página si ya pagaste.');
      return;
    }

    var url = cfg.ajaxUrl
      + '?action=pasele_codi_poll'
      + '&charge_id=' + encodeURIComponent(cfg.chargeId)
      + '&order_id='  + encodeURIComponent(cfg.orderId)
      + '&nonce='     + encodeURIComponent(cfg.nonce);

    fetch(url)
      .then(function (r) { return r.json(); })
      .then(function (json) {
        var d = (json && json.data) || {};
        var status = d.status || 'pending';

        if (status === 'paid' || status === 'unlocked') {
          onPaid(d);
          return;
        }

        setStatus('Esperando pago… (' + (attempts + 1) + ')');
        setTimeout(function () { poll(cfg, attempts + 1); }, INTERVAL_MS);
      })
      .catch(function () {
        setTimeout(function () { poll(cfg, attempts + 1); }, INTERVAL_MS * 2);
      });
  }

  function onPaid(data) {
    var wrapper = document.getElementById('pasele-codi-pay');
    if (!wrapper) return;

    var html = '<div class="pasele-codi-paid">'
      + '<p>✅ <strong>¡Pago recibido!</strong></p>';

    if (data.unlockCode) {
      html += '<p class="pasele-codi-unlock">Código de desbloqueo: <code>' + escHtml(data.unlockCode) + '</code></p>';
    }

    html += '<p>Tu pedido ha sido procesado. Gracias por tu compra.</p></div>';
    wrapper.innerHTML = html;
  }

  function setStatus(text) {
    var el = document.getElementById('pasele-codi-status');
    if (el) el.textContent = text;
  }

  function escHtml(str) {
    var div = document.createElement('div');
    div.appendChild(document.createTextNode(str));
    return div.innerHTML;
  }
})();
