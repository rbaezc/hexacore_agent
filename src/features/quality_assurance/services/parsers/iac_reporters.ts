import { ParsedReport, TestFailureDetails } from '../../domain/qa_types.js';
import { emptyReport } from './report_utils.js';

/**
 * `checkov --output json`: one object per framework (terraform, cloudformation, secrets…), or an array of them.
 * A directory with nothing to scan yields a bare summary with resource_count 0.
 */
export function parseCheckovJson(raw: string): ParsedReport | undefined {
  const data = parseJson(raw);
  if (!data || typeof data !== 'object') return undefined;
  const frameworks: any[] = Array.isArray(data) ? data : [data];
  if (!frameworks.every((f) => f && typeof f === 'object' && ('results' in f || 'resource_count' in f))) return undefined;

  const report = emptyReport('json');
  for (const framework of frameworks) {
    const summary = framework.summary ?? framework;
    const results = framework.results ?? {};
    report.passed += Number(summary.passed) || 0;
    report.skipped += Number(summary.skipped) || 0;
    for (const c of results.failed_checks ?? []) report.failures.push(checkovFailure(c));
    // Checkov lists unparsable files by absolute path; an unparsed file is an unaudited one.
    for (const file of results.parsing_errors ?? []) {
      report.failures.push({ file: String(file), errorMessage: `${framework.check_type ?? 'checkov'}: file could not be parsed, so it was not audited.` });
    }
  }
  report.failed = report.failures.length;
  report.total = report.passed + report.failed + report.skipped;
  return report;
}

function checkovFailure(c: any): TestFailureDetails {
  const file = typeof c.file_path === 'string' ? c.file_path.replace(/^[\\/]+/, '') : undefined;
  const line = Array.isArray(c.file_line_range) && Number(c.file_line_range[0]) > 0 ? Number(c.file_line_range[0]) : undefined;
  const severity = c.severity ? ` [${c.severity}]` : '';
  const guideline = c.guideline ? ` See ${c.guideline}` : '';
  return {
    file,
    line,
    testName: c.resource ? String(c.resource) : undefined,
    errorMessage: `${c.check_id}${severity}: ${c.check_name}${c.resource ? ` (${c.resource})` : ''}.${guideline}`,
  };
}

/**
 * `trivy config --format json`: Results per target. Passes are counted per module, failures per file.
 * Trivy exits 0 and reports nothing for a module it could not parse, so parse errors are read from its log.
 */
export function parseTrivyConfigJson(raw: string, log: string = ''): ParsedReport | undefined {
  const data = parseJson(raw);
  if (!data || typeof data !== 'object' || Array.isArray(data) || !('SchemaVersion' in data)) return undefined;

  const report = emptyReport('json');
  for (const result of data.Results ?? []) {
    if (result.Class && result.Class !== 'config') continue;
    report.passed += Number(result.MisconfSummary?.Successes) || 0;
    for (const m of result.Misconfigurations ?? []) {
      if (m.Status && m.Status !== 'FAIL') continue;
      const cause = m.CauseMetadata ?? {};
      const id = m.AVDID || m.ID;
      const resolution = m.Resolution ? ` Fix: ${m.Resolution}.` : '';
      const url = m.PrimaryURL ? ` See ${m.PrimaryURL}` : '';
      report.failures.push({
        file: result.Target,
        line: Number(cause.StartLine) > 0 ? Number(cause.StartLine) : undefined,
        testName: cause.Resource || undefined,
        errorMessage: `${id}${m.Severity ? ` [${m.Severity}]` : ''}: ${m.Title}${cause.Resource ? ` (${cause.Resource})` : ''}. ${m.Message ?? ''}${resolution}${url}`.replace(/\s+/g, ' ').trim(),
      });
    }
  }
  report.failures.push(...trivyParseErrors(log));
  report.failed = report.failures.length;
  report.total = report.passed + report.failed;
  return report;
}

/** Trivy log lines such as: ERROR [terraform parser] Error parsing file module="root" file_path="infra/bad.tf" err="…" */
function trivyParseErrors(log: string): TestFailureDetails[] {
  const failures: TestFailureDetails[] = [];
  for (const line of log.split(/\r?\n/)) {
    if (!/\bERROR\b/.test(line) || !/pars(e|ing)/i.test(line)) continue;
    const file = /file_path="([^"]+)"/.exec(line)?.[1];
    const err = /err="([^"]*)"/.exec(line)?.[1];
    failures.push({ file, errorMessage: `trivy: file could not be parsed, so it was not audited${err ? `: ${err}` : '.'}` });
  }
  return failures;
}

function parseJson(raw: string): any {
  if (!raw.trim()) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}
