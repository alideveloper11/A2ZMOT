import "server-only";
import { createPool, type Pool, type RowDataPacket } from "mysql2/promise";
import { reportServerError } from "@/lib/server-errors";
import { createHash, randomUUID } from "node:crypto";
import { getDatabaseOptions } from "../database/config.mjs";
import type { Enquiry } from "./validation";

const state = globalThis as typeof globalThis & { enquiryMysqlPool?: Pool; enquiryMysqlPoolConfig?: string };

// MySQL returns native JSON objects; MariaDB exposes its JSON alias as text.
export function decodeEnquiryDetails(value: unknown): Record<string, unknown> {
  let details = value;
  if (typeof details === "string") {
    try { details = JSON.parse(details); } catch { return {}; }
  }
  return details && typeof details === "object" && !Array.isArray(details)
    ? details as Record<string, unknown> : {};
}

export function getEnquiryPool() {
  const options = getDatabaseOptions();
  const configKey = createHash("sha256").update(JSON.stringify(options)).digest("hex");
  if (state.enquiryMysqlPool && state.enquiryMysqlPoolConfig === configKey) return state.enquiryMysqlPool;
  const previous = state.enquiryMysqlPool;
  const pool = createPool({
    ...options, connectionLimit: 3, maxIdle: 3,
    idleTimeout: 10_000, waitForConnections: true, queueLimit: 30,
  });
  pool.on("connection", (connection) => {
    connection.on("error", (error) => { reportServerError("database-connection", error); });
  });
  state.enquiryMysqlPool = pool;
  state.enquiryMysqlPoolConfig = configKey;
  // A dev-server reload must not keep a pool for a previously configured DB.
  if (previous) void previous.end().catch(error => { reportServerError("database-pool-close", error); });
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
