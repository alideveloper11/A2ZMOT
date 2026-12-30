import { serverConfig } from "@/lib/server-config";
import "server-only";
import { Pool as PostgresPool, type QueryResult, type QueryResultRow } from "pg";
import { Pool as NeonPool, neonConfig } from "@neondatabase/serverless";
import { reportServerError } from "@/lib/server-errors";
import { randomUUID } from "node:crypto";
import { getDatabaseOptions } from "../database/config.mjs";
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
  const createdAt = new Date();
  await getEnquiryPool().execute(
    `INSERT INTO enquiries (id, type, source, full_name, phone, email, message, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, enquiry.type, source, enquiry.fullName, enquiry.phone, enquiry.email, enquiry.message, JSON.stringify(enquiry.details), createdAt],
  );
  return { id, createdAt: createdAt.toISOString() };
}

export async function consumeEnquiryLimit(key: string, maximum: number, seconds: number) {
  const client = await getEnquiryPool().getConnection();
  try {
    await client.beginTransaction();
    // Hold the row lock through the read so concurrent requests get distinct counts.
    await client.execute(
      `INSERT INTO enquiry_rate_limits (\`key\`, attempts, reset_at)
       VALUES (?, 1, DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ? SECOND))
       ON DUPLICATE KEY UPDATE
         attempts = IF(reset_at <= UTC_TIMESTAMP(3), 1, attempts + 1),
         reset_at = IF(reset_at <= UTC_TIMESTAMP(3), DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ? SECOND), reset_at)`,
      [key, seconds, seconds],
    );
    const [rows] = await client.execute<(RowDataPacket & { attempts: number; retry_after: number })[]>(
      `SELECT attempts, GREATEST(1, CEIL(TIMESTAMPDIFF(MICROSECOND, UTC_TIMESTAMP(3), reset_at) / 1000000)) AS retry_after
       FROM enquiry_rate_limits WHERE \`key\` = ?`, [key],
    );
    await client.commit();
    await client.query("DELETE FROM enquiry_rate_limits WHERE reset_at < UTC_TIMESTAMP(3) - INTERVAL 1 DAY");
    return { allowed: rows[0].attempts <= maximum, retryAfter: rows[0].retry_after };
  } catch (error) {
    await client.rollback();
    throw error;
  } finally { client.release(); }
}
