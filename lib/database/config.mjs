import settings from "../../config/server-settings.json" with { type: "json" };

/**
 * The app and command-line tools use the same database from server-settings.json.
 * Environment variables control optional TLS settings only.
 */
export function getDatabaseOptions(env = process.env) {
  const host = settings.DB_HOST;
  const port = Number(settings.DB_PORT ?? 3306);
  const user = settings.DB_USER;
  const password = settings.DB_PASSWORD ?? "";
  const database = settings.DB_NAME;

  if (
    typeof host !== "string" || !host.trim() ||
    !Number.isInteger(port) || port < 1 || port > 65535 ||
    typeof user !== "string" || !user.trim() ||
    typeof password !== "string" ||
    typeof database !== "string" || !database.trim()
  ) {
    throw Object.assign(new Error("Invalid database settings in config/server-settings.json."), {
      code: "DATABASE_CONFIG_INVALID",
    });
  }

  const ssl = env.DATABASE_SSL;
  if (ssl && !["true", "false"].includes(ssl)) {
    throw Object.assign(new Error("DATABASE_SSL must be true or false."), {
      code: "DATABASE_SSL_INVALID",
    });
  }

  return {
    host, port, user, password, database,
    charset: "utf8mb4",
    timezone: "Z",
    connectTimeout: 10000,
    ...(ssl === "true" ? {
      ssl: {
        rejectUnauthorized: true,
        verifyIdentity: true,
        ...(env.DATABASE_SSL_CA ? { ca: env.DATABASE_SSL_CA.replace(/\\n/g, "\n") } : {}),
      },
    } : {}),
    multipleStatements: false,
  };
}
