variable "name" {
  description = "Name prefix, e.g. gateway-dev."
  type        = string
}

variable "region" {
  type = string
}

variable "azs" {
  type = list(string)
}

variable "vpc_cidr" {
  type = string
}

variable "evm_chains" {
  description = "ChainKeys (packages/shared CHAIN_KEYS, CR-02a spelling) that get a watcher-evm service: mainnet keys in prod, testnet keys elsewhere."
  type        = list(string)

  validation {
    condition     = length(var.evm_chains) == 6
    error_message = "watcher-evm runs once per EVM chain: six chains (charter §2.2)."
  }
}

variable "placeholder_image" {
  type = string
}

variable "rds_instance_class" {
  type = string
}

variable "redis_node_type" {
  type = string
}

variable "alb_certificate_arn" {
  type = string
}

variable "cloudfront_certificate_arn" {
  type = string
}

variable "cloudfront_origin_prefix_list_id" {
  type = string
}

variable "hostnames" {
  type = map(string)
}

variable "deletion_protection" {
  type    = bool
  default = true
}

variable "tags" {
  type    = map(string)
  default = {}
}
