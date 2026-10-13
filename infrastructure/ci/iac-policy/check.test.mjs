/**
 * iac-policy's own tests (RULES.md §8.11): a gate is only trusted once it has
 * been watched rejecting deliberately bad input. Every rule gets a bad case
 * here, built from a minimal plan in the exact `terraform show -json` shape,
 * plus a CLI-level blocking proof. Gate 6 also runs the checker on the real
 * dev/sandbox/prod plans (gate6.sh).
 *
 * Node 22 built-in runner, zero dependencies:  node --test infrastructure/ci/iac-policy/
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { checkPlan, loadPlan, resolve, SIGNER_CALLERS } from './check.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = join(HERE, 'check.mjs');

// ── A minimal plan builder ───────────────────────────────────────────────────
// spec.modules.<call> = { resources: [{ type, name, index?, values, expr }], outputs: { out: [refs] } }
// spec.calls.<call> = { arg: [refs] }  (module arguments, as written in the root module)

const ref = (...refs) => ({ references: refs });

function good() {
  const sgTags = (service, zone = 'app') => ({ tags: { Zone: zone, Service: service } });
  const net = [
    {
      type: 'aws_subnet',
      name: 'signer',
      index: 0,
      values: { map_public_ip_on_launch: false, tags: { Zone: 'signer' } },
    },
    {
      type: 'aws_subnet',
      name: 'signer',
      index: 1,
      values: { map_public_ip_on_launch: false, tags: { Zone: 'signer' } },
    },
    {
      type: 'aws_subnet',
      name: 'app',
      index: 0,
      values: { map_public_ip_on_launch: false, tags: { Zone: 'app' } },
    },
    { type: 'aws_route_table', name: 'signer', values: { tags: { Zone: 'signer' } } },
    { type: 'aws_route_table', name: 'app', values: { tags: { Zone: 'app' } } },
    {
      type: 'aws_route_table_association',
      name: 'signer',
      index: 0,
      values: {},
      expr: {
        subnet_id: ref('aws_subnet.signer'),
        route_table_id: ref('aws_route_table.signer.id', 'aws_route_table.signer'),
      },
    },
    {
      type: 'aws_route_table_association',
      name: 'signer',
      index: 1,
      values: {},
      expr: {
        subnet_id: ref('aws_subnet.signer'),
        route_table_id: ref('aws_route_table.signer.id', 'aws_route_table.signer'),
      },
    },
    {
      type: 'aws_route_table_association',
      name: 'app',
      index: 0,
      values: {},
      expr: {
        subnet_id: ref('aws_subnet.app'),
        route_table_id: ref('aws_route_table.app.id', 'aws_route_table.app'),
      },
    },
    {
      type: 'aws_route',
      name: 'app_nat',
      values: { destination_cidr_block: '0.0.0.0/0' },
      expr: {
        route_table_id: ref('aws_route_table.app.id', 'aws_route_table.app'),
        nat_gateway_id: ref('aws_nat_gateway.this'),
      },
    },
    {
      type: 'aws_nat_gateway',
      name: 'this',
      values: { tags: { Zone: 'public' } },
      expr: { subnet_id: ref('aws_subnet.app') },
    },
    { type: 'aws_security_group', name: 'signer', values: sgTags('signer', 'signer') },
    ...['api', 'sweeper', 'payout', 'checkout'].map((s) => ({
      type: 'aws_security_group',
      name: 'service',
      index: s,
      values: sgTags(s),
    })),
    { type: 'aws_security_group', name: 'endpoints', values: { tags: { Zone: 'endpoints' } } },
    { type: 'aws_security_group', name: 'postgres', values: sgTags('postgres', 'data') },
    ...SIGNER_CALLERS.map((c) => ({
      type: 'aws_vpc_security_group_ingress_rule',
      name: `signer_from_${c}`,
      values: { ip_protocol: 'tcp', from_port: 8443, to_port: 8443 },
      expr: {
        security_group_id: ref('aws_security_group.signer.id', 'aws_security_group.signer'),
        referenced_security_group_id: ref(
          `aws_security_group.service["${c}"].id`,
          `aws_security_group.service["${c}"]`,
          'aws_security_group.service',
        ),
      },
    })),
    ...SIGNER_CALLERS.map((c) => ({
      type: 'aws_vpc_security_group_egress_rule',
      name: `${c}_to_signer`,
      values: { ip_protocol: 'tcp', from_port: 8443, to_port: 8443 },
      expr: {
        security_group_id: ref(
          `aws_security_group.service["${c}"].id`,
          `aws_security_group.service["${c}"]`,
          'aws_security_group.service',
        ),
        referenced_security_group_id: ref(
          'aws_security_group.signer.id',
          'aws_security_group.signer',
        ),
      },
    })),
    {
      type: 'aws_vpc_security_group_egress_rule',
      name: 'signer_to_endpoints',
      values: { ip_protocol: 'tcp', from_port: 443, to_port: 443 },
      expr: {
        security_group_id: ref('aws_security_group.signer'),
        referenced_security_group_id: ref('aws_security_group.endpoints'),
      },
    },
    {
      type: 'aws_vpc_security_group_egress_rule',
      name: 'signer_to_postgres',
      values: { ip_protocol: 'tcp', from_port: 5432, to_port: 5432 },
      expr: {
        security_group_id: ref('aws_security_group.signer'),
        referenced_security_group_id: ref('aws_security_group.postgres'),
      },
    },
    {
      type: 'aws_vpc_security_group_egress_rule',
      name: 'signer_to_s3',
      values: { ip_protocol: 'tcp', from_port: 443, to_port: 443 },
      expr: {
        security_group_id: ref('aws_security_group.signer'),
        prefix_list_id: ref('aws_vpc_endpoint.s3.prefix_list_id', 'aws_vpc_endpoint.s3'),
      },
    },
    {
      type: 'aws_vpc_security_group_ingress_rule',
      name: 'postgres_from_signer',
      values: { ip_protocol: 'tcp', from_port: 5432, to_port: 5432 },
      expr: {
        security_group_id: ref('aws_security_group.postgres'),
        referenced_security_group_id: ref('aws_security_group.signer'),
      },
    },
    {
      type: 'aws_vpc_endpoint',
      name: 'kms',
      values: {
        vpc_endpoint_type: 'Interface',
        service_name: 'com.amazonaws.REPLACE_ME.kms',
        private_dns_enabled: true,
      },
      expr: {
        subnet_ids: ref('aws_subnet.signer'),
        security_group_ids: ref('aws_security_group.endpoints.id', 'aws_security_group.endpoints'),
      },
    },
    {
      type: 'aws_vpc_endpoint',
      name: 's3',
      values: { vpc_endpoint_type: 'Gateway', service_name: 'com.amazonaws.REPLACE_ME.s3' },
      expr: { route_table_ids: ref('aws_route_table.signer.id', 'aws_route_table.signer') },
    },
  ];
  const app = [
    {
      type: 'aws_ecs_service',
      name: 'signer',
      values: {
        name: 'signer',
        tags: { Service: 'signer', Zone: 'signer' },
        network_configuration: [{ assign_public_ip: false }],
      },
      expr: {
        network_configuration: [
          {
            subnets: ref('var.signer_subnet_ids'),
            security_groups: ref('var.signer_security_group_id'),
            assign_public_ip: { constant_value: false },
          },
        ],
      },
    },
    {
      type: 'aws_ecs_service',
      name: 'app',
      index: 'api',
      values: {
        name: 'api',
        tags: { Service: 'api', Zone: 'app' },
        network_configuration: [{ assign_public_ip: false }],
      },
      expr: {
        network_configuration: [
          {
            subnets: ref('var.app_subnet_ids'),
            security_groups: ref(
              'var.service_security_group_ids["api"]',
              'var.service_security_group_ids',
            ),
            assign_public_ip: { constant_value: false },
          },
        ],
      },
    },
  ];
  return {
    modules: {
      net: {
        resources: net,
        outputs: {
          signer_subnet_ids: ['aws_subnet.signer'],
          app_subnet_ids: ['aws_subnet.app'],
          signer_security_group_id: ['aws_security_group.signer.id', 'aws_security_group.signer'],
          service_security_group_ids: ['aws_security_group.service'],
        },
      },
      app: { resources: app, outputs: {} },
    },
    calls: {
      net: {},
      app: {
        signer_subnet_ids: ['module.net.signer_subnet_ids', 'module.net'],
        app_subnet_ids: ['module.net.app_subnet_ids', 'module.net'],
        signer_security_group_id: ['module.net.signer_security_group_id', 'module.net'],
        service_security_group_ids: ['module.net.service_security_group_ids', 'module.net'],
      },
    },
    root: [],
  };
}

function key(index) {
  if (index === undefined) return '';
  return typeof index === 'number' ? `[${index}]` : `["${index}"]`;
}

/** Renders a spec into the `terraform show -json` plan shape. */
function build(spec) {
  const planned = (mod, list) =>
    list.map((r) => ({
      address: `${mod ? `${mod}.` : ''}${r.type}.${r.name}${key(r.index)}`,
      mode: 'managed',
      type: r.type,
      name: r.name,
      ...(r.index === undefined ? {} : { index: r.index }),
      values: r.values ?? {},
    }));
  const config = (list) => {
    const seen = new Map();
    for (const r of list) {
      const k = `${r.type}.${r.name}`;
      if (!seen.has(k))
        seen.set(k, {
          address: k,
          mode: 'managed',
          type: r.type,
          name: r.name,
          expressions: r.expr ?? {},
        });
    }
    return [...seen.values()];
  };
  const moduleCalls = {};
  const children = [];
  for (const [name, mod] of Object.entries(spec.modules)) {
    children.push({
      address: `module.${name}`,
      resources: planned(`module.${name}`, mod.resources),
    });
    moduleCalls[name] = {
      source: `./${name}`,
      expressions: Object.fromEntries(
        Object.entries(spec.calls[name] ?? {}).map(([k, refs]) => [k, ref(...refs)]),
      ),
      module: {
        resources: config(mod.resources),
        outputs: Object.fromEntries(
          Object.entries(mod.outputs).map(([k, refs]) => [k, { expression: ref(...refs) }]),
        ),
      },
    };
  }
  return {
    format_version: '1.2',
    planned_values: { root_module: { resources: planned('', spec.root), child_modules: children } },
    configuration: { root_module: { resources: config(spec.root), module_calls: moduleCalls } },
  };
}

const run = (spec) => checkPlan(loadPlan(build(spec)));
const rules = (findings) => [...new Set(findings.map((f) => f.rule))].sort();
const find = (spec, mod, type, name, index) =>
  spec.modules[mod].resources.find((r) => r.type === type && r.name === name && r.index === index);

// ── Tests ────────────────────────────────────────────────────────────────────

describe('a sealed signer zone passes', () => {
  test('the minimal good plan has no findings', () => {
    assert.deepEqual(run(good()), []);
  });

  test('module links resolve through var -> parent argument -> child output -> resource', () => {
    const model = loadPlan(build(good()));
    const res = resolve(model, 'module.app', ['var.signer_subnet_ids']);
    assert.deepEqual(res.unresolved, []);
    assert.deepEqual([...res.resources.keys()].sort(), [
      'module.net.aws_subnet.signer[0]',
      'module.net.aws_subnet.signer[1]',
    ]);
  });

  test('a constant instance key narrows a reference to that instance', () => {
    const model = loadPlan(build(good()));
    const res = resolve(model, 'module.net', [
      'aws_security_group.service["api"]',
      'aws_security_group.service',
    ]);
    assert.deepEqual([...res.resources.keys()], ['module.net.aws_security_group.service["api"]']);
  });
});

describe('S1 — the zone must exist', () => {
  test('no signer-tagged subnet fails', () => {
    const spec = good();
    for (const r of spec.modules.net.resources)
      if (r.type === 'aws_subnet') r.values.tags.Zone = 'app';
    assert.ok(rules(run(spec)).includes('S1'));
  });

  test('an empty plan fails instead of passing vacuously', () => {
    const findings = run({ modules: {}, calls: {}, root: [] });
    assert.deepEqual(rules(findings), ['S1', 'S4', 'S5', 'S6']);
  });
});

describe('S2 — no route out of the signer zone', () => {
  test('an aws_route on the signer route table fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_route',
      name: 'escape',
      values: { destination_cidr_block: '0.0.0.0/0' },
      expr: {
        route_table_id: ref('aws_route_table.signer.id', 'aws_route_table.signer'),
        nat_gateway_id: ref('aws_nat_gateway.this'),
      },
    });
    assert.deepEqual(rules(run(spec)), ['S2']);
  });

  test('an inline route block on the signer route table fails', () => {
    const spec = good();
    find(spec, 'net', 'aws_route_table', 'signer').expr = {
      route: [{ cidr_block: { constant_value: '0.0.0.0/0' } }],
    };
    assert.deepEqual(rules(run(spec)), ['S2']);
  });

  test('a signer subnet without an explicit association fails', () => {
    const spec = good();
    spec.modules.net.resources = spec.modules.net.resources.filter(
      (r) => !(r.type === 'aws_route_table_association' && r.name === 'signer' && r.index === 1),
    );
    assert.deepEqual(rules(run(spec)), ['S2']);
  });

  test('a route whose table cannot be traced fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_route',
      name: 'mystery',
      values: {},
      expr: { route_table_id: ref('local.some_table') },
    });
    assert.deepEqual(rules(run(spec)), ['S2']);
  });
});

describe('S3 — nothing public or foreign in the signer subnets', () => {
  test('map_public_ip_on_launch = true fails', () => {
    const spec = good();
    find(spec, 'net', 'aws_subnet', 'signer', 0).values.map_public_ip_on_launch = true;
    assert.deepEqual(rules(run(spec)), ['S3']);
  });

  test('a NAT gateway placed in a signer subnet fails', () => {
    const spec = good();
    find(spec, 'net', 'aws_nat_gateway', 'this').expr = {
      subnet_id: ref('aws_subnet.signer[0].id', 'aws_subnet.signer[0]', 'aws_subnet.signer'),
    };
    assert.deepEqual(rules(run(spec)), ['S3']);
  });

  test('a hard-coded subnet ID fails: it cannot be proven to be outside the zone', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_instance',
      name: 'box',
      values: {},
      expr: { subnet_id: { constant_value: 'subnet-0abc' } },
    });
    assert.deepEqual(rules(run(spec)), ['S3']);
  });
});

describe('S4 — the signer security group', () => {
  test('inbound from a non-caller group (checkout) fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_vpc_security_group_ingress_rule',
      name: 'signer_from_checkout',
      values: { ip_protocol: 'tcp', from_port: 8443, to_port: 8443 },
      expr: {
        security_group_id: ref('aws_security_group.signer'),
        referenced_security_group_id: ref(
          'aws_security_group.service["checkout"]',
          'aws_security_group.service',
        ),
      },
    });
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  test('a CIDR ingress rule on the signer fails, even a private range', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_vpc_security_group_ingress_rule',
      name: 'signer_from_vpc',
      values: { ip_protocol: 'tcp', from_port: 8443, to_port: 8443, cidr_ipv4: '10.0.0.0/8' },
      expr: { security_group_id: ref('aws_security_group.signer') },
    });
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  test('outbound from the signer to the internet fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_vpc_security_group_egress_rule',
      name: 'signer_internet',
      values: { ip_protocol: 'tcp', from_port: 443, to_port: 443, cidr_ipv4: '0.0.0.0/0' },
      expr: { security_group_id: ref('aws_security_group.signer') },
    });
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  test('outbound from the signer to an app group fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_vpc_security_group_egress_rule',
      name: 'signer_to_api',
      values: { ip_protocol: 'tcp', from_port: 8080, to_port: 8080 },
      expr: {
        security_group_id: ref('aws_security_group.signer'),
        referenced_security_group_id: ref(
          'aws_security_group.service["api"]',
          'aws_security_group.service',
        ),
      },
    });
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  test('another group (checkout) given a path to the signer fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_vpc_security_group_egress_rule',
      name: 'checkout_to_signer',
      values: { ip_protocol: 'tcp', from_port: 8443, to_port: 8443 },
      expr: {
        security_group_id: ref(
          'aws_security_group.service["checkout"]',
          'aws_security_group.service',
        ),
        referenced_security_group_id: ref('aws_security_group.signer'),
      },
    });
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  test('a legacy aws_security_group_rule on the signer fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_security_group_rule',
      name: 'legacy',
      values: { type: 'ingress', cidr_blocks: ['10.0.0.0/8'] },
      expr: { security_group_id: ref('aws_security_group.signer') },
    });
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  test('inline ingress on the signer group fails', () => {
    const spec = good();
    find(spec, 'net', 'aws_security_group', 'signer').expr = {
      ingress: [{ from_port: { constant_value: 8443 } }],
    };
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  test('a rule whose target group cannot be traced fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_vpc_security_group_ingress_rule',
      name: 'mystery',
      values: { ip_protocol: 'tcp', from_port: 1, to_port: 1 },
      expr: { security_group_id: ref('local.whatever') },
    });
    assert.deepEqual(rules(run(spec)), ['S4']);
  });
});

describe('S5 — KMS endpoint inside the signer zone', () => {
  test('a KMS endpoint in the app subnets fails', () => {
    const spec = good();
    find(spec, 'net', 'aws_vpc_endpoint', 'kms').expr.subnet_ids = ref('aws_subnet.app');
    assert.deepEqual(rules(run(spec)), ['S5']);
  });

  test('a KMS endpoint without private DNS fails', () => {
    const spec = good();
    find(spec, 'net', 'aws_vpc_endpoint', 'kms').values.private_dns_enabled = false;
    assert.deepEqual(rules(run(spec)), ['S5']);
  });
});

describe('S6 — the signer ECS service', () => {
  test('a public IP fails', () => {
    const spec = good();
    find(
      spec,
      'app',
      'aws_ecs_service',
      'signer',
    ).values.network_configuration[0].assign_public_ip = true;
    assert.deepEqual(rules(run(spec)), ['S6']);
  });

  test('running in the app subnets fails', () => {
    const spec = good();
    find(spec, 'app', 'aws_ecs_service', 'signer').expr.network_configuration[0].subnets =
      ref('var.app_subnet_ids');
    assert.deepEqual(rules(run(spec)), ['S6']);
  });

  test('subnets that cannot be traced fail', () => {
    const spec = good();
    find(spec, 'app', 'aws_ecs_service', 'signer').expr.network_configuration[0].subnets =
      ref('local.subnets');
    assert.ok(rules(run(spec)).includes('S6'));
  });

  test('another service on the signer group fails', () => {
    const spec = good();
    find(
      spec,
      'app',
      'aws_ecs_service',
      'app',
      'api',
    ).expr.network_configuration[0].security_groups = ref('var.signer_security_group_id');
    assert.deepEqual(rules(run(spec)), ['S6']);
  });

  test('a second signer service fails', () => {
    const spec = good();
    const copy = structuredClone(find(spec, 'app', 'aws_ecs_service', 'signer'));
    copy.name = 'signer_two';
    spec.modules.app.resources.push(copy);
    assert.deepEqual(rules(run(spec)), ['S6']);
  });

  test('a missing signer service fails', () => {
    const spec = good();
    spec.modules.app.resources = spec.modules.app.resources.filter((r) => r.name !== 'signer');
    assert.deepEqual(rules(run(spec)), ['S6']);
  });
});

describe('G1 — no ingress open to the world', () => {
  for (const [field, open] of [
    ['cidr_ipv4', '0.0.0.0/0'],
    ['cidr_ipv6', '::/0'],
  ]) {
    test(`${field} ${open} fails`, () => {
      const spec = good();
      spec.modules.net.resources.push({
        type: 'aws_vpc_security_group_ingress_rule',
        name: 'open',
        values: { ip_protocol: 'tcp', from_port: 443, to_port: 443, [field]: open },
        expr: { security_group_id: ref('aws_security_group.endpoints') },
      });
      assert.deepEqual(rules(run(spec)), ['G1']);
    });
  }

  test('a legacy open ingress rule fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_security_group_rule',
      name: 'open',
      values: { type: 'ingress', cidr_blocks: ['0.0.0.0/0'] },
      expr: { security_group_id: ref('aws_security_group.endpoints') },
    });
    assert.deepEqual(rules(run(spec)), ['G1']);
  });
});

describe('G2 — no public S3', () => {
  const bucket = { type: 'aws_s3_bucket', name: 'logs', values: {} };
  const pab = (flags) => ({
    type: 'aws_s3_bucket_public_access_block',
    name: 'logs',
    values: {
      block_public_acls: true,
      block_public_policy: true,
      ignore_public_acls: true,
      restrict_public_buckets: true,
      ...flags,
    },
    expr: { bucket: ref('aws_s3_bucket.logs.id', 'aws_s3_bucket.logs') },
  });

  test('a bucket with a full public-access block passes', () => {
    const spec = good();
    spec.modules.net.resources.push(structuredClone(bucket), pab({}));
    assert.deepEqual(run(spec), []);
  });

  test('a bucket without a public-access block fails', () => {
    const spec = good();
    spec.modules.net.resources.push(structuredClone(bucket));
    assert.deepEqual(rules(run(spec)), ['G2']);
  });

  test('a public-access block with one flag off fails', () => {
    const spec = good();
    spec.modules.net.resources.push(
      structuredClone(bucket),
      pab({ restrict_public_buckets: false }),
    );
    assert.deepEqual(rules(run(spec)), ['G2']);
  });

  test('a public-read ACL fails', () => {
    const spec = good();
    spec.modules.net.resources.push(structuredClone(bucket), pab({}), {
      type: 'aws_s3_bucket_acl',
      name: 'logs',
      values: { acl: 'public-read' },
      expr: { bucket: ref('aws_s3_bucket.logs') },
    });
    assert.deepEqual(rules(run(spec)), ['G2']);
  });
});

describe('CLI blocking proof (§8.11)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'iac-policy-'));
  const write = (name, body) => {
    const p = join(dir, name);
    writeFileSync(p, typeof body === 'string' ? body : JSON.stringify(body));
    return p;
  };
  const cli = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });

  test('a good plan exits 0', () => {
    const r = cli(write('good.json', build(good())));
    assert.equal(r.status, 0, r.stdout + r.stderr);
  });

  test('a plan that opens the signer zone exits 1 and names the rule', () => {
    const spec = good();
    find(
      spec,
      'app',
      'aws_ecs_service',
      'signer',
    ).values.network_configuration[0].assign_public_ip = true;
    const r = cli(write('bad.json', build(spec)));
    assert.equal(r.status, 1);
    assert.match(r.stdout, /\[S6\]/);
  });

  test('--json reports every file and still exits 1 on a violation', () => {
    const spec = good();
    find(spec, 'net', 'aws_subnet', 'signer', 1).values.map_public_ip_on_launch = true;
    const r = cli('--json', write('good2.json', build(good())), write('bad2.json', build(spec)));
    assert.equal(r.status, 1);
    const out = JSON.parse(r.stdout);
    assert.equal(out.results.length, 2);
    assert.deepEqual(
      out.results[1].findings.map((f) => f.rule),
      ['S3'],
    );
  });

  test('malformed JSON exits 2', () => {
    assert.equal(cli(write('broken.json', '{ not json')).status, 2);
  });

  test('a JSON file that is not a plan exits 2', () => {
    assert.equal(cli(write('notplan.json', { hello: 'world' })).status, 2);
  });

  test('a missing file exits 2', () => {
    assert.equal(cli(join(dir, 'does-not-exist.json')).status, 2);
  });

  test('no arguments exits 2', () => {
    assert.equal(cli().status, 2);
  });
});
