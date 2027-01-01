import nextEnv from "@next/env";
import { createConnection } from "mysql2/promise";
import { getDatabaseOptions } from "../lib/database/config.mjs";
import { applyDatabaseMigrations, assertSupportedDatabase } from "../lib/database/migrate.mjs";

nextEnv.loadEnvConfig(process.cwd());
let client;
try {
  client = await createConnection(getDatabaseOptions());
  await assertSupportedDatabase(client);
  await applyDatabaseMigrations(client);
  console.log("Database migration completed: enquiries, enquiry_rate_limits, enquiry_captchas, users, app_data.");
} catch (error) {
  const code = typeof error.code === "string" && /^[A-Z0-9_]+$/.test(error.code) ? ` (${error.code})` : "";
  console.error(error.message === "DATABASE_VERSION"
    ? "MariaDB 10.11 or newer, or MySQL 8.0.16 or newer is required."
    : `Database migration failed${code}. Check DB_HOST, DB_PORT, DB_USER, DB_PASSWORD and DB_NAME in config/server-settings.json or environment overrides, TLS settings, connectivity and schema permissions. Credentials were not logged.`);
  process.exitCode = 1;
} finally { if (client) await client.end(); }
