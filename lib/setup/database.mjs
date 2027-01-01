import { randomUUID } from "node:crypto";
import { applyDatabaseMigrations, assertSupportedDatabase } from "../database/migrate.mjs";

const lockName = "CONCAT('a2z_setup_', LEFT(SHA2(DATABASE(), 256), 40))";

export async function completeDatabaseSetup(client, { username, password }, hashPassword) {
  let stage = "version";
  let locked = false;
  let transaction = false;
  try {
    await assertSupportedDatabase(client);
    stage = "lock";
    const [[lock]] = await client.query(`SELECT GET_LOCK(${lockName}, 0) AS acquired`);
    if (Number(lock.acquired) !== 1) throw new Error("SETUP_BUSY");
    locked = true;
    stage = "migrations";
    await applyDatabaseMigrations(client);
    // CREATE IF NOT EXISTS cannot repair an incompatible pre-existing table.
    // Check the columns before creating an account.
    stage = "schema";
    await client.query("SELECT id, username, password_hash, is_active, created_at, updated_at FROM users LIMIT 0");
    await client.query("SELECT id, type, source, full_name, phone, email, message, details, status, created_at FROM enquiries LIMIT 0");
    await client.query("SELECT id, name, email, phone, vehicle_identification, instructions, date_time FROM app_data LIMIT 0");

    stage = "admin";
    await client.beginTransaction();
    transaction = true;
    const [users] = await client.query("SELECT id FROM users LIMIT 1 FOR UPDATE");
    const adminCreated = users.length === 0;
    if (adminCreated) {
      const passwordHash = await hashPassword(password);
      await client.execute("INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)", [randomUUID(), username, passwordHash]);
    }
    await client.commit();
    transaction = false;
    return { adminCreated };
  } catch (error) {
    if (transaction) { try { await client.rollback(); } catch { /* Preserve the original failure. */ } }
    const code = error instanceof Error && ["DATABASE_VERSION", "SETUP_BUSY"].includes(error.message) ? error.message : "SETUP_FAILED";
    throw Object.assign(new Error(code, { cause: error }), { setupStage: stage });
  } finally {
    if (locked) {
      try { await client.query(`SELECT RELEASE_LOCK(${lockName})`); }
      catch { client.destroy(); }
    }
  }
}

const failureMessages = {
  DATABASE_URL_INVALID: "Invalid DATABASE_URL environment override. Use mysql://USER:PASSWORD@HOST:3306/DATABASE and URL-encode special characters in the URL, or remove it to use the DB_* fields in server settings.",
  DATABASE_CONFIG_INVALID: "Invalid database settings. Configure DB_HOST, DB_PORT (1–65535), DB_USER, DB_PASSWORD and DB_NAME. Use the plain password in separate fields; no URL encoding is needed. Complete DB_* environment variables override DATABASE_URL and JSON settings.",
  DATABASE_SSL_INVALID: "DATABASE_SSL must be either true or false.",
  ER_ACCESS_DENIED_ERROR: "The database rejected the login. Use the database user's username and password, not a temporary phpMyAdmin login, and allow connections from this Node.js app.",
  ER_DBACCESS_DENIED_ERROR: "The database user cannot access this database. Assign that user to the correct database with the required privileges.",
  ER_HOST_NOT_PRIVILEGED: "The database does not allow connections from this Node.js server. Add the app server's outbound address to the database remote-access allowlist.",
  ER_BAD_DB_ERROR: "The database name does not exist on this server. Create or select the database in your hosting dashboard and check the full database name in the connection URL.",
  ER_TABLEACCESS_DENIED_ERROR: "The database user lacks a required table permission. Allow CREATE, SELECT and INSERT for setup.",
  ER_COLUMNACCESS_DENIED_ERROR: "The database user lacks permission to read or write required columns.",
  ER_SPECIFIC_ACCESS_DENIED_ERROR: "The hosting database denied a required operation. Check the user's database privileges and hosting restrictions.",
  ECONNREFUSED: "No database server accepted the connection at the configured host and port. A cPanel localhost database may be on a different server from your Node.js app. Use a database address reachable from the app.",
  ENOTFOUND: "The database hostname could not be resolved. Check the host provided by your database hosting service.",
  EAI_AGAIN: "The database hostname could not be resolved temporarily. Check the hostname and retry.",
  ETIMEDOUT: "The database connection timed out. Check the host, port, firewall and remote-access allowlist for your Node.js app.",
  ENETUNREACH: "The database network is unreachable from this Node.js app. Check whether the database allows external connections.",
  EHOSTUNREACH: "The database host is unreachable from this Node.js app. Check the server address, firewall and remote-access settings.",
  ECONNRESET: "The database connection was closed unexpectedly. Check server availability and connection limits, then retry.",
  ER_CON_COUNT_ERROR: "The database has reached its connection limit. Wait for connections to close or ask the host to increase the limit.",
  ER_USER_LIMIT_REACHED: "The database user has reached its connection or resource limit. Check the hosting limits and retry later.",
  PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED: "The database requires secure authentication. Configure TLS with the provider's trusted CA certificate; do not disable certificate verification.",
  ER_SECURE_TRANSPORT_REQUIRED: "The database requires TLS. Enable DATABASE_SSL and configure the provider's trusted CA certificate if needed.",
  HANDSHAKE_NO_SSL_SUPPORT: "TLS was requested but this database server does not support it. Confirm the correct connection settings with your host.",
  DEPTH_ZERO_SELF_SIGNED_CERT: "The database TLS certificate is not trusted. Configure the provider's CA certificate with DATABASE_SSL_CA.",
  SELF_SIGNED_CERT_IN_CHAIN: "The database certificate chain is not trusted. Configure the provider's CA certificate with DATABASE_SSL_CA.",
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: "The database certificate could not be verified. Configure the complete trusted CA chain.",
  CERT_HAS_EXPIRED: "The database TLS certificate has expired. Ask the database provider to renew it.",
  ERR_TLS_CERT_ALTNAME_INVALID: "The database hostname does not match its TLS certificate. Use the hostname supplied by the database provider.",
  ENOENT: "A migration SQL file is missing from the deployment. Include the db directory and rebuild with the configured file tracing.",
  ER_PARSE_ERROR: "The database rejected a migration statement. Confirm you deployed the latest MariaDB-compatible SQL files.",
  ER_UNKNOWN_COLLATION: "The database does not support a migration collation. Deploy the latest SQL files using utf8mb4_unicode_ci.",
  ER_BAD_FIELD_ERROR: "An existing table is missing a required column. Existing data was preserved; its schema needs review.",
  ER_NO_SUCH_TABLE: "A required table is missing after migration. Check CREATE permissions and whether the correct database is selected.",
};

export function describeSetupFailure(error) {
  const pending = [error];
  let databaseCode;
  for (let i = 0; i < pending.length && i < 12; i++) {
    const current = pending[i];
    if (!current || typeof current !== "object") continue;
    if (Object.hasOwn(failureMessages, current.code)) return { code: current.code, message: failureMessages[current.code] };
    if (typeof current.code === "string" && /^ER_[A-Z0-9_]{1,80}$/.test(current.code)) databaseCode ??= current.code;
    if (current.cause) pending.push(current.cause);
    if (Array.isArray(current.errors)) pending.push(...current.errors.slice(0, 4));
  }
  return { code: databaseCode || "SETUP_FAILED", message: "Setup could not finish. Check the runtime log for the safe error code. Existing records are preserved and setup can be retried after correcting the problem." };
}
