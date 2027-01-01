import "server-only";
import { createPool, type Pool, type RowDataPacket } from "mysql2/promise";
import { reportServerError } from "@/lib/server-errors";
import { randomUUID } from "node:crypto";
import { getDatabaseOptions } from "../database/config.mjs";
import type { Enquiry } from "./validation";

const state = globalThis as typeof globalThis & { enquiryMysqlPool?: Pool };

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
  if (state.enquiryMysqlPool) return state.enquiryMysqlPool;
  const pool = createPool({
    ...getDatabaseOptions(), connectionLimit: 3, maxIdle: 3,
    idleTimeout: 10_000, waitForConnections: true, queueLimit: 30,
  });
  pool.on("connection", (connection) => {
    connection.on("error", (error) => { reportServerError("database-connection", error); });
  });
  state.enquiryMysqlPool = pool;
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
