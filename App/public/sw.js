// Service worker del quiosco. No guarda respuestas: los datos de pago nunca se cachean.
// Solo muestra una pantalla clara cuando el celular pierde la conexión.
const OFFLINE = `<!doctype html><html lang="es-MX"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sin conexión</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#14c2c3;color:#062a2e;font:20px system-ui;text-align:center;padding:24px"><div><h1>Sin conexión</h1><p>Esta caja no puede cobrar ahora. Reintentando…</p></div><script>setInterval(()=>fetch(location.href,{cache:"no-store"}).then(()=>location.reload()).catch(()=>{}),4000)</script></body></html>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(OFFLINE, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }),
    ),
  );
});
