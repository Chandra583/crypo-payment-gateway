output "vpc_id" {
  value = module.network.vpc_id
}

output "distribution_domains" {
  value = module.edge.distribution_domains
}
