import { serverConfig } from "@/lib/server-config";
import "server-only";
import type { RowDataPacket } from "mysql2/promise";

import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getIronSession } from "iron-session";
import { getEnquiryPool } from "@/lib/enquiries/db";
import { verifyPassword } from "./password";

export const SESSION_COOKIE = "a2z_admin_session";
export const SESSION_TTL = 8 * 60 * 60;

type AdminSession = { userId?: string; username?: string; credentialVersion?: string; expiresAt?: number };

export function getAdminConfig() {
  const secret = serverConfig.adminSessionSecret;
  if (!secret || secret.length < 32) {
    throw new Error("Set adminSessionSecret in config/server-settings.json (at least 32 characters).");
  }
  return { secret };
}

type AdminRecord = RowDataPacket & { id: string; username: string; password_hash: string; is_active: boolean };
function credentialVersion(user: AdminRecord) {
  return createHash("sha256").update(`${user.id}:${user.username}:${user.password_hash}`).digest("hex");
}
// Unknown users still incur the same password derivation cost.
const DUMMY_HASH = `scrypt$${"0".repeat(32)}$${"0".repeat(128)}`;

export async function getAdminSession() {
  // iron-session reads the current time internally before accessing the cookie.
  // Wait for a real request so expiry checks never run during prerendering.
  await connection();
  const config = getAdminConfig();
  return getIronSession<AdminSession>(await cookies(), {
    cookieName: SESSION_COOKIE,
    password: config.secret,
    ttl: SESSION_TTL,
    cookieOptions: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: SESSION_TTL,
    },
  });
}

export async function checkAdminCredentials(username: string, password: string) {
  const [rows] = await getEnquiryPool().execute<AdminRecord[]>(
    "SELECT id, username, password_hash, is_active FROM users WHERE username = ?", [username],
  );
  const user = rows[0];
  const passwordMatches = await verifyPassword(password, user?.password_hash || DUMMY_HASH);
  if (!user || !user.is_active || !passwordMatches) return null;
  return { id: user.id, username: user.username, credentialVersion: credentialVersion(user) };
}

export async function getAdminUser() {
  // Read request data outside catch so Next.js prerender interruptions propagate.
  await cookies();
  try { getAdminConfig(); } catch { return null; }
  const session = await getAdminSession();
  if (!session.userId || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(session.userId)
    || !session.expiresAt || session.expiresAt <= Date.now()) return null;
  try {
    const [rows] = await getEnquiryPool().execute<AdminRecord[]>(
      "SELECT id, username, password_hash, is_active FROM users WHERE id = ?", [session.userId],
    );
    const user = rows[0];
    if (!user || !user.is_active || session.credentialVersion !== credentialVersion(user)) return null;
    return { username: user.username };
  } catch { return null; }
}

export async function requireAdmin() {
  const user = await getAdminUser();
  if (!user) redirect("/admin/login");
  return user;
}
