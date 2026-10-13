# RDS Postgres 16: the single source of truth (charter §2.4; 04-lld §7.3).
# Multi-AZ synchronous standby, encrypted, never public, PITR inside a
# 35-day automated-backup window, IAM auth on. The master password is
# generated and held by RDS in Secrets Manager; it never appears in code,
# state or plan (RULES.md §4.2).
# Not here yet: cross-region snapshot copy (GD-53), WORM ledger export
# (04-lld §7.3), and the per-service database roles (P1.T5 migrations).

locals {
  tags = merge(var.tags, { Module = "rds" })
}

resource "aws_db_subnet_group" "this" {
  name       = var.name
  subnet_ids = var.data_subnet_ids
  tags       = merge(local.tags, { Name = var.name, Zone = "data" })
}

resource "aws_db_parameter_group" "this" {
  name   = "${var.name}-pg16"
  family = "postgres16"
  tags   = merge(local.tags, { Name = "${var.name}-pg16", Zone = "data" })

  parameter {
    name  = "rds.force_ssl"
    value = "1"
  }

  parameter {
    name  = "log_min_duration_statement"
    value = "1000"
  }
}

resource "aws_db_instance" "this" {
  identifier     = var.name
  engine         = "postgres"
  engine_version = "16"
  instance_class = var.instance_class
  db_name        = "gateway"
  username       = "gateway_admin"

  manage_master_user_password         = true
  iam_database_authentication_enabled = true

  allocated_storage = var.allocated_storage_gb
  storage_type      = "gp3"
  storage_encrypted = true

  multi_az               = true
  publicly_accessible    = false
  db_subnet_group_name   = aws_db_subnet_group.this.name
  vpc_security_group_ids = [var.security_group_id]
  parameter_group_name   = aws_db_parameter_group.this.name

  backup_retention_period         = 35
  copy_tags_to_snapshot           = true
  deletion_protection             = var.deletion_protection
  skip_final_snapshot             = false
  final_snapshot_identifier       = "${var.name}-final"
  auto_minor_version_upgrade      = true
  enabled_cloudwatch_logs_exports = ["postgresql"]
  performance_insights_enabled    = true

  tags = merge(local.tags, { Name = var.name, Zone = "data", Service = "postgres" })
}
