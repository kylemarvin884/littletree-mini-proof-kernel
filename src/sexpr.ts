/**
 * A small S-expression reader with 1-based source positions, `;` line
 * comments, and a hard nesting limit.
 *
 * The reader is iterative: the depth limit is enforced before a list is
 * opened, so even hostile input cannot exhaust the JavaScript call stack
 * here. Downstream parsers recurse at most `maxDepth` levels.
 */
import { KernelError } from './diagnostics';

export const DEFAULT_MAX_DEPTH = 128;

/**
 * Hard ceiling on reader nesting.
 *
 * The recursive syntax and typing passes use one or more stack frames per
 * nesting level. On Node.js 24 the default stack is exhausted at roughly 2300
 * nested forms, so 256 keeps a wide margin while remaining comfortably above
 * any proof a person writes by hand. `MAX_RECURSION_DEPTH` in `recursion.ts`
 * is the second line of defence for library callers that construct syntax
 * trees directly.
 */
export const MAX_DEPTH_CEILING = 256;

export interface SAtom {
  readonly kind: 'atom';
  readonly value: string;
  readonly line: number;
  readonly column: number;
}

export interface SList {
  readonly kind: 'list';
  readonly items: SExpr[];
  readonly line: number;
  readonly column: number;
}

export type SExpr = SAtom | SList;

function isSpace(ch: string): boolean {
  return ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n' || ch === '\f' || ch === '\v';
}

/**
 * Reads every top-level form in `source`.
 *
 * @throws RangeError when `maxDepth` is not an integer in [1, MAX_DEPTH_CEILING].
 * @throws KernelError (`E_DEPTH_LIMIT` / `E_PARSE`) for malformed input.
 */
export function readAll(source: string, maxDepth: number = DEFAULT_MAX_DEPTH): SExpr[] {
  if (!Number.isInteger(maxDepth) || maxDepth < 1 || maxDepth > MAX_DEPTH_CEILING) {
    throw new RangeError(`maxDepth must be an integer between 1 and ${MAX_DEPTH_CEILING}`);
  }

  // A UTF-8 BOM is a file-encoding marker, not a token. Strip it so a
  // BOM-prefixed script starts at 1:1 like any other file.
  if (source.charCodeAt(0) === 0xfeff) {
    source = source.slice(1);
  }

  const top: SExpr[] = [];
  const stack: SList[] = [];
  let i = 0;
  let line = 1;
  let column = 1;

  const attach = (expr: SExpr): void => {
    const parent = stack[stack.length - 1];
    if (parent === undefined) {
      top.push(expr);
    } else {
      parent.items.push(expr);
    }
  };

  while (i < source.length) {
    const ch = source[i]!;

    if (isSpace(ch)) {
      if (ch === '\n') {
        line += 1;
        column = 1;
      } else {
        column += 1;
      }
      i += 1;
      continue;
    }

    if (ch === ';') {
      while (i < source.length && source[i] !== '\n') {
        i += 1;
        column += 1;
      }
      continue;
    }

    if (ch === '(') {
      if (stack.length + 1 > maxDepth) {
        throw new KernelError(
          'E_DEPTH_LIMIT',
          `nesting depth exceeds the maximum of ${maxDepth}`,
          line,
          column,
        );
      }
      const node: SList = { kind: 'list', items: [], line, column };
      attach(node);
      stack.push(node);
      i += 1;
      column += 1;
      continue;
    }

    if (ch === ')') {
      const node = stack.pop();
      if (node === undefined) {
        throw new KernelError('E_PARSE', "unexpected ')'", line, column);
      }
      i += 1;
      column += 1;
      continue;
    }

    const startLine = line;
    const startColumn = column;
    let value = '';
    while (i < source.length) {
      const c = source[i]!;
      if (isSpace(c) || c === '(' || c === ')' || c === ';') {
        break;
      }
      value += c;
      i += 1;
      column += 1;
    }
    attach({ kind: 'atom', value, line: startLine, column: startColumn });
  }

  if (stack.length > 0) {
    const inner = stack[stack.length - 1]!;
    throw new KernelError('E_PARSE', 'unterminated list', inner.line, inner.column);
  }

  return top;
}
