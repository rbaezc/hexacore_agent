# 6. HexaCore 3.9: security check for infrastructure as code, and a security agent role

- **Status:** accepted
- **Date:** 2026-12-21
- **Tags:** v3.9, quality_assurance, run_quality_assurance, security, iac, aws, iam, agents

## Context

Projects that HexaCore verifies increasingly keep their cloud infrastructure in the same repository as the code: Terraform, CloudFormation/SAM, CDK output, Kubernetes manifests, Dockerfiles and IAM policies in JSON. That code is where most cloud security problems start: an IAM policy with `"Action": "*"`, a public S3 bucket, an unencrypted database, a security group open to `0.0.0.0/0`. HexaCore already proves that application code compiles and passes its tests, but says nothing about the infrastructure next to it. Teams that want this run a scanner by hand, if at all, and the findings never reach the agent that wrote the code.

Two different things are called "auditing AWS":

1. **Auditing the infrastructure as code** in the repository, before it is deployed.
2. **Auditing a live account**: the IAM credential report, unused keys, users without MFA, Security Hub findings.

The first fits what HexaCore does: run a real tool on the code, hand the agent structured failures, check again after the fix and learn from it. The second needs cloud credentials, reads data outside the repository, and cannot be undone or rolled back like a file change.

## Decision

**A `security` check in `run_quality_assurance`**, next to test, typecheck, lint, build and ui.
- **Real scanners, no rules of our own:** it runs [Checkov](https://www.checkov.io/) (`checkov -d . --output json`) and, when Checkov is not installed, [Trivy](https://trivy.dev/) (`trivy config --format json .`). Both cover Terraform, CloudFormation, Kubernetes, Dockerfiles and more. Checkov goes first because its IAM coverage is deeper: on a Terraform policy allowing `"Action": "*"` on `"Resource": "*"`, Checkov 3.4 reported six IAM findings (wildcards, privilege escalation, unconstrained write and permissions management) and Trivy 0.77 reported none, only the S3 and security group findings both tools share.
- **Unparsed is unaudited:** a file the scanner cannot parse fails the check. Trivy only logs it and exits 0, so its log is read too.
- **Structured findings:** each failed policy becomes a failure with its file, line, rule id and title, plus the resource and the scanner's guideline or resolution, so the agent can fix the cause and the learning loop can match the fix.
- **Stack-independent:** the check does not depend on the stack. It runs in `cwd` when given, otherwise in the workspace root, because infrastructure often lives outside the application folder (`infra/`, `deploy/`).
- **No silent passes:** neither scanner installed → `skipped` with how to install one. No infrastructure as code found → `skipped`, not `passed`.
- **Suppressions belong in the code:** inline skips (`#checkov:skip=CKV_AWS_20:reason`, `#trivy:ignore:AVD-AWS-0086`) and the scanners' own config files (`.checkov.yaml`, `trivy.yaml`) are respected, so every accepted risk is written next to the resource with a reason. Skipped checks are counted as skipped.
- **CLI:** `hexacore qa <stack> --checks security` and the shorthand `hexacore security [dir]`.

**A `security` agent role** (`hexacore-security`) exported by `export_agents`, alongside dev, qa and e2e. It runs the security check, reads the findings in context, fixes infrastructure code with least privilege in mind and hands application changes to dev. It cannot scaffold.

**Bundled security conventions** (`docs/rules/security_conventions.md`): least-privilege IAM, encryption, network exposure, secrets and logging, so `search_knowledge_base` answers "IAM policy rules" before the agent writes the code, not only after a scan.

Auditing a live AWS account is **out of scope** for this decision.

## Alternatives Considered

- **Write our own IaC rules:** Checkov and Trivy each maintain hundreds of AWS checks with documentation. Ours would be fewer, older and a maintenance burden.
- **Audit the live account now (AWS SDK or Prowler):** useful, but it needs read-only credentials, it reports state outside the repository that HexaCore cannot checkpoint or roll back, and its findings contain account ids and ARNs that must not reach lessons shared across projects. It can come later as an optional integration, read-only and separate from the code checks.
- **Bundle a scanner as a dependency:** Checkov is Python and Trivy is a Go binary; bundling either would make the npm package heavy and platform-specific. Every other check also uses the tool the project installs.
- **Fail only on high severity:** Checkov reports severity only with a Prisma Cloud API key, so severity is not reliable. Every failed check fails, and accepted risks are suppressed in the code with a reason.

## Consequences

**Easier:** infrastructure in the repository gets the same loop as application code: the agent writes it, the check proves it is safe by the scanner's rules, the qa or security agent fixes what is not, and fixes become lessons. `search_knowledge_base` gives least-privilege rules before the code is written.

**Harder:** scanners are slower than a linter (seconds to a minute), so `security` is not a default check and watch mode does not run it yet. Results depend on the scanner's version, and a scanner upgrade can turn a green check red. Without Checkov or Trivy installed, the check is always skipped.
