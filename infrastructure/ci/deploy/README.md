# deploy — the GitHub Actions + OIDC pipeline skeleton (P1.T3.S2)

`.github/workflows/deploy.yml` deploys with **no long-lived cloud keys**: each run exchanges GitHub's OIDC token for 15-minute AWS credentials with the AWS CLI on the runner (no third-party action, so nothing new to adopt under A.0-2). Today the lanes are **stubs**: they prove the role can be assumed and print what they will do. Building images, pushing to ECR and updating ECS arrive with the services (Phase 2 onward).

## How it runs

- **Only by hand:** `workflow_dispatch` (Actions → deploy → Run workflow), choosing `dev` or `sandbox`. Nothing triggers it on push, and an agent never runs it (RULES.md §12.7).
- **Only from `main`, and only a green commit:** the first job refuses any other ref, and refuses a commit whose `ci-gates-complete` did not succeed (RULES.md §12.12). GitHub cannot require that check on this repository's plan (GD-84), so the pipeline enforces it for deploys.
- **`prod` refuses:** production deploys wait for the release gates (RULES.md §12.8–§12.11; 03-graph §53).
- **Off until configured:** a lane fails with "lane not configured" until its repository variables exist.
- **The signer is never deployed by this pipeline** (02-lld §9.6: a reviewed, deploy-time procedure of its own).

## What the operator sets up (once per environment)

1. In the AWS account for the environment, the GitHub OIDC identity provider: URL `https://token.actions.githubusercontent.com`, audience `sts.amazonaws.com`.
2. A deploy role whose trust policy admits only this repository's `main` branch:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Principal": { "Federated": "arn:aws:iam::<ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com" },
         "Action": "sts:AssumeRoleWithWebIdentity",
         "Condition": {
           "StringEquals": {
             "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
             "token.actions.githubusercontent.com:sub": "repo:Chandra583/crypo-payment-gateway:ref:refs/heads/main"
           }
         }
       }
     ]
   }
   ```

   Permissions: none are needed for the stub lanes (`sts:GetCallerIdentity` needs no policy). When the real lanes land: ECR push to the environment's repositories, `ecs:RegisterTaskDefinition` / `ecs:UpdateService` / `ecs:DescribeServices` on its cluster except the signer service, and `iam:PassRole` for its task roles only. No `*` resources; never KMS or Secrets Manager (agents and pipelines never reach signer material, RULES.md §10.2).
3. Repository variables (Settings → Secrets and variables → Actions → Variables; these are not secrets): `AWS_REGION`, `AWS_DEPLOY_ROLE_ARN_DEV`, `AWS_DEPLOY_ROLE_ARN_SANDBOX`.

**Where the role is defined:** RULES.md §12.2 says Terraform owns infrastructure. Writing this role in `infrastructure/terraform` needs IAM resource types that gate 6's T1 allowlist does not admit yet, which is a reviewed gate change (RULES.md §4.4) — left to the operator's ruling (`docs/DECISION_LOG.md`, GD-85). Until then the role is created by the operator from the spec above, and nothing in this repository can assume or create it.
