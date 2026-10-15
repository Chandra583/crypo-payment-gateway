# iac-policy — gate 6 policy-as-code

05-lld §2.4 gate 6: "Terraform plan checked for public-S3 / open-SG regressions; `signer` subnet rules are policy-as-code with a required second review (CODEOWNERS)." This directory is that gate: `gate6.sh` runs it end to end, and `check.mjs` is the policy.

## What it is for

A safety net that keeps honest mistakes and regressions out of the signer zone and the edge. It is strict by construction: only approved resource types may appear, every link must be traced, and anything it cannot see fails. It is not, and no static check of a plan can be, proof against someone writing deliberately evasive Terraform. That is what the named CODEOWNERS review of `infrastructure/` is for (RULES.md §12.4; 05-lld §2.4 gate 6, "a required second review"). Operator decision 2026-10-14, after two review rounds kept finding new evasive shapes (`docs/DECISION_LOG.md`).

## What fails

`check.mjs` reads `terraform show -json` plans (one per environment), and with `--source <dir>` the Terraform source itself:

| Rule | Fails when |
|---|---|
| T1 | a resource type is not in `ALLOWED_TYPES` (the types the reviewed baseline uses, plus the S3 types G2 governs), or the plan reads any data source. Adding a type is a reviewed gate change: check how the new type can place, attach or route into the signer zone, and extend the rules if it can |
| S1 | no subnet tagged `Zone = signer` exists, so the zone itself is missing |
| S2 | an `aws_route` targets a signer route table; a signer route table declares inline routes or propagates VPN routes; anything else attaches to it (VPN route propagation, an endpoint association, a gateway endpoint other than S3); a gateway (edge) association or a non-signer subnet is associated with it; any association's route table cannot be traced (a hard-coded `rtb-` ID); or a signer subnet has no explicit association (both the distinct subnets covered and the number of associations are counted) |
| S3 | a signer subnet maps public IPs, or anything except the signer service and the KMS, ECR api/dkr and Logs interface endpoints is placed in a signer subnet (hard-coded subnet IDs fail too, also when mixed with a reference) |
| S4 | the signer group gets a CIDR rule, an inline or `dynamic` rule, or a legacy rule on it or pointing at it; inbound from anything but the `api`, `sweeper`, `payout` groups; outbound to anything but the endpoints group (443), Postgres (5432) or the S3 gateway endpoint (443); any other group gets an egress path to it (inline egress included) or an egress whose destination cannot be traced; two groups carry the same trusted tag (a look-alike `Service = api` or `Zone = endpoints`); a trusted group is worn by the wrong kind of resource (caller groups: ECS services; the endpoints group: the allowed interface endpoints; Postgres: the database); a caller group picked out for an ECS service that is not that caller; or two ECS services tagged as the same caller |
| S5 | there is no KMS interface endpoint with private DNS inside the signer subnets |
| S6 | the signer ECS service is missing or duplicated, leaves the signer subnets or group, or gets a public IP; anything else uses the signer group; any ECS service's `task_definition` cannot be traced (a local, a literal family name); or anything references a signer subnet, group, route table or task definition through an attribute the other rules do not cover (a catch-all: a second ECS service running the signer's task definition fails here) |
| S7 | a resource block has no instance in **any** environment's plan (gate 6 plans with `terraform.tfvars.example`, so nothing could check it; a prod-only resource is fine because prod's plan has it), or a block that touches the signer zone has a `count`/`for_each` an input chooses |
| G1 | any ingress rule, including inline ingress on the VPC default group, takes a CIDR source outside private address space (RFC 1918, RFC 6598, IPv6 ULA `fc00::/7`) or one unknown at plan time: `0.0.0.0/0`, the `0.0.0.0/1` + `128.0.0.0/1` pair, a list of public `/8`s and an EIP's address all fail alike |
| G2 | an S3 bucket lacks a public-access block with all four flags true, or has a public ACL |
| G3 | something the plan cannot show: provisioners, Terraform actions, a module instance (`count`/`for_each`, read from the planned addresses, so a reference-free `for_each` is caught too) or a module from outside the repository. With `--source`: an override file (`override.tf`, `*_override.tf` including a bare `_override.tf`, `.json` forms; Terraform merges it, but the gate's scratch copy drops it), a `dynamic` block (left out of the plan's configuration, so its links cannot be traced), a provisioner (also inside a `removed` block; a plain `removed` block is fine), an `action` / `action_trigger`, an `ephemeral` resource, or `data "external"`; `.tf.json` files are parsed (escapes decoded), not pattern-matched |

At plan time resource IDs are "known after apply", so links are traced through the plan's `configuration` references: `var.x` to the parent module's argument, `module.m.out` to the child's output, `each.value` / `count.index` to the resource's `for_each` / `count` expression, down to the resource, which must be of the type the attribute names: a `route_table_id` read off a route-table association, or a `security_group_id` read off another rule, ends at the wrong type and cannot be traced. A key computed from `each`/`count` never narrows a reference to one instance. **A link it cannot trace is a violation** wherever a rule depends on it. That covers locals, data sources, root inputs, splats over a module, references that resolve to nothing, and hard-coded IDs. It never passes what it could not see.

**Known limits** (the reason the CODEOWNERS review exists):
- When one resource block serves several ECS services through a map lookup by `each.value` (`var.groups[each.value]`, as `modules/ecs` does), the plan cannot say which instance gets which group, so a caller group (`api`) given to one extra service through that map is not caught. A lookup by a constant key (`var.groups["api"]`) is narrowed to that group and is checked. The signer's mTLS caller check (02-lld §9) is the second layer.
- A local that feeds `for_each`, beside a link the checker can trace (`try(each.value, …)`), is not seen. A local used directly in a link attribute is unresolved and fails.
- A key computed from another instance's ID or ARN (`x[x["api"].id != "" ? "checkout" : "api"]`) reads exactly like a plain `x["api"]` reference in the plan, and is narrowed as one. A value rewritten by a function (`replace(var.sg, …)`) is traced to its source, not to the rewritten value.
- A CIDR or count that comes from a root input is checked at its `terraform.tfvars.example` value only; the real values are reviewed with the environment.
- An ingress prefix list passed in as an input (the CloudFront origin-facing list on the ALB) is trusted as reviewed configuration.
- `aws_security_group_rule`, Aurora and autoscaling handling stay in the code but cannot run while T1 rejects those types; they cover the day one is approved.
- Trivy is a second opinion only: its 0.75.0 checks miss open ingress on separate rule resources, and it honours inline ignores. G1 and the rules here are the controls.

## Run it

```bash
infrastructure/ci/iac-policy/gate6.sh [plan-output-dir]   # the whole gate (Docker + Node 22)
node infrastructure/ci/iac-policy/check.mjs <plan.json>...  # the policy alone
node infrastructure/ci/iac-policy/check.mjs --source infrastructure/terraform  # the source scan alone
node infrastructure/ci/iac-policy/check.mjs --json <plan.json>...
node --test infrastructure/ci/iac-policy/check.test.mjs     # its own tests, no Docker
```

`check.mjs` exits 0 on a pass, 1 on violations (blocks the merge) and 2 when it could not run. It never exits 0 when it could not look. `gate6.sh` exits non-zero on any failed step, a missing tool included.

`gate6.sh` runs these steps:
0. `check.mjs --source infrastructure/terraform`: override files, `dynamic` blocks, provisioners (also inside a `removed` block), `action` blocks, `ephemeral` resources and `data "external"` fail before anything is planned (G3). A plain `removed` block is fine.
1. `terraform fmt -check`.
2. For dev, sandbox and prod: `init -lockfile=readonly`, `validate`, `plan`, `show -json`. These run on a scratch copy, with a run-time override (local backend, provider skip flags) and dummy AWS variables, so no cloud credential exists anywhere (RULES.md §12.1). Local variable files (`terraform.tfvars(.json)`, `*.auto.tfvars(.json)`) and state are deleted from the copy first, so a developer's real values never reach a plan. Override files never get this far: step 0 fails on any, committed or local.
3. Trivy `config` at HIGH and CRITICAL, with no network (`--network none`, telemetry and version checks off): it uses the checks built into the pinned image. Terraform runs with `CHECKPOINT_DISABLE=1`; it needs the network only for `init` to fetch the pinned providers.
4. `check.mjs` on the three plans.

Terraform and Trivy run from images pinned by tag and digest.

## Proven blocking (RULES.md §8.11)

`check.test.mjs` builds a minimal plan in the real `terraform show -json` shape. For each rule it applies one bad change, then asserts that rule (and only it) fails. Examples: a route on the signer table, a CIDR on the signer group, a fourth caller, a KMS endpoint in the app tier, a public IP on the signer service, open ingress, an unguarded bucket. It also runs the CLI on good, bad, malformed and missing input. CI runs these tests inside gate 6 itself, before the real plans.

The "bypasses found in the post-merge review" group holds one test per way the checker as first merged could be passed while opening the signer zone. Each was reproduced with a real plan by the P1.T3.S1 graph-27 review (2026-10-13): a `dynamic` egress block, `each.value` placement, a look-alike tag, a security-group attachment, VPN route propagation, a non-S3 gateway endpoint, a third-party PrivateLink endpoint, an autoscaling group, an untraceable egress, a `try()` key, the default group, a split `/1` range, a route or rule read off another resource (one hop), a rule with no instance under the example inputs, a second service running the signer's task definition, a provisioner, and a CloudFormation stack. The adversarial refuter's real mutated plans were re-run through the tightened checker: of its 31 bypasses, 29 now exit 1, one never produced a plan (a Cloud Control route; T1 now rejects the type) and one is the known limit above. Every one of them passed the merged checker; every one is blocked now.

The "second-round bypasses" group holds the cases the node-7 re-review (2026-10-14) found against the first fix, which is when gate 6 moved to the approved-type allowlist and the source scan: an unapproved type or data source, a module called with `count`, Terraform actions, an edge association onto the signer table, a hard-coded ID beside a reference, `try(each.value, …)`, a key computed from another attribute, an ECS service wearing a caller's group, a duplicated caller service, a task definition reached through a local, an extra dynamic block beside a static one, a block with no instance, and public `/8` ingress. The "third-round fixes" group holds what the second re-review found: honest mistakes that still passed (associations that forgot `count.index`, a caller group worn beside another group, an ingress CIDR unknown at plan time, a hard-coded route table) and rules that failed reasonable Terraform (reordered WAF rules, a `task_definition` family name, a gateway association on a public table, inline ingress from the signer, a prod-only resource), each now asserted both ways. The "source scan" group checks each hidden construct and that comments, plain `removed` blocks and a WAF `action` key do not trip it. The "fourth-round fixes" group holds what the independent verifier found against round 2: a module instance whose `for_each` show -json omits, a hard-coded prefix list on the signer's S3 egress, and a new ECS service given `var.groups["api"]` (with its positive twin, a non-caller group by the same lookup). The source-scan group also covers a bare `_override.tf`, `ephemeral` resources and JSON keys written with escapes.

**Every clause added in rounds 2 to 4 is mutation-tested:** removing or disabling it turns at least one test red (28 of 28 killed on 2026-10-14). Two clauses that no test could kill were redundant and were removed.

## Changing a rule

Changing a rule changes gate 6, so it is a reviewed gate change (CODEOWNERS `/infrastructure/ci/`). The caller list `api`, `sweeper`, `payout` comes from 02-lld §9.1. Never widen a rule to get a plan green; fix the Terraform (RULES.md §4.4, §8.1).
