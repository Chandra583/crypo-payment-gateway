# Remote state: S3 with native locking. Bucket, key, region and use_lockfile
# are passed at init time (-backend-config), because the AWS account, region
# and state bucket are still an open decision (docs/DECISION_LOG.md, P1.T3.S1
# row). Gate 6 never initialises this backend: it plans with a local-backend
# override and no cloud credentials (infrastructure/ci/iac-policy/gate6.sh).
terraform {
  backend "s3" {}
}
