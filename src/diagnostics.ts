/**
 * Stable diagnostic vocabulary shared by the kernel, the CLI and the tests.
 *
 * The list order is part of the public contract: scripts may match on the
 * code strings, and the CLI prints them verbatim.
 */
export const ERROR_CODES = [
  'E_PARSE',
  'E_DEPTH_LIMIT',
  'E_UNBOUND_VAR',
  'E_TYPE_MISMATCH',
  'E_EXPECTED_FUNCTION',
  'E_BRANCH_MISMATCH',
  'E_DUPLICATE_THEOREM',
  'E_ABSURD_NON_VOID',
  'E_UNKNOWN_THEOREM',
  'E_EXPECTED_PAIR',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** A single machine-readable problem report. */
export interface Diagnostic {
  readonly code: ErrorCode;
  readonly message: string;
  readonly file: string;
  readonly line: number;
  readonly column: number;
}

/**
 * Escapes C0/C1 control characters so a hostile proof cannot inject terminal
 * escape sequences into text diagnostics. JSON output escapes them already.
 */
export function sanitizeMessage(text: string): string {
  let result = '';
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) {
      result += `\\u${code.toString(16).padStart(4, '0')}`;
    } else {
      result += ch;
    }
  }
  return result;
}

/**
 * Internal control-flow error. Every rejection path throws this type, which
 * carries the stable code plus a 1-based source position.
 */
export class KernelError extends Error {
  readonly code: ErrorCode;
  readonly line: number;
  readonly column: number;

  constructor(code: ErrorCode, message: string, line: number, column: number) {
    super(message);
    this.name = 'KernelError';
    this.code = code;
    this.line = line;
    this.column = column;
  }
}
