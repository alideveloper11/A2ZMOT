import { createHash, timingSafeEqual } from "node:crypto";
import { createConnection, type Connection } from "mysql2/promise";
import type { NextRequest } from "next/server";
import { authJson, isSameOrigin, readLoginBody } from "@/lib/admin/http";
import { hashPassword } from "@/lib/admin/password";
import { getDatabaseOptions } from "@/lib/database/config.mjs";
import { completeDatabaseSetup } from "@/lib/setup/database.mjs";
import { beginSetupAttempt } from "@/lib/setup/limit";
import { serverConfig } from "@/lib/server-config";
import { reportServerError } from "@/lib/server-errors";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return authJson({ error: "Request origin is not allowed. Check that adminOrigin matches this website." }, 403);
  const expected = serverConfig.setupKey;
  if (!expected || expected.length < 32 || expected.length > 256) {
    return authJson({ error: "Setup is disabled. Configure a random setupKey of 32–256 characters in server settings, then rebuild and restart." }, 503);
  }
  if (!serverConfig.adminSessionSecret || serverConfig.adminSessionSecret.length < 32) {
    return authJson({ error: "Configure adminSessionSecret with at least 32 characters before running setup." }, 503);
  }
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return authJson({ error: "Send a JSON request." }, 415);
  }
  let input: unknown;
  try { input = await readLoginBody(request); }
  catch { return authJson({ error: "Invalid setup request." }, 400); }
  if (!input || typeof input !== "object" || !("setupKey" in input) || typeof input.setupKey !== "string"
    || !input.setupKey || input.setupKey.length > 256) {
    return authJson({ error: "Enter your setup key." }, 400);
  }
  const attempt = beginSetupAttempt();
  if (!attempt.allowed) return authJson({ error: "Setup is busy or too many attempts were made. Please try again later." }, 429, { "Retry-After": String(attempt.retryAfter) });
  let client: Connection | undefined;
  try {
    const digest = (value: string) => createHash("sha256").update(value).digest();
    if (!timingSafeEqual(digest(input.setupKey), digest(expected))) return authJson({ error: "Invalid setup key." }, 403);
    if (!("username" in input) || typeof input.username !== "string"
      || !/^[a-zA-Z0-9_.-]{3,64}$/.test(input.username.trim())
      || !("password" in input) || typeof input.password !== "string" || input.password.length < 12 || input.password.length > 256) {
      return authJson({ error: "Use a username of 3–64 letters, numbers, dots, underscores or hyphens, and a password of 12–256 characters." }, 400);
    }
    client = await createConnection(getDatabaseOptions());
    const result = await completeDatabaseSetup(client, { username: input.username.trim(), password: input.password }, hashPassword);
    return authJson({ success: true, ...result });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "SETUP_BUSY") return authJson({ error: "Another setup is running. Wait for it to finish before retrying." }, 409);
    if (code === "MYSQL_VERSION") return authJson({ error: "This application requires MySQL 8.0.16 or newer. MariaDB is not supported by the current schema." }, 422);
    if (code === "SCHEMA_INCOMPATIBLE") return authJson({ error: "An existing table has incompatible columns. Existing data was preserved; review the schema before retrying." }, 409);
    reportServerError("database-setup", error);
    return authJson({ error: "Setup could not finish. Check the database connection, MySQL version and CREATE/SELECT/INSERT permissions. You can retry after correcting the problem; existing records are preserved." }, 503);
  } finally {
    if (client) { try { await client.end(); } catch { client.destroy(); } }
    attempt.release();
  }
}
