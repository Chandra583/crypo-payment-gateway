#!/usr/bin/env node
/**
 * Gate 6 policy-as-code (05-lld §2.4 gate 6; charter §2.14; 01-hld.md §9;
 * 02-lld §9.1–9.2; 01-stack A.3 R2; RULES.md §10.2).
 *
 * Reads `terraform show -json <planfile>` output, one file per environment, and
 * fails on:
 *
 *   S1  no signer-zone subnet in the plan (nothing to protect means the plan
 *       is not the one we think it is);
 *   S2  a route out of the signer zone: any aws_route on a signer route table,
 *       an inline route or VPN route propagation on one, anything else
 *       attached to one (only the S3 gateway endpoint may be), or a signer
 *       subnet left on the main table;
 *   S3  a public IP on a signer subnet, or anything other than the signer, its
 *       route-table association and the allowed interface endpoints (KMS, ECR
 *       api/dkr, Logs) placed in one; or a placement block the plan's
 *       configuration does not show (a `dynamic` block), which cannot be traced;
 *   S4  signer security-group drift: inbound from anything but the api,
 *       sweeper and payout groups; outbound to anything but the endpoints
 *       group (443), Postgres (5432) or the S3 gateway endpoint (443); any CIDR
 *       rule, inline or dynamic rule, or legacy aws_security_group_rule on it;
 *       any other group allowed to reach it; a duplicated caller, endpoints or
 *       Postgres group (a look-alike tag); or one of those groups attached to
 *       something that is not its own kind of resource;
 *   S5  no KMS interface endpoint, with private DNS, inside the signer subnets;
 *   S6  the signer ECS service missing, duplicated, outside the signer subnets,
 *       on another group, or given a public IP; the signer group used by
 *       anything else; or ANY other reference, through any attribute, to a
 *       signer subnet, group, route table or task definition (a catch-all: a
 *       second service running the signer's task definition fails here);
 *   S7  a resource that touches the signer zone but has no instance in the
 *       plan, or whose count/for_each an input chooses: gate 6 plans with the
 *       example inputs, so real inputs would create what it never saw;
 *   G1  any ingress rule open to the internet: 0.0.0.0/0 … /7 or ::/0 … /3, on
 *       any group including the VPC default group (the "open-SG regression");
 *   G2  an S3 bucket without a full public-access block, or with a public ACL
 *       (the "public-S3 regression");
 *   G3  provisioners, CloudFormation, Cloud Control and other resources that
 *       build infrastructure the plan cannot show.
 *
 * Resource IDs are "known after apply" at plan time, so links between
 * resources are resolved through the plan's `configuration` references:
 * `var.x` is followed to the parent module's argument, `module.m.out` to the
 * child module's output, `each.value` / `count.index` to the resource's
 * for_each / count expression, until a resource is reached, and that resource
 * must be of the type the attribute names (a route_table_id must end at an
 * aws_route_table, not at an association it was read from). A link that
 * cannot be resolved (a local, a data source, a root input, a splat over a
 * module, a value read off another resource) is itself a violation where the
 * rule depends on it: this check never passes what it could not see.
 *
 * Known limit: when one resource block serves several ECS services through a
 * map lookup (`var.groups[each.value]`), the plan cannot say which instance
 * gets which group, so a caller group given to one extra service is not
 * caught. The signer's mTLS caller check (02-lld §9) is the second layer.
 *
 * Node built-ins only. Weakening a rule here weakens gate 6 (RULES.md §4.4,
 * §8.1); changes need CODEOWNERS review.
 *
 * Usage:  node check.mjs [--json] <plan.json>...
 * Exit 0 = pass. Exit 1 = violations (blocks the merge). Exit 2 = could not run.
 */
import { readFileSync } from 'node:fs';

/** The only callers allowed to reach the signer (02-lld §9.1). */
export const SIGNER_CALLERS = ['api', 'sweeper', 'payout'];

/**
 * Interface endpoints the signer subnets may hold: KMS (charter §2.14) and
 * what a Fargate task needs to boot (ECR api/dkr, CloudWatch Logs). Matched
 * against the end of service_name. Adding one widens the signer's egress.
 */
export const SIGNER_ENDPOINT_SERVICES = ['kms', 'ecr.api', 'ecr.dkr', 'logs'];

const PUBLIC_ACLS = new Set(['public-read', 'public-read-write', 'authenticated-read']);
/** Attributes that place a resource in subnets, at any depth. */
const SUBNET_ATTRS = new Set([
  'subnet_id',
  'subnet_ids',
  'subnets',
  'vpc_zone_identifier',
  'client_subnets',
]);
/** Attributes that attach security groups. `security_group_id` on a rule is the rule's owner (S4). */
const SG_ATTRS = new Set([
  'security_groups',
  'security_group_ids',
  'vpc_security_group_ids',
  'security_group_id',
]);
/** Attributes that attach something to a route table. */
const ROUTE_TABLE_ATTRS = new Set(['route_table_id', 'route_table_ids']);
/** Nested blocks that carry placement; a `dynamic` one is absent from the configuration. */
const PLACEMENT_BLOCKS = new Set([
  'network_configuration',
  'vpc_config',
  'vpc_options',
  'network_interface',
  'subnet_mapping',
]);
const SG_RULE_TYPES = new Set([
  'aws_vpc_security_group_ingress_rule',
  'aws_vpc_security_group_egress_rule',
]);
const RULE_TYPES = new Set([...SG_RULE_TYPES, 'aws_security_group_rule']);
const DB_TYPES = new Set(['aws_db_instance', 'aws_rds_cluster', 'aws_rds_cluster_instance']);
/** Resource types that create or change infrastructure the plan does not show (G3). */
const OPAQUE_TYPES = new Set([
  'aws_cloudformation_stack',
  'aws_cloudformation_stack_set',
  'aws_cloudformation_stack_set_instance',
  'aws_cloudcontrolapi_resource',
  'aws_servicecatalog_provisioned_product',
  'aws_ssm_association',
  'aws_lambda_invocation',
]);
/** Context references: they parameterise an expression but are not links. */
const CONTEXT_REF = /^(?:each|count|path|terraform|self)\./;
const ITERATION_REF = /^(?:each|count)\./;

// ── Plan model ───────────────────────────────────────────────────────────────

/** Strips instance keys from a module path: module.a["x"].module.b -> module.a.module.b */
function moduleKey(addr) {
  return addr.replace(/\[[^\]]*\]/g, '');
}

/** Indexes a plan's planned resources and configuration tree. Throws if it is not a plan. */
export function loadPlan(plan) {
  if (
    !plan ||
    typeof plan !== 'object' ||
    !plan.planned_values?.root_module ||
    !plan.configuration?.root_module
  ) {
    throw new Error('not a `terraform show -json` plan (planned_values/configuration missing)');
  }

  const resources = [];
  const walkPlanned = (mod) => {
    const moduleAddress = mod.address ?? '';
    for (const r of mod.resources ?? []) {
      if (r.mode !== 'managed') continue;
      resources.push({
        address: r.address,
        moduleAddress,
        type: r.type,
        name: r.name,
        index: r.index,
        values: r.values ?? {},
      });
    }
    for (const child of mod.child_modules ?? []) walkPlanned(child);
  };
  walkPlanned(plan.planned_values.root_module);

  const modules = new Map(); // moduleKey -> { config, parentKey, callName }
  const walkConfig = (config, key, parentKey, callName) => {
    const byName = new Map();
    for (const r of config.resources ?? []) {
      if (r.mode === 'managed') byName.set(`${r.type}.${r.name}`, r);
    }
    modules.set(key, { config, byName, parentKey, callName });
    for (const [name, call] of Object.entries(config.module_calls ?? {})) {
      const childKey = key ? `${key}.module.${name}` : `module.${name}`;
      walkConfig(call.module ?? {}, childKey, key, name);
    }
  };
  walkConfig(plan.configuration.root_module, '', null, null);

  const byAddress = new Map(resources.map((r) => [r.address, r]));
  return { resources, modules, byAddress };
}

function baseAddress(r) {
  const prefix = r.moduleAddress ? `${r.moduleAddress}.` : '';
  return `${prefix}${r.type}.${r.name}`;
}

/** The configuration block for a planned resource instance. */
function configOf(model, r) {
  return model.modules.get(moduleKey(r.moduleAddress))?.byName.get(`${r.type}.${r.name}`);
}

/** Walks an expression path such as ['network_configuration', 0, 'subnets']. */
function expressionAt(cfg, path) {
  let node = cfg?.expressions;
  for (const step of path) {
    if (node == null) return undefined;
    node = node[step];
  }
  return node;
}

/** Collects every reference list inside an expression subtree. */
function referencesIn(expr) {
  if (expr == null || typeof expr !== 'object') return [];
  if (Array.isArray(expr)) return expr.flatMap(referencesIn);
  const own = Array.isArray(expr.references) ? expr.references : [];
  const nested = Object.entries(expr)
    .filter(([k]) => k !== 'references' && k !== 'constant_value')
    .flatMap(([, v]) => referencesIn(v));
  return [...own, ...nested];
}

/**
 * Resolves a list of configuration references, made inside module `modKey`
 * (a planned module address), to planned resource instances.
 * Returns { resources: Map<address, resource>, unresolved: string[] }.
 */
export function resolve(model, modAddress, references, depth = 0) {
  const out = { resources: new Map(), unresolved: [] };
  if (depth > 32) {
    out.unresolved.push('(reference chain too deep)');
    return out;
  }
  const modKey = moduleKey(modAddress);
  const mod = model.modules.get(modKey);
  const keyed = new Map(); // type.name -> Set of "[key]" (empty set = whole resource)
  // A key computed from each.* / count.* can pick any instance, so a constant
  // key listed beside it (e.g. inside try()) must not narrow the result.
  const dynamicKey = references.some((r) => ITERATION_REF.test(r));
  const bareModules = new Set(); // `module.x` listed without any `module.x.<output>`
  const outputModules = new Set();

  for (const ref of references) {
    if (CONTEXT_REF.test(ref)) continue;
    if (ref.startsWith('var.')) {
      const name = ref.slice(4).split(/[.[]/)[0];
      if (!mod || mod.parentKey === null) {
        out.unresolved.push(`${ref} (a root input, not a resource)`);
        continue;
      }
      const parent = model.modules.get(mod.parentKey);
      const arg = parent?.config.module_calls?.[mod.callName]?.expressions?.[name];
      const refs = referencesIn(arg);
      if (refs.length === 0) {
        out.unresolved.push(`${ref} (module argument is not a reference)`);
        continue;
      }
      // The parent's planned address is our address minus the last module segment.
      const parentAddress = modAddress.replace(/\.?module\.[^.]+(\[[^\]]*\])?$/, '');
      merge(out, resolve(model, parentAddress, refs, depth + 1));
      continue;
    }
    if (ref.startsWith('module.')) {
      const m = /^module\.([^.[]+)(\[[^\]]*\])?\.([^.[]+)/.exec(ref);
      if (!m) {
        // Bare `module.x`: normally listed beside `module.x.out`, which is
        // followed. Alone (a splat over a module) it names no output to trace.
        bareModules.add(/^module\.([^.[]+)/.exec(ref)?.[1] ?? ref);
        continue;
      }
      outputModules.add(m[1]);
      const childAddress = `${modAddress ? `${modAddress}.` : ''}module.${m[1]}${m[2] ?? ''}`;
      const child = model.modules.get(moduleKey(childAddress));
      const outputExpr = child?.config.outputs?.[m[3]]?.expression;
      const refs = referencesIn(outputExpr);
      if (!child || refs.length === 0) {
        out.unresolved.push(`${ref} (output not found or not a reference)`);
        continue;
      }
      merge(out, resolve(model, childAddress, refs, depth + 1));
      continue;
    }
    if (ref.startsWith('local.') || ref.startsWith('data.')) {
      out.unresolved.push(`${ref} (locals and data sources are not traced)`);
      continue;
    }
    const m = /^([a-z0-9_]+)\.([A-Za-z0-9_-]+)(\[[^\]]+\])?/.exec(ref);
    if (!m) {
      out.unresolved.push(`${ref} (unrecognised reference)`);
      continue;
    }
    const typeName = `${m[1]}.${m[2]}`;
    if (!keyed.has(typeName)) keyed.set(typeName, new Set());
    if (m[3]) keyed.get(typeName).add(m[3]);
  }

  for (const name of bareModules) {
    if (!outputModules.has(name)) {
      out.unresolved.push(`module.${name} (no specific output referenced, e.g. a splat)`);
    }
  }

  for (const [typeName, keys] of keyed) {
    const base = `${modAddress ? `${modAddress}.` : ''}${typeName}`;
    const matches = model.resources.filter((r) => baseAddress(r) === base);
    const picked =
      keys.size === 0 || dynamicKey
        ? matches
        : matches.filter((r) => keys.has(r.address.slice(base.length)));
    if (picked.length === 0) {
      out.unresolved.push(`${typeName}${[...keys].join('')} (no planned instance)`);
      continue;
    }
    for (const r of picked) out.resources.set(r.address, r);
  }
  return out;
}

function merge(into, from) {
  for (const [k, v] of from.resources) into.resources.set(k, v);
  into.unresolved.push(...from.unresolved);
}

/**
 * The resource type a link attribute must end at. A link read off another
 * resource (`aws_route_table_association.x.route_table_id`,
 * `aws_vpc.x.default_route_table_id`, a rule's `security_group_id`) ends at
 * that other resource, not at the thing it names, so it cannot be traced.
 */
const LINK_TYPE = {
  subnet_id: 'aws_subnet',
  subnet_ids: 'aws_subnet',
  subnets: 'aws_subnet',
  vpc_zone_identifier: 'aws_subnet',
  client_subnets: 'aws_subnet',
  route_table_id: 'aws_route_table',
  route_table_ids: 'aws_route_table',
  security_groups: 'aws_security_group',
  security_group_ids: 'aws_security_group',
  vpc_security_group_ids: 'aws_security_group',
  security_group_id: 'aws_security_group',
  referenced_security_group_id: 'aws_security_group',
  source_security_group_id: 'aws_security_group',
  bucket: 'aws_s3_bucket',
};

/**
 * Resolves one attribute (or nested-block path) of a planned resource. When
 * the only link is `each.*` / `count.*` (`subnet_id = each.value`), the link
 * is the resource's for_each / count expression. A reference that resolves to
 * nothing at all, or to the wrong type of resource, is reported as
 * unresolved, never as "outside the zone".
 */
function resolveAttr(model, r, path) {
  const cfg = configOf(model, r);
  const refs = referencesIn(expressionAt(cfg, path));
  if (refs.length === 0) return { resources: new Map(), unresolved: [], literal: true };
  let res = resolve(model, r.moduleAddress, refs);
  if (res.resources.size === 0 && res.unresolved.length === 0) {
    const iteration = refs.some((x) => x.startsWith('each.'))
      ? cfg?.for_each_expression
      : refs.some((x) => x.startsWith('count.'))
        ? cfg?.count_expression
        : undefined;
    const iterationRefs = referencesIn(iteration);
    if (iterationRefs.length > 0) res = resolve(model, r.moduleAddress, iterationRefs);
    if (res.resources.size === 0 && res.unresolved.length === 0) {
      res.unresolved.push(`${refs.join(', ')} (resolves to no resource)`);
    }
  }
  const expected = LINK_TYPE[path[path.length - 1]];
  if (expected) {
    for (const [address, target] of res.resources) {
      if (target.type === expected) continue;
      res.resources.delete(address);
      res.unresolved.push(`${address} is a ${target.type}, not an ${expected}`);
    }
  }
  return { ...res, literal: false };
}

/** Paths to every attribute in `names`, at any depth, that has an expression. */
function pathsFor(model, r, names) {
  return attributePaths(configOf(model, r)?.expressions, names);
}

const tag = (r, k) => r.values.tags?.[k] ?? r.values.tags_all?.[k];
const ofType = (model, t) => model.resources.filter((r) => r.type === t);

// ── Rules ────────────────────────────────────────────────────────────────────

/** Runs every rule over one indexed plan. Returns [{ rule, address, detail }]. */
export function checkPlan(model) {
  const findings = [];
  const fail = (rule, address, detail) => findings.push({ rule, address, detail });

  const signerSubnets = new Set(
    ofType(model, 'aws_subnet')
      .filter((r) => tag(r, 'Zone') === 'signer')
      .map((r) => r.address),
  );
  const signerSgs = new Set(
    ofType(model, 'aws_security_group')
      .filter((r) => tag(r, 'Zone') === 'signer')
      .map((r) => r.address),
  );
  const sg = (address) => model.byAddress.get(address);

  // S1 — the zone exists.
  if (signerSubnets.size === 0) {
    fail('S1', '(plan)', 'no aws_subnet tagged Zone=signer: the signer zone is missing');
  }
  if (signerSgs.size === 0) {
    fail('S4', '(plan)', 'no aws_security_group tagged Zone=signer: the signer group is missing');
  }

  // The groups the signer trusts are found by tag, so each tag must name one
  // group: a second group carrying a caller's, the endpoints' or Postgres's
  // tag would inherit that trust (a look-alike).
  const groups = ofType(model, 'aws_security_group');
  const groupsTagged = (k, v) => groups.filter((r) => tag(r, k) === v);
  const protectedGroups = new Map(); // address -> 'caller' | 'endpoints' | 'postgres'
  for (const [k, v, role] of [
    ['Zone', 'signer', 'signer'],
    ['Zone', 'endpoints', 'endpoints'],
    ['Service', 'postgres', 'postgres'],
    ...SIGNER_CALLERS.map((c) => ['Service', c, 'caller']),
  ]) {
    const found = groupsTagged(k, v);
    if (found.length > 1) {
      fail(
        'S4',
        found.map((r) => r.address).join(', '),
        `${found.length} security groups tagged ${k}=${v}; the signer trusts that tag, so it must name exactly one group`,
      );
    }
    if (role !== 'signer') for (const r of found) protectedGroups.set(r.address, role);
  }

  // S2 — no route out.
  const signerRouteTables = new Set();
  let signerAssociations = 0;
  for (const assoc of ofType(model, 'aws_route_table_association')) {
    const subnets = resolveAttr(model, assoc, ['subnet_id']);
    if (subnets.unresolved.length > 0 || (subnets.literal && !assoc.values.gateway_id)) {
      fail(
        'S2',
        assoc.address,
        `subnet link cannot be resolved (${subnets.unresolved.join('; ') || 'not a reference'})`,
      );
      continue;
    }
    if (![...subnets.resources.keys()].some((a) => signerSubnets.has(a))) continue;
    signerAssociations += 1;
    const tables = resolveAttr(model, assoc, ['route_table_id']);
    if (tables.unresolved.length > 0 || tables.resources.size === 0) {
      fail('S2', assoc.address, 'signer subnet association: route table cannot be resolved');
      continue;
    }
    for (const a of tables.resources.keys()) signerRouteTables.add(a);
  }
  if (signerSubnets.size > 0 && signerAssociations < signerSubnets.size) {
    fail(
      'S2',
      '(plan)',
      `${signerSubnets.size} signer subnet(s) but ${signerAssociations} explicit route-table ` +
        'association(s): an unassociated signer subnet would use the main route table',
    );
  }
  for (const rtAddress of signerRouteTables) {
    const rt = model.byAddress.get(rtAddress);
    const inline = expressionAt(configOf(model, rt), ['route']);
    const inlineValues = rt.values.route;
    if (inline !== undefined || (Array.isArray(inlineValues) && inlineValues.length > 0)) {
      fail('S2', rtAddress, 'signer route table declares inline routes; it must have none');
    }
    const vgws = rt.values.propagating_vgws;
    if (
      expressionAt(configOf(model, rt), ['propagating_vgws']) !== undefined ||
      (Array.isArray(vgws) && vgws.length > 0)
    ) {
      fail('S2', rtAddress, 'signer route table propagates VPN gateway routes; it must not');
    }
  }
  // Anything else attached to a signer route table (VPN route propagation, an
  // endpoint-route-table association, a gateway endpoint other than S3) adds
  // routes to it. Only the S3 gateway endpoint may (charter §2.14 boot path).
  for (const r of model.resources) {
    if (r.type === 'aws_route_table_association' || r.type === 'aws_route') continue; // above
    for (const path of pathsFor(model, r, ROUTE_TABLE_ATTRS)) {
      const tables = resolveAttr(model, r, path);
      if (tables.unresolved.length > 0 || tables.literal) {
        fail(
          'S2',
          r.address,
          `${path.join('.')} cannot be traced to a route table; cannot prove it is not the signer table`,
        );
        continue;
      }
      if (![...tables.resources.keys()].some((a) => signerRouteTables.has(a))) continue;
      const s3Gateway =
        r.type === 'aws_vpc_endpoint' &&
        r.values.vpc_endpoint_type === 'Gateway' &&
        String(r.values.service_name ?? '').endsWith('.s3');
      if (!s3Gateway) {
        fail(
          'S2',
          r.address,
          `${r.type} attaches to the signer route table; only the S3 gateway endpoint may`,
        );
      }
    }
  }
  for (const route of ofType(model, 'aws_route')) {
    const tables = resolveAttr(model, route, ['route_table_id']);
    if (tables.unresolved.length > 0 || tables.resources.size === 0) {
      fail(
        'S2',
        route.address,
        'route table cannot be resolved; cannot prove it is not the signer table',
      );
      continue;
    }
    for (const a of tables.resources.keys()) {
      if (signerRouteTables.has(a)) {
        fail('S2', route.address, `adds a route to signer route table ${a}`);
      }
    }
  }

  // S3 — no public IPs and nothing foreign in the signer subnets.
  for (const address of signerSubnets) {
    const s = model.byAddress.get(address);
    if (s.values.map_public_ip_on_launch !== false) {
      fail('S3', address, 'signer subnet must set map_public_ip_on_launch = false');
    }
    if (s.values.assign_ipv6_address_on_creation === true) {
      fail('S3', address, 'signer subnet must not auto-assign IPv6 addresses');
    }
  }
  const signerEcs = ofType(model, 'aws_ecs_service').filter(
    (r) => tag(r, 'Service') === 'signer' || r.values.name === 'signer',
  );
  const signerEcsAddrs = new Set(signerEcs.map((r) => r.address));
  for (const r of model.resources) {
    if (r.type === 'aws_route_table_association') continue; // checked by S2
    const cfg = configOf(model, r);
    // `terraform show -json` leaves `dynamic` blocks out of the configuration,
    // so a placement block present in the plan but not in the configuration
    // cannot be traced.
    for (const [block, value] of Object.entries(r.values)) {
      if (
        PLACEMENT_BLOCKS.has(block) &&
        Array.isArray(value) &&
        value.length > 0 &&
        expressionAt(cfg, [block]) === undefined
      ) {
        fail(
          'S3',
          r.address,
          `${block} is not in the plan's configuration (a dynamic block?); cannot prove it is outside the signer zone`,
        );
      }
    }
    for (const path of attributePaths(cfg?.expressions, SUBNET_ATTRS)) {
      const res = resolveAttr(model, r, path);
      if (res.unresolved.length > 0 || res.literal) {
        const why = res.literal ? 'is a hard-coded value' : 'cannot be resolved';
        fail(
          'S3',
          r.address,
          `${path.join('.')} ${why}; cannot prove it is outside the signer zone`,
        );
        continue;
      }
      const hits = [...res.resources.keys()].filter((a) => signerSubnets.has(a));
      if (hits.length === 0) continue;
      const allowed = signerEcsAddrs.has(r.address) || allowedSignerEndpoint(r);
      if (!allowed) {
        fail(
          'S3',
          r.address,
          `places a ${r.type}${r.values.service_name ? ` (${r.values.service_name})` : ''} in the signer subnets; only the signer and the ${SIGNER_ENDPOINT_SERVICES.join(', ')} interface endpoints belong there`,
        );
      }
    }
  }

  // S4 — the signer security group.
  for (const address of signerSgs) {
    const group = model.byAddress.get(address);
    const cfg = configOf(model, group);
    for (const dir of ['ingress', 'egress']) {
      // A `dynamic` rule block is absent from the configuration but present
      // in the planned values, so both are checked.
      const planned = group.values[dir];
      if (
        expressionAt(cfg, [dir]) !== undefined ||
        (Array.isArray(planned) && planned.length > 0)
      ) {
        fail(
          'S4',
          address,
          `declares inline or dynamic ${dir} rules; use aws_vpc_security_group_${dir}_rule resources`,
        );
      }
    }
  }
  for (const rule of ofType(model, 'aws_security_group_rule')) {
    // Legacy rules are banned near the signer: on its group, or pointing at it.
    for (const attr of ['security_group_id', 'source_security_group_id']) {
      if (expressionAt(configOf(model, rule), [attr]) === undefined) continue;
      const res = resolveAttr(model, rule, [attr]);
      const touches = [...res.resources.keys()].some((a) => signerSgs.has(a));
      if (res.unresolved.length > 0 || touches) {
        fail(
          'S4',
          rule.address,
          `legacy aws_security_group_rule whose ${attr} is (or may be) the signer group`,
        );
      }
    }
  }
  for (const rule of model.resources.filter((r) => SG_RULE_TYPES.has(r.type))) {
    const ingress = rule.type === 'aws_vpc_security_group_ingress_rule';
    const target = resolveAttr(model, rule, ['security_group_id']);
    if (target.unresolved.length > 0 || target.resources.size === 0) {
      fail(
        'S4',
        rule.address,
        'security_group_id cannot be resolved; cannot prove it is not the signer group',
      );
      continue;
    }
    const peer = resolveAttr(model, rule, ['referenced_security_group_id']);
    const onSigner = [...target.resources.keys()].some((a) => signerSgs.has(a));

    if (!onSigner) {
      // Another group's EGRESS pointing at the signer is a path to it: only the
      // callers may have one. (Another group's INGRESS from the signer is the
      // signer reaching out, which the signer's own egress rules govern.)
      if (ingress) continue;
      if (peer.unresolved.length > 0) {
        fail(
          'S4',
          rule.address,
          `egress destination cannot be traced (${peer.unresolved.join('; ')}); cannot prove it is not the signer group`,
        );
        continue;
      }
      const toSigner = [...peer.resources.keys()].some((a) => signerSgs.has(a));
      if (!toSigner) continue;
      const owners = [...target.resources.values()].map((r) => tag(r, 'Service'));
      if (!owners.every((s) => SIGNER_CALLERS.includes(s))) {
        fail(
          'S4',
          rule.address,
          `lets ${owners.join(', ') || 'an unnamed group'} reach the signer; only ${SIGNER_CALLERS.join(', ')} may`,
        );
      }
      continue;
    }

    const v = rule.values;
    const cidrs = [v.cidr_ipv4, v.cidr_ipv6].filter(Boolean);
    if (
      cidrs.length > 0 ||
      expressionAt(configOf(model, rule), ['cidr_ipv4']) ||
      expressionAt(configOf(model, rule), ['cidr_ipv6'])
    ) {
      fail(
        'S4',
        rule.address,
        `CIDR rule on the signer group (${cidrs.join(', ') || 'computed CIDR'}); only group references are allowed`,
      );
      continue;
    }
    if (v.ip_protocol !== 'tcp' || v.from_port !== v.to_port) {
      fail('S4', rule.address, 'signer rules must be single-port TCP');
      continue;
    }

    if (ingress) {
      const sources = [...peer.resources.values()];
      const ok =
        peer.unresolved.length === 0 &&
        sources.length === 1 &&
        sources[0].type === 'aws_security_group' &&
        SIGNER_CALLERS.includes(tag(sources[0], 'Service'));
      if (!ok) {
        fail(
          'S4',
          rule.address,
          `inbound to the signer from ${describe(peer)}; only the ${SIGNER_CALLERS.join(', ')} groups may call it`,
        );
      }
      continue;
    }

    // Egress from the signer.
    const dests = [...peer.resources.values()];
    const prefix = resolveAttr(model, rule, ['prefix_list_id']);
    const toEndpoints =
      dests.length === 1 && tag(dests[0], 'Zone') === 'endpoints' && v.from_port === 443;
    const toPostgres =
      dests.length === 1 && tag(dests[0], 'Service') === 'postgres' && v.from_port === 5432;
    const prefixEndpoints = [...prefix.resources.values()];
    const toS3Gateway =
      dests.length === 0 &&
      prefix.unresolved.length === 0 &&
      prefixEndpoints.length === 1 &&
      prefixEndpoints[0].type === 'aws_vpc_endpoint' &&
      prefixEndpoints[0].values.vpc_endpoint_type === 'Gateway' &&
      String(prefixEndpoints[0].values.service_name ?? '').endsWith('.s3') &&
      v.from_port === 443;
    if (peer.unresolved.length > 0 || !(toEndpoints || toPostgres || toS3Gateway)) {
      fail(
        'S4',
        rule.address,
        `outbound from the signer to ${describe(peer, prefix)}; allowed: endpoints group 443, Postgres 5432, S3 gateway endpoint 443`,
      );
    }
  }

  // S5 — KMS interface endpoint in the signer subnets.
  const kms = ofType(model, 'aws_vpc_endpoint').filter(
    (r) =>
      r.values.vpc_endpoint_type === 'Interface' &&
      String(r.values.service_name ?? '').endsWith('.kms'),
  );
  const goodKms = kms.filter((r) => {
    const subnets = resolveAttr(model, r, ['subnet_ids']);
    const addrs = [...subnets.resources.keys()];
    return (
      r.values.private_dns_enabled === true &&
      subnets.unresolved.length === 0 &&
      addrs.length > 0 &&
      addrs.every((a) => signerSubnets.has(a))
    );
  });
  if (goodKms.length === 0) {
    fail(
      'S5',
      '(plan)',
      'no KMS interface endpoint with private DNS inside the signer subnets (charter §2.14)',
    );
  }

  // S6 — the signer's ECS service, and nothing else on the signer group.
  if (signerEcs.length !== 1) {
    fail('S6', '(plan)', `expected exactly one signer ECS service, found ${signerEcs.length}`);
  }
  for (const svc of signerEcs) {
    const nc = ['network_configuration', 0];
    const subnets = resolveAttr(model, svc, [...nc, 'subnets']);
    const sgs = resolveAttr(model, svc, [...nc, 'security_groups']);
    const subnetAddrs = [...subnets.resources.keys()];
    const sgAddrs = [...sgs.resources.keys()];
    if (
      subnets.unresolved.length > 0 ||
      subnetAddrs.length === 0 ||
      !subnetAddrs.every((a) => signerSubnets.has(a))
    ) {
      fail('S6', svc.address, 'signer service must run only in the signer subnets');
    }
    if (
      sgs.unresolved.length > 0 ||
      sgAddrs.length === 0 ||
      !sgAddrs.every((a) => signerSgs.has(a))
    ) {
      fail('S6', svc.address, 'signer service must use only the signer security group');
    }
    if (svc.values.network_configuration?.[0]?.assign_public_ip !== false) {
      fail('S6', svc.address, 'signer service must set assign_public_ip = false');
    }
  }
  // Who wears which group. The signer group: only the signer service. The
  // groups the signer trusts (callers, endpoints, Postgres): only their own
  // kind of resource, or the trust leaks to whatever else wears them.
  const mayWear = {
    caller: (r) => r.type === 'aws_ecs_service',
    endpoints: (r) => allowedSignerEndpoint(r),
    postgres: (r) => DB_TYPES.has(r.type),
  };
  for (const r of model.resources) {
    if (signerEcsAddrs.has(r.address) || RULE_TYPES.has(r.type)) continue; // S6 above; S4
    for (const path of pathsFor(model, r, SG_ATTRS)) {
      const res = resolveAttr(model, r, path);
      if (res.unresolved.length > 0 || res.literal) {
        fail(
          'S6',
          r.address,
          `${path.join('.')} cannot be traced to a group; cannot prove it is not the signer group`,
        );
        continue;
      }
      for (const a of res.resources.keys()) {
        if (signerSgs.has(a)) {
          fail(
            'S6',
            r.address,
            `${r.type} uses the signer security group; only the signer service may`,
          );
        }
        const role = protectedGroups.get(a);
        if (role && !mayWear[role](r)) {
          fail(
            'S4',
            r.address,
            `${r.type} wears ${a} (a group the signer trusts as ${role}); only ${role === 'caller' ? 'ECS services' : role === 'endpoints' ? `the ${SIGNER_ENDPOINT_SERVICES.join(', ')} interface endpoints` : 'the database'} may`,
          );
        }
      }
    }
  }

  // The zone: everything a link must not reach except through the wiring above.
  const signerTaskDefs = new Set(
    ofType(model, 'aws_ecs_task_definition')
      .filter((r) => tag(r, 'Service') === 'signer')
      .map((r) => r.address),
  );
  for (const svc of signerEcs) {
    for (const a of resolveAttr(model, svc, ['task_definition']).resources.keys()) {
      signerTaskDefs.add(a);
    }
  }
  const zone = new Map(); // address -> [rule, what it is]
  for (const a of signerSubnets) zone.set(a, ['S3', 'a signer subnet']);
  for (const a of signerSgs) zone.set(a, ['S6', 'the signer security group']);
  for (const a of signerRouteTables) zone.set(a, ['S2', 'the signer route table']);
  for (const a of signerTaskDefs) zone.set(a, ['S6', 'the signer task definition']);

  // S6 (catch-all) — the rules above check the attributes known to place,
  // attach or route. Every OTHER reference of every resource is walked too, so
  // a link through an attribute nobody listed (a CloudFormation parameter, an
  // event target, a second service running the signer's task definition)
  // fails. The one allowed link: the signer service's own task_definition.
  const checkedAbove = new Set([...SUBNET_ATTRS, ...SG_ATTRS, ...ROUTE_TABLE_ATTRS]);
  for (const r of model.resources) {
    if (
      RULE_TYPES.has(r.type) ||
      r.type === 'aws_route' ||
      r.type === 'aws_route_table_association'
    ) {
      continue; // S4, S2
    }
    for (const path of referencePaths(configOf(model, r)?.expressions)) {
      const attr = path[path.length - 1];
      if (checkedAbove.has(attr)) continue;
      for (const a of resolveAttr(model, r, path).resources.keys()) {
        const hit = zone.get(a);
        if (!hit) continue;
        if (attr === 'task_definition' && signerEcsAddrs.has(r.address) && signerTaskDefs.has(a)) {
          continue;
        }
        fail(
          hit[0],
          r.address,
          `${path.join('.')} links to ${hit[1]} (${a}); only the signer's own wiring may`,
        );
      }
    }
  }

  // S7 and G3 work on the configuration, so they also see resource blocks that
  // have no planned instance.
  const blocks = [];
  for (const [key, mod] of model.modules) {
    for (const [typeName, cfg] of mod.byName) {
      blocks.push({ key, typeName, cfg, address: `${key ? `${key}.` : ''}${typeName}` });
    }
  }

  // S7 — everything that touches the zone is visible in the plan. Gate 6 plans
  // with terraform.tfvars.example; a block that touches the zone but has no
  // instance there, or whose instance set an input chooses, would create
  // something with real inputs that the gate never saw.
  const linksToZone = (key, refs) =>
    [
      ...resolve(
        model,
        key,
        refs.filter((x) => !CONTEXT_REF.test(x)),
      ).resources.keys(),
    ].some((a) => zone.has(a));
  for (const { key, typeName, cfg, address } of blocks) {
    const iterationRefs = referencesIn(cfg.for_each_expression ?? cfg.count_expression);
    if (!linksToZone(key, [...referencesIn(cfg.expressions), ...iterationRefs])) continue;
    const instances = model.resources.filter(
      (r) => moduleKey(r.moduleAddress) === key && `${r.type}.${r.name}` === typeName,
    ).length;
    const chosenBy = resolve(
      model,
      key,
      iterationRefs.filter((x) => !CONTEXT_REF.test(x)),
    ).unresolved;
    if (instances === 0) {
      fail(
        'S7',
        address,
        'touches the signer zone but has no instance in the plan (the example inputs); gate 6 cannot see what it would create',
      );
    } else if (chosenBy.length > 0) {
      fail(
        'S7',
        address,
        `touches the signer zone and its count/for_each depends on an input (${chosenBy.join('; ')}); other inputs would create what gate 6 never saw`,
      );
    }
  }

  // G3 — nothing that builds infrastructure the plan cannot show: provisioners
  // (local-exec can call the AWS CLI), CloudFormation, Cloud Control and the
  // like. Their effects are opaque to every rule above.
  for (const { cfg, address } of blocks) {
    if (Array.isArray(cfg.provisioners) && cfg.provisioners.length > 0) {
      fail('G3', address, 'declares provisioners; what they do is invisible to the plan');
    }
    if (OPAQUE_TYPES.has(cfg.type)) {
      fail('G3', address, `${cfg.type} creates resources the plan cannot show`);
    }
  }

  // G1 — no ingress open to the world.
  for (const r of ofType(model, 'aws_vpc_security_group_ingress_rule')) {
    const open = [r.values.cidr_ipv4, r.values.cidr_ipv6].filter(worldCidr);
    if (open.length > 0) fail('G1', r.address, `ingress open to ${open.join(', ')}`);
  }
  for (const r of ofType(model, 'aws_security_group_rule')) {
    if (r.values.type === 'ingress' && openCidrs(r.values)) {
      fail('G1', r.address, 'ingress open to the internet');
    }
  }
  for (const r of model.resources) {
    if (r.type !== 'aws_security_group' && r.type !== 'aws_default_security_group') continue;
    for (const block of Array.isArray(r.values.ingress) ? r.values.ingress : []) {
      if (openCidrs(block)) fail('G1', r.address, 'inline ingress open to the internet');
    }
  }

  // G2 — no public S3.
  const pabs = ofType(model, 'aws_s3_bucket_public_access_block');
  for (const bucket of ofType(model, 'aws_s3_bucket')) {
    const guarded = pabs.some((p) => {
      const target = resolveAttr(model, p, ['bucket']);
      const v = p.values;
      return (
        target.resources.has(bucket.address) &&
        v.block_public_acls === true &&
        v.block_public_policy === true &&
        v.ignore_public_acls === true &&
        v.restrict_public_buckets === true
      );
    });
    if (!guarded) {
      fail(
        'G2',
        bucket.address,
        'S3 bucket without a full public-access block (all four flags true)',
      );
    }
  }
  for (const acl of ofType(model, 'aws_s3_bucket_acl')) {
    if (PUBLIC_ACLS.has(acl.values.acl)) fail('G2', acl.address, `public ACL "${acl.values.acl}"`);
  }

  return findings;
}

/**
 * A CIDR that spans a large share of the internet: IPv4 /0 … /7 or IPv6
 * /0 … /3 (2000::/3 is all global unicast). Catches 0.0.0.0/0 and also the
 * 0.0.0.0/1 + 128.0.0.0/1 pair that means the same thing.
 */
function worldCidr(c) {
  const m = typeof c === 'string' ? /^([^/]+)\/(\d{1,3})$/.exec(c.trim()) : null;
  if (!m) return false;
  return Number(m[2]) <= (m[1].includes(':') ? 3 : 7);
}

function openCidrs(v) {
  return [...(v.cidr_blocks ?? []), ...(v.ipv6_cidr_blocks ?? [])].some(worldCidr);
}

/** An interface endpoint the signer subnets may hold (SIGNER_ENDPOINT_SERVICES). */
function allowedSignerEndpoint(r) {
  const name = String(r.values.service_name ?? '');
  return (
    r.type === 'aws_vpc_endpoint' &&
    r.values.vpc_endpoint_type === 'Interface' &&
    SIGNER_ENDPOINT_SERVICES.some((s) => name.endsWith(`.${s}`))
  );
}

/** Paths to every expression (including inside nested blocks) that carries references. */
function referencePaths(expressions, prefix = []) {
  const paths = [];
  if (!expressions || typeof expressions !== 'object') return paths;
  for (const [key, value] of Object.entries(expressions)) {
    if (Array.isArray(value)) {
      value.forEach((block, i) => paths.push(...referencePaths(block, [...prefix, key, i])));
    } else if (value && typeof value === 'object' && Array.isArray(value.references)) {
      paths.push([...prefix, key]);
    }
  }
  return paths;
}

/** Paths to every attribute (including inside nested blocks) whose name is in `names`. */
function attributePaths(expressions, names, prefix = []) {
  const paths = [];
  if (!expressions || typeof expressions !== 'object') return paths;
  for (const [key, value] of Object.entries(expressions)) {
    if (names.has(key)) paths.push([...prefix, key]);
    else if (Array.isArray(value)) {
      value.forEach((block, i) => paths.push(...attributePaths(block, names, [...prefix, key, i])));
    }
  }
  return paths;
}

function describe(...results) {
  const parts = [];
  for (const res of results) {
    for (const r of res.resources.values()) {
      parts.push(`${r.address}${tag(r, 'Service') ? ` (${tag(r, 'Service')})` : ''}`);
    }
    parts.push(...res.unresolved);
  }
  return parts.join(', ') || 'an unresolved target';
}

// ── CLI ──────────────────────────────────────────────────────────────────────

function main(argv) {
  const json = argv.includes('--json');
  const files = argv.filter((a) => a !== '--json');
  if (files.length === 0) {
    console.error('usage: node check.mjs [--json] <plan.json>...');
    return 2;
  }

  const results = [];
  for (const file of files) {
    let model;
    try {
      model = loadPlan(JSON.parse(readFileSync(file, 'utf8')));
    } catch (err) {
      console.error(`iac-policy could not read ${file}: ${err.message}`);
      return 2;
    }
    results.push({ file, findings: checkPlan(model) });
  }

  const total = results.reduce((n, r) => n + r.findings.length, 0);
  if (json) {
    console.log(JSON.stringify({ results }, null, 2));
  } else {
    for (const { file, findings } of results) {
      for (const f of findings) console.log(`✗ [${f.rule}] ${file}: ${f.address}\n    ${f.detail}`);
      if (findings.length === 0) console.log(`✓ ${file}`);
    }
  }
  if (total > 0) {
    if (!json) {
      console.error(
        `\n${total} gate 6 policy violation(s) — FAILS. Fix the Terraform; never loosen ` +
          'these rules to get green (RULES.md §4.4, §8.1).',
      );
    }
    return 1;
  }
  if (!json) console.log('iac-policy PASS — signer zone sealed; no open ingress; no public S3.');
  return 0;
}

// Only run when invoked directly, so the module stays importable by tests.
// exitCode (not exit()) lets piped --json output flush before the process ends.
if (process.argv[1] && process.argv[1].endsWith('check.mjs')) {
  process.exitCode = main(process.argv.slice(2));
}
