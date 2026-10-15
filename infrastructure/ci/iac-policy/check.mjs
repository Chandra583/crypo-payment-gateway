#!/usr/bin/env node
/**
 * Gate 6 policy-as-code (05-lld §2.4 gate 6; charter §2.14; 01-hld.md §9;
 * 02-lld §9.1–9.2; 01-stack A.3 R2; RULES.md §10.2).
 *
 * What it is for: a safety net that keeps honest mistakes and regressions out
 * of the signer zone and the edge. It is strict by construction (only approved
 * resource types, every link must be traced, anything it cannot see fails), but
 * no static check of a plan can stop someone writing deliberately evasive
 * Terraform; that is what the named CODEOWNERS review of infrastructure/ is
 * for (RULES.md §12.4; 05-lld §2.4 gate 6 "a required second review").
 *
 * Reads `terraform show -json <planfile>` output, one file per environment, and
 * fails on:
 *
 *   T1  a resource type not in ALLOWED_TYPES, or any data source;
 *   S1  no signer-zone subnet in the plan (nothing to protect means the plan
 *       is not the one we think it is);
 *   S2  a route out of the signer zone: any aws_route on a signer route table,
 *       an inline route or VPN route propagation on one, anything else
 *       attached to one (only the S3 gateway endpoint may be), a gateway or
 *       non-signer subnet associated with one, an association whose route
 *       table cannot be traced, or a signer subnet left on the main table;
 *   S3  a public IP on a signer subnet, or anything other than the signer, its
 *       route-table association and the allowed interface endpoints (KMS, ECR
 *       api/dkr, Logs) placed in one;
 *   S4  signer security-group drift: inbound from anything but the api,
 *       sweeper and payout groups; outbound to anything but the endpoints
 *       group (443), Postgres (5432) or the S3 gateway endpoint (443); any CIDR
 *       rule, inline or dynamic rule, or legacy aws_security_group_rule on it;
 *       any other group allowed to reach it (inline egress included); a
 *       duplicated caller, endpoints or Postgres group (a look-alike tag); one
 *       of those groups attached to something that is not its own kind of
 *       resource; a caller group picked out for an ECS service that is not that
 *       caller; or two ECS services tagged as the same caller;
 *   S5  no KMS interface endpoint, with private DNS, inside the signer subnets;
 *   S6  the signer ECS service missing, duplicated, outside the signer subnets,
 *       on another group, or given a public IP; the signer group used by
 *       anything else; any ECS service whose task_definition cannot be traced;
 *       or ANY other reference, through any attribute, to a signer subnet,
 *       group, route table or task definition (a catch-all: a second service
 *       running the signer's task definition fails here);
 *   S7  a resource block with no instance in any environment's plan (no rule
 *       could check it), or one that touches the signer zone with a
 *       count/for_each an input chooses: gate 6 plans with the example inputs,
 *       so real inputs would create what it never saw;
 *   G1  any ingress rule from public address space, or from a CIDR unknown at
 *       plan time, on any group including the VPC default group: only RFC
 *       1918, RFC 6598 and IPv6 ULA ranges may be CIDR sources (the "open-SG
 *       regression");
 *   G2  an S3 bucket without a full public-access block, or with a public ACL
 *       (the "public-S3 regression");
 *   G3  anything the plan cannot show: provisioners, Terraform actions, a
 *       module instance (count/for_each) or a module from outside the
 *       repository; and, with --source, override files, `dynamic` blocks (left
 *       out of the plan's configuration, so their links cannot be traced),
 *       provisioners (also in `removed` blocks), actions, ephemeral resources
 *       and data "external" in the source.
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
 * Known limits (documented, and why the CODEOWNERS review exists):
 *   - when one resource block serves several ECS services through a map
 *     lookup (`var.groups[each.value]`), the plan cannot say which instance
 *     gets which group, so a caller group given to one extra service is not
 *     caught; the signer's mTLS caller check (02-lld §9) is the second layer;
 *   - a local that feeds for_each, beside a link the checker can trace
 *     (try(each.value, …)), is not seen; a key computed from another
 *     instance's id reads like a plain constant key; a value rewritten by a
 *     function is traced to its source;
 *   - a CIDR or count that comes from a root input is checked at its
 *     terraform.tfvars.example value only; the real values are reviewed with
 *     the environment;
 *   - an ingress prefix list passed in as an input (the CloudFront
 *     origin-facing list) is trusted as reviewed configuration.
 *
 * Node built-ins only. Weakening a rule here weakens gate 6 (RULES.md §4.4,
 * §8.1); changes need CODEOWNERS review.
 *
 * Usage:  node check.mjs [--json] [--source <terraform-dir>]... <plan.json>...
 * Exit 0 = pass. Exit 1 = violations (blocks the merge). Exit 2 = could not run.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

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
const SG_RULE_TYPES = new Set([
  'aws_vpc_security_group_ingress_rule',
  'aws_vpc_security_group_egress_rule',
]);
const RULE_TYPES = new Set([...SG_RULE_TYPES, 'aws_security_group_rule']);
// Aurora types and several attributes below (vpc_zone_identifier,
// client_subnets, security_group_id on an attachment) belong to types T1 does
// not approve today; they stay so that approving one later is covered.
const DB_TYPES = new Set(['aws_db_instance', 'aws_rds_cluster', 'aws_rds_cluster_instance']);

/**
 * T1 — the only resource types a plan may contain. A denylist of dangerous
 * types can never be complete (ENIs, launch templates, autoscaling groups,
 * flow logs, CloudFormation, Cloud Control, event targets … all reach the
 * signer zone a new way), so gate 6 inverts it: these are the types the
 * reviewed baseline uses, plus the S3 types G2 governs. Adding a type is a
 * reviewed gate change (CODEOWNERS /infrastructure/ci/); when you add one,
 * check how it can place, attach or route into the signer zone, and extend
 * the rules below if it can.
 */
export const ALLOWED_TYPES = new Set([
  'aws_cloudfront_distribution',
  'aws_cloudfront_vpc_origin',
  'aws_db_instance',
  'aws_db_parameter_group',
  'aws_db_subnet_group',
  'aws_default_security_group',
  'aws_ecs_cluster',
  'aws_ecs_service',
  'aws_ecs_task_definition',
  'aws_eip',
  'aws_elasticache_parameter_group',
  'aws_elasticache_replication_group',
  'aws_elasticache_subnet_group',
  'aws_internet_gateway',
  'aws_lb',
  'aws_lb_listener',
  'aws_nat_gateway',
  'aws_route',
  'aws_route_table',
  'aws_route_table_association',
  'aws_s3_bucket',
  'aws_s3_bucket_acl',
  'aws_s3_bucket_public_access_block',
  'aws_security_group',
  'aws_subnet',
  'aws_vpc',
  'aws_vpc_endpoint',
  'aws_vpc_security_group_egress_rule',
  'aws_vpc_security_group_ingress_rule',
  'aws_wafv2_web_acl',
]);
/** Data sources a plan may read: none yet (`data "external"` runs a program). */
export const ALLOWED_DATA_TYPES = new Set([]);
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
export function resolve(model, modAddress, references, depth = 0, keyHint = null) {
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
  const unsafeKeys = new Set(); // type.name whose constant key may not be the real index
  const outputModules = new Set();
  // A constant key on a module value (var.groups["api"], module.m.out["api"])
  // is carried down to the resource it came from, so a map built as
  // { for k, v in res : k => v.id } narrows to res["api"]. Terraform lists the
  // keyed reference and its bare twin; the twin is skipped.
  const hasKeyedTwin = (base) => references.some((r) => r.startsWith(`${base}[`));

  for (const ref of references) {
    if (CONTEXT_REF.test(ref)) continue;
    if (ref.startsWith('var.')) {
      const vm = /^var\.([^.[]+)(\[[^\]]+\])?/.exec(ref);
      if (vm && !vm[2] && hasKeyedTwin(`var.${vm[1]}`)) continue;
      const hint = dynamicKey ? null : (vm?.[2] ?? keyHint);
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
      merge(out, resolve(model, parentAddress, refs, depth + 1, hint));
      continue;
    }
    if (ref.startsWith('module.')) {
      const m = /^module\.([^.[]+)(\[[^\]]*\])?\.([^.[]+)(\[[^\]]+\])?/.exec(ref);
      if (m && !m[4] && hasKeyedTwin(`module.${m[1]}${m[2] ?? ''}.${m[3]}`)) {
        outputModules.add(m[1]);
        continue;
      }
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
      merge(
        out,
        resolve(model, childAddress, refs, depth + 1, dynamicKey ? null : (m[4] ?? keyHint)),
      );
      continue;
    }
    if (ref.startsWith('local.') || ref.startsWith('data.')) {
      out.unresolved.push(`${ref} (locals and data sources are not traced)`);
      continue;
    }
    const m = /^([a-z0-9_]+)\.([A-Za-z0-9_-]+)(\[[^\]]+\])?(.*)$/.exec(ref);
    if (!m) {
      out.unresolved.push(`${ref} (unrecognised reference)`);
      continue;
    }
    const typeName = `${m[1]}.${m[2]}`;
    if (!keyed.has(typeName)) keyed.set(typeName, new Set());
    if (m[3]) keyed.get(typeName).add(m[3]);
    // Terraform lists `x["k"]`, `x["k"].id` and bare `x` for a plain constant
    // index. Any other attribute read off a keyed instance may be feeding a
    // computed key (replace(x["api"].tags.Service, …)), so do not narrow.
    if (m[3] && !['', '.id', '.arn'].includes(m[4])) unsafeKeys.add(typeName);
  }

  for (const name of bareModules) {
    if (!outputModules.has(name)) {
      out.unresolved.push(`module.${name} (no specific output referenced, e.g. a splat)`);
    }
  }

  for (const [typeName, keys] of keyed) {
    const base = `${modAddress ? `${modAddress}.` : ''}${typeName}`;
    const matches = model.resources.filter((r) => baseAddress(r) === base);
    const hinted =
      keys.size === 0 && keyHint && !dynamicKey
        ? matches.filter((r) => r.address.slice(base.length) === keyHint)
        : [];
    const picked =
      hinted.length === 1
        ? hinted
        : keys.size === 0 || dynamicKey || unsafeKeys.has(typeName)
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
  task_definition: 'aws_ecs_task_definition',
};

/**
 * Resolves one attribute (or nested-block path) of a planned resource.
 * `each.*` / `count.*` also bring in what the resource's for_each / count
 * expression resolves to (`subnet_id = each.value`, or the same inside try()).
 * A reference that resolves to nothing, to the wrong type of resource, or an
 * attribute whose planned value is already known (a hard-coded ID mixed with a
 * reference: gate 6 plans from empty state, so a real ID is never known yet)
 * is reported as unresolved, never as "outside the zone".
 */
function resolveAttr(model, r, path) {
  const cfg = configOf(model, r);
  const refs = referencesIn(expressionAt(cfg, path));
  if (refs.length === 0) return { resources: new Map(), unresolved: [], literal: true };
  const res = resolve(model, r.moduleAddress, refs);
  const iteration = refs.some((x) => x.startsWith('each.'))
    ? cfg?.for_each_expression
    : refs.some((x) => x.startsWith('count.'))
      ? cfg?.count_expression
      : undefined;
  const iterationRefs = referencesIn(iteration);
  if (iterationRefs.length > 0) {
    const it = resolve(model, r.moduleAddress, iterationRefs);
    // Resources the iteration reaches are added. What it cannot resolve (a
    // root input or a local feeding for_each) blocks only when nothing else
    // resolved: an iteration over input names is how per-service lookups such
    // as var.groups[each.value] are written.
    for (const [k, v] of it.resources) res.resources.set(k, v);
    if (res.resources.size === 0) res.unresolved.push(...it.unresolved);
  }
  if (res.resources.size === 0 && res.unresolved.length === 0) {
    res.unresolved.push(`${refs.join(', ')} (resolves to no resource)`);
  }
  const attr = path[path.length - 1];
  // `bucket` and `task_definition` legitimately take known names (a bucket
  // name, a task family); every other link is an ID unknown at plan time.
  if (LINK_TYPE[attr] && attr !== 'bucket' && attr !== 'task_definition') {
    const planned = valueAt(r.values, path);
    const known = (Array.isArray(planned) ? planned : [planned]).filter(
      (v) => typeof v === 'string' && v !== '',
    );
    if (known.length > 0) {
      res.unresolved.push(`${path.join('.')} carries a hard-coded value (${known.join(', ')})`);
    }
  }
  const expected = LINK_TYPE[attr];
  if (expected) {
    for (const [address, target] of res.resources) {
      if (target.type === expected) continue;
      res.resources.delete(address);
      res.unresolved.push(`${address} is a ${target.type}, not an ${expected}`);
    }
  }
  return { ...res, literal: false };
}

/** The planned value at an attribute path (undefined when unknown at plan time). */
function valueAt(values, path) {
  let node = values;
  for (const step of path) {
    if (node == null) return undefined;
    node = node[step];
  }
  return node;
}

/** Paths to every attribute in `names`, at any depth, that has an expression. */
function pathsFor(model, r, names) {
  return attributePaths(configOf(model, r)?.expressions, names);
}

const tag = (r, k) => r.values.tags?.[k] ?? r.values.tags_all?.[k];
const ofType = (model, t) => model.resources.filter((r) => r.type === t);

// ── Rules ────────────────────────────────────────────────────────────────────

/**
 * Runs every rule over several plans of the same configuration (one per
 * environment). A finding marked everyPlan (a block with no instance) is kept
 * only if every plan reports it. Returns one findings list per plan.
 */
export function checkPlans(models) {
  const all = models.map((m) => checkPlan(m));
  const key = (f) => `${f.rule}|${f.address}`;
  const inEvery = (f) => all.every((list) => list.some((g) => g.everyPlan && key(g) === key(f)));
  return all.map((list) =>
    list
      .filter((f) => !f.everyPlan || inEvery(f))
      .map(({ rule, address, detail }) => ({ rule, address, detail })),
  );
}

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

  // T1 and G3 (configuration level) — only approved types; nothing the plan
  // cannot show. These read the configuration, so they also see blocks that
  // have no planned instance.
  for (const [key, mod] of model.modules) {
    const at = (s) => `${key ? `${key}.` : ''}${s}`;
    for (const r of mod.config.resources ?? []) {
      if (r.mode === 'managed' && !ALLOWED_TYPES.has(r.type)) {
        fail(
          'T1',
          at(`${r.type}.${r.name}`),
          `${r.type} is not an approved resource type; adding one is a reviewed gate change (ALLOWED_TYPES)`,
        );
      }
      if (r.mode === 'data' && !ALLOWED_DATA_TYPES.has(r.type)) {
        fail(
          'T1',
          at(`data.${r.type}.${r.name}`),
          `data source ${r.type} is not approved; adding one is a reviewed gate change (ALLOWED_DATA_TYPES)`,
        );
      }
      if (Array.isArray(r.provisioners) && r.provisioners.length > 0) {
        fail(
          'G3',
          at(`${r.type}.${r.name}`),
          'declares provisioners; what they do is invisible to the plan',
        );
      }
    }
    for (const [name, call] of Object.entries(mod.config.module_calls ?? {})) {
      if (call.count_expression || call.for_each_expression) {
        fail(
          'G3',
          at(`module.${name}`),
          'module called with count/for_each; links inside module instances cannot be traced',
        );
      }
      // A registry or git module is fetched at init and never source-scanned.
      if (!/^\.\.?\//.test(String(call.source ?? ''))) {
        fail(
          'G3',
          at(`module.${name}`),
          `module source ${call.source ?? '(none)'} is not a local path; only reviewed, source-scanned modules may be used`,
        );
      }
    }
    const actions = mod.config.actions;
    if (actions && (Array.isArray(actions) ? actions.length : Object.keys(actions).length) > 0) {
      fail(
        'G3',
        key || '(root module)',
        'declares Terraform actions; what they do is invisible to the plan',
      );
    }
  }

  // A module called with count/for_each shows up as an instance key in the
  // planned module addresses, even when show -json leaves out a for_each
  // expression that has no references.
  const iterated = new Set(
    model.resources
      .map((r) => r.moduleAddress)
      .filter((a) => /\[[^\]]*\]/.test(a))
      .map((a) => a.replace(/(\[[^\]]*\])(?!.*\[).*$/, '$1')),
  );
  for (const address of iterated) {
    fail(
      'G3',
      address,
      'module instance (count/for_each); links inside module instances cannot be traced',
    );
  }

  // `dynamic` blocks are left out of the plan's configuration, so their links
  // cannot be traced; the source scan (scanSource) bans them outright.

  // S2 — no route out. The signer route tables are those tagged Zone=signer
  // and those the signer subnets are associated with.
  const signerRouteTables = new Set(
    ofType(model, 'aws_route_table')
      .filter((r) => tag(r, 'Zone') === 'signer')
      .map((r) => r.address),
  );
  const associations = ofType(model, 'aws_route_table_association').map((assoc) => ({
    assoc,
    subnets: resolveAttr(model, assoc, ['subnet_id']),
    tables: resolveAttr(model, assoc, ['route_table_id']),
  }));
  const isEdge = (assoc) =>
    Boolean(assoc.values.gateway_id) ||
    expressionAt(configOf(model, assoc), ['gateway_id']) !== undefined;
  const coveredSignerSubnets = new Set();
  let signerAssociations = 0;
  for (const { assoc, subnets, tables } of associations) {
    // Every association's route table must be traced: a hard-coded one could
    // be the signer table.
    if (tables.unresolved.length > 0 || tables.resources.size === 0) {
      fail(
        'S2',
        assoc.address,
        `route table cannot be traced (${tables.unresolved.join('; ') || 'not a reference'}); cannot prove it is not the signer table`,
      );
      continue;
    }
    if (isEdge(assoc)) continue; // a gateway association: checked below
    if (subnets.unresolved.length > 0 || subnets.literal) {
      fail(
        'S2',
        assoc.address,
        `subnet link cannot be resolved (${subnets.unresolved.join('; ') || 'not a reference'})`,
      );
      continue;
    }
    const hits = [...subnets.resources.keys()].filter((a) => signerSubnets.has(a));
    if (hits.length === 0) continue;
    signerAssociations += 1;
    for (const a of hits) coveredSignerSubnets.add(a);
    for (const a of tables.resources.keys()) signerRouteTables.add(a);
  }
  // A signer route table may be associated with signer subnets only: an edge
  // (gateway) association (it has no subnet) or a non-signer subnet on it
  // changes what it is.
  for (const { assoc, subnets, tables } of associations) {
    if (![...tables.resources.keys()].some((a) => signerRouteTables.has(a))) continue;
    const subnetAddrs = [...subnets.resources.keys()];
    if (subnetAddrs.length === 0 || !subnetAddrs.every((a) => signerSubnets.has(a))) {
      fail(
        'S2',
        assoc.address,
        'associates the signer route table with something other than a signer subnet (a gateway or another subnet)',
      );
    }
  }
  // Both counts matter: the distinct subnets covered (two instances that both
  // name signer[0], count.index forgotten, leave signer[1] uncovered) and the
  // number of instances (signer[count.index] resolves to every subnet, so one
  // instance alone would look like full coverage).
  for (const a of signerSubnets) {
    if (!coveredSignerSubnets.has(a)) {
      fail(
        'S2',
        a,
        'signer subnet has no explicit route-table association; it would use the main route table',
      );
    }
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
  // aws_security_group_rule is not an approved type today (T1 fails it first);
  // this stays so that approving it later does not open the signer group.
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
      (v.prefix_list_id === undefined || v.prefix_list_id === null) &&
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
  const isGroup = (r) => r.type === 'aws_security_group' || r.type === 'aws_default_security_group';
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
      // An inline rule block on a group is a rule, not something wearing the
      // group: ingress from the signer is the signer reaching out (its own
      // egress rules govern that), egress to it is a path only callers may have.
      if (isGroup(r) && (path[0] === 'ingress' || path[0] === 'egress')) {
        const toSigner = [...res.resources.keys()].some((a) => signerSgs.has(a));
        if (path[0] === 'egress' && toSigner && !SIGNER_CALLERS.includes(tag(r, 'Service'))) {
          fail(
            'S4',
            r.address,
            `inline egress lets ${tag(r, 'Service') ?? 'an unnamed group'} reach the signer; only ${SIGNER_CALLERS.join(', ')} may`,
          );
        }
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
        // A caller group resolved unambiguously must be worn by that caller's
        // own service (its Service tag), not just any ECS service.
        // Ambiguous only when the whole block of groups resolved (a map
        // lookup such as var.groups[each.value]); a caller group picked out
        // on its own, beside other groups or not, is checked.
        const group = model.byAddress.get(a);
        const wholeBlock = model.resources
          .filter((g) => baseAddress(g) === baseAddress(group))
          .every((g) => res.resources.has(g.address));
        const picked =
          !wholeBlock ||
          model.resources.filter((g) => baseAddress(g) === baseAddress(group)).length === 1;
        if (
          role === 'caller' &&
          picked &&
          r.type === 'aws_ecs_service' &&
          tag(r, 'Service') !== tag(group, 'Service')
        ) {
          fail(
            'S4',
            r.address,
            `wears ${a}, the ${tag(model.byAddress.get(a), 'Service')} group the signer trusts, but is not that service (Service = ${tag(r, 'Service') ?? 'none'})`,
          );
        }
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

  // Each caller is one service: a second ECS service carrying a caller's
  // Service tag would inherit the caller's group and its path to the signer.
  for (const c of SIGNER_CALLERS) {
    const services = ofType(model, 'aws_ecs_service').filter((r) => tag(r, 'Service') === c);
    if (services.length > 1) {
      fail(
        'S4',
        services.map((r) => r.address).join(', '),
        `${services.length} ECS services tagged Service=${c}; the signer trusts that caller, so it must be one service`,
      );
    }
  }

  // Every ECS service names its task definition by reference, so a second
  // service running the signer's task (and later its task role and KMS grant)
  // is always visible.
  for (const svc of ofType(model, 'aws_ecs_service')) {
    const td = resolveAttr(model, svc, ['task_definition']);
    if (td.unresolved.length > 0 || td.literal) {
      fail(
        'S6',
        svc.address,
        `task_definition cannot be traced to an aws_ecs_task_definition (${td.unresolved.join('; ') || 'hard-coded'})`,
      );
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
    const instances = model.resources.filter(
      (r) => moduleKey(r.moduleAddress) === key && `${r.type}.${r.name}` === typeName,
    ).length;
    // Any block with no instance is invisible to every rule, and a link
    // through a local would hide whether it touches the zone. checkPlans()
    // keeps this finding only when the block has no instance in ANY of the
    // environments' plans, so a prod-only resource is checked in prod.
    if (instances === 0) {
      findings.push({
        rule: 'S7',
        address,
        detail:
          'has no instance in any plan (the example inputs), so no rule can check it; make one environment create it',
        everyPlan: true,
      });
      continue;
    }
    const iterationRefs = referencesIn(cfg.for_each_expression ?? cfg.count_expression);
    if (!linksToZone(key, [...referencesIn(cfg.expressions), ...iterationRefs])) continue;
    const chosenBy = resolve(
      model,
      key,
      iterationRefs.filter((x) => !CONTEXT_REF.test(x)),
    ).unresolved;
    if (chosenBy.length > 0) {
      fail(
        'S7',
        address,
        `touches the signer zone and its count/for_each depends on an input (${chosenBy.join('; ')}); other inputs would create what gate 6 never saw`,
      );
    }
  }

  // G1 — no ingress open to the world.
  for (const r of ofType(model, 'aws_vpc_security_group_ingress_rule')) {
    const cfg = configOf(model, r);
    for (const attr of ['cidr_ipv4', 'cidr_ipv6']) {
      const value = r.values[attr];
      if (value !== undefined && value !== null) {
        if (publicCidr(value)) fail('G1', r.address, `ingress open to ${value}`);
      } else if (expressionAt(cfg, [attr]) !== undefined) {
        // Set in the configuration but unknown at plan time (e.g. built from
        // an EIP): it cannot be shown to be private, so it fails.
        fail('G1', r.address, `${attr} is unknown at plan time; cannot prove it is private`);
      }
    }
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

/** Private address space: RFC 1918, RFC 6598 (shared/CGNAT) and IPv6 ULA (fc00::/7). */
const PRIVATE_V4 = [
  ['10.0.0.0', 8],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
  ['100.64.0.0', 10],
];

function ipv4(text) {
  const parts = text.split('.');
  if (parts.length !== 4 || !parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255))
    return null;
  return parts.reduce((n, p) => n * 256 + Number(p), 0);
}

/**
 * True unless the CIDR lies entirely inside private address space. Ingress
 * from any public range fails G1, so 0.0.0.0/0, the 0.0.0.0/1 + 128.0.0.0/1
 * pair, and 223 separate /8 blocks all fail alike. Unparseable fails closed.
 */
function publicCidr(c) {
  const m = typeof c === 'string' ? /^([^/]+)\/(\d{1,3})$/.exec(c.trim()) : null;
  if (!m) return true;
  const len = Number(m[2]);
  if (m[1].includes(':')) {
    const first = parseInt(m[1].split(':')[0] || '0', 16);
    return !(len >= 7 && Number.isFinite(first) && (first & 0xfe00) === 0xfc00);
  }
  const ip = ipv4(m[1]);
  if (ip === null || len > 32) return true;
  return !PRIVATE_V4.some(([base, bits]) => {
    if (len < bits) return false;
    const size = 2 ** (32 - bits);
    return Math.floor(ip / size) === Math.floor(ipv4(base) / size);
  });
}

function openCidrs(v) {
  return [...(v.cidr_blocks ?? []), ...(v.ipv6_cidr_blocks ?? [])].some(publicCidr);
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

// ── Source scan ──────────────────────────────────────────────────────────────

// Terraform's rule: override.tf(.json), or any name ending in _override.tf(.json)
// (a bare `_override.tf` included).
const OVERRIDE_FILE = /^(?:override|.*_override)\.tf(?:\.json)?$/;
/**
 * HCL constructs a plan never shows (or shows without their links). Each is
 * anchored to the start of a line and to block syntax, so a comment that
 * mentions one does not match. A provisioner nested in a `removed` block is
 * caught by the provisioner pattern; a plain `removed` block is fine.
 */
const HIDDEN_HCL = [
  [/^\s*provisioner\s+"/m, 'a provisioner'],
  [/^\s*dynamic\s+"/m, 'a dynamic block (its links are left out of the plan)'],
  [/^\s*action\s+"/m, 'a Terraform action'],
  [/^\s*action_trigger\s*\{/m, 'an action_trigger'],
  [/^\s*data\s+"external"/m, 'data "external" (it runs a program)'],
  [/^\s*ephemeral\s+"/m, 'an ephemeral resource (absent from the plan; it can run code)'],
];

/** The same constructs in a parsed .tf.json document. */
function hiddenInJson(doc) {
  const found = new Set();
  if (doc.action) found.add('a Terraform action');
  if (doc.ephemeral) found.add('an ephemeral resource (absent from the plan; it can run code)');
  if (doc.data && typeof doc.data === 'object' && 'external' in doc.data) {
    found.add('data "external" (it runs a program)');
  }
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object') return;
    for (const [k, v] of Object.entries(node)) {
      if (k === 'tags' || k === 'tags_all') continue;
      if (k === 'provisioner') found.add('a provisioner');
      else if (k === 'dynamic') found.add('a dynamic block (its links are left out of the plan)');
      else if (k === 'action_trigger') found.add('an action_trigger');
      walk(v);
    }
  };
  for (const section of ['resource', 'data', 'removed', 'module']) walk(doc[section]);
  return [...found];
}

/**
 * G3 at the source level: what `terraform show -json` never shows. Override
 * files are merged into the configuration by Terraform but deleted from the
 * gate's scratch copy, so a committed one would be applied unchecked;
 * provisioners (also inside `removed` blocks), Terraform actions and
 * `data "external"` run code the plan does not describe; `dynamic` blocks are
 * absent from the plan's configuration, so their links cannot be traced.
 * Returns findings like checkPlan.
 */
export function scanSource(root) {
  const findings = [];
  const hit = (address, what) =>
    findings.push({
      rule: 'G3',
      address,
      detail: `declares ${what}, which the plan does not show`,
    });
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '.terraform') continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(path);
        continue;
      }
      const rel = relative(root, path);
      if (OVERRIDE_FILE.test(entry.name)) {
        findings.push({
          rule: 'G3',
          address: rel,
          detail:
            'override file: Terraform merges it, but the gate cannot plan it as committed; remove it',
        });
        continue;
      }
      if (entry.name.endsWith('.tf')) {
        const text = readFileSync(path, 'utf8');
        for (const [re, what] of HIDDEN_HCL) if (re.test(text)) hit(rel, what);
      } else if (entry.name.endsWith('.tf.json')) {
        let doc;
        try {
          doc = JSON.parse(readFileSync(path, 'utf8'));
        } catch {
          findings.push({ rule: 'G3', address: rel, detail: 'is not valid JSON; cannot scan it' });
          continue;
        }
        for (const what of hiddenInJson(doc ?? {})) hit(rel, what);
      }
    }
  };
  walk(root);
  return findings;
}

// ── CLI ──────────────────────────────────────────────────────────────────────

function main(argv) {
  const json = argv.includes('--json');
  const sources = [];
  const files = [];
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--json') continue;
    if (argv[i] === '--source') {
      if (!argv[i + 1]) {
        console.error('--source needs a directory');
        return 2;
      }
      sources.push(argv[(i += 1)]);
      continue;
    }
    files.push(argv[i]);
  }
  if (files.length === 0 && sources.length === 0) {
    console.error('usage: node check.mjs [--json] [--source <terraform-dir>]... <plan.json>...');
    return 2;
  }

  const results = [];
  for (const dir of sources) {
    try {
      results.push({ file: dir, findings: scanSource(dir) });
    } catch (err) {
      console.error(`iac-policy could not scan ${dir}: ${err.message}`);
      return 2;
    }
  }
  const models = [];
  for (const file of files) {
    try {
      models.push(loadPlan(JSON.parse(readFileSync(file, 'utf8'))));
    } catch (err) {
      console.error(`iac-policy could not read ${file}: ${err.message}`);
      return 2;
    }
  }
  checkPlans(models).forEach((findings, i) => results.push({ file: files[i], findings }));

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
  if (!json) {
    console.log(
      'iac-policy PASS — no gate 6 rule violated (signer zone, open ingress, public S3, approved types).',
    );
  }
  return 0;
}

// Only run when invoked directly, so the module stays importable by tests.
// exitCode (not exit()) lets piped --json output flush before the process ends.
if (process.argv[1] && process.argv[1].endsWith('check.mjs')) {
  process.exitCode = main(process.argv.slice(2));
}
