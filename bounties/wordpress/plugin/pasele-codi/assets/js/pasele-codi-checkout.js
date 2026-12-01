/**
 * Pasele CoDi — thank-you: QR, polling, simulación y unlock.
 */
(function () {
  "use strict";

  document.addEventListener("DOMContentLoaded", init);

  function init() {
    var cfg = window.paseleCoDiConfig;
    if (!cfg || !cfg.chargeId) return;

    renderQR(cfg.qrString);
    poll(cfg, 0);

    var mockBtn = document.getElementById("pasele-mock-pay");
    if (mockBtn) {
      mockBtn.addEventListener("click", function () {
        mockBtn.disabled = true;
        mockBtn.textContent = (cfg.i18n && cfg.i18n.simulating) || "…";
        ajax(cfg, "pasele_codi_mock_pay")
          .then(function () {
            return pollOnce(cfg);
          })
          .catch(function (err) {
            alert(err.message || String(err));
            mockBtn.disabled = false;
          });
      });
    }

    var unlockBtn = document.getElementById("pasele-unlock-btn");
    if (unlockBtn) {
      unlockBtn.addEventListener("click", function () {
        unlockBtn.disabled = true;
        ajax(cfg, "pasele_codi_unlock")
          .then(function (data) {
            showUnlock(cfg, data.unlockCode || "");
          })
          .catch(function (err) {
            alert(err.message || String(err));
            unlockBtn.disabled = false;
          });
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

    var img = document.createElement("img");
    img.alt = "QR CoDi";
    img.width = 220;
    img.height = 220;
    img.src =
      "https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=" +
      encodeURIComponent(data);
    container.appendChild(img);
  }

  function ajax(cfg, action) {
    var url =
      cfg.ajaxUrl +
      "?action=" +
      encodeURIComponent(action) +
      "&charge_id=" +
      encodeURIComponent(cfg.chargeId) +
      "&order_id=" +
      encodeURIComponent(String(cfg.orderId)) +
      "&nonce=" +
      encodeURIComponent(cfg.nonce);

    return fetch(url, { credentials: "same-origin" }).then(function (r) {
      return r.json().then(function (json) {
        if (!r.ok || !json || !json.success) {
          var msg =
            (json && json.data && json.data.message) ||
            "Error " + r.status;
          throw new Error(msg);
        }
        return json.data || {};
      });
    });
  }

  function pollOnce(cfg) {
    return ajax(cfg, "pasele_codi_poll").then(function (d) {
      var status = d.status || "pending";
      if (status === "paid" || status === "unlocked") {
        onPaid(cfg, d);
      }
      return d;
    });
  }

  function poll(cfg, attempts) {
    var MAX = 120;
    var INTERVAL = 3000;
    if (attempts >= MAX) {
      setStatus((cfg.i18n && cfg.i18n.expired) || "");
      return;
    }

    pollOnce(cfg)
      .then(function (d) {
        if (d.status === "paid" || d.status === "unlocked") return;
        setStatus(
          ((cfg.i18n && cfg.i18n.waiting) || "…") +
            " (" +
            (attempts + 1) +
            ")"
        );
        setTimeout(function () {
          poll(cfg, attempts + 1);
        }, INTERVAL);
      })
      .catch(function () {
        setTimeout(function () {
          poll(cfg, attempts + 1);
        }, INTERVAL * 2);
      });
  }

  function onPaid(cfg, data) {
    setStatus((cfg.i18n && cfg.i18n.paid) || "OK");
    var wrap = document.getElementById("pasele-codi-pay");
    if (wrap) wrap.classList.add("is-paid");
    var mockBtn = document.getElementById("pasele-mock-pay");
    if (mockBtn) mockBtn.hidden = true;
    var unlockWrap = document.getElementById("pasele-codi-unlock-wrap");
    if (unlockWrap) unlockWrap.hidden = false;
    if (data.unlockCode) showUnlock(cfg, data.unlockCode);
  }

  function showUnlock(cfg, code) {
    if (!code) return;
    var el = document.getElementById("pasele-unlock-code");
    if (!el) return;
    el.hidden = false;
    el.innerHTML =
      escHtml((cfg.i18n && cfg.i18n.unlockLabel) || "Código") +
      ': <code>' +
      escHtml(code) +
      "</code>";
  }

  function setStatus(text) {
    var el = document.getElementById("pasele-codi-status");
    if (el) el.textContent = text;
  }

  function escHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
})();
