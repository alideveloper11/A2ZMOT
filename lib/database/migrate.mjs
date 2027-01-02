import { readFile } from "node:fs/promises";
import { join } from "node:path";

const migrations = [
  "001-enquiries.sql", "002-enquiry-captchas.sql", "003-admin-users.sql",
  "004-app-data.sql",
];

export async function assertSupportedDatabase(client) {
  const [[row]] = await client.query("SELECT VERSION() AS version");
  const version = String(row.version);
  const match = version.match(/^(?:5\.5\.5-)?(\d+)\.(\d+)\.(\d+)/);
  if (!match) throw new Error("DATABASE_VERSION");
  const [major, minor, patch] = match.slice(1).map(Number);
  const supported = /mariadb/i.test(version)
    ? major > 10 || (major === 10 && minor >= 11)
    : major > 8 || (major === 8 && (minor > 0 || patch >= 16));
  if (!supported) throw new Error("DATABASE_VERSION");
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
