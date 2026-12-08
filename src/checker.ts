/**
 * Bidirectional type checking for the monotone simply typed lambda calculus
 * with products, sums, Unit and Void (the Curry–Howard image of
 * intuitionistic propositional logic).
 *
 * Rules are deliberately small:
 *  - `infer` handles variables, application, projections and `tt`.
 *  - `check` handles every introduction form plus the `case`/`absurd`
 *    eliminations, all of which need an expected type.
 */
import { formatType, sameType } from './ast';
import type { Term, Ty } from './ast';
import { KernelError } from './diagnostics';
import { enterRecursion, leaveRecursion, newRecursionGuard } from './recursion';
import type { RecursionGuard } from './recursion';

export interface Lemma {
  readonly type: Ty;
  readonly proof: Term;
  readonly line: number;
  readonly column: number;
}

export interface Environment {
  /** Binder scope, innermost binding wins. */
  readonly vars: Map<string, Ty>;
  /** Checked theorems, reusable as constants in later proofs. */
  readonly lemmas: Map<string, Lemma>;
}

const UNIT: Ty = { kind: 'unit' };
const VOID: Ty = { kind: 'void' };

function withBinding<T>(env: Environment, name: string, ty: Ty, body: () => T): T {
  const previous = env.vars.get(name);
  env.vars.set(name, ty);
  try {
    return body();
  } finally {
    if (previous === undefined) {
      env.vars.delete(name);
    } else {
      env.vars.set(name, previous);
    }
  }
}

/** Infers the type of a term that does not need an expected type. */
export function infer(env: Environment, term: Term): Ty {
  return inferWith(env, term, newRecursionGuard());
}

function inferWith(env: Environment, term: Term, guard: RecursionGuard): Ty {
  enterRecursion(guard, term.line, term.column);
  try {
    switch (term.kind) {
      case 'var': {
        const bound = env.vars.get(term.name);
        if (bound !== undefined) {
          return bound;
        }
        const lemma = env.lemmas.get(term.name);
        if (lemma !== undefined) {
          return lemma.type;
        }
        throw new KernelError('E_UNBOUND_VAR', `unbound variable '${term.name}'`, term.line, term.column);
      }
      case 'app': {
        const fnType = inferWith(env, term.fn, guard);
        if (fnType.kind !== 'arrow') {
          throw new KernelError(
            'E_EXPECTED_FUNCTION',
            `cannot apply a term of type ${formatType(fnType)}: a function type was expected`,
            term.line,
            term.column,
          );
        }
        checkWith(env, term.arg, fnType.from, guard);
        return fnType.to;
      }
      case 'fst': {
        const pairType = inferWith(env, term.pair, guard);
        if (pairType.kind !== 'and') {
          throw new KernelError(
            'E_EXPECTED_PAIR',
            `fst requires a conjunction, but the argument has type ${formatType(pairType)}`,
            term.line,
            term.column,
          );
        }
        return pairType.left;
      }
      case 'snd': {
        const pairType = inferWith(env, term.pair, guard);
        if (pairType.kind !== 'and') {
          throw new KernelError(
            'E_EXPECTED_PAIR',
            `snd requires a conjunction, but the argument has type ${formatType(pairType)}`,
            term.line,
            term.column,
          );
        }
        return pairType.right;
      }
      case 'tt':
        return UNIT;
      default:
        throw new KernelError(
          'E_TYPE_MISMATCH',
          `cannot infer a type for '${term.kind}' without an expected type`,
          term.line,
          term.column,
        );
    }
  } finally {
    leaveRecursion(guard);
  }
}

/** Checks `term` against `expected`, throwing `KernelError` on failure. */
export function check(env: Environment, term: Term, expected: Ty): void {
  checkWith(env, term, expected, newRecursionGuard());
}

function checkWith(env: Environment, term: Term, expected: Ty, guard: RecursionGuard): void {
  enterRecursion(guard, term.line, term.column);
  try {
    switch (term.kind) {
      case 'lam': {
        if (expected.kind !== 'arrow') {
          throw new KernelError(
            'E_TYPE_MISMATCH',
            `a lambda cannot have type ${formatType(expected)}: a function type was expected`,
            term.line,
            term.column,
          );
        }
        if (!sameType(term.type, expected.from)) {
          throw new KernelError(
            'E_TYPE_MISMATCH',
            `lambda parameter is annotated as ${formatType(term.type)} but ${formatType(expected.from)} was expected`,
            term.line,
            term.column,
          );
        }
        withBinding(env, term.name, expected.from, () =>
          checkWith(env, term.body, expected.to, guard),
        );
        return;
      }
      case 'pair': {
        if (expected.kind !== 'and') {
          throw new KernelError(
            'E_TYPE_MISMATCH',
            `a pair cannot have type ${formatType(expected)}: a conjunction was expected`,
            term.line,
            term.column,
          );
        }
        checkWith(env, term.left, expected.left, guard);
        checkWith(env, term.right, expected.right, guard);
        return;
      }
      case 'inl': {
        if (expected.kind !== 'or') {
          throw new KernelError(
            'E_TYPE_MISMATCH',
            `inl cannot have type ${formatType(expected)}: a disjunction was expected`,
            term.line,
            term.column,
          );
        }
        checkWith(env, term.value, expected.left, guard);
        return;
      }
      case 'inr': {
        if (expected.kind !== 'or') {
          throw new KernelError(
            'E_TYPE_MISMATCH',
            `inr cannot have type ${formatType(expected)}: a disjunction was expected`,
            term.line,
            term.column,
          );
        }
        checkWith(env, term.value, expected.right, guard);
        return;
      }
      case 'case': {
        const scrutineeType = inferWith(env, term.scrutinee, guard);
        if (scrutineeType.kind !== 'or') {
          throw new KernelError(
            'E_TYPE_MISMATCH',
            `case scrutinee has type ${formatType(scrutineeType)}: a disjunction was expected`,
            term.scrutinee.line,
            term.scrutinee.column,
          );
        }
        checkBranch(env, term, 'left', term.leftName, scrutineeType.left, term.left, expected, guard);
        checkBranch(env, term, 'right', term.rightName, scrutineeType.right, term.right, expected, guard);
        return;
      }
      case 'absurd': {
        const premise = inferWith(env, term.value, guard);
        if (premise.kind !== 'void') {
          throw new KernelError(
            'E_ABSURD_NON_VOID',
            `absurd requires a premise of type Void, but the premise has type ${formatType(premise)}`,
            term.line,
            term.column,
          );
        }
        return;
      }
      default: {
        const actual = inferWith(env, term, guard);
        if (!sameType(actual, expected)) {
          throw new KernelError(
            'E_TYPE_MISMATCH',
            `expected ${formatType(expected)} but found ${formatType(actual)}`,
            term.line,
            term.column,
          );
        }
      }
    }
  } finally {
    leaveRecursion(guard);
  }
}

function checkBranch(
  env: Environment,
  caseTerm: Extract<Term, { kind: 'case' }>,
  side: 'left' | 'right',
  name: string,
  ty: Ty,
  branch: Term,
  expected: Ty,
  guard: RecursionGuard,
): void {
  try {
    withBinding(env, name, ty, () => checkWith(env, branch, expected, guard));
  } catch (err) {
    if (err instanceof KernelError && err.code === 'E_TYPE_MISMATCH') {
      throw new KernelError(
        'E_BRANCH_MISMATCH',
        `case ${side} branch does not have the expected type ${formatType(expected)}: ${err.message}`,
        caseTerm.line,
        caseTerm.column,
      );
    }
    throw err;
  }
}
