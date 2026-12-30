import serverConfig from "../config/server-settings.json" with { type: "json" };
import { readFile } from "node:fs/promises";
import pg from "pg";

if (!serverConfig.databaseUrl) {
  console.error("Set databaseUrl in config/server-settings.json first.");
  process.exit(1);
}
const client = new pg.Client({ connectionString: serverConfig.databaseUrl, connectionTimeoutMillis: 5000 });
try {
  await client.connect();
  for (const file of ["001-enquiries.sql", "003-admin-users.sql"]) {
    await client.query(await readFile(new URL(`../db/${file}`, import.meta.url), "utf8"));
  }
  console.log("Enquiry database migration completed.");
} catch (error) {
  const code = typeof error.code === "string" && /^[A-Z0-9_]+$/.test(error.code) ? ` (${error.code})` : "";
  console.error(`Migration failed${code}. Check database connectivity and schema permissions. Credentials were not logged.`);
  process.exitCode = 1;
} finally { await client.end(); }
