/**
 * Contract-test rig (P1.T7.S2; RULES.md §8.6; DESIGN III.4 L1).
 *
 * 1. Vocabulary: every closed enum in openapi.yaml equals @gateway/shared's
 *    list, so the wire contract and the code vocabulary cannot drift.
 * 2. Golden pairs: each ../golden/*.json names an operationId plus a request
 *    and a response; the request body is validated against the operation's
 *    requestBody schema and the response body against the response schema for
 *    its status — "both ways". Negative goldens (`expect_invalid`) prove the
 *    validator rejects a deliberately bad body (§8.11-style blocking proof).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import Ajv2020, { type ValidateFunction } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { parse } from 'yaml';
import {
  API_KEY_SCOPES,
  MAINNET_CHAIN_KEYS,
  PAYMENT_STATES,
  PAYMENT_STATUS,
  PAYOUT_STATES,
  PAYOUT_STATUS,
  PROBLEM_CATALOG,
  PROBLEM_SLUGS,
  WEBHOOK_EVENTS,
} from '@gateway/shared';
import { describe, expect, it } from 'vitest';
import { API_VERSION } from './index.js';

type Json = Record<string, unknown>;
// Resolved from this file, not the cwd, so the test runs the same from any
// directory (this package compiles to CommonJS, hence __dirname).
const root = resolve(__dirname, '..');
const spec = parse(readFileSync(resolve(root, 'openapi.yaml'), 'utf8')) as Json;
const components = spec['components'] as Json;
const schemas = components['schemas'] as Record<string, Json>;
const paths = spec['paths'] as Record<string, Record<string, Json>>;

// OpenAPI 3.1 schemas are JSON Schema 2020-12. The whole document is registered
// under one id so `#/components/schemas/X` refs resolve; strict mode is off
// because OpenAPI keywords (`example`, `x-*`, `discriminator`) are not schema
// keywords. Formats come from ajv-formats (date-time, uri, email, date).
const SPEC_ID = 'gateway-openapi';
const ajv = new Ajv2020({ strict: false, allErrors: true, allowUnionTypes: true });
addFormats(ajv);
ajv.addSchema(spec, SPEC_ID);

function validatorFor(ref: string): ValidateFunction {
  return ajv.compile({ $ref: `${SPEC_ID}${ref}` });
}

function enumOf(name: string): unknown[] {
  const s = schemas[name];
  if (!s) throw new Error(`schema ${name} missing`);
  return s['enum'] as unknown[];
}

describe('openapi.yaml — document shape', () => {
  it('is OpenAPI 3.1 at the pinned api_version', () => {
    expect(spec['openapi']).toBe('3.1.0');
    expect((spec['info'] as Json)['version']).toBe(API_VERSION);
    expect((spec['info'] as Json)['x-api-version']).toBe(API_VERSION);
  });

  it('every path is under /v1 and every operation has a unique operationId', () => {
    const ids = new Set<string>();
    for (const [p, item] of Object.entries(paths)) {
      expect(p.startsWith('/v1/')).toBe(true);
      for (const [method, op] of Object.entries(item)) {
        if (method === 'parameters') continue;
        const id = op['operationId'] as string;
        expect(id, `${method.toUpperCase()} ${p}`).toBeTruthy();
        expect(ids.has(id)).toBe(false);
        ids.add(id);
      }
    }
    expect(ids.size).toBeGreaterThanOrEqual(41);
  });
});

describe('openapi.yaml — vocabulary equals @gateway/shared', () => {
  it('PaymentStatus is the closed charter §2.7 list, in order', () => {
    expect(enumOf('PaymentStatus')).toEqual([...PAYMENT_STATES]);
  });

  it('PaymentStatusCode carries the frozen codes with 8–9 reserved', () => {
    expect(enumOf('PaymentStatusCode')).toEqual(PAYMENT_STATES.map((s) => PAYMENT_STATUS[s].code));
  });

  it('Chain is the 7 mainnet slugs (CR-02a)', () => {
    expect(enumOf('Chain')).toEqual([...MAINNET_CHAIN_KEYS]);
  });

  it('EventType is the closed 13-event catalog (charter §2.9)', () => {
    expect(enumOf('EventType')).toEqual([...WEBHOOK_EVENTS]);
  });

  it('PayoutStatus and codes match the Phase-2 vocabulary', () => {
    expect(enumOf('PayoutStatus')).toEqual([...PAYOUT_STATES]);
    expect(enumOf('PayoutStatusCode')).toEqual(PAYOUT_STATES.map((s) => PAYOUT_STATUS[s].code));
  });

  it('Scope is the CR-10 set', () => {
    expect(enumOf('Scope')).toEqual([...API_KEY_SCOPES]);
  });

  it('x-problem-slugs is exactly the 20-slug catalog with its statuses, and Problem.type enumerates the same slugs', () => {
    const catalog = spec['x-problem-slugs'] as Record<string, number>;
    expect(Object.keys(catalog)).toEqual([...PROBLEM_SLUGS]);
    expect(catalog).toEqual(
      Object.fromEntries(PROBLEM_SLUGS.map((s) => [s, PROBLEM_CATALOG[s].status])),
    );
    const pattern = ((schemas['Problem'] as Json)['properties'] as Json)['type'] as Json;
    const inPattern = /\((.*)\)\$'?$/.exec(String(pattern['pattern']))?.[1]?.split('|') ?? [];
    expect(inPattern).toEqual([...PROBLEM_SLUGS]);
  });

  it('every shared response is problem+json over the Problem schema', () => {
    const responses = components['responses'] as Record<string, Json>;
    for (const [name, r] of Object.entries(responses)) {
      const content = r['content'] as Json;
      expect(Object.keys(content), name).toEqual(['application/problem+json']);
      expect(((content['application/problem+json'] as Json)['schema'] as Json)['$ref']).toBe(
        '#/components/schemas/Problem',
      );
    }
  });
});

// ── every operation: a second layer under the Spectral rules ─────────────────
// Spectral is the gate; these walk the whole spec in the unit lane too, so a
// rule that stops firing (P1.T7 review: three rules skipped absent fields) is
// still caught.
const METHODS = ['get', 'post', 'patch', 'put', 'delete', 'head', 'options', 'trace'];
const operations = Object.entries(paths).flatMap(([path, item]) =>
  METHODS.filter((m) => item[m] !== undefined).map((method) => ({
    path,
    method,
    op: item[method] as Json,
  })),
);
const where = (o: { path: string; method: string }) => `${o.method.toUpperCase()} ${o.path}`;

describe('openapi.yaml — every operation', () => {
  it('declares an allowed x-scope (03-lld §1.6; CR-10)', () => {
    const allowed = [...API_KEY_SCOPES, 'per-event'];
    for (const o of operations) expect(allowed, where(o)).toContain(o.op['x-scope']);
  });

  it('routes every 4xx/5xx to a shared problem response and has no `default` response', () => {
    for (const o of operations) {
      const responses = o.op['responses'] as Record<string, Json>;
      expect(Object.keys(responses), where(o)).not.toContain('default');
      for (const [code, r] of Object.entries(responses)) {
        if (Number(code[0]) < 4) continue;
        expect(r['$ref'], `${where(o)} ${code}`).toMatch(/^#\/components\/responses\//);
      }
    }
  });

  it('every POST that accepts Idempotency-Key declares 400, 409 and Idempotency-Replayed on its 2xx', () => {
    for (const o of operations.filter((x) => x.method === 'post')) {
      const params = ((o.op['parameters'] as Json[] | undefined) ?? []).map(
        (p) => (p['$ref'] as string | undefined) ?? (p['name'] as string),
      );
      if (!params.some((p) => /Idempotency/.test(p))) continue;
      const responses = o.op['responses'] as Record<string, Json>;
      expect(Object.keys(responses), where(o)).toEqual(expect.arrayContaining(['400', '409']));
      for (const [code, r] of Object.entries(responses)) {
        if (!code.startsWith('2')) continue;
        const headers = (r['headers'] as Json | undefined) ?? {};
        expect(Object.keys(headers), `${where(o)} ${code}`).toContain('Idempotency-Replayed');
      }
    }
  });
});

// ── golden pairs ─────────────────────────────────────────────────────────────
interface Golden {
  readonly name: string;
  readonly operationId: string;
  readonly request?: { readonly body?: unknown; readonly expect_invalid?: boolean };
  readonly response: {
    readonly status: number;
    readonly body?: unknown;
    readonly expect_invalid?: boolean;
  };
}

function findOperation(operationId: string): { path: string; method: string; op: Json } {
  for (const [path, item] of Object.entries(paths)) {
    for (const [method, op] of Object.entries(item)) {
      if (method !== 'parameters' && op['operationId'] === operationId) {
        return { path, method, op: op };
      }
    }
  }
  throw new Error(`operationId ${operationId} not in openapi.yaml`);
}

function refOf(node: Json | undefined): string | undefined {
  return node === undefined ? undefined : (node['$ref'] as string | undefined);
}

function requestSchemaRef(op: Json): string | undefined {
  const rb = op['requestBody'] as Json | undefined;
  const content = rb?.['content'] as Json | undefined;
  return refOf(
    ((content?.['application/json'] as Json | undefined)?.['schema'] as Json | undefined) ??
      undefined,
  );
}

function responseSchemaRef(op: Json, status: number): string {
  const responses = op['responses'] as Record<string, Json>;
  let r = responses[String(status)];
  if (!r) throw new Error(`no ${status} response declared`);
  if (r['$ref']) {
    const name = (r['$ref'] as string).replace('#/components/responses/', '');
    const shared = (components['responses'] as Record<string, Json>)[name];
    if (!shared) throw new Error(`shared response ${name} missing`);
    r = shared;
  }
  const content = r['content'] as Json;
  const media = (content['application/json'] ?? content['application/problem+json']) as Json;
  return refOf(media['schema'] as Json) as string;
}

const goldenDir = resolve(root, 'golden');
const goldens = readdirSync(goldenDir)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(readFileSync(resolve(goldenDir, f), 'utf8')) as Golden);

describe('golden request/response pairs validate both ways against openapi.yaml', () => {
  it('seeds the first endpoints (at least create, retrieve, list, a problem and the simulator)', () => {
    const ids = new Set(goldens.map((g) => g.operationId));
    for (const id of ['createPayment', 'getPayment', 'listPayments', 'simulatePayment'])
      expect(ids.has(id)).toBe(true);
    expect(goldens.some((g) => g.response.status >= 400)).toBe(true);
    expect(goldens.some((g) => g.request?.expect_invalid || g.response.expect_invalid)).toBe(true);
  });

  for (const g of goldens) {
    describe(g.name, () => {
      const { op } = findOperation(g.operationId);

      if (g.request?.body !== undefined) {
        it(`request body ${g.request.expect_invalid ? 'is REJECTED' : 'validates'} against the requestBody schema`, () => {
          const ref = requestSchemaRef(op);
          expect(ref, 'operation declares a JSON request body').toBeTruthy();
          const validate = validatorFor(ref as string);
          const ok = validate(g.request?.body);
          if (g.request?.expect_invalid) expect(ok).toBe(false);
          else expect(ok, JSON.stringify(validate.errors, null, 2)).toBe(true);
        });
      }

      if (g.response.status >= 400 && !g.response.expect_invalid) {
        it('the problem status is the catalog status of its slug (P-02)', () => {
          const type = (g.response.body as Json | undefined)?.['type'];
          const slug = typeof type === 'string' ? type.split('/').pop() : undefined;
          expect(PROBLEM_SLUGS as readonly (string | undefined)[]).toContain(slug);
          expect(g.response.status).toBe(
            PROBLEM_CATALOG[slug as (typeof PROBLEM_SLUGS)[number]].status,
          );
        });
      }

      if (g.response.body !== undefined) {
        it(`response ${g.response.status} ${g.response.expect_invalid ? 'is REJECTED' : 'validates'} against the declared response schema`, () => {
          const validate = validatorFor(responseSchemaRef(op, g.response.status));
          const ok = validate(g.response.body);
          if (g.response.expect_invalid) expect(ok).toBe(false);
          else expect(ok, JSON.stringify(validate.errors, null, 2)).toBe(true);
        });
      }
    });
  }
});
