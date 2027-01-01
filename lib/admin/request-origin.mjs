/** Development follows the current app URL; production pins the configured origin. */
export function matchesRequestOrigin(supplied, requestOrigin, configuredOrigin, development) {
  if (!supplied) return false;
  try {
    const expected = new URL(development ? requestOrigin : configuredOrigin || requestOrigin);
    if (!["http:", "https:"].includes(expected.protocol) || expected.username || expected.password
      || expected.pathname !== "/" || expected.search || expected.hash) return false;
    return supplied === expected.origin;
  } catch { return false; }
}
