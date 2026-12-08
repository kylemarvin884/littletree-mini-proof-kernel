/**
 * Explicit recursion budget for the recursive syntax and typing passes.
 *
 * The S-expression reader is iterative and caps nesting at
 * `MAX_DEPTH_CEILING`, so `checkProgram` never hands a deeper tree to these
 * passes. The budget is a second line of defence for library callers that
 * build syntax trees directly: every pass throws `E_DEPTH_LIMIT` before the
 * JavaScript stack can be exhausted.
 */
import { KernelError } from './diagnostics';

/** Maximum number of nested calls in one syntax or typing pass. */
export const MAX_RECURSION_DEPTH = 1024;

export interface RecursionGuard {
  remaining: number;
}

export function newRecursionGuard(): RecursionGuard {
  return { remaining: MAX_RECURSION_DEPTH };
}

export function enterRecursion(guard: RecursionGuard, line: number, column: number): void {
  if (guard.remaining <= 0) {
    throw new KernelError(
      'E_DEPTH_LIMIT',
      `nesting exceeds the checker's recursion limit of ${MAX_RECURSION_DEPTH}`,
      line,
      column,
    );
  }
  guard.remaining -= 1;
}

export function leaveRecursion(guard: RecursionGuard): void {
  guard.remaining += 1;
}
