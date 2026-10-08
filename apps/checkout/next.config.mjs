/** @type {import('next').NextConfig} */

/**
 * Security headers — RULES.md §4.15 / 05-lld §2.4 gate 5, landed at P1.T4.S1.
 *
 * WHY THE CSP IS SPLIT IN TWO. §4.15 pins a **nonce-based** CSP with no
 * 'unsafe-inline' script. Measured on this skeleton: a Next App Router page
 * emits 6 inline <script> tags carrying the RSC flight payload
 * (self.__next_f.push(...)). So:
 *   - `script-src 'self'` (or any default-src) BLOCKS hydration — the app breaks.
 *   - `'unsafe-inline'` is forbidden outright by §4.15.
 *   - A nonce or hash is the only compliant option, and a nonce needs
 *     per-request middleware — which is why §4.15 says "nonce-based".
 *
 * Until that middleware lands with real pages (P4/P5), we ship:
 *   1. An ENFORCING CSP with only the directives that do not touch script.
 *      frame-ancestors 'none' is the clickjacking control §4.15 names, and it
 *      is genuinely enforced today — note X-Frame-Options is NOT a substitute
 *      because it cannot express 'none' portably.
 *   2. A REPORT-ONLY CSP carrying the full strict policy, so violations are
 *      visible now and the policy is pre-validated for the nonce switch.
 * Neither header contains 'unsafe-inline'. CI gate 5 asserts that.
 *
 * TODO(P4/P5): add per-request nonce middleware, move the Report-Only policy
 * to enforcing with 'nonce-<value>' on script-src, and extend gate 5 to assert
 * the nonce is present and changes between responses.
 *
 * Cookie attributes (§4.5: __Host- prefix, HttpOnly, Secure, SameSite=Lax) are
 * asserted by gate 5 only once sessions exist — there is no auth surface yet.
 */
const securityHeaders = [
  // HSTS — 2 years, subdomains, preload-eligible.
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
  {
    key: 'Content-Security-Policy',
    value: "frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
  },
  {
    key: 'Content-Security-Policy-Report-Only',
    value:
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
  },
  // COOP — isolates the browsing context group (§4.15).
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
  // Belt-and-braces for pre-CSP user agents; frame-ancestors is authoritative.
  { key: 'X-Frame-Options', value: 'DENY' },
];

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false, // do not advertise the framework
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
