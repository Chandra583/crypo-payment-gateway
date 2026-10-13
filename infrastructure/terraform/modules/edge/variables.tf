variable "name" {
  type = string
}

variable "app_subnet_ids" {
  description = "Subnets for the internal ALB (app tier)."
  type        = list(string)
}

variable "alb_security_group_id" {
  type = string
}

variable "alb_certificate_arn" {
  description = "Regional ACM certificate for the internal ALB listener. Domain is GD-04."
  type        = string
}

variable "cloudfront_certificate_arn" {
  description = "ACM certificate in us-east-1 for the public hostnames. Domain is GD-04."
  type        = string
}

variable "hostnames" {
  description = "Public hostname per CloudFront distribution: checkout, dashboard, api (charter §2.14). admin is GD-48 and is not exposed here."
  type        = map(string)

  validation {
    condition     = !contains(keys(var.hostnames), "admin")
    error_message = "admin exposure is open (GD-48: VPN-only vs IdP-proxy + IP allowlist); it never rides a public distribution by default."
  }
}

variable "waf_rate_limit" {
  description = "Requests per 5 minutes per client IP before WAF blocks (05-lld §2.1 rate-based rule)."
  type        = number
  default     = 2000
}

variable "deletion_protection" {
  type    = bool
  default = true
}

variable "tags" {
  type    = map(string)
  default = {}
}
