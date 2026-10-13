variable "region" {
  description = "AWS region. Open decision; see terraform.tfvars.example."
  type        = string
}

variable "azs" {
  description = "Two availability zones in var.region."
  type        = list(string)
}

variable "placeholder_image" {
  description = "Image for the stub task definitions until each service ships."
  type        = string
}

variable "alb_certificate_arn" {
  description = "Regional ACM certificate for the internal ALB."
  type        = string
}

variable "cloudfront_certificate_arn" {
  description = "us-east-1 ACM certificate for the public hostnames."
  type        = string
}

variable "cloudfront_origin_prefix_list_id" {
  description = "com.amazonaws.global.cloudfront.origin-facing prefix list ID in var.region."
  type        = string
}

variable "hostnames" {
  description = "Public hostnames for checkout, dashboard and api (domain is GD-04)."
  type        = map(string)
}
