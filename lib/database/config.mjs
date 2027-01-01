import settings from "../../config/server-settings.json" with { type: "json" };

/** Shared connection settings for the application and command-line tools. */
export function getDatabaseOptions(env = process.env) {
  let url;
  try { url = new URL(env.DATABASE_URL || settings.databaseUrl); } catch { throw new Error("Set DATABASE_URL or databaseUrl in config/server-settings.json to a valid mysql:// connection URL."); }
  if (url.protocol !== "mysql:" || !url.hostname || !url.pathname.slice(1)) {
    throw new Error("DATABASE_URL must use mysql:// and include a database name.");
  }
  const ssl = env.DATABASE_SSL;
  if (ssl && !["true", "false"].includes(ssl)) throw new Error("DATABASE_SSL must be true or false.");
  return {
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    charset: "utf8mb4",
    timezone: "Z",
    connectTimeout: 5000,
    // DATETIME values are always written and interpreted as UTC.
    // TLS verifies the server certificate; custom providers can supply a CA.
    ...(ssl === "true" ? { ssl: { rejectUnauthorized: true, verifyIdentity: true, ...(env.DATABASE_SSL_CA ? { ca: env.DATABASE_SSL_CA.replace(/\\n/g, "\n") } : {}) } } : {}),
    multipleStatements: false,
  };
}
