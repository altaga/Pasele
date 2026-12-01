/**
 * @pasele/connect-core — API pública del núcleo Pasele Connect v1.
 */

export { CORE_VERSION, CONNECT_PROTOCOL_VERSION } from "./version";
export { ConnectError, CONNECT_ERROR_CODES, errorFromHttpStatus, type ConnectErrorCode } from "./errors";
export {
  CONNECT_CURRENCY,
  type Charge,
  type ChargeStatus,
  type CreateChargeInput,
  type FulfillmentProvider,
  type PaymentProvider,
} from "./ports";
export {
  MAX_AMOUNT_MXN,
  assertChargeId,
  isRecord,
  parseCharge,
  pickString,
  validateCreateInput,
} from "./contract";
export {
  CAPABILITIES,
  CONNECTOR_KINDS,
  REQUIRED_CAPABILITIES_BY_KIND,
  validateManifest,
  type Capability,
  type ConnectorKind,
  type ConnectorManifest,
} from "./manifest";
export { ConnectorRegistry } from "./registry";
export { PaseleHttpClient, MAX_RESPONSE_BYTES, type PaseleHttpClientOptions } from "./http-client";
export {
  WEBHOOK_TOLERANCE_SECONDS,
  decodeWebhookSecret,
  signWebhook,
  verifyWebhook,
  type SignedWebhookHeaders,
  type SignWebhookInput,
  type VerifyWebhookInput,
} from "./webhook";
export { satisfies, parseSemVer, isValidRange, type SemVer } from "./semver";
export {
  CONFORMANCE_CASE_NAMES,
  assertConformance,
  runConformance,
  type CaseStatus,
  type ConformanceOptions,
  type ConformanceResult,
  type ConformanceTarget,
} from "./conformance";
