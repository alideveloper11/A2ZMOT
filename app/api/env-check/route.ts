import { NextResponse } from "next/server";

const KEYS = [
  "DB_HOST",
  "DB_PORT",
  "DB_NAME",
  "DB_USER",
  "DB_PASSWORD",
  "DATABASE_URL",
  "ADMIN_SESSION_SECRET",
  "SITE_URL",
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