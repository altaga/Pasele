/**
 * Pasele × Shopify — cliente de cobro CoDi (sin inline script, sin innerHTML, sin alert).
 */
(function () {
  "use strict";

  const POLL_INTERVAL_MS = 3000;
  const POLL_MAX_ATTEMPTS = 120;

  let currentChargeId = null;
  let pollTimer = null;
  let pollAttempts = 0;

  const $ = (id) => document.getElementById(id);

  function setError(id, msg) {
    const el = $(id);
    if (!el) return;
    el.hidden = !msg;
    el.textContent = msg || "";
  }

  function makeIdempotencyKey(orderId) {
    if (orderId) return `ui-order-${orderId}`;
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return `ui-${window.crypto.randomUUID()}`;
    }
    return `ui-${Date.now()}`;
  }

  async function createCharge() {
    setError("formError", "");
    setError("statusError", "");
    setError("unlockError", "");

    const orderId = $("orderId").value.trim();
    const amount = parseFloat($("amount").value);
    const shop = $("shop").value.trim();
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("formError", "Ingresa un monto MXN válido.");
      return;
    }

    const btn = $("createBtn");
    btn.disabled = true;
    btn.textContent = "Creando…";

    try {
      const res = await fetch("/api/charges", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": makeIdempotencyKey(orderId),
        },
        body: JSON.stringify({ orderId, amount, shop }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo crear el cobro.");

      currentChargeId = data.chargeId;
      const payload = data.qrString || data.qrData || "";
      renderQr(payload);
      $("form-section").hidden = true;
      $("qr-section").hidden = false;
      $("infoLine").textContent = `chargeId ${data.chargeId} · ref ${data.numRef || "—"}`;
      updateStatus(data.status || "pending");
      if (data.status !== "paid" && data.status !== "unlocked") {
        startPolling();
      }
    } catch (err) {
      setError("formError", err.message || "Error al crear el cobro.");
      btn.disabled = false;
      btn.textContent = "Generar QR CoDi";
    }
  }

  // QR dibujado localmente (vendor/qrcode.min.js). Nunca usa innerHTML.
  function renderQr(payload) {
    const box = $("qrBox");
    box.replaceChildren();
    if (!payload) return;
    if (typeof QRCode === "undefined") {
      box.textContent = payload;
      return;
    }
    new QRCode(box, {
      text: payload,
      width: 220,
      height: 220,
      correctLevel: QRCode.CorrectLevel.M,
    });
  }

  function startPolling() {
    clearInterval(pollTimer);
    pollAttempts = 0;
    pollTimer = setInterval(async () => {
      if (!currentChargeId) return;
      pollAttempts += 1;
      if (pollAttempts > POLL_MAX_ATTEMPTS) {
        clearInterval(pollTimer);
        setError(
          "statusError",
          "Tiempo de espera agotado. Si ya pagaste, consulta nuevamente el estado de la orden."
        );
        return;
      }
      try {
        const res = await fetch(`/api/charges/${encodeURIComponent(currentChargeId)}`);
        const data = await res.json();
        if (res.ok) {
          setError("statusError", "");
          updateStatus(data.status);
        } else {
          setError("statusError", data.error || "No se pudo consultar el estado.");
        }
      } catch (_) {
        setError("statusError", "Error de red al consultar el estado. Reintentando…");
      }
    }, POLL_INTERVAL_MS);
  }

  function updateStatus(status) {
    const badge = $("statusBadge");
    badge.textContent = status;
    badge.className = "badge";
    if (status === "paid") {
      badge.classList.add("badge-paid");
      clearInterval(pollTimer);
      $("unlock-section").hidden = false;
    } else if (status === "unlocked") {
      badge.classList.add("badge-unlocked");
      clearInterval(pollTimer);
    } else {
      badge.classList.add("badge-pending");
    }
  }

  async function requestUnlock() {
    if (!currentChargeId) return;
    setError("unlockError", "");
    const btn = $("unlockBtn");
    btn.disabled = true;
    try {
      const res = await fetch(`/api/charges/${encodeURIComponent(currentChargeId)}/unlock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo emitir el token.");
      const box = $("tokenBox");
      box.textContent = data.unlockToken || "";
      box.hidden = false;
      updateStatus("unlocked");
    } catch (err) {
      setError("unlockError", err.message || "Error al emitir el token.");
      btn.disabled = false;
    }
  }

  function resetFlow() {
    clearInterval(pollTimer);
    currentChargeId = null;
    pollAttempts = 0;
    setError("formError", "");
    setError("statusError", "");
    setError("unlockError", "");
    $("form-section").hidden = false;
    $("qr-section").hidden = true;
    $("unlock-section").hidden = true;
    $("tokenBox").hidden = true;
    $("tokenBox").textContent = "";
    $("createBtn").disabled = false;
    $("createBtn").textContent = "Generar QR CoDi";
    $("unlockBtn").disabled = false;
    $("infoLine").textContent = "API vía proxy BFF del comercio";
  }

  document.addEventListener("DOMContentLoaded", () => {
    $("createBtn").addEventListener("click", createCharge);
    $("unlockBtn").addEventListener("click", requestUnlock);
    $("resetBtn").addEventListener("click", resetFlow);
  });
})();
