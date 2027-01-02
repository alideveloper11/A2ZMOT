import { serverConfig } from "@/lib/server-config";
import "server-only";
import { Pool as PostgresPool, type QueryResult, type QueryResultRow } from "pg";
import { Pool as NeonPool, neonConfig } from "@neondatabase/serverless";
import { reportServerError } from "@/lib/server-errors";
import { randomUUID } from "node:crypto";
import type { Enquiry } from "./validation";

// Neon sends individual queries over HTTPS, and transaction clients over WSS.
// Both use port 443, so shared hosts do not need outbound PostgreSQL TCP access.
neonConfig.poolQueryViaFetch = true;

// Keep only the common promise API; the drivers' callback overloads differ.
interface DatabaseConnection {
  query<Row extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]): Promise<QueryResult<Row>>;
}
interface DatabasePool extends DatabaseConnection {
  connect(): Promise<DatabaseConnection & { release(): void }>;
  on(event: "error", listener: (error: Error) => void): unknown;
}

const state = globalThis as typeof globalThis & { enquiryPoolV2?: DatabasePool };
export function getEnquiryPool() {
  if (!serverConfig.databaseUrl) throw new Error("Database is not configured.");
  if (state.enquiryPoolV2) return state.enquiryPoolV2;
  const hostname = new URL(serverConfig.databaseUrl).hostname;
  const Pool = hostname.endsWith(".neon.tech") ? NeonPool : PostgresPool;
  const pool: DatabasePool = new Pool({
    connectionString: serverConfig.databaseUrl,
    max: 3, connectionTimeoutMillis: 5000, idleTimeoutMillis: 10_000,
    allowExitOnIdle: true, query_timeout: 5000, statement_timeout: 5000,
  });
  pool.on("error", (error) => { reportServerError("database-idle", error); });
  state.enquiryPoolV2 = pool;
  return pool;
}

export async function saveEnquiry(enquiry: Enquiry, source: "api" | "website") {
  const id = randomUUID();
  const result = await getEnquiryPool().query<{ id: string; created_at: Date }>(
    `INSERT INTO enquiries (id, type, source, full_name, phone, email, message, details)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb) RETURNING id, created_at`,
    [id, enquiry.type, source, enquiry.fullName, enquiry.phone, enquiry.email, enquiry.message, JSON.stringify(enquiry.details)],
  );
  return { id: result.rows[0].id, createdAt: result.rows[0].created_at.toISOString() };
}

export async function consumeEnquiryLimit(key: string, maximum: number, seconds: number) {
  const result = await getEnquiryPool().query<{ attempts: number; retry_after: number }>(
    `INSERT INTO enquiry_rate_limits (key, attempts, reset_at) VALUES ($1, 1, NOW() + $2 * INTERVAL '1 second')
     ON CONFLICT (key) DO UPDATE SET
       attempts = CASE WHEN enquiry_rate_limits.reset_at <= NOW() THEN 1 ELSE enquiry_rate_limits.attempts + 1 END,
       reset_at = CASE WHEN enquiry_rate_limits.reset_at <= NOW() THEN NOW() + $2 * INTERVAL '1 second' ELSE enquiry_rate_limits.reset_at END
     RETURNING attempts, GREATEST(1, CEIL(EXTRACT(EPOCH FROM (reset_at - NOW()))))::integer AS retry_after`,
    [key, seconds],
  );
  // Only trusted proxy addresses are used as keys; periodically remove old buckets.
  await getEnquiryPool().query("DELETE FROM enquiry_rate_limits WHERE reset_at < NOW() - INTERVAL '1 day'");
  return { allowed: result.rows[0].attempts <= maximum, retryAfter: result.rows[0].retry_after };
}
