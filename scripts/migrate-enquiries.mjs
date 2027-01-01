import nextEnv from "@next/env";
import { createConnection } from "mysql2/promise";
import { getDatabaseOptions } from "../lib/database/config.mjs";
import { applyDatabaseMigrations, assertSupportedMysql } from "../lib/database/migrate.mjs";

nextEnv.loadEnvConfig(process.cwd());
let client;
try {
  client = await createConnection(getDatabaseOptions());
  await assertSupportedMysql(client);
  await applyDatabaseMigrations(client);
  console.log("MySQL migration completed: enquiries, enquiry_rate_limits, enquiry_captchas, users, app_data.");
} catch (error) {
  const code = typeof error.code === "string" && /^[A-Z0-9_]+$/.test(error.code) ? ` (${error.code})` : "";
  console.error(error.message === "MYSQL_VERSION"
    ? "MySQL 8.0.16 or newer is required (MySQL 8.4 recommended)."
    : `MySQL migration failed${code}. Check DATABASE_URL or databaseUrl in config/server-settings.json (mysql://), TLS settings, connectivity and schema permissions. Credentials were not logged.`);
  process.exitCode = 1;
} finally { if (client) await client.end(); }
