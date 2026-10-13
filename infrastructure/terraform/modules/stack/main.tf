# One environment's whole baseline, so envs/{dev,sandbox,prod} differ only in
# their inputs. Service names are charter §2.5, verbatim (packages/shared
# SERVICE_NAMES).

terraform {
  required_providers {
    aws = {
      source                = "hashicorp/aws"
      configuration_aliases = [aws.us_east_1]
    }
  }
}

locals {
  # charter §2.5 minus the signer, which has its own zone, group and service.
  app_zone_services = [
    "api", "checkout", "dashboard", "admin", "watcher-evm", "watcher-tron",
    "confirmator", "sweeper", "payout", "webhook-dispatcher", "billing", "pricing",
  ]

  # Behind the internal ALB. admin stays unexposed until GD-48 is decided.
  web_services = ["api", "checkout", "dashboard"]

  # ECS service name => the charter service (and security group) it belongs to.
  ecs_app_services = merge(
    { for s in local.app_zone_services : s => s if s != "watcher-evm" },
    { for chain in var.evm_chains : "watcher-evm-${chain}" => "watcher-evm" },
  )
}

module "network" {
  source                           = "../network"
  name                             = var.name
  region                           = var.region
  vpc_cidr                         = var.vpc_cidr
  azs                              = var.azs
  services                         = local.app_zone_services
  web_services                     = local.web_services
  cloudfront_origin_prefix_list_id = var.cloudfront_origin_prefix_list_id
  tags                             = var.tags
}

module "ecs" {
  source                     = "../ecs"
  name                       = var.name
  app_services               = local.ecs_app_services
  app_subnet_ids             = module.network.app_subnet_ids
  service_security_group_ids = module.network.service_security_group_ids
  signer_subnet_ids          = module.network.signer_subnet_ids
  signer_security_group_id   = module.network.signer_security_group_id
  placeholder_image          = var.placeholder_image
  tags                       = var.tags
}

module "rds" {
  source              = "../rds"
  name                = var.name
  data_subnet_ids     = module.network.data_subnet_ids
  security_group_id   = module.network.postgres_security_group_id
  instance_class      = var.rds_instance_class
  deletion_protection = var.deletion_protection
  tags                = var.tags
}

module "elasticache" {
  source            = "../elasticache"
  name              = var.name
  data_subnet_ids   = module.network.data_subnet_ids
  security_group_id = module.network.redis_security_group_id
  node_type         = var.redis_node_type
  tags              = var.tags
}

module "edge" {
  source                     = "../edge"
  name                       = var.name
  app_subnet_ids             = module.network.app_subnet_ids
  alb_security_group_id      = module.network.alb_security_group_id
  alb_certificate_arn        = var.alb_certificate_arn
  cloudfront_certificate_arn = var.cloudfront_certificate_arn
  hostnames                  = var.hostnames
  deletion_protection        = var.deletion_protection
  tags                       = var.tags

  providers = {
    aws           = aws
    aws.us_east_1 = aws.us_east_1
  }
}
