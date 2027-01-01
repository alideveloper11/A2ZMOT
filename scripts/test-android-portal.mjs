import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID, scryptSync } from "node:crypto";
import { readFile } from "node:fs/promises";
import nextEnv from "@next/env";
import { sealData } from "iron-session";
import { createConnection } from "mysql2/promise";
import { getDatabaseOptions } from "../lib/database/config.mjs";

nextEnv.loadEnvConfig(process.cwd());
const base = new URL(process.env.TEST_APP_ORIGIN || "http://localhost:3000");
assert.ok(["localhost", "127.0.0.1"].includes(base.hostname), "Use a local app only");
const options = getDatabaseOptions();
assert.ok(["localhost", "127.0.0.1"].includes(options.host), "Use a local database only");
const settings = JSON.parse(await readFile(new URL("../config/server-settings.json", import.meta.url), "utf8"));
const origin = process.env.TEST_ADMIN_ORIGIN || base.origin;
const username = `portal_${randomUUID().replaceAll("-", "")}`;
const password = randomBytes(24).toString("base64url");
const userId = randomUUID();
const salt = randomBytes(16).toString("hex");
const passwordHash = `scrypt$${salt}$${scryptSync(password, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }).toString("hex")}`;
const email = `portal-test-${randomUUID()}@example.invalid`;
const db = await createConnection(options);
let cookie;

async function request(path, { method = "GET", body, withOrigin = true, session = cookie } = {}) {
  return fetch(new URL(path, base), {
    method,
    headers: {
      ...(withOrigin ? { Origin: origin } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(session ? { Cookie: session } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

async function enquiries(session = cookie) {
  const response = await request("/api/android/enquiries", { session });
  assert.match(response.headers.get("cache-control"), /no-store/);
  return response;
}

try {
  await db.execute("INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)", [userId, username, passwordHash]);
  for (const path of ["/android/apis/login", "/android/apis/display_data"]) {
    assert.equal((await request(path)).status, 200);
  }
  assert.equal((await enquiries()).status, 401);
  assert.equal((await request("/api/android/login", { method: "POST", body: { username, password }, withOrigin: false })).status, 403);
  assert.equal((await request("/api/android/login", { method: "POST", body: {} })).status, 400);
  assert.equal((await request("/api/android/login", { method: "POST", body: { username, password: "incorrect" } })).status, 401);

  assert.equal((await request("/api/android/login", { method: "POST", body: { password } })).status, 400);
  const adminLogin = await request("/api/admin/login", { method: "POST", body: { username, password } });
  assert.equal(adminLogin.status, 200, "The same account must work in the admin login");
  const adminCookie = adminLogin.headers.get("set-cookie").split(";")[0];
  assert.equal((await enquiries(adminCookie)).status, 200, "Admin session must access Android enquiries");
  const login = await request("/api/android/login", { method: "POST", body: { username, password } });
  assert.equal(login.status, 200);
  assert.deepEqual(await login.json(), { success: true });
  const setCookie = login.headers.get("set-cookie");
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Strict/i);
  cookie = setCookie.split(";")[0];
  assert.ok(!cookie.includes(password));
  const adminSession = await request("/api/admin/session");
  assert.equal(adminSession.status, 200, "Portal session must also work for admin");
  assert.equal((await adminSession.json()).user.username, username);

  const insert = async name => {
    const response = await fetch(new URL("/android/apis/insert.php", base), {
      method: "POST",
      body: new URLSearchParams({ password: process.env.LEGACY_ENQUIRIES_API_PASSWORD, name, email, phone: "+44 1234", vehicle_identification: "PORTAL-TEST", instructions: "Customer's request ✓" }),
    });
    assert.equal(await response.text(), "success");
  };
  await insert("Portal first inquiry");
  let response = await enquiries();
  assert.equal(response.status, 200);
  let result = await response.json();
  assert.deepEqual(result.data.headers, ["id", "name", "email", "phone", "vehicle_identification", "instructions", "date_time"]);
  let rows = result.data.rows.filter(row => row[2] === email);
  assert.equal(rows.length, 1);
  assert.equal(rows[0][1], "Portal first inquiry");
  assert.equal(rows[0][5], "Customer's request ✓");
  assert.match(rows[0][6], /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  await insert("Portal refreshed inquiry");
  response = await enquiries();
  result = await response.json();
  rows = result.data.rows.filter(row => row[2] === email);
  assert.equal(rows.length, 2);
  assert.equal(rows[0][1], "Portal refreshed inquiry");

  assert.equal((await enquiries("a2z_admin_session=tampered")).status, 401);
  const credentialVersion = createHash("sha256").update(`${userId}:${username}:${passwordHash}`).digest("hex");
  for (const session of [
    { userId, username, credentialVersion, expiresAt: Date.now() - 1000 },
    { userId, username, credentialVersion: "old-password-version", expiresAt: Date.now() + 60_000 },
  ]) {
    const sealed = await sealData(session, { password: settings.adminSessionSecret, ttl: 8 * 60 * 60 });
    assert.equal((await enquiries(`a2z_admin_session=${sealed}`)).status, 401);
  }
  await db.execute("UPDATE users SET is_active = false WHERE id = ?", [userId]);
  assert.equal((await enquiries()).status, 401, "Disabling the shared account must block portal access");
  assert.equal((await request("/api/android/login", { method: "POST", body: { username, password } })).status, 401);
  await db.execute("UPDATE users SET is_active = true WHERE id = ?", [userId]);
  await db.execute("UPDATE users SET password_hash = ? WHERE id = ?", [passwordHash.replace(salt, "0".repeat(32)), userId]);
  assert.equal((await enquiries()).status, 401, "Password changes must invalidate the session");
  await db.execute("UPDATE users SET password_hash = ? WHERE id = ?", [passwordHash, userId]);
  assert.equal((await request("/api/android/logout", { method: "POST", withOrigin: false })).status, 403);
  assert.equal((await enquiries()).status, 200);
  const logout = await request("/api/android/logout", { method: "POST" });
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get("set-cookie"), /Max-Age=0/i);
  cookie = undefined;
  assert.equal((await request("/api/admin/session")).status, 401, "Signing out of the portal must end the shared admin session");
  assert.equal((await enquiries()).status, 401);
  assert.equal((await request("/api/android/logout", { method: "POST" })).status, 200);
  console.log("Android portal passed: shared database admin login/session, inquiry retrieval/refresh, expiry, password changes, disabled accounts, origin checks and logout.");
} finally {
  await db.execute("DELETE FROM app_data WHERE email = ?", [email]);
  await db.execute("DELETE FROM users WHERE id = ?", [userId]);
  await db.end();
}
