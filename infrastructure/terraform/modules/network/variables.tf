variable "name" {
  description = "Name prefix for every resource, e.g. gateway-dev."
  type        = string
}

variable "region" {
  description = "AWS region; used to build VPC endpoint service names."
  type        = string
}

variable "vpc_cidr" {
  description = "VPC CIDR. Carved into four /20-sized tiers by cidrsubnet() below."
  type        = string
}

variable "azs" {
  description = "Exactly two availability zones (HLD §9: single region, multi-AZ)."
  type        = list(string)

  validation {
    condition     = length(var.azs) == 2
    error_message = "The baseline is two AZs (01-hld.md §9 deployment diagram)."
  }
}

variable "services" {
  description = "Every non-signer service that gets its own security group (charter §2.5 names)."
  type        = list(string)

  validation {
    condition     = !contains(var.services, "signer")
    error_message = "The signer is not an app-zone service: it has its own security group (aws_security_group.signer)."
  }
}

variable "web_services" {
  description = "Services the internal ALB forwards to (subset of var.services)."
  type        = list(string)
}

variable "container_port" {
  description = "Port every app-zone container listens on."
  type        = number
  default     = 8080
}

variable "signer_port" {
  description = "mTLS port the signer listens on (02-lld §9.1)."
  type        = number
  default     = 8443
}

variable "cloudfront_origin_prefix_list_id" {
  description = "AWS-managed prefix list com.amazonaws.global.cloudfront.origin-facing for this region. The only source the internal ALB accepts."
  type        = string
}

variable "tags" {
  description = "Extra tags merged into every resource."
  type        = map(string)
  default     = {}
}
