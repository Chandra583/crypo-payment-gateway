# dev: the shared development environment. Testnets only; deletion protection
# off so it can be torn down and rebuilt. Agent-reachable credentials, if any,
# are testnet-only (RULES.md §10.1).

locals {
  env = "dev"
}

provider "aws" {
  region = var.region

  default_tags {
    tags = { Project = "gateway", Environment = local.env, ManagedBy = "terraform" }
  }
}

# CloudFront-scoped WAF ACLs and CloudFront certificates must live in us-east-1.
provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"

  default_tags {
    tags = { Project = "gateway", Environment = local.env, ManagedBy = "terraform" }
  }
}

module "stack" {
  source = "../../modules/stack"

  name     = "gateway-${local.env}"
  region   = var.region
  azs      = var.azs
  vpc_cidr = "10.10.0.0/16"

  evm_chains = [
    "ethereum-sepolia", "bsc-testnet", "polygon-amoy",
    "arbitrum-sepolia", "optimism-sepolia", "base-sepolia",
  ]

  placeholder_image   = var.placeholder_image
  rds_instance_class  = "db.t4g.medium"
  redis_node_type     = "cache.t4g.small"
  deletion_protection = false

  alb_certificate_arn              = var.alb_certificate_arn
  cloudfront_certificate_arn       = var.cloudfront_certificate_arn
  cloudfront_origin_prefix_list_id = var.cloudfront_origin_prefix_list_id
  hostnames                        = var.hostnames

  tags = { Environment = local.env }

  providers = {
    aws           = aws
    aws.us_east_1 = aws.us_east_1
  }
}
