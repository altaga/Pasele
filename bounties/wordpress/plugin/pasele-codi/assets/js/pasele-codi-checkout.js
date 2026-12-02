/**
 * Pasele CoDi — página de confirmación: QR, polling del estado real y código de acceso.
 *
 * Seguridad: las peticiones son POST con nonce y clave del pedido en el cuerpo (nunca en la URL).
 * El código de acceso solo se pide cuando el backend confirmó el pago.
 */
(function () {
  "use strict";

  var POLL_INTERVAL_MS = 3000;
  var POLL_ERROR_BACKOFF_MS = 6000;
  var POLL_MAX_ATTEMPTS = 120;

  document.addEventListener("DOMContentLoaded", init);

  function readConfig() {
    var root = document.getElementById("pasele-codi-pay");
    if (root && root.dataset && root.dataset.chargeId) {
      var i18n = {};
      if (root.dataset.i18n) {
        try {
          i18n = JSON.parse(root.dataset.i18n);
        } catch (_) {
          i18n = {};
        }
      }
      return {
        chargeId: root.dataset.chargeId,
        qrString: root.dataset.qrString || "",
        ajaxUrl: root.dataset.ajaxUrl || "",
        nonce: root.dataset.nonce || "",
        orderId: Number(root.dataset.orderId || 0),
        orderKey: root.dataset.orderKey || "",
        i18n: i18n,
      };
    }
    return window.paseleCoDiConfig || null;
  }

  function init() {
    var cfg = readConfig();
    if (!cfg || !cfg.chargeId) return;

    renderQR(cfg.qrString);
    poll(cfg, 0);

    var unlockBtn = document.getElementById("pasele-unlock-btn");
    if (unlockBtn) {
      unlockBtn.addEventListener("click", function () {
        requestUnlock(cfg, unlockBtn);
      });
    }
  }

  function renderQR(data) {
    var container = document.getElementById("pasele-qr-container");
    if (!container || !data) return;

    if (typeof QRCode !== "undefined") {
      new QRCode(container, {
        text: data,
        width: 220,
        height: 220,
        colorDark: "#1c1712",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.M,
      });
      return;
    }

    // Sin librería QR local se muestra el texto del cobro para copiarlo en la app bancaria.
    var fallback = document.createElement("code");
    fallback.className = "pasele-codi-qr-text";
    fallback.textContent = data;
    container.appendChild(fallback);
  }

  function post(cfg, action, extra) {
    var body = new URLSearchParams();
    body.set("action", action);
    body.set("nonce", cfg.nonce);
    body.set("order_id", String(cfg.orderId));
    body.set("order_key", cfg.orderKey);
    body.set("charge_id", cfg.chargeId);
    Object.keys(extra || {}).forEach(function (k) {
      body.set(k, extra[k]);
    });

    return fetch(cfg.ajaxUrl, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    }).then(function (r) {
      return r.json().then(function (json) {
        if (!r.ok || !json || !json.success) {
          var msg = (json && json.data && json.data.message) || "HTTP " + r.status;
          var err = new Error(msg);
          err.status = r.status;
          throw err;
        }
        return json.data || {};
      });
    });
  }

  function poll(cfg, attempt) {
    if (attempt >= POLL_MAX_ATTEMPTS) {
      setStatus(text(cfg, "expired", "Tiempo de espera agotado. Recarga la página si ya pagaste."));
      return;
    }

    post(cfg, "pasele_codi_poll")
      .then(function (data) {
        if (data.status === "paid" || data.status === "unlocked") {
          onPaid(cfg);
          return;
        }
        setStatus(text(cfg, "waiting", "Esperando pago…") + " (" + (attempt + 1) + ")");
        setTimeout(function () {
          poll(cfg, attempt + 1);
        }, POLL_INTERVAL_MS);
      })
      .catch(function (err) {
        // Sesión de pago expirada o pedido no autorizado: no tiene sentido reintentar.
        if (err && (err.status === 403 || err.status === 404)) {
          setStatus(err.message);
          return;
        }
        setStatus(text(cfg, "error", "No se pudo consultar el estado. Reintentando…"));
        setTimeout(function () {
          poll(cfg, attempt + 1);
        }, POLL_ERROR_BACKOFF_MS);
      });
  }

  function onPaid(cfg) {
    setStatus(text(cfg, "paid", "¡Pago recibido!"));
    var wrap = document.getElementById("pasele-codi-pay");
    if (wrap) wrap.classList.add("is-paid");
    var unlockWrap = document.getElementById("pasele-codi-unlock-wrap");
    if (unlockWrap) unlockWrap.hidden = false;
  }

  function requestUnlock(cfg, button) {
    button.disabled = true;
    post(cfg, "pasele_codi_unlock")
      .then(function (data) {
        showUnlock(cfg, data.unlockCode || "");
      })
      .catch(function (err) {
        setStatus(err.message);
        button.disabled = false;
      });
  }

  function showUnlock(cfg, code) {
    var el = document.getElementById("pasele-unlock-code");
    if (!el) return;
    el.textContent = "";
    if (!code) {
      el.textContent = text(cfg, "unlockPending", "El código aún no está disponible.");
      el.hidden = false;
      return;
    }
    var label = document.createElement("span");
    label.textContent = text(cfg, "unlockLabel", "Código de acceso") + ": ";
    var value = document.createElement("code");
    value.textContent = code;
    el.appendChild(label);
    el.appendChild(value);
    el.hidden = false;
  }

  function setStatus(message) {
    var el = document.getElementById("pasele-codi-status");
    if (el) el.textContent = message;
  }

  function text(cfg, key, fallback) {
    return (cfg.i18n && cfg.i18n[key]) || fallback;
  }
})();
