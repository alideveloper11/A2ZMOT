import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import ts from "typescript";
import { matchesRequestOrigin } from "../lib/admin/request-origin.mjs";

// Exercise the real route and response helpers with isolated auth/database
// dependencies. This test never connects to or deletes from a real database.
function loadTypeScript(source, dependencies) {
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  vm.runInNewContext(compiled.outputText, {
    exports, Response, process: { env: { NODE_ENV: "production" } },
    require(name) {
      assert.ok(Object.hasOwn(dependencies, name), `Unexpected dependency: ${name}`);
      return dependencies[name];
    },
  });
  return exports;
}

const origin = "https://portal.example.invalid";
const http = loadTypeScript(await readFile(new URL("../lib/admin/http.ts", import.meta.url), "utf8"), {
  "@/lib/server-config": { serverConfig: { adminOrigin: origin } },
  "server-only": {},
  "./request-origin.mjs": { matchesRequestOrigin },
});
let user = null;
let affectedRows = 3;
let databaseError = false;
const queries = [];
const errors = [];
const { DELETE } = loadTypeScript(await readFile(new URL("../app/api/android/enquiries/route.ts", import.meta.url), "utf8"), {
  "@/lib/admin/http": http,
  "@/lib/admin/auth": { getAdminUser: async () => user },
  "@/lib/enquiries/db": {
    getEnquiryPool: () => ({
      execute: async sql => {
        queries.push(sql);
        if (databaseError) throw new Error("Private database error details");
        return [{ affectedRows }];
      },
    }),
  },
  "@/lib/server-errors": { reportServerError: (...args) => errors.push(args) },
});

function request(suppliedOrigin = origin) {
  return {
    headers: new Headers(suppliedOrigin ? { Origin: suppliedOrigin } : {}),
    nextUrl: new URL(`${origin}/api/android/enquiries`),
  };
}

assert.equal((await DELETE(request())).status, 401, "Signed-out users cannot clear enquiries");
user = { username: "test-admin" };
for (const suppliedOrigin of [null, "null", "https://untrusted.example.invalid"]) {
  assert.equal((await DELETE(request(suppliedOrigin))).status, 403, "Missing or foreign origins cannot clear enquiries");
}
assert.equal(queries.length, 0, "Rejected requests must never execute deletion");

let response = await DELETE(request());
assert.equal(response.status, 200);
assert.match(response.headers.get("cache-control"), /no-store/);
assert.deepEqual(await response.json(), { success: true, deletedCount: 3 });
assert.deepEqual(queries, ["DELETE FROM app_data"], "Clear must delete all Android records, leaving website enquiries and users untouched");

affectedRows = 0;
response = await DELETE(request());
assert.equal(response.status, 200, "Clearing an empty table is safe to retry");
assert.deepEqual(await response.json(), { success: true, deletedCount: 0 });

databaseError = true;
response = await DELETE(request());
assert.equal(response.status, 503);
assert.match(response.headers.get("cache-control"), /no-store/);
assert.deepEqual(await response.json(), { error: "Unable to clear enquiries. Please try again later." });
assert.equal(errors.length, 1, "Database failures should be logged on the server");

console.log("Android clear checks passed: authentication, origin protection, delete scope/count, empty-table retry and database failure handling. No real database was used.");
