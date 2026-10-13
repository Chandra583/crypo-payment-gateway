# prod: mainnet. Agents never apply, deploy or broadcast here (RULES.md §12.7);
# every change to this tree needs CODEOWNERS review, and gate 6 must be green.
# Instance sizes are placeholders until load testing (DoD 21) sets them.

locals {
  env = "prod"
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
  vpc_cidr = "10.30.0.0/16"

  evm_chains = ["ethereum", "bsc", "polygon", "arbitrum", "optimism", "base"]

  placeholder_image   = var.placeholder_image
  rds_instance_class  = "db.r7g.large"
  redis_node_type     = "cache.r7g.large"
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
