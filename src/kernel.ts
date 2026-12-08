/**
 * Program driver: reads a proof script, parses directives, checks each one
 * and accumulates stable diagnostics. Checking continues after a failed
 * directive so a single run reports every independent problem.
 */
import type { Directive, Term, Ty } from './ast';
import { parseDirective } from './ast';
import { check } from './checker';
import type { Environment, Lemma } from './checker';
import { KernelError, sanitizeMessage } from './diagnostics';
import type { Diagnostic, ErrorCode } from './diagnostics';
import { DEFAULT_MAX_DEPTH, readAll } from './sexpr';
import type { SExpr } from './sexpr';

export interface CheckOptions {
  /** Display name used in diagnostics; defaults to `<input>`. */
  readonly file?: string;
  /** Maximum S-expression nesting depth; defaults to 128. */
  readonly maxDepth?: number;
}

export interface Report {
  readonly ok: boolean;
  readonly diagnostics: Diagnostic[];
}

/** Checks a complete proof script. Never throws for bad input. */
export function checkProgram(source: string, options: CheckOptions = {}): Report {
  const file = options.file ?? '<input>';
  const diagnostics: Diagnostic[] = [];
  const lemmas = new Map<string, Lemma>();
  const env: Environment = { vars: new Map(), lemmas };

  const push = (code: ErrorCode, message: string, line: number, column: number): void => {
    diagnostics.push({ code, message: sanitizeMessage(message), file, line, column });
  };

  const record = (err: KernelError, prefix = ''): void => {
    push(err.code, prefix + err.message, err.line, err.column);
  };

  let forms: SExpr[];
  try {
    forms = readAll(source, options.maxDepth ?? DEFAULT_MAX_DEPTH);
  } catch (err) {
    if (err instanceof KernelError) {
      record(err);
      return { ok: false, diagnostics };
    }
    throw err;
  }

  for (const form of forms) {
    let directive: Directive;
    try {
      directive = parseDirective(form);
    } catch (err) {
      if (err instanceof KernelError) {
        record(err);
        continue;
      }
      throw err;
    }

    if (directive.kind === 'atom') {
      // Atoms are implicit in type syntax; this form documents them and is
      // validated by the parser. Nothing else to register.
      continue;
    }

    if (directive.kind === 'check') {
      const lemma = lemmas.get(directive.name);
      if (lemma === undefined) {
        push(
          'E_UNKNOWN_THEOREM',
          `unknown theorem '${directive.name}'`,
          directive.nameLine,
          directive.nameColumn,
        );
        continue;
      }
      try {
        check(env, lemma.proof, lemma.type);
      } catch (err) {
        if (err instanceof KernelError) {
          record(err, `theorem '${directive.name}' failed re-checking: `);
          continue;
        }
        throw err;
      }
      continue;
    }

    if (lemmas.has(directive.name)) {
      push(
        'E_DUPLICATE_THEOREM',
        `theorem '${directive.name}' is already defined`,
        directive.nameLine,
        directive.nameColumn,
      );
      continue;
    }
    try {
      check(env, directive.proof, directive.type);
    } catch (err) {
      if (err instanceof KernelError) {
        record(err);
        continue;
      }
      throw err;
    }
    const proof: Term = directive.proof;
    const type: Ty = directive.type;
    lemmas.set(directive.name, {
      type,
      proof,
      line: directive.line,
      column: directive.column,
    });
  }

  return { ok: diagnostics.length === 0, diagnostics };
}
