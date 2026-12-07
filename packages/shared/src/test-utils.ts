import type * as z from 'zod';

/** Test helper: the i18n message keys of a failed parse, keyed by dotted path. */
export function issueMessages(result: z.ZodSafeParseResult<unknown>): Record<string, string[]> {
  if (result.success) {
    return {};
  }
  const byPath: Record<string, string[]> = {};
  for (const issue of result.error.issues) {
    const path = issue.path.map((segment) => String(segment)).join('.');
    (byPath[path] ??= []).push(issue.message);
  }
  return byPath;
}

/** Test helper: issue codes of a failed parse (empty when it succeeded). */
export function issueCodes(result: z.ZodSafeParseResult<unknown>): string[] {
  return result.success ? [] : result.error.issues.map((issue) => issue.code);
}
