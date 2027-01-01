import { readFile } from "node:fs/promises";
import { join } from "node:path";

const migrations = [
  "001-enquiries.sql", "002-enquiry-captchas.sql", "003-admin-users.sql",
  "004-app-data.sql",
];

export async function assertSupportedMysql(client) {
  const [[row]] = await client.query("SELECT VERSION() AS version");
  const [major, minor, patch] = String(row.version).split(".").map(Number);
  if (/mariadb/i.test(row.version) || !Number.isFinite(major) || major < 8
    || (major === 8 && minor === 0 && patch < 16)) {
    throw new Error("MYSQL_VERSION");
  }
}

export async function applyDatabaseMigrations(client) {
  // DDL commits implicitly in MySQL. These CREATE IF NOT EXISTS statements
  // preserve data and allow a failed setup to resume on the next attempt.
  for (const file of migrations) {
    const sql = await readFile(join(process.cwd(), "db", file), "utf8");
    for (const statement of sql.split(";").map(value => value.trim()).filter(Boolean)) {
      await client.query(statement);
    }
  }
}
