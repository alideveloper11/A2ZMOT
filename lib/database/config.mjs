import settings from "../../config/server-settings.json" with { type: "json" };

/** Shared connection settings for the application and command-line tools. */
export function getDatabaseOptions(env = process.env) {
  let url;
  try { url = new URL(env.DATABASE_URL || settings.databaseUrl); } catch { throw Object.assign(new Error("Invalid database URL."), { code: "DATABASE_URL_INVALID" }); }
  if (url.protocol !== "mysql:" || !url.hostname || !url.pathname.slice(1)) {
    throw Object.assign(new Error("Use a mysql:// URL including a database name."), { code: "DATABASE_URL_INVALID" });
  }
  const ssl = env.DATABASE_SSL;
  if (ssl && !["true", "false"].includes(ssl)) throw Object.assign(new Error("DATABASE_SSL must be true or false."), { code: "DATABASE_SSL_INVALID" });
  let user, password, database;
  try {
    user = decodeURIComponent(url.username);
    password = decodeURIComponent(url.password);
    database = decodeURIComponent(url.pathname.slice(1));
  } catch { throw Object.assign(new Error("Invalid URL encoding in database credentials."), { code: "DATABASE_URL_INVALID" }); }
  return {
    host: url.hostname,
    port: Number(url.port || 3306),
    user, password, database,
    charset: "utf8mb4",
    timezone: "Z",
    connectTimeout: 5000,
    // DATETIME values are always written and interpreted as UTC.
    // TLS verifies the server certificate; custom providers can supply a CA.
    ...(ssl === "true" ? { ssl: { rejectUnauthorized: true, verifyIdentity: true, ...(env.DATABASE_SSL_CA ? { ca: env.DATABASE_SSL_CA.replace(/\\n/g, "\n") } : {}) } } : {}),
    multipleStatements: false,
  };
}
