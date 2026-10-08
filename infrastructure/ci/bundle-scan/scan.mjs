#!/usr/bin/env node
/**
 * Post-build client-bundle scanner — CI gate 4 (05-lld §2.4.4; DoD 16).
 *
 * This is a deliverable we write, not a vendored tool (01-stack A.1). It exists
 * because of the Cryptrum E13/C10 finding: that platform shipped
 * REACT_APP_SECRET_KEY in its public bundle, where it directly keyed the app's
 * AES helpers. The teardown's verdict — "client-held constants are public"
 * (T §13 Avoid) — is the whole reason this gate blocks merges rather than
 * warning. See docs/design/teardown/synthesis-final.md.
 *
 * §2.4.4 defines three fail conditions:
 *   (a) any env var outside the NEXT_PUBLIC_ allowlist (allowlist reviewed in PR)
 *   (b) known secret formats (AWS keys, pk_live_/secret patterns, PEM blocks)
 *   (c) high-entropy string anomalies above threshold
 *
 * SCOPE — measured, not assumed. It walks `.next/static/**` only, never
 * `.next/server/**`. At P1.T1 the measurement was: static = 15 js files with
 * ZERO process.env references; server = 18 js files with 14, every one a Next
 * framework internal (__NEXT_BUILD_ID, NEXT_OTEL_*, NEXT_PRIVATE_*,
 * NEXT_SERVER_ACTIONS_ENCRYPTION_KEY, PORT, VERCEL). Server chunks never reach
 * a browser, so scanning them would fail every build on framework noise and
 * train reviewers to ignore this gate. §2.4.4 says "client artifact"; static/
 * is what that means.
 *
 * Usage:  node scan.mjs <app-dir> [<app-dir>...] [--json] [--entropy-threshold N]
 * Exit 0 = clean. Exit 1 = findings (blocks the merge). Exit 2 = usage/IO error.
 */
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));

/** Files worth reading. CSS can carry url() payloads and inlined data URIs. */
const SCANNED_EXT = new Set(['.js', '.mjs', '.css', '.json', '.map']);

/**
 * (b) Known credential shapes. Deliberately specific: a generic "looks like a
 * token" rule belongs in (c), where the entropy threshold and the exclusion
 * list make it tunable. Anything here is a hard, unambiguous finding.
 */
export const SECRET_PATTERNS = [
  { id: 'aws-access-key-id', re: /\b(?:AKIA|ASIA|AGPA|AIDA|AROA|ANPA|ANVA)[0-9A-Z]{16}\b/g },
  { id: 'gateway-live-public-key', re: /\bpk_live_[0-9A-HJKMNP-TV-Z]{26}\b/g },
  { id: 'gateway-api-secret', re: /\bsk_(?:live|test)_[A-Za-z0-9_-]{20,}/g },
  { id: 'gateway-webhook-secret', re: /\bwhsec_[A-Za-z0-9_-]{20,}/g },
  { id: 'pem-private-key-block', re: /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/g },
  { id: 'openssh-private-key', re: /-----BEGIN OPENSSH PRIVATE KEY-----/g },
  { id: 'google-api-key', re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { id: 'slack-token', re: /\bxox[abprs]-[0-9A-Za-z-]{10,}/g },
  { id: 'github-token', re: /\bgh[pousr]_[0-9A-Za-z]{36,}\b/g },
  { id: 'jwt', re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g },
  { id: 'private-key-hex-32b', re: /\b(?:0x)?[0-9a-fA-F]{64}\b/g },
  { id: 'bip39-style-mnemonic', re: /\b(?:[a-z]{3,8}\s+){11,23}[a-z]{3,8}\b/g },
];

/** (a) Any process.env read surviving into a client chunk. */
const ENV_READ = /process\s*\.\s*env\s*\.\s*([A-Za-z_$][A-Za-z0-9_$]*)/g;
const ENV_READ_BRACKET = /process\s*\.\s*env\s*\[\s*["'`]([^"'`]+)["'`]\s*\]/g;

/**
 * (c) Entropy candidates: long, unbroken, credential-shaped runs. Narrow on
 * purpose — minified JS is full of short high-entropy identifiers, and a rule
 * that flags those is a rule nobody will keep.
 */
const ENTROPY_CANDIDATE = /\b[A-Za-z0-9+/_-]{32,200}={0,2}\b/g;

/** Shannon entropy in bits per character. */
export function shannonEntropy(s) {
  const freq = new Map();
  for (const ch of s) freq.set(ch, (freq.get(ch) ?? 0) + 1);
  let h = 0;
  for (const n of freq.values()) {
    const p = n / s.length;
    h -= p * Math.log2(p);
  }
  return h;
}

/**
 * Benign high-entropy shapes that legitimately appear in a built bundle.
 * Each entry needs a reason — an unexplained exclusion is how this gate rots.
 */
export const ENTROPY_EXCLUSIONS = [
  { id: 'webpack-chunk-hash', re: /^[0-9a-f]{16,32}$/, why: 'webpack/Next content hash' },
  {
    id: 'base64-font-or-image',
    re: /^(?:d09GMg|AAAAA|iVBORw|R0lGOD|\/9j\/4|PHN2Zy)/,
    why: 'inlined woff2/png/gif/jpeg/svg data URI payload',
  },
  { id: 'css-sourcemap-marker', re: /^sourceMappingURL/, why: 'source-map comment' },
  {
    id: 'long-identifier-run',
    re: /^[a-z]+(?:[A-Z][a-z]+){6,}$/,
    why: 'camelCase identifier chain from minification',
  },
];

function isExcluded(token) {
  return ENTROPY_EXCLUSIONS.find((e) => e.re.test(token)) ?? null;
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (SCANNED_EXT.has(extname(p))) out.push(p);
  }
  return out;
}

export function loadAllowlist(path = join(HERE, 'allowlist.json')) {
  if (!existsSync(path)) return { publicEnvVars: [], entropyAllow: [] };
  const raw = JSON.parse(readFileSync(path, 'utf8'));
  return {
    publicEnvVars: raw.publicEnvVars ?? [],
    entropyAllow: raw.entropyAllow ?? [],
  };
}

/** Scan one already-read file body. Exported so tests can drive it directly. */
export function scanContent(body, { allowlist, entropyThreshold, label }) {
  const findings = [];

  // ---- (a) env vars outside the reviewed NEXT_PUBLIC_ allowlist ----
  for (const re of [ENV_READ, ENV_READ_BRACKET]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(body)) !== null) {
      const name = m[1];
      if (allowlist.publicEnvVars.includes(name)) continue;
      findings.push({
        rule: 'a-env-var',
        detail: `process.env.${name}`,
        why: name.startsWith('NEXT_PUBLIC_')
          ? 'NEXT_PUBLIC_ prefix is not sufficient — the var must also be on the reviewed allowlist (§2.4.4a)'
          : 'non-public env var read surviving into a client chunk',
        label,
      });
    }
  }

  // ---- (b) known secret formats ----
  for (const { id, re } of SECRET_PATTERNS) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(body)) !== null) {
      findings.push({
        rule: 'b-secret-format',
        detail: `${id}: ${m[0].slice(0, 12)}…`, // never echo a full candidate secret
        why: 'matches a known credential format',
        label,
      });
    }
  }

  // ---- (c) high-entropy anomalies ----
  ENTROPY_CANDIDATE.lastIndex = 0;
  let m;
  while ((m = ENTROPY_CANDIDATE.exec(body)) !== null) {
    const token = m[0];
    if (allowlist.entropyAllow.includes(token)) continue;
    const ex = isExcluded(token);
    if (ex) continue;
    const h = shannonEntropy(token);
    if (h >= entropyThreshold) {
      findings.push({
        rule: 'c-entropy',
        detail: `${token.slice(0, 10)}… len=${token.length} entropy=${h.toFixed(2)}`,
        why: `entropy ≥ ${entropyThreshold} bits/char and not on the exclusion list`,
        label,
      });
    }
  }

  return findings;
}

export function scanApp(appDir, opts) {
  const staticDir = join(appDir, '.next', 'static');
  if (!existsSync(staticDir)) {
    return {
      app: appDir,
      error: `no .next/static — run the build first (gate 4 is a POST-BUILD scan)`,
      findings: [],
      filesScanned: 0,
    };
  }
  const files = walk(staticDir);
  const findings = [];
  for (const f of files) {
    const body = readFileSync(f, 'utf8');
    findings.push(...scanContent(body, { ...opts, label: relative(appDir, f) }));
  }
  return { app: appDir, findings, filesScanned: files.length };
}

function main(argv) {
  const json = argv.includes('--json');
  const tIdx = argv.indexOf('--entropy-threshold');
  const entropyThreshold = tIdx >= 0 ? Number(argv[tIdx + 1]) : 4.6;
  const dirs = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--entropy-threshold');

  if (dirs.length === 0) {
    console.error('usage: node scan.mjs <app-dir> [...] [--json] [--entropy-threshold N]');
    return 2;
  }

  const allowlist = loadAllowlist();
  const results = dirs.map((d) => scanApp(d, { allowlist, entropyThreshold }));
  const allFindings = results.flatMap((r) => r.findings);
  const errored = results.filter((r) => r.error);

  if (json) {
    console.log(JSON.stringify({ entropyThreshold, results }, null, 2));
  } else {
    for (const r of results) {
      if (r.error) {
        console.error(`✗ ${r.app}: ${r.error}`);
        continue;
      }
      const status = r.findings.length === 0 ? '✓' : '✗';
      console.log(
        `${status} ${r.app} — ${r.filesScanned} client files, ${r.findings.length} finding(s)`,
      );
      for (const f of r.findings) {
        console.log(`    [${f.rule}] ${f.label}: ${f.detail}`);
        console.log(`        ${f.why}`);
      }
    }
    console.log(
      `\nentropy threshold ${entropyThreshold} bits/char · allowlist: ` +
        `${allowlist.publicEnvVars.length} env var(s), ${allowlist.entropyAllow.length} literal(s)`,
    );
  }

  if (errored.length > 0) return 2;
  if (allFindings.length > 0) {
    if (!json) {
      console.error(
        `\n${allFindings.length} finding(s) — gate 4 FAILS. Do not loosen the threshold or extend ` +
          `the allowlist to get green: a hit here means a credential or a non-public env var is ` +
          `shipping to browsers (RULES.md §4.4, §4.14, §10.4 / A.3 R4).`,
      );
    }
    return 1;
  }
  if (!json) console.log('gate 4 PASS — no client-bundle leaks.');
  return 0;
}

// Only run when invoked directly, so the module stays importable by tests.
if (process.argv[1] && process.argv[1].endsWith('scan.mjs')) {
  process.exit(main(process.argv.slice(2)));
}
