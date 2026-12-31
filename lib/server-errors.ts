import "server-only";

// Log only known error codes. Raw errors may contain SQL, credentials or input.
const CONNECTION_CODES = new Set([
  "ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "ECONNRESET", "ETIMEDOUT",
  "ENETUNREACH", "EHOSTUNREACH", "EPIPE", "UND_ERR_CONNECT_TIMEOUT",
  "DEPTH_ZERO_SELF_SIGNED_CERT", "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "CERT_HAS_EXPIRED", "ERR_TLS_CERT_ALTNAME_INVALID", "ERR_CRYPTO_INVALID_SCRYPT_PARAMS",
]);

export function reportServerError(scope: string, error: unknown) {
  const codes = new Set<string>();
  function collect(value: unknown, depth = 0) {
    if (!value || typeof value !== "object" || depth > 3) return;
    const entry = value as { code?: unknown; cause?: unknown; errors?: unknown };
    if (typeof entry.code === "string" && (CONNECTION_CODES.has(entry.code) || /^[0-9A-Z]{5}$/.test(entry.code))) codes.add(entry.code);
    collect(entry.cause, depth + 1);
    if (Array.isArray(entry.errors)) entry.errors.slice(0, 5).forEach((item) => collect(item, depth + 1));
  }
  collect(error);
  console.error(`[${scope}] Request failed.`, { codes: codes.size ? [...codes] : ["UNKNOWN"] });
}
