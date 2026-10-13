# ECS Fargate service stubs (charter §2.5 names; 01-hld.md §9.2).
#
# Skeleton only: every service has desired_count = 0 and a placeholder image,
# so applying this would run nothing. Task roles, log groups, images and
# secrets arrive with each service's own phase.
#
# The signer is a separate resource on purpose. It deploys through its own
# pipeline (RULES.md §12.4), runs only in the signer subnets, uses only the
# signer security group, and never receives a public IP (gate 6 rule S6).

locals {
  tags = merge(var.tags, { Module = "ecs" })
}

resource "aws_ecs_cluster" "this" {
  name = var.name
  tags = merge(local.tags, { Name = var.name, Zone = "app" })

  setting {
    name  = "containerInsights"
    value = "enabled"
  }
}

resource "aws_ecs_task_definition" "app" {
  for_each                 = var.app_services
  family                   = "${var.name}-${each.key}"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = "256"
  memory                   = "512"
  tags                     = merge(local.tags, { Name = "${var.name}-${each.key}", Zone = "app", Service = each.value })

  container_definitions = jsonencode([{
    name                   = each.key
    image                  = var.placeholder_image
    essential              = true
    readonlyRootFilesystem = true
    portMappings           = [{ containerPort = var.container_port, protocol = "tcp" }]
  }])
}

resource "aws_ecs_service" "app" {
  for_each        = var.app_services
  name            = each.key
  cluster         = aws_ecs_cluster.this.id
  task_definition = aws_ecs_task_definition.app[each.key].arn
  launch_type     = "FARGATE"
  desired_count   = 0
  tags            = merge(local.tags, { Name = "${var.name}-${each.key}", Zone = "app", Service = each.value })

  network_configuration {
    subnets          = var.app_subnet_ids
    security_groups  = [var.service_security_group_ids[each.value]]
    assign_public_ip = false
  }
}

resource "aws_ecs_task_definition" "signer" {
  family                   = "${var.name}-signer"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = "256"
  memory                   = "512"
  tags                     = merge(local.tags, { Name = "${var.name}-signer", Zone = "signer", Service = "signer" })

  container_definitions = jsonencode([{
    name                   = "signer"
    image                  = var.placeholder_image
    essential              = true
    readonlyRootFilesystem = true
    portMappings           = [{ containerPort = var.signer_port, protocol = "tcp" }]
  }])
}

resource "aws_ecs_service" "signer" {
  name            = "signer"
  cluster         = aws_ecs_cluster.this.id
  task_definition = aws_ecs_task_definition.signer.arn
  launch_type     = "FARGATE"
  desired_count   = 0
  tags            = merge(local.tags, { Name = "${var.name}-signer", Zone = "signer", Service = "signer" })

  network_configuration {
    subnets          = var.signer_subnet_ids
    security_groups  = [var.signer_security_group_id]
    assign_public_ip = false
  }
}
