output "vpc_id" {
  value = aws_vpc.this.id
}

output "app_subnet_ids" {
  value = aws_subnet.app[*].id
}

output "data_subnet_ids" {
  value = aws_subnet.data[*].id
}

# Consumed only by the signer's ECS service (modules/ecs, aws_ecs_service.signer).
output "signer_subnet_ids" {
  value = aws_subnet.signer[*].id
}

# App-zone services only: the signer's group is a separate resource, so it can
# never appear in this map.
output "service_security_group_ids" {
  value = { for name, sg in aws_security_group.service : name => sg.id }
}

output "signer_security_group_id" {
  value = aws_security_group.signer.id
}

output "alb_security_group_id" {
  value = aws_security_group.alb.id
}

output "postgres_security_group_id" {
  value = aws_security_group.postgres.id
}

output "redis_security_group_id" {
  value = aws_security_group.redis.id
}
