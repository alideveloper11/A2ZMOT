import assert from "node:assert/strict";
import { matchesRequestOrigin } from "../lib/admin/request-origin.mjs";

const production = "https://portal.example.invalid";
for (const local of ["http://localhost:3000", "http://localhost:3001", "http://127.0.0.1:3001", "http://192.168.1.10:3000"]) {
  assert.equal(matchesRequestOrigin(local, local, production, true), true);
  assert.equal(matchesRequestOrigin(production, local, production, true), false);
  assert.equal(matchesRequestOrigin("https://untrusted.example.invalid", local, production, true), false);
}
assert.equal(matchesRequestOrigin(production, "http://localhost:3000", production + "/", false), true);
assert.equal(matchesRequestOrigin("http://localhost:3000", "http://localhost:3000", production, false), false);
assert.equal(matchesRequestOrigin(production, production, "", false), true);
for (const supplied of [null, "", "null", production + "/", production + ".untrusted.example.invalid", "https://untrusted.example.invalid"]) {
  assert.equal(matchesRequestOrigin(supplied, production, production, false), false);
}
for (const configured of ["invalid", production + "/other", production + "?query=1", production + "#fragment", "https://user:pass@portal.example.invalid", "file:///etc/passwd"]) {
  assert.equal(matchesRequestOrigin(production, production, configured, false), false);
}
console.log("Origin checks passed: local development URLs, production domain, trailing slash configuration, missing origins, and cross-origin rejection.");
