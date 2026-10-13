# ElastiCache Redis 7: rebuildable projections and BullMQ queues only; it never
# makes a money decision (charter §2.4; RULES.md §6.1–6.2). Multi-AZ is for
# availability. There are no snapshots, because Redis is fully re-derivable
# (04-lld §7.3). Encrypted at rest and in transit.
#
# Not here yet: AUTH or RBAC users from Secrets Manager (05-lld §2.2).
# noeviction: BullMQ must never have queue keys evicted. That comes from
# BullMQ's own requirement, not from the design package.

locals {
  tags = merge(var.tags, { Module = "elasticache" })
}

resource "aws_elasticache_subnet_group" "this" {
  name       = var.name
  subnet_ids = var.data_subnet_ids
  tags       = merge(local.tags, { Name = var.name, Zone = "data" })
}

resource "aws_elasticache_parameter_group" "this" {
  name   = "${var.name}-redis7"
  family = "redis7"
  tags   = merge(local.tags, { Name = "${var.name}-redis7", Zone = "data" })

  parameter {
    name  = "maxmemory-policy"
    value = "noeviction"
  }
}

resource "aws_elasticache_replication_group" "this" {
  replication_group_id = var.name
  description          = "Gateway projections and queues (rebuildable)"
  engine               = "redis"
  engine_version       = "7.1"
  node_type            = var.node_type
  port                 = 6379
  parameter_group_name = aws_elasticache_parameter_group.this.name
  subnet_group_name    = aws_elasticache_subnet_group.this.name
  security_group_ids   = [var.security_group_id]

  num_cache_clusters         = 2
  automatic_failover_enabled = true
  multi_az_enabled           = true

  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
  snapshot_retention_limit   = 0

  tags = merge(local.tags, { Name = var.name, Zone = "data", Service = "redis" })
}
