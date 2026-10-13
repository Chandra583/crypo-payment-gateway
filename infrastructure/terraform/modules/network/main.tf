# Network baseline: 01-hld.md §9 deployment view (trust zones), charter §2.14.
#
# Four tiers in each of two AZs:
#   public : NAT gateways only. Nothing else faces the internet; the ALB is
#            internal and CloudFront reaches it through a VPC origin.
#   app    : every Fargate service except the signer; internet egress via NAT.
#   data   : RDS + ElastiCache; no egress at all (01-hld.md §9.1).
#   signer : the signer only. NO route to NAT or IGW; AWS APIs only through
#            interface endpoints (charter §2.14; 01-hld.md §9 note 1).
#
# Gate 6 (infrastructure/ci/iac-policy) reads the Terraform plan and fails the
# merge if any signer rule below regresses. CODEOWNERS covers this tree. Never
# add a route, a CIDR rule or another workload to the signer zone
# (01-stack A.3 R2; RULES.md §10.2).

locals {
  tags = merge(var.tags, { Module = "network" })

  # One /20 per tier per AZ inside the VPC CIDR: index = tier * 2 + az.
  tier = { public = 0, app = 1, data = 2, signer = 3 }
}

resource "aws_vpc" "this" {
  cidr_block           = var.vpc_cidr
  enable_dns_support   = true
  enable_dns_hostnames = true # interface-endpoint private DNS needs both
  tags                 = merge(local.tags, { Name = var.name, Zone = "vpc" })
}

# The VPC's default security group keeps no rules, so nothing can use it.
resource "aws_default_security_group" "this" {
  vpc_id = aws_vpc.this.id
  tags   = merge(local.tags, { Name = "${var.name}-default-locked", Zone = "none" })
}

# ── Subnets ──────────────────────────────────────────────────────────────────

resource "aws_subnet" "public" {
  count                   = 2
  vpc_id                  = aws_vpc.this.id
  availability_zone       = var.azs[count.index]
  cidr_block              = cidrsubnet(var.vpc_cidr, 4, local.tier.public * 2 + count.index)
  map_public_ip_on_launch = false
  tags                    = merge(local.tags, { Name = "${var.name}-public-${count.index}", Zone = "public" })
}

resource "aws_subnet" "app" {
  count                   = 2
  vpc_id                  = aws_vpc.this.id
  availability_zone       = var.azs[count.index]
  cidr_block              = cidrsubnet(var.vpc_cidr, 4, local.tier.app * 2 + count.index)
  map_public_ip_on_launch = false
  tags                    = merge(local.tags, { Name = "${var.name}-app-${count.index}", Zone = "app" })
}

resource "aws_subnet" "data" {
  count                   = 2
  vpc_id                  = aws_vpc.this.id
  availability_zone       = var.azs[count.index]
  cidr_block              = cidrsubnet(var.vpc_cidr, 4, local.tier.data * 2 + count.index)
  map_public_ip_on_launch = false
  tags                    = merge(local.tags, { Name = "${var.name}-data-${count.index}", Zone = "data" })
}

resource "aws_subnet" "signer" {
  count                   = 2
  vpc_id                  = aws_vpc.this.id
  availability_zone       = var.azs[count.index]
  cidr_block              = cidrsubnet(var.vpc_cidr, 4, local.tier.signer * 2 + count.index)
  map_public_ip_on_launch = false
  tags                    = merge(local.tags, { Name = "${var.name}-signer-${count.index}", Zone = "signer" })
}

# ── Internet path: public tier and app tier only ─────────────────────────────

resource "aws_internet_gateway" "this" {
  vpc_id = aws_vpc.this.id
  tags   = merge(local.tags, { Name = var.name, Zone = "public" })
}

resource "aws_eip" "nat" {
  count  = 2
  domain = "vpc"
  tags   = merge(local.tags, { Name = "${var.name}-nat-${count.index}", Zone = "public" })
}

resource "aws_nat_gateway" "this" {
  count         = 2
  allocation_id = aws_eip.nat[count.index].id
  subnet_id     = aws_subnet.public[count.index].id
  tags          = merge(local.tags, { Name = "${var.name}-nat-${count.index}", Zone = "public" })

  depends_on = [aws_internet_gateway.this]
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.this.id
  tags   = merge(local.tags, { Name = "${var.name}-public", Zone = "public" })
}

resource "aws_route" "public_internet" {
  route_table_id         = aws_route_table.public.id
  destination_cidr_block = "0.0.0.0/0"
  gateway_id             = aws_internet_gateway.this.id
}

resource "aws_route_table_association" "public" {
  count          = 2
  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}

resource "aws_route_table" "app" {
  count  = 2
  vpc_id = aws_vpc.this.id
  tags   = merge(local.tags, { Name = "${var.name}-app-${count.index}", Zone = "app" })
}

resource "aws_route" "app_nat" {
  count                  = 2
  route_table_id         = aws_route_table.app[count.index].id
  destination_cidr_block = "0.0.0.0/0"
  nat_gateway_id         = aws_nat_gateway.this[count.index].id
}

resource "aws_route_table_association" "app" {
  count          = 2
  subnet_id      = aws_subnet.app[count.index].id
  route_table_id = aws_route_table.app[count.index].id
}

# Data tier: VPC-local route only.
resource "aws_route_table" "data" {
  vpc_id = aws_vpc.this.id
  tags   = merge(local.tags, { Name = "${var.name}-data", Zone = "data" })
}

resource "aws_route_table_association" "data" {
  count          = 2
  subnet_id      = aws_subnet.data[count.index].id
  route_table_id = aws_route_table.data.id
}

# Signer tier: VPC-local route only, plus the S3 gateway endpoint route that AWS
# manages through aws_vpc_endpoint.s3. No aws_route may ever target this table
# (gate 6 rule S2).
resource "aws_route_table" "signer" {
  vpc_id = aws_vpc.this.id
  tags   = merge(local.tags, { Name = "${var.name}-signer", Zone = "signer" })
}

resource "aws_route_table_association" "signer" {
  count          = 2
  subnet_id      = aws_subnet.signer[count.index].id
  route_table_id = aws_route_table.signer.id
}

# ── VPC endpoints: the signer's only way to AWS APIs ─────────────────────────
# KMS is the one the charter names. ECR, Logs and S3 are what a Fargate task
# needs to boot without NAT; the exact set is on the DECISION_LOG verify list
# ("VPC-endpoint set per Fargate platform version").

resource "aws_security_group" "endpoints" {
  name        = "${var.name}-endpoints"
  description = "Interface VPC endpoints: HTTPS from in-VPC services only"
  vpc_id      = aws_vpc.this.id
  tags        = merge(local.tags, { Name = "${var.name}-endpoints", Zone = "endpoints" })
}

resource "aws_vpc_security_group_ingress_rule" "endpoints_from_signer" {
  security_group_id            = aws_security_group.endpoints.id
  referenced_security_group_id = aws_security_group.signer.id
  ip_protocol                  = "tcp"
  from_port                    = 443
  to_port                      = 443
  description                  = "signer to AWS APIs"
}

resource "aws_vpc_security_group_ingress_rule" "endpoints_from_services" {
  for_each                     = toset(var.services)
  security_group_id            = aws_security_group.endpoints.id
  referenced_security_group_id = aws_security_group.service[each.key].id
  ip_protocol                  = "tcp"
  from_port                    = 443
  to_port                      = 443
  description                  = "${each.key} to AWS APIs (private DNS is VPC-wide)"
}

resource "aws_vpc_endpoint" "kms" {
  vpc_id              = aws_vpc.this.id
  service_name        = "com.amazonaws.${var.region}.kms"
  vpc_endpoint_type   = "Interface"
  private_dns_enabled = true
  subnet_ids          = aws_subnet.signer[*].id
  security_group_ids  = [aws_security_group.endpoints.id]
  tags                = merge(local.tags, { Name = "${var.name}-kms", Zone = "endpoints" })
}

resource "aws_vpc_endpoint" "boot" {
  for_each            = toset(["ecr.api", "ecr.dkr", "logs"])
  vpc_id              = aws_vpc.this.id
  service_name        = "com.amazonaws.${var.region}.${each.key}"
  vpc_endpoint_type   = "Interface"
  private_dns_enabled = true
  subnet_ids          = aws_subnet.signer[*].id
  security_group_ids  = [aws_security_group.endpoints.id]
  tags                = merge(local.tags, { Name = "${var.name}-${each.key}", Zone = "endpoints" })
}

resource "aws_vpc_endpoint" "s3" {
  vpc_id            = aws_vpc.this.id
  service_name      = "com.amazonaws.${var.region}.s3"
  vpc_endpoint_type = "Gateway"
  route_table_ids   = concat([aws_route_table.signer.id], aws_route_table.app[*].id)
  tags              = merge(local.tags, { Name = "${var.name}-s3", Zone = "endpoints" })
}

# ── Edge: the internal ALB accepts CloudFront's origin-facing range only ─────

resource "aws_security_group" "alb" {
  name        = "${var.name}-alb"
  description = "Internal ALB: HTTPS from CloudFront VPC origins only"
  vpc_id      = aws_vpc.this.id
  tags        = merge(local.tags, { Name = "${var.name}-alb", Zone = "edge" })
}

resource "aws_vpc_security_group_ingress_rule" "alb_from_cloudfront" {
  security_group_id = aws_security_group.alb.id
  prefix_list_id    = var.cloudfront_origin_prefix_list_id
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
  description       = "CloudFront origin-facing range"
}

resource "aws_vpc_security_group_egress_rule" "alb_to_web" {
  for_each                     = toset(var.web_services)
  security_group_id            = aws_security_group.alb.id
  referenced_security_group_id = aws_security_group.service[each.key].id
  ip_protocol                  = "tcp"
  from_port                    = var.container_port
  to_port                      = var.container_port
  description                  = "ALB to ${each.key}"
}

# ── App tier: one security group per service ─────────────────────────────────

resource "aws_security_group" "service" {
  for_each    = toset(var.services)
  name        = "${var.name}-${each.key}"
  description = "App-zone service ${each.key}"
  vpc_id      = aws_vpc.this.id
  tags        = merge(local.tags, { Name = "${var.name}-${each.key}", Zone = "app", Service = each.key })
}

resource "aws_vpc_security_group_ingress_rule" "web_from_alb" {
  for_each                     = toset(var.web_services)
  security_group_id            = aws_security_group.service[each.key].id
  referenced_security_group_id = aws_security_group.alb.id
  ip_protocol                  = "tcp"
  from_port                    = var.container_port
  to_port                      = var.container_port
  description                  = "from the internal ALB"
}

# App-zone internet egress through NAT (RPC vendors, PSP, IDV, price feeds,
# merchant webhooks). Destination allow-listing is 01-hld.md §9 note 5 and
# GD-37; until it is designed, HTTPS to anywhere is the honest rule.
#trivy:ignore:AVD-AWS-0104 App-zone egress via NAT is by design (01-hld.md §9 note 5); the signer zone never gets this rule (gate 6 S4).
resource "aws_vpc_security_group_egress_rule" "service_internet" {
  for_each          = toset(var.services)
  security_group_id = aws_security_group.service[each.key].id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
  description       = "HTTPS out via NAT"
}

resource "aws_vpc_security_group_egress_rule" "service_to_postgres" {
  for_each                     = toset(var.services)
  security_group_id            = aws_security_group.service[each.key].id
  referenced_security_group_id = aws_security_group.postgres.id
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
  description                  = "to Postgres"
}

resource "aws_vpc_security_group_egress_rule" "service_to_redis" {
  for_each                     = toset(var.services)
  security_group_id            = aws_security_group.service[each.key].id
  referenced_security_group_id = aws_security_group.redis.id
  ip_protocol                  = "tcp"
  from_port                    = 6379
  to_port                      = 6379
  description                  = "to Redis"
}

# ── Signer zone (02-lld §9.1–9.2) ────────────────────────────────────────────
# Exactly three callers may reach the signer: api, sweeper, payout. Each pair of
# rules is written out literally, never generated from a list, so the plan
# names every caller and gate 6 rule S4 can verify it.

resource "aws_security_group" "signer" {
  name        = "${var.name}-signer"
  description = "Signer: mTLS from api, sweeper, payout only; out to VPC endpoints and Postgres only"
  vpc_id      = aws_vpc.this.id
  tags        = merge(local.tags, { Name = "${var.name}-signer", Zone = "signer", Service = "signer" })
}

resource "aws_vpc_security_group_ingress_rule" "signer_from_api" {
  security_group_id            = aws_security_group.signer.id
  referenced_security_group_id = aws_security_group.service["api"].id
  ip_protocol                  = "tcp"
  from_port                    = var.signer_port
  to_port                      = var.signer_port
  description                  = "api: derive-address"
}

resource "aws_vpc_security_group_ingress_rule" "signer_from_sweeper" {
  security_group_id            = aws_security_group.signer.id
  referenced_security_group_id = aws_security_group.service["sweeper"].id
  ip_protocol                  = "tcp"
  from_port                    = var.signer_port
  to_port                      = var.signer_port
  description                  = "sweeper: sweep, gas-topup, nonce"
}

resource "aws_vpc_security_group_ingress_rule" "signer_from_payout" {
  security_group_id            = aws_security_group.signer.id
  referenced_security_group_id = aws_security_group.service["payout"].id
  ip_protocol                  = "tcp"
  from_port                    = var.signer_port
  to_port                      = var.signer_port
  description                  = "payout: payout, nonce"
}

resource "aws_vpc_security_group_egress_rule" "api_to_signer" {
  security_group_id            = aws_security_group.service["api"].id
  referenced_security_group_id = aws_security_group.signer.id
  ip_protocol                  = "tcp"
  from_port                    = var.signer_port
  to_port                      = var.signer_port
  description                  = "to signer (mTLS)"
}

resource "aws_vpc_security_group_egress_rule" "sweeper_to_signer" {
  security_group_id            = aws_security_group.service["sweeper"].id
  referenced_security_group_id = aws_security_group.signer.id
  ip_protocol                  = "tcp"
  from_port                    = var.signer_port
  to_port                      = var.signer_port
  description                  = "to signer (mTLS)"
}

resource "aws_vpc_security_group_egress_rule" "payout_to_signer" {
  security_group_id            = aws_security_group.service["payout"].id
  referenced_security_group_id = aws_security_group.signer.id
  ip_protocol                  = "tcp"
  from_port                    = var.signer_port
  to_port                      = var.signer_port
  description                  = "to signer (mTLS)"
}

resource "aws_vpc_security_group_egress_rule" "signer_to_endpoints" {
  security_group_id            = aws_security_group.signer.id
  referenced_security_group_id = aws_security_group.endpoints.id
  ip_protocol                  = "tcp"
  from_port                    = 443
  to_port                      = 443
  description                  = "KMS, ECR and Logs interface endpoints"
}

resource "aws_vpc_security_group_egress_rule" "signer_to_s3_gateway" {
  security_group_id = aws_security_group.signer.id
  prefix_list_id    = aws_vpc_endpoint.s3.prefix_list_id
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
  description       = "S3 gateway endpoint (ECR image layers at task boot)"
}

# 02-lld §9.2: the signer's restricted Postgres role (read bindings, addresses,
# approvals; write nonces and audit). Own role vs sidecar is on the
# DECISION_LOG verify list.
resource "aws_vpc_security_group_egress_rule" "signer_to_postgres" {
  security_group_id            = aws_security_group.signer.id
  referenced_security_group_id = aws_security_group.postgres.id
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
  description                  = "restricted Postgres role (02-lld §9.2)"
}

# ── Data tier: inbound only, no egress (01-hld.md §9.1) ──────────────────────

resource "aws_security_group" "postgres" {
  name        = "${var.name}-postgres"
  description = "RDS Postgres: 5432 from services and the signer"
  vpc_id      = aws_vpc.this.id
  tags        = merge(local.tags, { Name = "${var.name}-postgres", Zone = "data", Service = "postgres" })
}

resource "aws_vpc_security_group_ingress_rule" "postgres_from_services" {
  for_each                     = toset(var.services)
  security_group_id            = aws_security_group.postgres.id
  referenced_security_group_id = aws_security_group.service[each.key].id
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
  description                  = "from ${each.key}"
}

resource "aws_vpc_security_group_ingress_rule" "postgres_from_signer" {
  security_group_id            = aws_security_group.postgres.id
  referenced_security_group_id = aws_security_group.signer.id
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
  description                  = "from signer (restricted role)"
}

resource "aws_security_group" "redis" {
  name        = "${var.name}-redis"
  description = "ElastiCache Redis: 6379 from app-zone services; never the signer"
  vpc_id      = aws_vpc.this.id
  tags        = merge(local.tags, { Name = "${var.name}-redis", Zone = "data", Service = "redis" })
}

resource "aws_vpc_security_group_ingress_rule" "redis_from_services" {
  for_each                     = toset(var.services)
  security_group_id            = aws_security_group.redis.id
  referenced_security_group_id = aws_security_group.service[each.key].id
  ip_protocol                  = "tcp"
  from_port                    = 6379
  to_port                      = 6379
  description                  = "from ${each.key}"
}
