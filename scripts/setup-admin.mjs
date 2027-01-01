import serverConfig from "../config/server-settings.json" with { type: "json" };
import nextEnv from "@next/env";
import { randomBytes, randomUUID, scrypt } from "node:crypto";
import { writeFile, chmod } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { createConnection } from "mysql2/promise";
import { getDatabaseOptions } from "../lib/database/config.mjs";

nextEnv.loadEnvConfig(process.cwd());

const reset = process.argv.includes("--reset");
const username = process.argv.slice(2).find(value => !value.startsWith("--")) || "admin";
const path = new URL("../config/server-settings.json", import.meta.url);
let client;

async function choosePassword() {
  if (!process.stdin.isTTY) return randomBytes(24).toString("base64url");
  // Hide input rather than accepting passwords in command arguments/history.
  const output = new Writable({ write(_chunk, _encoding, callback) { callback(); } });
  const prompt = createInterface({ input: process.stdin, output, terminal: true });
  try {
    process.stdout.write("New password (12–256 characters; Enter to generate): ");
    const password = await prompt.question("");
    process.stdout.write("\n");
    if (!password) return randomBytes(24).toString("base64url");
    if (password.length < 12 || password.length > 256) throw new Error("PASSWORD_LENGTH");
    process.stdout.write("Confirm password: ");
    const confirmation = await prompt.question("");
    process.stdout.write("\n");
    if (password !== confirmation) throw new Error("PASSWORD_CONFIRMATION");
    return password;
  } finally { prompt.close(); }
}

try {
  if (process.argv.slice(2).some(value => value.startsWith("--") && value !== "--reset")) throw new Error("OPTION");
  if (!username || !/^[a-zA-Z0-9_.-]{3,64}$/.test(username)) throw new Error("USERNAME");
  if (!process.env.DATABASE_URL && !serverConfig.databaseUrl) throw new Error("DATABASE");
  client = await createConnection(getDatabaseOptions());
  await client.beginTransaction();
  const found = (await client.execute("SELECT password_hash FROM users WHERE username = ?", [username]))[0][0];
  if (found && !reset) throw new Error("EXISTS");
  if (!found && reset) throw new Error("MISSING_USER");
  const password = await choosePassword();
  const salt = randomBytes(16).toString("hex");
  const key = await new Promise((resolve, reject) => {
    scrypt(password, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }, (error, key) => error ? reject(error) : resolve(key));
  });
  const hash = `scrypt$${salt}$${key.toString("hex")}`;
  if (found && reset) {
    await client.query("UPDATE users SET password_hash = ?, updated_at = UTC_TIMESTAMP(3) WHERE username = ?", [hash, username]);
  } else if (!found) {
    await client.query("INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)", [randomUUID(), username, hash]);
  }
  if (serverConfig.adminSessionSecret && serverConfig.adminSessionSecret.length < 32) throw new Error("SECRET");
  if (!serverConfig.adminSessionSecret) {
    serverConfig.adminSessionSecret = randomBytes(48).toString("base64url");
    await writeFile(path, JSON.stringify(serverConfig, null, 2) + "\n", { mode: 0o600 });
    await chmod(path, 0o600);
  }
  await client.query("COMMIT");
  console.log(`Admin ${username} ${reset ? "password updated" : "created"} in the users table.\n\nUsername: ${username}\nPassword: ${password}\n\nEnter this normal password on /admin/login, never the database hash. Save it securely.`);
  console.log("Rebuild and restart the server if config/server-settings.json changed.");
} catch (error) {
  if (client) { try { await client.query("ROLLBACK"); } catch {} }
  const messages = {
    OPTION: "Unknown option. Use npm run admin:setup -- your-username [--reset].",
    USERNAME: "Username must be 3–64 letters, numbers, underscores, dots or hyphens.",
    DATABASE: "Set DATABASE_URL or databaseUrl in config/server-settings.json to a mysql:// URL and run npm run db:migrate first.",
    EXISTS: "This username already exists. To change its password, run npm run admin:setup -- your-username --reset.",
    MISSING_USER: "This username does not exist. Omit --reset to create it.",
    PASSWORD_LENGTH: "Password must contain 12–256 characters.",
    PASSWORD_CONFIRMATION: "Passwords did not match. No account was changed.",
    SECRET: "adminSessionSecret in config/server-settings.json must contain at least 32 characters.",
  };
  console.error(messages[error.message] || "Admin setup failed. Check database connectivity and run npm run db:migrate. Credentials were not logged.");
  process.exitCode = 1;
} finally { if (client) await client.end(); }
