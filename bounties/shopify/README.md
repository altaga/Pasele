# Pasele × Shopify — CoDi Locker/Pickup

> **Hackatón México 2026 — Shopify Bounty ($60k MXN)**
>
> Shopify merchants accept CoDi payments via Pey; on webhook confirmation
> the order is marked paid and a locker unlock token is issued.

## Quick Start

### Prerequisites

- Python 3.12+, pip
- Node.js 18+, npm
- AWS CLI configured (`aws configure`)
- AWS CDK CLI (`npm i -g aws-cdk`)

### 1. Deploy Infrastructure

```bash
cd bounties/shopify/infra

# Create virtualenv and install CDK deps
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt

# Vendor deps into each lambda (no Docker required)
cd ../lambdas
foreach ($d in create_charge,webhook_pey,get_status,unlock,mock_pay) {
  # PowerShell:
  pip install -r $d/requirements.txt -t $d
}
# bash: for d in create_charge webhook_pey get_status unlock mock_pay; do pip install -r $d/requirements.txt -t $d; done
cd ../infra

# Synthesize CloudFormation template
cdk synth

# Deploy (first time may require: cdk bootstrap)
cdk deploy
```

CDK outputs:
- `PaseleShopifyStack.ApiUrl` — your API Gateway base URL
- `PaseleShopifyStack.WebhookUrl` — register this in Pey dashboard

### 2. Configure Environment

After deploy, set Lambda env vars in the AWS Console or via CLI:

```bash
aws lambda update-function-configuration \
  --function-name pasele-shopify-create-charge \
  --environment "Variables={
    CHARGES_TABLE=pasele-shopify-Charges,
    PROCESSED_WEBHOOKS_TABLE=pasele-shopify-ProcessedWebhooks,
    PEY_API_KEY=your_key,
    PEY_API_BASE=https://api.pey.mx,
    PEY_WEBHOOK_SECRET=your_secret,
    MOCK_PAYMENTS=false
  }"
```

Repeat for each Lambda, or use `MOCK_PAYMENTS=true` for demo mode.

### 3. Run the Shopify App

```bash
cd bounties/shopify/shopify-app
cp .env.example .env
# Edit .env → set API_BASE_URL to the CDK ApiUrl output
npm install
npm start
```

Open http://localhost:3457 (puerto distinto al MVP Next.js en 3456)

### 4. Register Webhook in Pey

In the Pey dashboard, add a webhook:
- **URL:** `{ApiUrl}/webhooks/pey`
- **Event:** `codi.qr.payment_received`
- **Secret:** save as `PEY_WEBHOOK_SECRET`

## Demo Script (curl)

```bash
API=https://xxxxxxxxxx.execute-api.us-east-1.amazonaws.com

# 1. Create charge (amount = MXN pesos)
curl -s -X POST "$API/charges" \
  -H "Content-Type: application/json" \
  -d '{"amount":1.0,"orderId":"5001","shop":"demo.myshopify.com"}'

# 2. Poll
curl -s "$API/charges/{chargeId}"

# 3a. Mock pay (recomendado en demo)
curl -s -X POST "$API/charges/{chargeId}/mock-pay"

# 3b. O webhook flat estilo Pey
curl -s -X POST "$API/webhooks/pey" \
  -H "Content-Type: application/json" \
  -d '{"type":"codi.qr.payment_received","transactionId":"tx_demo_001","codiQrId":"{peyQrId}","numRef":"{numRef}","amount":1}'

# 4. Unlock
curl -s -X POST "$API/charges/{chargeId}/unlock"
```

## Environment Variables

| Variable | Where | Description |
|---|---|---|
| `PEY_API_KEY` | Lambdas | Pey API Bearer token |
| `PEY_API_BASE` | Lambdas | Pey API base URL (`https://api.pey.mx`) |
| `PEY_WEBHOOK_SECRET` | webhook Lambda | Standard Webhooks HMAC secret from Pey |
| `MOCK_PAYMENTS` | Lambdas | `true` = fake QR, no Pey calls (demo) |
| `CHARGES_TABLE` | Lambdas | DynamoDB table name (set by CDK) |
| `PROCESSED_WEBHOOKS_TABLE` | webhook Lambda | Idempotency table name (set by CDK) |
| `API_BASE_URL` | shopify-app | API Gateway URL for the Node frontend |

## Project Structure

```
bounties/shopify/
├── README.md                  ← you are here
├── .env.example
├── .gitignore
├── infra/                     ← AWS CDK Python app
│   ├── app.py
│   ├── cdk.json
│   ├── requirements.txt
│   └── stacks/
│       └── shopify_stack.py
├── lambdas/
│   ├── shared/                ← source-of-truth helpers
│   │   ├── pey.py
│   │   └── response.py
│   ├── create_charge/         ← POST /charges
│   │   ├── handler.py
│   │   ├── pey.py
│   │   ├── response.py
│   │   └── requirements.txt
│   ├── webhook_pey/           ← POST /webhooks/pey
│   │   ├── handler.py
│   │   ├── pey.py
│   │   ├── response.py
│   │   └── requirements.txt
│   ├── get_status/            ← GET /charges/{chargeId}
│   │   ├── handler.py
│   │   ├── pey.py
│   │   ├── response.py
│   │   └── requirements.txt
│   └── unlock/                ← POST /charges/{chargeId}/unlock
│       ├── handler.py
│       ├── pey.py
│       ├── response.py
│       └── requirements.txt
├── shopify-app/               ← Node/Express frontend
│   ├── package.json
│   ├── server.js
│   ├── shopify.app.toml
│   ├── .env.example
│   ├── README.md
│   └── public/
│       └── index.html
└── docs/
    └── RETO.md                ← bounty context
```

## IP Note

Per Hackatón México §15: this deliverable is **independent code** submitted
specifically for the Shopify bounty.  The main Pasele Next.js app (repo root)
competes in the general ranking separately.  Winning the Shopify bounty
transfers IP of **this `bounties/shopify/` subtree only**.

## API Endpoints

| Method | Path | Description |
|---|---|---|
| `POST` | `/charges` | Create CoDi QR charge |
| `GET` | `/charges/{chargeId}` | Get charge status |
| `POST` | `/webhooks/pey` | Pey webhook callback |
| `POST` | `/charges/{chargeId}/mock-pay` | Simular pago (MOCK) |
| `POST` | `/charges/{chargeId}/unlock` | Issue unlock token |

## Architecture Decisions

- **DynamoDB** over RDS: serverless, pay-per-request, no cold-start penalty
- **Idempotency table** with TTL: prevents duplicate webhook processing
- **GSI on peyQrId**: webhook lookups by Pey's QR ID without scanning
- **Mock mode**: full flow testable without Pey API credentials
- **Separate from WordPress**: different prefixes, zero shared Lambda code
