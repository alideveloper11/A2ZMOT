import { randomUUID } from "node:crypto";
import { applyDatabaseMigrations, assertSupportedMysql } from "../database/migrate.mjs";

const lockName = "CONCAT('a2z_setup_', LEFT(SHA2(DATABASE(), 256), 40))";

export async function completeDatabaseSetup(client, { username, password }, hashPassword) {
  await assertSupportedMysql(client);
  const [[lock]] = await client.query(`SELECT GET_LOCK(${lockName}, 0) AS acquired`);
  if (Number(lock.acquired) !== 1) throw new Error("SETUP_BUSY");
  let transaction = false;
  try {
    await applyDatabaseMigrations(client);
    // CREATE IF NOT EXISTS cannot repair an incompatible pre-existing table.
    // Check the columns before creating an account.
    try {
      await client.query("SELECT id, username, password_hash, is_active, created_at, updated_at FROM users LIMIT 0");
      await client.query("SELECT id, type, source, full_name, phone, email, message, details, status, created_at FROM enquiries LIMIT 0");
      await client.query("SELECT id, name, email, phone, vehicle_identification, instructions, date_time FROM app_data LIMIT 0");
    } catch { throw new Error("SCHEMA_INCOMPATIBLE"); }

    await client.beginTransaction();
    transaction = true;
    const [users] = await client.query("SELECT id FROM users LIMIT 1 FOR UPDATE");
    const adminCreated = users.length === 0;
    if (adminCreated) {
      const passwordHash = await hashPassword(password);
      await client.execute("INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)", [randomUUID(), username, passwordHash]);
    }
    await client.commit();
    transaction = false;
    return { adminCreated };
  } catch (error) {
    if (transaction) await client.rollback();
    throw error;
  } finally {
    try { await client.query(`SELECT RELEASE_LOCK(${lockName})`); }
    catch { client.destroy(); }
  }
}
