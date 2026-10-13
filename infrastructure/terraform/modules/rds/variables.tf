variable "name" {
  type = string
}

variable "data_subnet_ids" {
  type = list(string)
}

variable "security_group_id" {
  type = string
}

variable "instance_class" {
  description = "RDS instance class; sizing is a later capacity decision."
  type        = string
}

variable "allocated_storage_gb" {
  type    = number
  default = 50
}

variable "deletion_protection" {
  type    = bool
  default = true
}

variable "tags" {
  type    = map(string)
  default = {}
}
