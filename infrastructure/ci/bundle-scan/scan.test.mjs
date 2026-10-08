/**
 * Gate 4's own tests — RULES.md §8.11: "CI gates MUST be proven blocking with
 * deliberately-bad inputs". A gate nobody has watched reject something is a
 * gate nobody should trust.
 *
 * Node 22 built-in runner, zero dependencies:  node --test infrastructure/ci/bundle-scan/
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  scanContent,
  scanApp,
  shannonEntropy,
  SECRET_PATTERNS,
  ENTROPY_EXCLUSIONS,
} from './scan.mjs';

const EMPTY = { publicEnvVars: [], entropyAllow: [] };
const opts = (allowlist = EMPTY, entropyThreshold = 4.6) => ({
  allowlist,
  entropyThreshold,
  label: 'test.js',
});

describe('rule (a) — env vars outside the reviewed allowlist', () => {
  test('catches a non-public env var read', () => {
    const f = scanContent('var x=process.env.DATABASE_URL;', opts());
    assert.equal(f.length, 1);
    assert.equal(f[0].rule, 'a-env-var');
    assert.match(f[0].detail, /DATABASE_URL/);
  });

  test('catches bracket access too', () => {
    const f = scanContent('var x=process.env["AWS_SECRET_ACCESS_KEY"];', opts());
    assert.equal(f.length, 1);
    assert.match(f[0].detail, /AWS_SECRET_ACCESS_KEY/);
  });

  test('a NEXT_PUBLIC_ prefix alone is NOT sufficient — §2.4.4a says the allowlist is reviewed', () => {
    const f = scanContent('var x=process.env.NEXT_PUBLIC_SNEAKY;', opts());
    assert.equal(f.length, 1, 'prefix must not be a free pass');
    assert.match(f[0].why, /not sufficient/);
  });

  test('passes a var that IS on the allowlist', () => {
    const f = scanContent(
      'var x=process.env.NEXT_PUBLIC_API_BASE;',
      opts({ publicEnvVars: ['NEXT_PUBLIC_API_BASE'], entropyAllow: [] }),
    );
    assert.deepEqual(f, []);
  });

  test('tolerates whitespace obfuscation', () => {
    const f = scanContent('process . env . SECRET_TOKEN', opts());
    assert.equal(f.length, 1);
  });
});

// Credential-shaped fixtures are assembled at runtime, never written as
// literals: gate 1 (gitleaks) scans this file too, and the allowlist in
// .gitleaks.toml is exact-value only (RULES.md §4.4 — no gate loosening).
const frag = (...parts) => parts.join('');

describe('rule (b) — known credential formats', () => {
  const cases = [
    ['aws-access-key-id', frag('const k="AKIA', 'IOSFODNN7EXAMPLE";')],
    ['gateway-api-secret', frag('const s="sk_', 'live_EXAMPLEEXAMPLEEXAMPLEEXAMPLEfixture00";')],
    ['gateway-webhook-secret', frag('const w="whsec', '_EXAMPLEEXAMPLEEXAMPLEfixture00";')],
    ['pem-private-key-block', frag('const p="-----BEGIN ', 'RSA PRIVATE KEY-----";')],
    ['openssh-private-key', frag('const p="-----BEGIN ', 'OPENSSH PRIVATE KEY-----";')],
    ['google-api-key', frag('const g="AIza', 'SyA1234567890abcdefghijklmnopqrstuv";')],
    ['github-token', frag('const t="ghp', '_0123456789abcdefghijklmnopqrstuvwxyz";')],
    [
      'private-key-hex-32b',
      frag('const h="0x', '4c0883a69102937d6231471b5dbb6204', 'fe512961708279f2e3a0b5f0c5a1b2c3";'),
    ],
  ];

  for (const [id, body] of cases) {
    test(`catches ${id}`, () => {
      const f = scanContent(body, opts()).filter((x) => x.rule === 'b-secret-format');
      assert.ok(f.length >= 1, `expected ${id} to be caught`);
      assert.ok(
        f.some((x) => x.detail.startsWith(id)),
        `expected rule id ${id}`,
      );
    });
  }

  test('catches a BIP39-shaped mnemonic', () => {
    const body =
      'const m="abandon ability able about above absent absorb abstract absurd abuse access accident";';
    const f = scanContent(body, opts()).filter((x) => x.rule === 'b-secret-format');
    assert.ok(f.some((x) => x.detail.startsWith('bip39-style-mnemonic')));
  });

  test('NEVER echoes a full candidate secret into the log', () => {
    // Synthetic on purpose: the gate's own tests must not add a real-looking
    // credential to the repo, which would widen gate 1's allowlist surface.
    const secret = frag('sk_', 'live_EXAMPLEEXAMPLEEXAMPLEEXAMPLEfixture00');
    const f = scanContent(`const s="${secret}";`, opts());
    for (const finding of f) {
      assert.ok(!finding.detail.includes(secret), 'a CI log must not carry the full secret');
      assert.ok(finding.detail.length < 60);
    }
  });

  test('every declared pattern is a global regex (so exec loops terminate)', () => {
    for (const { id, re } of SECRET_PATTERNS) {
      assert.ok(re.flags.includes('g'), `${id} must be global`);
    }
  });
});

describe('rule (c) — high-entropy anomalies', () => {
  test('catches a long random-looking literal', () => {
    const tok = 'Zm9vYmFyYmF6cXV1eENvcnJlY3RIb3JzZUJhdHRlcnlTdGFwbGVYWVoxMjM0';
    const f = scanContent(`const t="${tok}";`, opts()).filter((x) => x.rule === 'c-entropy');
    assert.ok(f.length >= 1);
    assert.match(f[0].detail, /entropy=/);
  });

  test('does not flag an inlined font payload', () => {
    const tok = 'd09GMgABAAAAAAaAABIAAAAADMwAAAYdAAEAAAAAAAAAAAAAAAAAAAAAAAAA';
    const f = scanContent(`url(data:font/woff2;base64,${tok})`, opts()).filter(
      (x) => x.rule === 'c-entropy',
    );
    assert.deepEqual(f, [], 'base64 font bytes are expected in a bundle');
  });

  test('does not flag a webpack content hash', () => {
    const f = scanContent('"0123456789abcdef0123456789abcdef"', opts()).filter(
      (x) => x.rule === 'c-entropy',
    );
    assert.deepEqual(f, []);
  });

  test('respects an explicit entropyAllow entry', () => {
    const tok = 'Zm9vYmFyYmF6cXV1eENvcnJlY3RIb3JzZUJhdHRlcnlTdGFwbGVYWVoxMjM0';
    const f = scanContent(`const t="${tok}";`, {
      allowlist: { publicEnvVars: [], entropyAllow: [tok] },
      entropyThreshold: 4.6,
      label: 'test.js',
    }).filter((x) => x.rule === 'c-entropy');
    assert.deepEqual(f, []);
  });

  test('threshold is honoured in both directions', () => {
    const tok = 'Zm9vYmFyYmF6cXV1eENvcnJlY3RIb3JzZUJhdHRlcnlTdGFwbGVYWVoxMjM0';
    const body = `const t="${tok}";`;
    assert.ok(scanContent(body, opts(EMPTY, 1.0)).some((x) => x.rule === 'c-entropy'));
    assert.ok(!scanContent(body, opts(EMPTY, 7.9)).some((x) => x.rule === 'c-entropy'));
  });

  test('every exclusion carries a stated reason', () => {
    for (const e of ENTROPY_EXCLUSIONS) {
      assert.ok(e.why && e.why.length > 8, `exclusion ${e.id} needs a reason`);
    }
  });
});

describe('shannonEntropy', () => {
  test('single repeated character has zero entropy', () => {
    assert.equal(shannonEntropy('aaaaaaaa'), 0);
  });
  test('uniform two-symbol string is 1 bit/char', () => {
    assert.equal(shannonEntropy('abab'), 1);
  });
  test('more varied is higher', () => {
    assert.ok(shannonEntropy('abcdefgh') > shannonEntropy('aaaabbbb'));
  });
});

describe('clean input', () => {
  test('a realistic minified chunk produces no findings', () => {
    const body =
      '(self.webpackChunk=self.webpackChunk||[]).push([[123],{456:function(e,t,n){"use strict";' +
      'n.d(t,{Z:function(){return r}});var r=function(){return null}}}]);';
    assert.deepEqual(scanContent(body, opts()), []);
  });
});

describe('scanApp — a skipped build must never look like a pass', () => {
  test('reports an error when .next/static is absent', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gate4-'));
    const r = scanApp(dir, opts());
    assert.match(r.error, /no \.next\/static/);
    assert.equal(r.findings.length, 0);
  });

  test('scans a real static tree and finds a planted leak', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gate4-'));
    mkdirSync(join(dir, '.next', 'static', 'chunks'), { recursive: true });
    writeFileSync(join(dir, '.next', 'static', 'chunks', 'ok.js'), 'var a=1;');
    writeFileSync(
      join(dir, '.next', 'static', 'chunks', 'leak.js'),
      'var k=process.env.STRIPE_SECRET_KEY;',
    );
    const r = scanApp(dir, opts());
    assert.equal(r.error, undefined);
    assert.equal(r.filesScanned, 2);
    assert.equal(r.findings.length, 1);
    assert.equal(r.findings[0].rule, 'a-env-var');
    assert.match(r.findings[0].label, /leak\.js/);
  });
});
