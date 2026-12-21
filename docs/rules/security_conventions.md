# HexaCore Security Conventions (infrastructure as code and IAM)

## Mandatory Rules
1. **Least Privilege IAM**: A policy names the actions and the resources a workload needs. No `"Action": "*"`, no `"Resource": "*"` on write actions, no `iam:PassRole` or `iam:*` without a resource and a condition. Administrator rights belong to people through SSO, never to workloads.
2. **One Role per Workload**: Each service, function or task gets its own role. Roles are not shared between slices, and a slice's role only reaches that slice's resources (its tables, buckets and queues).
3. **No Long-Lived Keys**: Workloads use roles (instance profiles, task roles, IRSA, OIDC for CI). No IAM user access keys in code, CI variables or containers.
4. **Private by Default**: S3 buckets block public access; databases, caches and queues sit in private subnets; security groups never open SSH, RDP or database ports to `0.0.0.0/0` or `::/0`. Public entry goes through a load balancer, API gateway or CDN.
5. **Encryption Everywhere**: Encrypt at rest (S3, EBS, RDS, DynamoDB, SQS, SNS, logs) with KMS, customer managed keys for sensitive data with rotation on, and in transit with TLS only (deny `aws:SecureTransport = false`).
6. **Secrets Outside the Code**: Secrets live in Secrets Manager or SSM Parameter Store (SecureString) and are read at runtime. Never in Terraform variables with defaults, environment blocks in plain text, Dockerfiles or the repository.
7. **Audit Trail**: CloudTrail on in every region with log file validation, access logs for buckets and load balancers, and retention set on log groups.
8. **Verify Before Merge**: `run_quality_assurance` with `checks: ["security"]` must be green for every change to infrastructure code.

## Accepting a Risk
- Suppress one finding on one resource, inline, with the reason: `#checkov:skip=CKV_AWS_18:access logs go to the central account` or `#trivy:ignore:AWS-0089`.
- Record the trade-off with `record_decision`. Never remove a protection, or skip a whole rule in the scanner config, just to turn the check green.

## Examples
### Good
```hcl
resource "aws_iam_policy" "orders_writer" {
  name = "orders-writer"
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["dynamodb:PutItem", "dynamodb:GetItem"]
      Resource = aws_dynamodb_table.orders.arn
    }]
  })
}
```

### Bad
```hcl
resource "aws_iam_policy" "orders" {
  policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Action = "*", Resource = "*" }] # every action on every resource
  })
}

resource "aws_security_group_rule" "ssh" {
  type        = "ingress"
  from_port   = 22
  to_port     = 22
  protocol    = "tcp"
  cidr_blocks = ["0.0.0.0/0"] # SSH open to the internet
}
```
