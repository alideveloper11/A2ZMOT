import { createConnection, type Connection } from "mysql2/promise";
import { connection } from "next/server";
import { getDatabaseOptions } from "@/lib/database/config.mjs";
import settings from "@/config/server-settings.json";

export async function GET() {
  await connection();
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff",
  };
  let db: Connection | undefined;
  try {
    db = await createConnection(getDatabaseOptions());
    return Response.json({ success: true, message: "Database connected successfully.", settings }, { headers });
  } catch (error) {
    const failure = error instanceof Error ? error : new Error("Unable to connect to the database.");
    const code = "code" in failure && typeof failure.code === "string" ? failure.code : "CONNECTION_FAILED";
    return Response.json({ success: false, code, error: failure.message || "Unable to connect to the database.", settings }, { status: 503, headers });
  } finally {
    if (db) { try { await db.end(); } catch { db.destroy(); } }
  }
}
