import { connection, NextResponse } from "next/server";
import { serverConfig } from "@/lib/server-config";

const ENV_KEYS = [
  "DB_HOST",
  "DB_PORT",
  "DB_USER",
  "DB_PASSWORD",
  "DB_NAME",
  "DATABASE_URL",
  "ADMIN_SESSION_SECRET",
  "SITE_URL",
  "ADMIN_APP_ORIGIN",
  "FORMS_APP_ORIGIN",
  "FORMS_API_USER",
  "FORMS_API_KEY_HASH",
] as const;

export async function GET() {
  await connection();
  const env = Object.fromEntries(
    ENV_KEYS.map((key) => [key, Boolean(process.env[key]?.trim())]),
  );
  const projectSettings = Object.fromEntries(
    Object.entries(serverConfig).map(([key, value]) => [
      key,
      typeof value === "string" ? Boolean(value.trim()) : Boolean(value),
    ]),
  );
  return NextResponse.json({
    runtime: process.version,
    nodeEnv: process.env.NODE_ENV,
    configSource: "config/server-settings.json",
    env,
    projectSettings,
  }, { headers: { "Cache-Control": "no-store" } });
}
