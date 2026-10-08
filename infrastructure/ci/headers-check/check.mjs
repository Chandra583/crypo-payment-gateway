#!/usr/bin/env node
/**
 * Gate 5 — headers/CSP integration test (05-lld §2.4.5; RULES.md §4.15).
 *
 * §2.4.5 asks for an "integration test [that] asserts CSP (nonce-based, no
 * `unsafe-inline` script), HSTS, `frame-ancestors 'none'`, COOP, and cookie
 * attributes on every response." So this boots each app and asserts against
 * LIVE responses across several paths — a config-file check would not catch a
 * header lost to middleware, a rewrite, or a 404 path.
 *
 * WHAT IS AND IS NOT ASSERTED TODAY — read before trusting a green run.
 *   ✔ HSTS, enforcing CSP with frame-ancestors 'none', Report-Only full policy,
 *     COOP, X-Content-Type-Options, Referrer-Policy, no X-Powered-By.
 *   ✔ 'unsafe-inline' absent from BOTH CSP headers. This is the §4.15 clause
 *     that matters most and it is enforced now.
 *   ✖ The NONCE. §4.15 pins a nonce-based CSP, but a Next App Router page emits
 *     inline <script> tags for the RSC flight payload, so a nonce needs
 *     per-request middleware that lands with real pages (P4/P5). Until then the
 *     enforcing CSP omits script-src and the full strict policy rides
 *     Report-Only. TODO(P4/P5): assert a nonce is present and varies per
 *     response, then flip Report-Only to enforcing.
 *   ✖ Cookie attributes (§4.5: __Host- prefix, HttpOnly, Secure, SameSite=Lax).
 *     There is no auth surface yet — no response sets a cookie. TODO(P5.T1):
 *     assert them once sessions exist. assertNoInsecureCookies() below already
 *     fails any cookie that appears without them, so a careless Set-Cookie
 *     cannot slip in unnoticed in the meantime.
 *
 * Usage:  node check.mjs [--json]
 * Exit 0 = all assertions pass. 1 = failures. 2 = could not start an app.
 */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

/** The apps that serve payer- or merchant-facing HTML (RULES.md §4.15). */
export const APPS = [
  { name: 'checkout', dir: 'frontend/checkout', port: 3101 },
  { name: 'dashboard', dir: 'frontend/dashboard', port: 3102 },
  { name: 'admin', dir: 'frontend/admin', port: 3103 },
];

/** Several paths, because §2.4.5 says "on every response" — not just "/". */
export const PATHS = ['/', '/v1/health', '/this-path-does-not-exist'];

const REQUIRED = [
  {
    header: 'strict-transport-security',
    test: (v) => /max-age=(\d+)/.test(v) && Number(/max-age=(\d+)/.exec(v)[1]) >= 31536000,
    why: 'HSTS must be present with max-age >= 1 year (§2.4.5)',
  },
  {
    header: 'content-security-policy',
    test: (v) => /frame-ancestors\s+'none'/.test(v),
    why: "enforcing CSP must carry frame-ancestors 'none' (§2.4.5; checkout embedding is a phase-2 decision, GD-51)",
  },
  {
    header: 'content-security-policy',
    test: (v) => /base-uri\s+'none'/.test(v),
    why: "base-uri 'none' prevents <base> tag hijacking of every relative URL",
  },
  {
    header: 'content-security-policy',
    test: (v) => /object-src\s+'none'/.test(v),
    why: "object-src 'none' removes the plugin attack surface",
  },
  {
    header: 'content-security-policy-report-only',
    test: (v) => /default-src\s+'self'/.test(v) && /script-src\s+'self'/.test(v),
    why: 'the full strict policy must ship Report-Only until the nonce middleware lands, so violations are visible now',
  },
  {
    header: 'cross-origin-opener-policy',
    test: (v) => v.trim() === 'same-origin',
    why: 'COOP must be same-origin (§2.4.5)',
  },
  {
    header: 'x-content-type-options',
    test: (v) => v.trim() === 'nosniff',
    why: 'nosniff prevents MIME confusion on any served asset',
  },
  {
    header: 'referrer-policy',
    test: (v) => /no-referrer/.test(v),
    why: 'a payment URL must not leak to third parties via Referer',
  },
];

/**
 * Lower-case every key once. HTTP header names are case-insensitive (RFC 9110
 * §5.1); Node's fetch happens to hand them back lower-cased, but a proxy-shaped
 * object or a different runner may not, and a lookup that silently misses would
 * report a required header as "missing" — or worse, miss an unsafe-inline.
 */
function normalise(headers) {
  return Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
}

/** Pure, so the tests can drive it without booting anything. */
export function assertHeaders(rawHeaders, { app, path }) {
  const headers = normalise(rawHeaders);
  const failures = [];
  const get = (h) => headers[h.toLowerCase()] ?? null;

  for (const { header, test, why } of REQUIRED) {
    const v = get(header);
    if (v === null) {
      failures.push({ app, path, header, problem: 'missing', why });
      continue;
    }
    if (!test(v)) {
      failures.push({ app, path, header, problem: `present but failed its check: ${v}`, why });
    }
  }

  // §4.15: "no `unsafe-inline` script". Must hold in BOTH CSP headers — a
  // Report-Only policy carrying unsafe-inline would normalise it before the
  // nonce switch and quietly defeat the point.
  for (const h of ['content-security-policy', 'content-security-policy-report-only']) {
    const v = get(h);
    if (v && /unsafe-inline/i.test(v)) {
      failures.push({
        app,
        path,
        header: h,
        problem: "contains 'unsafe-inline'",
        why: 'RULES.md §4.15 forbids unsafe-inline script outright; use a nonce',
      });
    }
    if (v && /unsafe-eval/i.test(v)) {
      failures.push({
        app,
        path,
        header: h,
        problem: "contains 'unsafe-eval'",
        why: 'unsafe-eval re-opens the injection surface CSP exists to close',
      });
    }
  }

  // Framework fingerprinting — small, free, and poweredByHeader:false sets it.
  if (get('x-powered-by') !== null) {
    failures.push({
      app,
      path,
      header: 'x-powered-by',
      problem: 'present',
      why: 'do not advertise the framework; set poweredByHeader: false',
    });
  }

  failures.push(...assertNoInsecureCookies(headers, { app, path }));
  return failures;
}

/**
 * No response should set a cookie yet. If one appears before P5.T1 wires
 * sessions, it must still satisfy §4.5 rather than wait for the gate to be
 * extended — that is how an insecure cookie ships unnoticed.
 */
export function assertNoInsecureCookies(rawHeaders, { app, path }) {
  const headers = normalise(rawHeaders);
  const raw = headers['set-cookie'];
  if (!raw) return [];
  const cookies = Array.isArray(raw) ? raw : [raw];
  const out = [];
  for (const c of cookies) {
    const name = c.split('=')[0];
    const need = [
      ['HttpOnly', /;\s*HttpOnly/i],
      ['Secure', /;\s*Secure/i],
      ['SameSite=Lax', /;\s*SameSite=Lax/i],
    ];
    for (const [label, re] of need) {
      if (!re.test(c)) {
        out.push({
          app,
          path,
          header: 'set-cookie',
          problem: `cookie ${name} lacks ${label}`,
          why: 'RULES.md §4.5: server-side sessions, __Host- prefix, HttpOnly Secure SameSite=Lax',
        });
      }
    }
    if (!name.startsWith('__Host-')) {
      out.push({
        app,
        path,
        header: 'set-cookie',
        problem: `cookie ${name} lacks the __Host- prefix`,
        why: 'RULES.md §4.5 pins __Host- so the cookie is origin-locked',
      });
    }
  }
  return out;
}

async function waitForPort(port, timeoutMs = 60000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      await fetch(`http://127.0.0.1:${port}/`, { redirect: 'manual' });
      return true;
    } catch {
      await sleep(400);
    }
  }
  return false;
}

async function checkApp(app) {
  const child = spawn('npx', ['next', 'start', '--port', String(app.port)], {
    cwd: app.dir,
    stdio: 'ignore',
    detached: true,
  });
  try {
    if (!(await waitForPort(app.port))) {
      return {
        app: app.name,
        error: `did not start on :${app.port} — was it built?`,
        failures: [],
      };
    }
    const failures = [];
    for (const path of PATHS) {
      const res = await fetch(`http://127.0.0.1:${app.port}${path}`, { redirect: 'manual' });
      const headers = Object.fromEntries([...res.headers.entries()]);
      failures.push(...assertHeaders(headers, { app: app.name, path }));
    }
    return { app: app.name, failures, pathsChecked: PATHS.length };
  } finally {
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch {
      /* already gone */
    }
  }
}

async function main(argv) {
  const json = argv.includes('--json');
  const results = [];
  for (const app of APPS) results.push(await checkApp(app));

  const failures = results.flatMap((r) => r.failures);
  const errored = results.filter((r) => r.error);

  if (json) {
    console.log(JSON.stringify({ results }, null, 2));
  } else {
    for (const r of results) {
      if (r.error) {
        console.error(`✗ ${r.app}: ${r.error}`);
        continue;
      }
      const mark = r.failures.length === 0 ? '✓' : '✗';
      console.log(`${mark} ${r.app} — ${r.pathsChecked} paths, ${r.failures.length} failure(s)`);
      for (const f of r.failures) {
        console.log(`    ${f.path} [${f.header}] ${f.problem}`);
        console.log(`        ${f.why}`);
      }
    }
  }

  if (errored.length > 0) return 2;
  if (failures.length > 0) {
    if (!json) {
      console.error(
        `\n${failures.length} assertion failure(s) — gate 5 FAILS. Do not relax an assertion ` +
          `to get green (RULES.md §4.4, §10.4 / A.3 R4): fix the header.`,
      );
    }
    return 1;
  }
  if (!json) console.log('gate 5 PASS — security headers correct on every checked response.');
  return 0;
}

if (process.argv[1] && process.argv[1].endsWith('check.mjs')) {
  main(process.argv.slice(2)).then((c) => process.exit(c));
}
