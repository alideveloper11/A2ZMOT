import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import nextEnv from "@next/env";
import { createConnection } from "mysql2/promise";
import { getDatabaseOptions } from "../lib/database/config.mjs";

nextEnv.loadEnvConfig(process.cwd());
const endpoint = new URL("/android/apis/insert.php", process.env.TEST_APP_ORIGIN || "http://localhost:3000");
assert.ok(["localhost", "127.0.0.1"].includes(endpoint.hostname), "Run only against a local app");
const options = getDatabaseOptions();
assert.ok(["localhost", "127.0.0.1"].includes(options.host), "Run only against a local database");
const password = process.env.LEGACY_ENQUIRIES_API_PASSWORD;
assert.ok(password, "Configure LEGACY_ENQUIRIES_API_PASSWORD first");
const email = `insert-check-${randomUUID()}@example.invalid`;
const data = { password, email, name: "O'Brien 测试", phone: "+44 1234", vehicle_identification: "TEST-INSERT" };
const client = await createConnection(options);

async function send(fields, expected, multipart = false) {
  const body = multipart ? new FormData() : new URLSearchParams();
  for (const [key, value] of Object.entries(fields)) body.append(key, value);
  const response = await fetch(endpoint, { method: "POST", body });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^application\/json/);
  assert.equal(await response.text(), expected);
}

try {
  await send({}, "Access Denied");
  await send({ ...data, password: "incorrect" }, "Access Denied #@#$%");
  await send({ ...data, password: "" }, "Access Denied #@#$%");
  for (const [field, message] of [
    ["email", "Email Not Set"], ["name", "name Not Set"],
    ["phone", "phone Not Set"], ["vehicle_identification", "vehicle_identification Not Set"],
  ]) {
    const fields = { ...data };
    delete fields[field];
    await send(fields, message);
  }
  const [rejected] = await client.execute("SELECT id FROM app_data WHERE email = ?", [email]);
  assert.equal(rejected.length, 0, "Rejected requests must not insert data");

  await send(data, "success");
  const instructions = "Customer's instructions: ✓";
  await send({ ...data, instructions }, "success", true);
  const [rows] = await client.execute(
    "SELECT name, phone, vehicle_identification, instructions, date_time FROM app_data WHERE email = ? ORDER BY id", [email],
  );
  assert.equal(rows.length, 2);
  for (const row of rows) {
    assert.equal(row.name, data.name);
    assert.equal(row.phone, data.phone);
    assert.equal(row.vehicle_identification, data.vehicle_identification);
    assert.ok(row.date_time);
  }
  assert.equal(rows[0].instructions, "");
  assert.equal(rows[1].instructions, instructions);
  console.log("Legacy insert passed: authentication, missing fields, form encodings, stored values, and default timestamp.");
} finally {
  await client.execute("DELETE FROM app_data WHERE email = ?", [email]);
  await client.end();
}
