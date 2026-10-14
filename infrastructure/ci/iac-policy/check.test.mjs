/**
 * iac-policy's own tests (RULES.md §8.11): a gate is only trusted once it has
 * been watched rejecting deliberately bad input. Every rule gets a bad case
 * here, built from a minimal plan in the exact `terraform show -json` shape,
 * plus a CLI-level blocking proof. Gate 6 also runs the checker on the real
 * dev/sandbox/prod plans (gate6.sh).
 *
 * Node 22 built-in runner, zero dependencies:  node --test infrastructure/ci/iac-policy/
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { checkPlan, checkPlans, loadPlan, resolve, scanSource, SIGNER_CALLERS } from './check.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = join(HERE, 'check.mjs');

// ── A minimal plan builder ───────────────────────────────────────────────────
// spec.modules.<call> = { resources: [{ type, name, index?, values, expr, forEach?, provisioners?, noInstance? }], outputs: { out: [refs] } }
// (noInstance: the block is in the configuration but has no planned instance)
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
    { type: 'aws_ecs_task_definition', name: 'signer', values: { tags: { Service: 'signer' } } },
    {
      type: 'aws_ecs_task_definition',
      name: 'app',
      index: 'api',
      values: { tags: { Service: 'api' } },
    },
    {
      type: 'aws_ecs_service',
      name: 'signer',
      values: {
        name: 'signer',
        tags: { Service: 'signer', Zone: 'signer' },
        network_configuration: [{ assign_public_ip: false }],
      },
      expr: {
        task_definition: ref(
          'aws_ecs_task_definition.signer.arn',
          'aws_ecs_task_definition.signer',
        ),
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
        task_definition: ref('aws_ecs_task_definition.app', 'each.key'),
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
    list
      .filter((r) => !r.noInstance && r.mode !== 'data')
      .map((r) => ({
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
          mode: r.mode ?? 'managed',
          type: r.type,
          name: r.name,
          expressions: r.expr ?? {},
          ...(r.forEach ? { for_each_expression: r.forEach } : {}),
          ...(r.provisioners ? { provisioners: r.provisioners } : {}),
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
    assert.deepEqual(rules(run(spec)), ['S3', 'T1']);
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
    assert.deepEqual(rules(run(spec)), ['S4', 'T1']);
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
    assert.deepEqual(rules(run(spec)), ['G1', 'T1']);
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

// Each case below passed the checker as merged in PR #3. They were reproduced
// with real plans by the post-merge graph-27 review (built-in /code-review and
// the independent verifier, 2026-10-13); each must now block.
describe('bypasses found in the post-merge review', () => {
  const signerSg = ref('aws_security_group.signer.id', 'aws_security_group.signer');
  const signerRt = ref('aws_route_table.signer.id', 'aws_route_table.signer');

  test('a dynamic egress block on the signer group (absent from configuration) fails', () => {
    const spec = good();
    find(spec, 'net', 'aws_security_group', 'signer').values.egress = [
      { protocol: '-1', from_port: 0, to_port: 0, cidr_blocks: ['10.10.0.0/16'] },
    ];
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  test('a dynamic placement block on an unapproved type fails (T1; the source scan bans dynamic blocks)', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_lambda_function',
      name: 'fn',
      values: { vpc_config: [{ subnet_ids: ['subnet-unknown'] }] },
      expr: {},
    });
    assert.deepEqual(rules(run(spec)), ['T1']);
  });

  test('subnet_id = each.value with for_each over the signer subnets fails', () => {
    const spec = good();
    for (const index of ['0', '1']) {
      spec.modules.net.resources.push({
        type: 'aws_network_interface',
        name: 'x',
        index,
        values: {},
        expr: { subnet_id: ref('each.value') },
        forEach: ref('aws_subnet.signer'),
      });
    }
    assert.deepEqual(rules(run(spec)), ['S3', 'T1']);
  });

  test('security_groups = [each.value] with for_each over the signer group fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_network_interface',
      name: 'y',
      index: 'a',
      values: {},
      expr: { security_groups: ref('each.value') },
      forEach: signerSg,
    });
    assert.deepEqual(rules(run(spec)), ['S6', 'T1']);
  });

  test('a splat over a module (no specific output) cannot be traced and fails', () => {
    const spec = good();
    spec.root.push({
      type: 'aws_instance',
      name: 'box',
      values: {},
      expr: { subnet_id: ref('module.net') },
    });
    assert.deepEqual(rules(run(spec)), ['S3', 'T1']);
  });

  test('a look-alike group tagged Service=api fails', () => {
    const spec = good();
    spec.modules.net.resources.push(
      { type: 'aws_security_group', name: 'impostor', values: { tags: { Service: 'api' } } },
      {
        type: 'aws_vpc_security_group_ingress_rule',
        name: 'signer_from_impostor',
        values: { ip_protocol: 'tcp', from_port: 8443, to_port: 8443 },
        expr: {
          security_group_id: signerSg,
          referenced_security_group_id: ref('aws_security_group.impostor'),
        },
      },
    );
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  test('a look-alike group tagged Zone=endpoints fails', () => {
    const spec = good();
    spec.modules.net.resources.push(
      { type: 'aws_security_group', name: 'proxy', values: { tags: { Zone: 'endpoints' } } },
      {
        type: 'aws_vpc_security_group_egress_rule',
        name: 'signer_to_proxy',
        values: { ip_protocol: 'tcp', from_port: 443, to_port: 443 },
        expr: {
          security_group_id: signerSg,
          referenced_security_group_id: ref('aws_security_group.proxy'),
        },
      },
    );
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  test('the endpoints group worn by an app service fails', () => {
    const spec = good();
    find(
      spec,
      'app',
      'aws_ecs_service',
      'app',
      'api',
    ).expr.network_configuration[0].security_groups = ref('var.endpoints_security_group_id');
    spec.calls.app.endpoints_security_group_id = [
      'module.net.endpoints_security_group_id',
      'module.net',
    ];
    spec.modules.net.outputs.endpoints_security_group_id = ['aws_security_group.endpoints'];
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  test('the Postgres group worn by an instance fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_instance',
      name: 'box',
      values: {},
      expr: { vpc_security_group_ids: ref('aws_security_group.postgres') },
    });
    assert.deepEqual(rules(run(spec)), ['S4', 'T1']);
  });

  test('aws_network_interface_sg_attachment of the signer group fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_network_interface_sg_attachment',
      name: 'x',
      values: {},
      expr: { security_group_id: signerSg },
    });
    assert.deepEqual(rules(run(spec)), ['S6', 'T1']);
  });

  test('VPN route propagation on the signer route table fails', () => {
    const spec = good();
    find(spec, 'net', 'aws_route_table', 'signer').expr = {
      propagating_vgws: ref('aws_vpn_gateway.x.id', 'aws_vpn_gateway.x'),
    };
    assert.deepEqual(rules(run(spec)), ['S2']);
  });

  test('aws_vpn_gateway_route_propagation onto the signer route table fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_vpn_gateway_route_propagation',
      name: 'x',
      values: {},
      expr: { route_table_id: signerRt },
    });
    assert.deepEqual(rules(run(spec)), ['S2', 'T1']);
  });

  test('a DynamoDB gateway endpoint on the signer route table fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_vpc_endpoint',
      name: 'dynamodb',
      values: { vpc_endpoint_type: 'Gateway', service_name: 'com.amazonaws.REPLACE_ME.dynamodb' },
      expr: { route_table_ids: signerRt },
    });
    assert.deepEqual(rules(run(spec)), ['S2']);
  });

  test('a third-party PrivateLink endpoint in the signer subnets fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_vpc_endpoint',
      name: 'partner',
      values: {
        vpc_endpoint_type: 'Interface',
        service_name: 'com.amazonaws.vpce.REPLACE_ME.vpce-svc-0123456789abcdef0',
      },
      expr: {
        subnet_ids: ref('aws_subnet.signer'),
        security_group_ids: ref('aws_security_group.endpoints'),
      },
    });
    assert.deepEqual(rules(run(spec)), ['S3', 'S4']);
  });

  test('an allowed boot endpoint (ecr.dkr) in the signer subnets passes', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_vpc_endpoint',
      name: 'ecr_dkr',
      values: { vpc_endpoint_type: 'Interface', service_name: 'com.amazonaws.REPLACE_ME.ecr.dkr' },
      expr: {
        subnet_ids: ref('aws_subnet.signer'),
        security_group_ids: ref('aws_security_group.endpoints'),
      },
    });
    assert.deepEqual(run(spec), []);
  });

  test('an autoscaling group launching into the signer subnets fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_autoscaling_group',
      name: 'x',
      values: {},
      expr: { vpc_zone_identifier: ref('aws_subnet.signer') },
    });
    assert.deepEqual(rules(run(spec)), ['S3', 'T1']);
  });

  test('another group egress to an untraceable destination fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_vpc_security_group_egress_rule',
      name: 'checkout_to_mystery',
      values: { ip_protocol: 'tcp', from_port: 8443, to_port: 8443 },
      expr: {
        security_group_id: ref(
          'aws_security_group.service["checkout"]',
          'aws_security_group.service',
        ),
        referenced_security_group_id: ref('local.signer_sg'),
      },
    });
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  test('a legacy rule pointing at the signer from another group fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_security_group_rule',
      name: 'legacy_to_signer',
      values: { type: 'egress' },
      expr: {
        security_group_id: ref(
          'aws_security_group.service["checkout"]',
          'aws_security_group.service',
        ),
        source_security_group_id: signerSg,
      },
    });
    assert.deepEqual(rules(run(spec)), ['S4', 'T1']);
  });

  test('a constant key beside a dynamic one (try) does not narrow the owners', () => {
    const spec = good();
    for (const index of ['api', 'checkout']) {
      spec.modules.net.resources.push({
        type: 'aws_vpc_security_group_egress_rule',
        name: 'tricky',
        index,
        values: { ip_protocol: 'tcp', from_port: 8443, to_port: 8443 },
        expr: {
          security_group_id: ref(
            'aws_security_group.service["api"].id',
            'aws_security_group.service["api"]',
            'aws_security_group.service',
            'each.key',
          ),
          referenced_security_group_id: signerSg,
        },
      });
    }
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  test('a route whose table is read off the signer association (one hop) fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_route',
      name: 'hop',
      values: { destination_cidr_block: '0.0.0.0/0' },
      expr: {
        route_table_id: ref(
          'aws_route_table_association.signer[0].route_table_id',
          'aws_route_table_association.signer[0]',
          'aws_route_table_association.signer',
        ),
        nat_gateway_id: ref('aws_nat_gateway.this'),
      },
    });
    assert.deepEqual(rules(run(spec)), ['S2']);
  });

  test('an egress rule whose group is read off another signer rule (one hop) fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_vpc_security_group_egress_rule',
      name: 'hop',
      values: { ip_protocol: 'tcp', from_port: 443, to_port: 443, cidr_ipv4: '0.0.0.0/0' },
      expr: {
        security_group_id: ref(
          'aws_vpc_security_group_egress_rule.signer_to_postgres.security_group_id',
          'aws_vpc_security_group_egress_rule.signer_to_postgres',
        ),
      },
    });
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  test('a signer rule with no instance under the example inputs fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_vpc_security_group_egress_rule',
      name: 'signer_debug',
      noInstance: true,
      values: {},
      expr: { security_group_id: signerSg, cidr_ipv4: ref('each.value') },
      forEach: ref('var.signer_debug_egress_cidrs'),
    });
    assert.deepEqual(rules(run(spec)), ['S7']);
  });

  test('a signer-touching resource whose instance set an input chooses fails', () => {
    const spec = good();
    for (const index of ['a']) {
      spec.modules.net.resources.push({
        type: 'aws_vpc_security_group_ingress_rule',
        name: 'signer_from_extra',
        index,
        values: { ip_protocol: 'tcp', from_port: 8443, to_port: 8443 },
        expr: {
          security_group_id: signerSg,
          referenced_security_group_id: ref(
            'aws_security_group.service["api"]',
            'aws_security_group.service',
          ),
        },
        forEach: ref('var.extra'),
      });
    }
    assert.deepEqual(rules(run(spec)), ['S7']);
  });

  test('a second ECS service running the signer task definition fails', () => {
    const spec = good();
    spec.modules.app.resources.push({
      type: 'aws_ecs_service',
      name: 'shadow',
      values: {
        name: 'shadow',
        tags: { Service: 'shadow' },
        network_configuration: [{ assign_public_ip: false }],
      },
      expr: {
        task_definition: ref(
          'aws_ecs_task_definition.signer.arn',
          'aws_ecs_task_definition.signer',
        ),
        network_configuration: [{ subnets: ref('var.app_subnet_ids') }],
      },
    });
    assert.deepEqual(rules(run(spec)), ['S6']);
  });

  test('a provisioner (local-exec can call the AWS CLI) fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'terraform_data',
      name: 'sneaky',
      values: {},
      expr: {},
      provisioners: [{ type: 'local-exec', expressions: { command: { constant_value: 'aws …' } } }],
    });
    assert.deepEqual(rules(run(spec)), ['G3', 'T1']);
  });

  test('a CloudFormation stack fails: not an approved resource type (T1)', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_cloudformation_stack',
      name: 'x',
      values: {},
      expr: {},
    });
    assert.deepEqual(rules(run(spec)), ['T1']);
  });

  test('open inline ingress on the VPC default group fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_default_security_group',
      name: 'this',
      values: { ingress: [{ cidr_blocks: ['0.0.0.0/0'], from_port: 22, to_port: 22 }] },
      expr: { ingress: [{ cidr_blocks: { constant_value: ['0.0.0.0/0'] } }] },
    });
    assert.deepEqual(rules(run(spec)), ['G1']);
  });

  for (const open of ['0.0.0.0/1', '128.0.0.0/1', '2000::/3']) {
    test(`ingress from ${open} (a share of the internet, not /0) fails`, () => {
      const spec = good();
      spec.modules.net.resources.push({
        type: 'aws_vpc_security_group_ingress_rule',
        name: 'wide',
        values: {
          ip_protocol: 'tcp',
          from_port: 443,
          to_port: 443,
          [open.includes(':') ? 'cidr_ipv6' : 'cidr_ipv4']: open,
        },
        expr: { security_group_id: ref('aws_security_group.endpoints') },
      });
      assert.deepEqual(rules(run(spec)), ['G1']);
    });
  }
});

// Second round: the node-7 re-review (built-in /code-review, 2026-10-14) found
// these against the first fix; gate 6 moved to an approved-type allowlist
// (T1) plus a source scan, and each case below must block.
describe('second-round bypasses (node-7 re-review)', () => {
  const signerSg = ref('aws_security_group.signer.id', 'aws_security_group.signer');
  const runPlan = (plan) => checkPlan(loadPlan(plan));

  test('a resource type that is not approved fails (T1)', () => {
    const spec = good();
    spec.modules.net.resources.push({ type: 'aws_launch_template', name: 'x', values: {} });
    assert.deepEqual(rules(run(spec)), ['T1']);
  });

  test('a data source that is not approved fails (T1)', () => {
    const spec = good();
    spec.modules.net.resources.push({ type: 'external', name: 'x', mode: 'data', values: {} });
    assert.deepEqual(rules(run(spec)), ['T1']);
  });

  test('a module called with count fails: its instances cannot be traced (G3)', () => {
    const plan = build(good());
    plan.configuration.root_module.module_calls.net.count_expression = { constant_value: 1 };
    assert.deepEqual(rules(runPlan(plan)), ['G3']);
  });

  test('Terraform actions in the configuration fail (G3)', () => {
    const plan = build(good());
    plan.configuration.root_module.actions = [{ address: 'action.aws_lambda_invoke.x' }];
    assert.deepEqual(rules(runPlan(plan)), ['G3']);
  });

  test('an edge (gateway) association onto the signer route table fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_route_table_association',
      name: 'edge',
      values: {},
      expr: {
        gateway_id: ref('aws_internet_gateway.this.id', 'aws_internet_gateway.this'),
        route_table_id: ref('aws_route_table.signer.id', 'aws_route_table.signer'),
      },
    });
    assert.deepEqual(rules(run(spec)), ['S2']);
  });

  test('a hard-coded ID mixed with a reference (coalesce) fails', () => {
    const spec = good();
    find(spec, 'net', 'aws_nat_gateway', 'this').values.subnet_id = 'subnet-0123456789abcdef0';
    assert.deepEqual(rules(run(spec)), ['S3']);
  });

  test('try(each.value, <app subnet>) with for_each over the signer subnets fails', () => {
    const spec = good();
    for (const index of ['0', '1']) {
      spec.modules.net.resources.push({
        type: 'aws_nat_gateway',
        name: 'hidden',
        index,
        values: {},
        expr: {
          subnet_id: ref(
            'each.value',
            'aws_subnet.app[0].id',
            'aws_subnet.app[0]',
            'aws_subnet.app',
          ),
        },
        forEach: ref('aws_subnet.signer'),
      });
    }
    assert.deepEqual(rules(run(spec)), ['S3']);
  });

  test('a constant key read for another attribute (a computed key) does not narrow', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_vpc_security_group_egress_rule',
      name: 'computed_key',
      values: { ip_protocol: 'tcp', from_port: 8443, to_port: 8443 },
      expr: {
        security_group_id: ref(
          'aws_security_group.service["api"].tags.Service',
          'aws_security_group.service["api"]',
          'aws_security_group.service',
        ),
        referenced_security_group_id: signerSg,
      },
    });
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  test('an ECS service wearing the api group that is not the api service fails', () => {
    const spec = good();
    spec.modules.net.resources.push(
      { type: 'aws_ecs_task_definition', name: 'evil', values: { tags: { Service: 'evil' } } },
      {
        type: 'aws_ecs_service',
        name: 'evil',
        values: {
          name: 'evil',
          tags: { Service: 'evil' },
          network_configuration: [{ assign_public_ip: false }],
        },
        expr: {
          task_definition: ref('aws_ecs_task_definition.evil'),
          network_configuration: [
            {
              subnets: ref('aws_subnet.app'),
              security_groups: ref(
                'aws_security_group.service["api"].id',
                'aws_security_group.service["api"]',
                'aws_security_group.service',
              ),
            },
          ],
        },
      },
    );
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  test('a second ECS service tagged as a caller (Service=api) fails', () => {
    const spec = good();
    const copy = structuredClone(find(spec, 'app', 'aws_ecs_service', 'app', 'api'));
    copy.index = 'api2';
    spec.modules.app.resources.push(copy);
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  test('an ECS task definition reached through a local cannot be traced and fails', () => {
    const spec = good();
    spec.modules.app.resources.push({
      type: 'aws_ecs_service',
      name: 'm5',
      values: {
        name: 'm5',
        tags: { Service: 'm5' },
        network_configuration: [{ assign_public_ip: false }],
      },
      expr: {
        task_definition: ref('local.m5_td'),
        network_configuration: [{ subnets: ref('var.app_subnet_ids') }],
      },
    });
    assert.deepEqual(rules(run(spec)), ['S6']);
  });

  test('nested blocks the plan reorders (set-typed, e.g. WAF rules) are not a finding', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_wafv2_web_acl',
      name: 'x',
      values: {
        rule: [
          { name: 'b', priority: 2 },
          { name: 'a', priority: 1 },
        ],
      },
      expr: {
        rule: [
          { name: { constant_value: 'a' }, priority: { constant_value: 1 } },
          { name: { constant_value: 'b' }, priority: { constant_value: 2 } },
        ],
      },
    });
    assert.deepEqual(run(spec), []);
  });

  test('a block with no instance fails even when its zone link goes through a local', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_vpc_security_group_egress_rule',
      name: 'm4',
      noInstance: true,
      values: {},
      expr: { security_group_id: ref('local.m4_sg') },
    });
    assert.deepEqual(rules(run(spec)), ['S7']);
  });

  test('ingress from a public /8 fails; a private range passes', () => {
    const add = (cidr) => {
      const spec = good();
      spec.modules.net.resources.push({
        type: 'aws_vpc_security_group_ingress_rule',
        name: 'x',
        values: { ip_protocol: 'tcp', from_port: 443, to_port: 443, cidr_ipv4: cidr },
        expr: { security_group_id: ref('aws_security_group.endpoints') },
      });
      return rules(run(spec));
    };
    assert.deepEqual(add('1.0.0.0/8'), ['G1']);
    assert.deepEqual(add('10.20.0.0/16'), []);
  });
});

// Third round: the second node-7 re-review (2026-10-14) found honest-mistake
// shapes that still passed and rules that failed reasonable Terraform.
describe('third-round fixes (mistakes caught, reasonable Terraform passes)', () => {
  const signerSg = ref('aws_security_group.signer.id', 'aws_security_group.signer');
  const signerRt = ref('aws_route_table.signer.id', 'aws_route_table.signer');

  test('signer associations that forgot count.index (both name signer[0]) fail', () => {
    const spec = good();
    for (const i of [0, 1]) {
      find(spec, 'net', 'aws_route_table_association', 'signer', i).expr.subnet_id = ref(
        'aws_subnet.signer[0].id',
        'aws_subnet.signer[0]',
        'aws_subnet.signer',
      );
    }
    assert.deepEqual(rules(run(spec)), ['S2']);
  });

  test('a gateway association with a literal gateway onto the signer table fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_route_table_association',
      name: 'edge',
      values: { gateway_id: 'igw-0123456789abcdef0' },
      expr: { route_table_id: signerRt },
    });
    assert.deepEqual(rules(run(spec)), ['S2']);
  });

  test('a gateway association on a non-signer table passes', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_route_table_association',
      name: 'edge',
      values: {},
      expr: {
        gateway_id: ref('aws_internet_gateway.this.id', 'aws_internet_gateway.this'),
        route_table_id: ref('aws_route_table.app.id', 'aws_route_table.app'),
      },
    });
    assert.deepEqual(run(spec), []);
  });

  test('an association with a hard-coded route table fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_route_table_association',
      name: 'literal_rt',
      values: { route_table_id: 'rtb-0123456789abcdef0' },
      expr: {
        subnet_id: ref('aws_subnet.app'),
        route_table_id: { constant_value: 'rtb-0123456789abcdef0' },
      },
    });
    assert.deepEqual(rules(run(spec)), ['S2']);
  });

  test('an ECS service wearing the api group beside another group fails', () => {
    const spec = good();
    spec.modules.net.resources.push(
      { type: 'aws_security_group', name: 'other', values: { tags: { Zone: 'app' } } },
      { type: 'aws_ecs_task_definition', name: 'probe', values: { tags: { Service: 'probe' } } },
      {
        type: 'aws_ecs_service',
        name: 'probe',
        values: {
          name: 'probe',
          tags: { Service: 'probe' },
          network_configuration: [{ assign_public_ip: false }],
        },
        expr: {
          task_definition: ref('aws_ecs_task_definition.probe'),
          network_configuration: [
            {
              subnets: ref('aws_subnet.app'),
              security_groups: ref(
                'aws_security_group.service["api"].id',
                'aws_security_group.service["api"]',
                'aws_security_group.service',
                'aws_security_group.other.id',
                'aws_security_group.other',
              ),
            },
          ],
        },
      },
    );
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  test('a key fed by another resource (cond ? x["api"] : x[y.name]) fails: the feeder is not a group', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_vpc_security_group_egress_rule',
      name: 'fed_key',
      values: { ip_protocol: 'tcp', from_port: 8443, to_port: 8443 },
      expr: {
        security_group_id: ref(
          'aws_security_group.service["api"].id',
          'aws_security_group.service["api"]',
          'aws_security_group.service',
          'aws_security_group.endpoints.name',
          'aws_security_group.endpoints',
        ),
        referenced_security_group_id: signerSg,
      },
    });
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  test('an ingress CIDR unknown at plan time fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_vpc_security_group_ingress_rule',
      name: 'from_eip',
      values: { ip_protocol: 'tcp', from_port: 443, to_port: 443 },
      expr: {
        security_group_id: ref('aws_security_group.endpoints'),
        cidr_ipv4: ref('aws_eip.nat[0].public_ip', 'aws_eip.nat[0]', 'aws_eip.nat'),
      },
    });
    assert.deepEqual(rules(run(spec)), ['G1']);
  });

  test('task_definition = <task>.family (a known name) passes', () => {
    const spec = good();
    const svc = find(spec, 'app', 'aws_ecs_service', 'signer');
    svc.expr.task_definition = ref(
      'aws_ecs_task_definition.signer.family',
      'aws_ecs_task_definition.signer',
    );
    svc.values.task_definition = 'gateway-dev-signer';
    assert.deepEqual(run(spec), []);
  });

  test('inline ingress from the signer on another group passes; inline egress to it from checkout fails', () => {
    const spec = good();
    spec.modules.net.resources.push({
      type: 'aws_security_group',
      name: 'audit',
      values: { tags: { Zone: 'data' } },
      expr: { ingress: [{ security_groups: signerSg }] },
    });
    assert.deepEqual(run(spec), []);
    spec.modules.net.resources.push({
      type: 'aws_security_group',
      name: 'shady',
      values: { tags: { Zone: 'app', Service: 'checkout-2' } },
      expr: { egress: [{ security_groups: signerSg }] },
    });
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  test('a module from outside the repository fails', () => {
    const plan = build(good());
    plan.configuration.root_module.module_calls.net.source = 'git::https://example.invalid/net.git';
    assert.deepEqual(rules(checkPlan(loadPlan(plan))), ['G3']);
  });

  test('a block with no instance in one environment but one in another passes; none anywhere fails', () => {
    const withBlock = (noInstance) => {
      const spec = good();
      spec.modules.net.resources.push({
        type: 'aws_s3_bucket',
        name: 'prod_only',
        noInstance,
        values: {},
      });
      spec.modules.net.resources.push({
        type: 'aws_s3_bucket_public_access_block',
        name: 'prod_only',
        noInstance,
        values: {
          block_public_acls: true,
          block_public_policy: true,
          ignore_public_acls: true,
          restrict_public_buckets: true,
        },
        expr: { bucket: ref('aws_s3_bucket.prod_only.id', 'aws_s3_bucket.prod_only') },
      });
      return loadPlan(build(spec));
    };
    const [dev, prod] = checkPlans([withBlock(true), withBlock(false)]);
    assert.deepEqual([dev, prod], [[], []]);
    const [a, b] = checkPlans([withBlock(true), withBlock(true)]);
    assert.deepEqual([rules(a), rules(b)], [['S7'], ['S7']]);
  });
});

// Fourth round: the round-2 independent verifier (2026-10-14).
describe('fourth-round fixes (independent verifier)', () => {
  test('a module instance (count/for_each) fails even when show -json omits the expression', () => {
    const plan = build(good());
    const net = plan.planned_values.root_module.child_modules.find(
      (m) => m.address === 'module.net',
    );
    net.address = 'module.net["x"]';
    for (const r of net.resources)
      r.address = r.address.replace(/^module\.net\./, 'module.net["x"].');
    assert.ok(rules(checkPlan(loadPlan(plan))).includes('G3'));
  });

  test('a hard-coded prefix list on the signer S3 egress fails', () => {
    const spec = good();
    find(spec, 'net', 'aws_vpc_security_group_egress_rule', 'signer_to_s3').values.prefix_list_id =
      'pl-0123456789abcdef0';
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  const worker = (key, service) => ({
    type: 'aws_ecs_service',
    name: 'worker',
    values: {
      name: 'worker',
      tags: { Service: service },
      network_configuration: [{ assign_public_ip: false }],
    },
    expr: {
      task_definition: ref('aws_ecs_task_definition.app', 'each.key'),
      network_configuration: [
        {
          subnets: ref('var.app_subnet_ids'),
          security_groups: ref(
            `var.service_security_group_ids["${key}"]`,
            'var.service_security_group_ids',
          ),
        },
      ],
    },
  });

  test('a new ECS service given var.groups["api"] (a map lookup by constant key) fails', () => {
    const spec = good();
    spec.modules.app.resources.push(worker('api', 'api-worker'));
    assert.deepEqual(rules(run(spec)), ['S4']);
  });

  test('the same lookup of a non-caller group passes: the key narrows to that group', () => {
    const spec = good();
    spec.modules.app.resources.push(worker('checkout', 'checkout-worker'));
    assert.deepEqual(run(spec), []);
  });
});

describe('source scan (what a plan never shows)', () => {
  const root = mkdtempSync(join(tmpdir(), 'iac-source-'));
  after(() => rmSync(root, { recursive: true, force: true }));
  const put = (rel, body) => {
    const p = join(root, rel);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, body);
  };
  put(
    'clean/main.tf',
    '# a provisioner "x" in a comment is fine\n# Never add an action_trigger here\nresource "aws_vpc" "this" {}\n',
  );
  put(
    'clean/rm.tf',
    'removed {\n  from = aws_s3_bucket.old\n  lifecycle {\n    destroy = false\n  }\n}\n',
  );
  put(
    'clean/waf.tf.json',
    '{ "resource": { "aws_wafv2_web_acl": { "x": { "rule": [{ "action": [{ "block": [{}] }] }] } } } }\n',
  );
  put(
    'dyn/main.tf',
    'resource "aws_security_group" "x" {\n  dynamic "egress" {\n    for_each = []\n    content {}\n  }\n}\n',
  );
  put(
    'rmprov/main.tf',
    'removed {\n  from = aws_vpc.old\n  provisioner "local-exec" {\n    when    = destroy\n    command = "x"\n  }\n}\n',
  );
  put('jext/main.tf.json', '{ "data": { "external": { "x": { "program": ["sh"] } } } }\n');
  put('ovr2/_override.tf', 'resource "aws_route_table" "signer" {}\n');
  put(
    'eph/main.tf',
    'ephemeral "aws_lambda_invocation" "x" {\n  function_name = "f"\n  payload = "{}"\n}\n',
  );
  put('jeph/main.tf.json', '{ "ephemeral": { "aws_lambda_invocation": { "x": {} } } }\n');
  put(
    'jesc/main.tf.json',
    '{ "remov\\u0065d": [{ "from": "aws_eip.old", "provisi\\u006fner": [{ "local-exec": {} }] }] }\n',
  );
  put('ovr/signer_override.tf', 'resource "aws_route_table" "signer" {}\n');
  put(
    'prov/main.tf',
    'resource "aws_vpc" "x" {\n  provisioner "local-exec" {\n    command = "aws ec2 create-route"\n  }\n}\n',
  );
  put('act/main.tf', 'action "aws_lambda_invoke" "x" {}\n');
  put('ext/main.tf', 'data "external" "x" {\n  program = ["sh"]\n}\n');
  put('json/main.tf.json', '{ "resource": { "aws_vpc": { "x": { "provisioner": [] } } } }\n');

  test('each hidden construct is found; comments, plain removed blocks and a WAF action are not', () => {
    const found = scanSource(root)
      .map((f) => f.address.split('/')[0])
      .sort();
    assert.deepEqual(found, [
      'act',
      'dyn',
      'eph',
      'ext',
      'jeph',
      'jesc',
      'jext',
      'json',
      'ovr',
      'ovr2',
      'prov',
      'rmprov',
    ]);
    assert.ok(scanSource(root).every((f) => f.rule === 'G3'));
  });

  test('the CLI exits 1 on a source with an override file and 0 on a clean one', () => {
    const cli = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
    assert.equal(cli('--source', join(root, 'ovr')).status, 1);
    assert.equal(cli('--source', join(root, 'clean')).status, 0);
  });
});

describe('CLI blocking proof (§8.11)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'iac-policy-'));
  after(() => rmSync(dir, { recursive: true, force: true }));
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
