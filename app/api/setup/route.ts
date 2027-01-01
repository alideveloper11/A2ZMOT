import { createHash, timingSafeEqual } from "node:crypto";
import { createConnection, type Connection } from "mysql2/promise";
import type { NextRequest } from "next/server";
import { authJson, isSameOrigin, readLoginBody } from "@/lib/admin/http";
import { hashPassword } from "@/lib/admin/password";
import { getDatabaseOptions } from "@/lib/database/config.mjs";
import { completeDatabaseSetup, describeSetupFailure } from "@/lib/setup/database.mjs";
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
  let stage = "configuration";
  const source = process.env.DB_HOST && process.env.DB_USER && process.env.DB_NAME
    ? "DB_* environment variables"
    : process.env.DATABASE_URL ? "DATABASE_URL environment variable" : "DB_* fields in server settings";
  try {
    const digest = (value: string) => createHash("sha256").update(value).digest();
    if (!timingSafeEqual(digest(input.setupKey), digest(expected))) return authJson({ error: "Invalid setup key." }, 403);
    if (!("username" in input) || typeof input.username !== "string"
      || !/^[a-zA-Z0-9_.-]{3,64}$/.test(input.username.trim())
      || !("password" in input) || typeof input.password !== "string" || input.password.length < 12 || input.password.length > 256) {
      return authJson({ error: "Use a username of 3–64 letters, numbers, dots, underscores or hyphens, and a password of 12–256 characters." }, 400);
    }
    const options = getDatabaseOptions();
    stage = "connection";
    const host = options.host.includes(":") && !options.host.startsWith("[") ? `[${options.host}]` : options.host;
    console.info("[database-setup] Connecting to database.", {
      source,
      databaseUrl: `mysql://${encodeURIComponent(options.user)}:${encodeURIComponent(options.password)}@${host}:${options.port}/${encodeURIComponent(options.database)}`,
      tls: Boolean(options.ssl),
    });
    client = await createConnection(options);
    stage = "database";
    const result = await completeDatabaseSetup(client, { username: input.username.trim(), password: input.password }, hashPassword);
    return authJson({ success: true, ...result });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "SETUP_BUSY") return authJson({ error: "Another setup is running. Wait for it to finish before retrying." }, 409);
    if (code === "DATABASE_VERSION") return authJson({ error: "This application requires MariaDB 10.11 or newer, or MySQL 8.0.16 or newer.", code }, 422);
    if (error && typeof error === "object" && "setupStage" in error && typeof error.setupStage === "string"
      && ["version", "lock", "migrations", "schema", "admin"].includes(error.setupStage)) stage = error.setupStage;
    const failure = describeSetupFailure(error);
    reportServerError(`database-setup-${stage}`, error);
    return authJson({ error: `${failure.message} (${failure.code}; stage: ${stage}; source: ${source})`, code: failure.code, stage }, 503);
  } finally {
    if (client) { try { await client.end(); } catch { client.destroy(); } }
    attempt.release();
  }
}
