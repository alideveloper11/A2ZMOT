import { NextResponse } from "next/server";

const KEYS = [
  "DATABASE_URL",
  "ADMIN_SESSION_SECRET",
  "SITE_URL",
  "ADMIN_APP_ORIGIN",
  "FORMS_APP_ORIGIN",
  "FORMS_API_USER",
  "FORMS_API_KEY_HASH",
];

export async function GET() {
  const status = Object.fromEntries(
    KEYS.map((key) => [key, Boolean(process.env[key]?.trim())])
  );
  return NextResponse.json({
    runtime: process.version,
    nodeEnv: process.env.NODE_ENV,
    status,
  });
}