/**
 * Pasele × Shopify CoDi — minimal Express server
 *
 * Serves a payment page that:
 *  1. Creates a CoDi QR charge via the API Gateway
 *  2. Polls for payment status
 *  3. Shows unlock token when paid
 *
 * For the hackathon demo this runs standalone; a production version
 * would embed inside Shopify Admin via App Bridge.
 */

import("dotenv/config");
const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3457;
const API_BASE = process.env.API_BASE_URL || "http://localhost:3000";

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Proxy: create charge
app.post("/api/charges", async (req, res) => {
  try {
    const resp = await fetch(`${API_BASE}/charges`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req.body),
    });
    const data = await resp.json();
    res.status(resp.status).json(data);
  } catch (err) {
    console.error("Create charge error:", err);
    res.status(502).json({ error: "Gateway error creating charge" });
  }
});

// Proxy: get status
app.get("/api/charges/:chargeId", async (req, res) => {
  try {
    const resp = await fetch(`${API_BASE}/charges/${req.params.chargeId}`);
    const data = await resp.json();
    res.status(resp.status).json(data);
  } catch (err) {
    console.error("Get status error:", err);
    res.status(502).json({ error: "Gateway error fetching status" });
  }
});

// Proxy: mock pay (demo)
app.post("/api/charges/:chargeId/mock-pay", async (req, res) => {
  try {
    const resp = await fetch(
      `${API_BASE}/charges/${req.params.chargeId}/mock-pay`,
      { method: "POST" }
    );
    const data = await resp.json();
    res.status(resp.status).json(data);
  } catch (err) {
    console.error("Mock pay error:", err);
    res.status(502).json({ error: "Gateway error simulating payment" });
  }
});

// Proxy: unlock
app.post("/api/charges/:chargeId/unlock", async (req, res) => {
  try {
    const resp = await fetch(
      `${API_BASE}/charges/${req.params.chargeId}/unlock`,
      { method: "POST" }
    );
    const data = await resp.json();
    res.status(resp.status).json(data);
  } catch (err) {
    console.error("Unlock error:", err);
    res.status(502).json({ error: "Gateway error unlocking" });
  }
});

app.listen(PORT, () => {
  console.log(`Pasele Shopify CoDi app → http://localhost:${PORT}`);
  console.log(`API Gateway → ${API_BASE}`);
});
