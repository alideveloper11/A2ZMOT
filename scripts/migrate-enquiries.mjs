import nextEnv from "@next/env";
import { readFile } from "node:fs/promises";
import { createConnection } from "mysql2/promise";
import { getDatabaseOptions } from "../lib/database/config.mjs";

nextEnv.loadEnvConfig(process.cwd());
let client;
try {
  client = await createConnection(getDatabaseOptions());
  const [[version]] = await client.query("SELECT VERSION() AS version");
  const [major, minor, patch] = version.version.split(".").map(Number);
  if (/mariadb/i.test(version.version) || major < 8 || (major === 8 && minor === 0 && patch < 16)) {
    throw new Error("MYSQL_VERSION");
  }
  // MySQL DDL commits implicitly. Retry-safe statements preserve existing data.
  for (const file of ["001-enquiries.sql", "002-enquiry-captchas.sql", "003-admin-users.sql", "004-app-data.sql"]) {
    const sql = await readFile(new URL(`../db/${file}`, import.meta.url), "utf8");
    for (const statement of sql.split(";").map(value => value.trim()).filter(Boolean)) {
      await client.query(statement);
    }
  }
  console.log("MySQL migration completed: enquiries, enquiry_rate_limits, enquiry_captchas, users, app_data.");
} catch (error) {
  const code = typeof error.code === "string" && /^[A-Z0-9_]+$/.test(error.code) ? ` (${error.code})` : "";
  console.error(error.message === "MYSQL_VERSION"
    ? "MySQL 8.0.16 or newer is required (MySQL 8.4 recommended)."
    : `MySQL migration failed${code}. Check DATABASE_URL or databaseUrl in config/server-settings.json (mysql://), TLS settings, connectivity and schema permissions. Credentials were not logged.`);
  process.exitCode = 1;
} finally { if (client) await client.end(); }
