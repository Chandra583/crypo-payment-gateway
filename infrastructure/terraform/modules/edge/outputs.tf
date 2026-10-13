output "alb_arn" {
  value = aws_lb.this.arn
}

output "distribution_domains" {
  value = { for app, d in aws_cloudfront_distribution.app : app => d.domain_name }
}
