# sandbox: the permanent public testnet staging surface (RULES.md §12.3;
# NFR-12). Its master seed is separate from prod (02-lld §5.1). Whether
# sandbox stays its own deployment or folds into prod's hosts (03-lld §1:
# "live vs test is not a separate host") is an open decision recorded in
# docs/DECISION_LOG.md; until then it is a full environment of its own.

locals {
  env = "sandbox"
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
  vpc_cidr = "10.20.0.0/16"

  evm_chains = [
    "ethereum-sepolia", "bsc-testnet", "polygon-amoy",
    "arbitrum-sepolia", "optimism-sepolia", "base-sepolia",
  ]

  placeholder_image   = var.placeholder_image
  rds_instance_class  = "db.t4g.medium"
  redis_node_type     = "cache.t4g.small"
  deletion_protection = true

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
