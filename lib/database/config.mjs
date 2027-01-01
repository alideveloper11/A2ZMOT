import settings from "../../config/server-settings.json" with { type: "json" };

/**
 * Shared MySQL connection settings for the application
 * and command-line migration tools.
 *
 * Priority: complete DB_* environment variables, DATABASE_URL environment
 * variable, then individual DB_* fields in server-settings.json.
 */
export function getDatabaseOptions(env = process.env) {
  let host;
  let port;
  let user;
  let password;
  let database;

  // Option 1: Use individual database environment variables
  if (env.DB_HOST && env.DB_USER && env.DB_NAME) {
    host = env.DB_HOST;
    port = Number(env.DB_PORT || 3306);
    user = env.DB_USER;
    password = env.DB_PASSWORD || "";
    database = env.DB_NAME;
  }

  // Option 2: Use a DATABASE_URL environment override.
  else if (env.DATABASE_URL) {
    const databaseUrl = env.DATABASE_URL;

    let url;

    try {
      url = new URL(databaseUrl);
    } catch {
      throw Object.assign(
        new Error("Invalid database URL or missing database credentials."),
        { code: "DATABASE_URL_INVALID" }
      );
    }

    if (
      url.protocol !== "mysql:" ||
      !url.hostname ||
      !url.pathname.slice(1)
    ) {
      throw Object.assign(
        new Error("Use a mysql:// URL including a database name."),
        { code: "DATABASE_URL_INVALID" }
      );
    }

    try {
      host = url.hostname;
      port = Number(url.port || 3306);
      user = decodeURIComponent(url.username);
      password = decodeURIComponent(url.password);
      database = decodeURIComponent(url.pathname.slice(1));
    } catch {
      throw Object.assign(
        new Error("Invalid URL encoding in database credentials."),
        { code: "DATABASE_URL_INVALID" }
      );
    }
  }

  // Option 3: Use individual fields in the private server settings.
  else {
    host = settings.DB_HOST;
    port = Number(settings.DB_PORT ?? 3306);
    user = settings.DB_USER;
    password = settings.DB_PASSWORD ?? "";
    database = settings.DB_NAME;
  }

  if (
    typeof host !== "string" || !host.trim() ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    typeof user !== "string" || !user.trim() ||
    typeof password !== "string" ||
    typeof database !== "string" || !database.trim()
  ) {
    throw Object.assign(
      new Error("Invalid MySQL connection settings."),
      { code: "DATABASE_CONFIG_INVALID" }
    );
  }

  const ssl = env.DATABASE_SSL;

  if (ssl && !["true", "false"].includes(ssl)) {
    throw Object.assign(
      new Error("DATABASE_SSL must be true or false."),
      { code: "DATABASE_SSL_INVALID" }
    );
  }

  return {
    host,
    port,
    user,
    password,
    database,
    charset: "utf8mb4",
    timezone: "Z",
    connectTimeout: 10000,

    ...(ssl === "true"
      ? {
          ssl: {
            rejectUnauthorized: true,
            verifyIdentity: true,
            ...(env.DATABASE_SSL_CA
              ? {
                  ca: env.DATABASE_SSL_CA.replace(/\\n/g, "\n"),
                }
              : {}),
          },
        }
      : {}),

    multipleStatements: false,
  };
}
