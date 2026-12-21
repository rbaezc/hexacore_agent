import * as path from 'node:path';
import type { CheckPlan } from './check_catalog.js';
import { parseCheckovJson, parseTrivyConfigJson } from './parsers/iac_reporters.js';

/** Both scanners write here: checkov names the file itself inside --output-file-path, trivy is told to. */
const REPORT_FILE = 'results_json.json';

export const SECURITY_INSTALL_HINT = 'Install Checkov (pip install checkov) or Trivy (https://trivy.dev) to audit infrastructure as code.';

export const NO_IAC_FOUND = 'No infrastructure as code found to audit (Terraform, CloudFormation, Kubernetes, Dockerfile, Helm…).';

/**
 * The 'security' check: audits infrastructure as code with the project's scanner, whatever the stack.
 * Checkov first; Trivy only when Checkov is not installed. Inline suppressions and the scanners' own
 * config files (.checkov.yaml, trivy.yaml) apply, so an accepted risk is recorded next to the resource.
 */
export function securityPlan(reportDir: string): CheckPlan {
  const reportFile = path.join(reportDir, REPORT_FILE);
  return {
    invocation: {
      candidates: [
        { cmd: 'checkov', args: ['--directory', '.', '--output', 'json', '--output-file-path', reportDir, '--compact', '--skip-path', '\\.hexagen'] },
        { cmd: 'trivy', args: ['config', '--format', 'json', '--output', reportFile, '--skip-dirs', '.hexagen', '.'] },
      ],
      report: { kind: 'file', path: reportFile },
      parse: (output, files) => parseCheckovJson(files[0] ?? '') ?? parseTrivyConfigJson(files[0] ?? '', output),
      installHint: SECURITY_INSTALL_HINT,
    },
  };
}
