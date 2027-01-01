import { createConnection, type Connection } from "mysql2/promise";
import { connection } from "next/server";
import settings from "@/config/server-settings.json";

export async function GET() {
  await connection();
  const headers = { "Cache-Control": "no-store" };
  let db: Connection | undefined;

  try {
    if (!settings.DB_HOST || !settings.DB_USER || !settings.DB_NAME) {
      throw new Error("Configure DB_HOST, DB_USER, DB_PASSWORD and DB_NAME in server-settings.json.");
    }
    db = await createConnection({
      host: settings.DB_HOST,
      port: Number(settings.DB_PORT || 3306),
      user: settings.DB_USER,
      password: settings.DB_PASSWORD,
      database: settings.DB_NAME,
      connectTimeout: 10000,
    });
    return Response.json({ success: true, message: "Database connected successfully." }, { headers });
  } catch (error) {
    const failure = error as { code?: string; message?: string };
    let message = failure.message || "Unable to connect to the database.";
    if (settings.DB_PASSWORD) {
      message = message.replaceAll(settings.DB_PASSWORD, "[redacted]")
        .replaceAll(encodeURIComponent(settings.DB_PASSWORD), "[redacted]");
    }
    return Response.json({ success: false, code: failure.code || "CONNECTION_FAILED", error: message }, { status: 503, headers });
  } finally {
    if (db) { try { await db.end(); } catch { db.destroy(); } }
  }
}
