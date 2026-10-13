variable "name" {
  description = "Name prefix, e.g. gateway-dev."
  type        = string
}

variable "app_services" {
  description = "ECS services in the app zone: ECS service name => charter §2.5 service whose security group it uses (watcher-evm runs once per EVM chain)."
  type        = map(string)

  validation {
    condition     = !contains(values(var.app_services), "signer") && !contains(keys(var.app_services), "signer")
    error_message = "The signer is not an app-zone service; it is aws_ecs_service.signer."
  }
}

variable "app_subnet_ids" {
  type = list(string)
}

variable "service_security_group_ids" {
  description = "App-zone security groups by charter §2.5 service name (never contains the signer)."
  type        = map(string)
}

variable "signer_subnet_ids" {
  type = list(string)
}

variable "signer_security_group_id" {
  type = string
}

variable "placeholder_image" {
  description = "Image reference for the stub task definitions. Real images arrive with each service's phase; desired_count stays 0 until then."
  type        = string
}

variable "container_port" {
  type    = number
  default = 8080
}

variable "signer_port" {
  type    = number
  default = 8443
}

variable "tags" {
  type    = map(string)
  default = {}
}
