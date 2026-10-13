# Exact pins (docs/DEPENDENCY_POLICY.md §1 and §5): a Terraform or provider
# bump is a deliberate, standalone PR. Provider checksums live in the committed
# .terraform.lock.hcl beside this file.
terraform {
  required_version = "= 1.16.5"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "= 6.68.0"
    }
  }
}
