variable "name" {
  type = string
}

variable "data_subnet_ids" {
  type = list(string)
}

variable "security_group_id" {
  type = string
}

variable "node_type" {
  description = "ElastiCache node type; sizing is a later capacity decision."
  type        = string
}

variable "tags" {
  type    = map(string)
  default = {}
}
