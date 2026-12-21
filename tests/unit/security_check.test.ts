import * as path from 'node:path';
import { describe, it, expect } from 'vitest';
import { QARunnerService } from '../../src/features/quality_assurance/services/qa_runner_service.js';
import { parseCheckovJson, parseTrivyConfigJson } from '../../src/features/quality_assurance/services/parsers/iac_reporters.js';
import { IProcessRunner, ProcessExecutionResult } from '../../src/shared/infrastructure/process_runner.js';
import { InMemoryFileSystem } from '../helpers/in_memory_fs.js';

const PROJECT = path.resolve('/project');

// Shapes taken from checkov 3.4.15 and trivy 0.77.0 on a Terraform file with an IAM policy allowing "*".
const checkovReport = JSON.stringify({
  check_type: 'terraform',
  results: {
    passed_checks: [{ check_id: 'CKV_AWS_93', resource: 'aws_s3_bucket.data' }],
    failed_checks: [
      {
        check_id: 'CKV_AWS_63',
        check_name: 'Ensure no IAM policies documents allow "*" as a statement\'s actions',
        file_path: '/infra/main.tf',
        file_line_range: [1, 11],
        resource: 'aws_iam_policy.admin',
        severity: null,
        guideline: 'https://docs.prismacloud.io/en/enterprise-edition/policy-reference/aws-policies/aws-iam-policies/iam-48',
      },
      { check_id: 'CKV_AWS_24', check_name: 'Ensure no security groups allow ingress from 0.0.0.0:0 to port 22', file_path: '/infra/main.tf', file_line_range: [18, 25], resource: 'aws_security_group.web', severity: 'HIGH' },
    ],
    skipped_checks: [{ check_id: 'CKV_AWS_18', check_result: { result: 'SKIPPED', suppress_comment: 'access logs go to the central account' } }],
    parsing_errors: ['/w/infra/bad.tf'],
  },
  summary: { passed: 8, failed: 2, skipped: 1, parsing_errors: 1, resource_count: 3, checkov_version: '3.4.15' },
});

const trivyReport = JSON.stringify({
  SchemaVersion: 2,
  Trivy: { Version: '0.77.0' },
  ArtifactName: '.',
  Results: [
    { Target: 'infra', Class: 'config', Type: 'terraform', MisconfSummary: { Successes: 70, Failures: 0 } },
    {
      Target: 'infra/main.tf',
      Class: 'config',
      Type: 'terraform',
      MisconfSummary: { Successes: 0, Failures: 1 },
      Misconfigurations: [
        {
          ID: 'AWS-0086',
          Title: 'S3 Access block should block public ACL',
          Message: 'No public access block so not blocking public acls',
          Resolution: 'Enable blocking any PUT calls with a public ACL specified',
          Severity: 'HIGH',
          PrimaryURL: 'https://avd.aquasec.com/misconfig/aws-0086',
          Status: 'FAIL',
          CauseMetadata: { Resource: 'aws_s3_bucket.data', Provider: 'AWS', Service: 's3', StartLine: 13, EndLine: 16 },
        },
      ],
    },
  ],
});

describe('infrastructure-as-code report parsers', () => {
  it('checkov: one failure per failed policy with file, line and resource, plus unparsable files', () => {
    const r = parseCheckovJson(checkovReport)!;
    expect(r).toMatchObject({ format: 'json', passed: 8, failed: 3, skipped: 1, total: 12 });
    expect(r.failures[0]).toMatchObject({ file: 'infra/main.tf', line: 1, testName: 'aws_iam_policy.admin' });
    expect(r.failures[0].errorMessage).toMatch(/^CKV_AWS_63: Ensure no IAM policies .*\(aws_iam_policy\.admin\)\. See https:/);
    expect(r.failures[1].errorMessage).toMatch(/^CKV_AWS_24 \[HIGH\]:/);
    expect(r.failures[2]).toMatchObject({ file: '/w/infra/bad.tf', errorMessage: expect.stringMatching(/could not be parsed/) });
  });

  it('checkov: several frameworks in one report, and the bare summary of an empty directory', () => {
    const multi = parseCheckovJson(JSON.stringify([JSON.parse(checkovReport), { check_type: 'secrets', results: { failed_checks: [] }, summary: { passed: 0, failed: 0, skipped: 0 } }]))!;
    expect(multi.failed).toBe(3);
    const empty = parseCheckovJson('{"passed": 0, "failed": 0, "skipped": 0, "parsing_errors": 0, "resource_count": 0, "checkov_version": "3.4.15"}')!;
    expect(empty).toMatchObject({ total: 0, failed: 0 });
    expect(parseCheckovJson(trivyReport)).toBeUndefined();
    expect(parseCheckovJson('not json')).toBeUndefined();
  });

  it('trivy: counts passes per module and failures per file, with the resolution', () => {
    const r = parseTrivyConfigJson(trivyReport)!;
    expect(r).toMatchObject({ passed: 70, failed: 1, total: 71 });
    expect(r.failures[0]).toMatchObject({ file: 'infra/main.tf', line: 13, testName: 'aws_s3_bucket.data' });
    expect(r.failures[0].errorMessage).toBe(
      'AWS-0086 [HIGH]: S3 Access block should block public ACL (aws_s3_bucket.data). No public access block so not blocking public acls Fix: Enable blocking any PUT calls with a public ACL specified. See https://avd.aquasec.com/misconfig/aws-0086'
    );
    expect(parseTrivyConfigJson(checkovReport)).toBeUndefined();
  });

  it('trivy: a module it could not parse fails instead of passing silently', () => {
    const log = '2026-12-21T20:21:56Z\tERROR\t[terraform parser] Error parsing file\tmodule="root" file_path="infra/bad.tf" cause="resource \\"broken\\" {" err="infra/bad.tf:1,19-20: Unclosed configuration block"';
    const clean = JSON.stringify({ SchemaVersion: 2, Results: [{ Target: 'infra', Class: 'config', MisconfSummary: { Successes: 70, Failures: 0 } }] });
    const r = parseTrivyConfigJson(clean, log)!;
    expect(r.failed).toBe(1);
    expect(r.failures[0]).toMatchObject({ file: 'infra/bad.tf', errorMessage: 'trivy: file could not be parsed, so it was not audited: infra/bad.tf:1,19-20: Unclosed configuration block' });
  });
});

/** Fake scanners: `installed` lists the commands on PATH; the report is written where the command was told to write it. */
function scanners(fs: InMemoryFileSystem, installed: string[], report: string | undefined, exitCode = 0): IProcessRunner & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async runCommand(command, args = []): Promise<ProcessExecutionResult> {
      calls.push(command);
      if (!installed.includes(command)) return { stdout: '', stderr: `spawn ${command} ENOENT`, exitCode: -1, success: false, failureKind: 'not_found' };
      if (report !== undefined) {
        const file = command === 'checkov' ? path.join(args[args.indexOf('--output-file-path') + 1], 'results_json.json') : args[args.indexOf('--output') + 1];
        await fs.writeFile(file, report);
      }
      return { stdout: '', stderr: '', exitCode, success: exitCode === 0, failureKind: exitCode === 0 ? undefined : 'exit_code' };
    },
  };
}

describe("the 'security' check", () => {
  it('runs checkov whatever the stack and fails with structured findings', async () => {
    const fs = new InMemoryFileSystem();
    const runner = scanners(fs, ['checkov', 'trivy'], checkovReport, 1);
    const res = await new QARunnerService(runner, fs).runCheck({ stack: 'go', cwd: PROJECT }, 'security');
    expect(res.isSuccess).toBe(true);
    if (!res.isSuccess) return;
    expect(res.value).toMatchObject({ check: 'security', status: 'failed', passed: false, failedTestsCount: 3, skippedTests: 1, reportFormat: 'json' });
    expect(res.value.command).toMatch(/^checkov --directory \. --output json/);
    expect(runner.calls).toEqual(['checkov']);
  });

  it('falls back to trivy when checkov is not installed', async () => {
    const fs = new InMemoryFileSystem();
    const runner = scanners(fs, ['trivy'], trivyReport);
    const res = await new QARunnerService(runner, fs).runCheck({ stack: 'node', cwd: PROJECT }, 'security');
    expect(res.isSuccess && res.value).toMatchObject({ status: 'failed', failedTestsCount: 1, passedTests: 70 });
    expect(runner.calls).toEqual(['checkov', 'trivy']);
  });

  it('is skipped, with how to install a scanner, when neither is installed', async () => {
    const fs = new InMemoryFileSystem();
    const res = await new QARunnerService(scanners(fs, [], undefined), fs).runCheck({ stack: 'node', cwd: PROJECT }, 'security');
    expect(res.isSuccess && res.value.status).toBe('skipped');
    expect(res.isSuccess && res.value.skipReason).toMatch(/'checkov' \/ 'trivy' is not installed.*pip install checkov/);
  });

  it('is skipped, not passed, when there is no infrastructure as code to audit', async () => {
    const fs = new InMemoryFileSystem();
    const empty = '{"passed": 0, "failed": 0, "skipped": 0, "parsing_errors": 0, "resource_count": 0}';
    const res = await new QARunnerService(scanners(fs, ['checkov'], empty), fs).runCheck({ stack: 'node', cwd: PROJECT }, 'security');
    expect(res.isSuccess && res.value).toMatchObject({ status: 'skipped', passed: false, skipReason: expect.stringMatching(/No infrastructure as code/) });
  });

  it('passes when every policy passes', async () => {
    const fs = new InMemoryFileSystem();
    const clean = JSON.stringify({ check_type: 'terraform', results: { failed_checks: [] }, summary: { passed: 12, failed: 0, skipped: 0, resource_count: 2 } });
    const res = await new QARunnerService(scanners(fs, ['checkov'], clean), fs).runCheck({ stack: 'node', cwd: PROJECT }, 'security');
    expect(res.isSuccess && res.value).toMatchObject({ status: 'passed', passed: true, totalTests: 12 });
  });
});
