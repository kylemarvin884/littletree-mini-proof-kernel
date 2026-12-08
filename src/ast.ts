/**
 * Surface syntax: types, terms and top-level directives.
 *
 * Grammar (informal):
 *
 *   type    ::= Unit | Void | (atom p) | (-> type type) | (and type type)
 *             | (or type type) | p            ; bare symbol is atom sugar
 *   term    ::= x | (lam x type term) | (app term term) | (pair term term)
 *             | (fst term) | (snd term) | (inl term) | (inr term)
 *             | (case term x term y term) | tt | (tt) | (absurd term)
 *   form    ::= (atom p) | (theorem name type term) | (check name)
 *
 * Parsing only builds syntax; it never performs type checking. All syntax
 * problems are reported as `E_PARSE` with the offending position.
 */
import { KernelError } from './diagnostics';
import { enterRecursion, leaveRecursion, newRecursionGuard } from './recursion';
import type { RecursionGuard } from './recursion';
import type { SAtom, SExpr } from './sexpr';

/* ------------------------------------------------------------------ types */

export type Ty =
  | { readonly kind: 'atom'; readonly name: string }
  | { readonly kind: 'unit' }
  | { readonly kind: 'void' }
  | { readonly kind: 'arrow'; readonly from: Ty; readonly to: Ty }
  | { readonly kind: 'and'; readonly left: Ty; readonly right: Ty }
  | { readonly kind: 'or'; readonly left: Ty; readonly right: Ty };

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_'-]*$/;

const RESERVED_WORDS: Readonly<Record<string, true>> = {
  Unit: true,
  Void: true,
  '->': true,
  atom: true,
  and: true,
  or: true,
  theorem: true,
  check: true,
  lam: true,
  app: true,
  pair: true,
  fst: true,
  snd: true,
  inl: true,
  inr: true,
  case: true,
  tt: true,
  absurd: true,
};

/** Validates and returns the identifier held by `expr`. */
export function readIdentifier(expr: SExpr, role: string): string {
  if (expr.kind !== 'atom') {
    throw new KernelError('E_PARSE', `expected a ${role} name, found a list`, expr.line, expr.column);
  }
  return identifierFromAtom(expr, role);
}

function identifierFromAtom(atom: SAtom, role: string): string {
  if (!IDENTIFIER.test(atom.value)) {
    throw new KernelError('E_PARSE', `invalid ${role} name '${atom.value}'`, atom.line, atom.column);
  }
  if (RESERVED_WORDS[atom.value] === true) {
    throw new KernelError(
      'E_PARSE',
      `'${atom.value}' is reserved and cannot be used as a ${role} name`,
      atom.line,
      atom.column,
    );
  }
  return atom.value;
}

/** Parses a type expression. Bare symbols other than Unit/Void are atoms. */
export function parseType(expr: SExpr): Ty {
  return parseTypeWith(expr, newRecursionGuard());
}

function parseTypeWith(expr: SExpr, guard: RecursionGuard): Ty {
  enterRecursion(guard, expr.line, expr.column);
  try {
    if (expr.kind === 'atom') {
      if (expr.value === 'Unit') {
        return { kind: 'unit' };
      }
      if (expr.value === 'Void') {
        return { kind: 'void' };
      }
      return { kind: 'atom', name: identifierFromAtom(expr, 'proposition atom') };
    }

    const head = expr.items[0];
    if (head === undefined || head.kind !== 'atom') {
      throw new KernelError(
        'E_PARSE',
        'a type must start with a type constructor symbol',
        expr.line,
        expr.column,
      );
    }

    const arity = expr.items.length - 1;
    const expectArity = (expected: number): void => {
      if (arity !== expected) {
        throw new KernelError(
          'E_PARSE',
          `'${head.value}' expects ${expected} argument${expected === 1 ? '' : 's'}, got ${arity}`,
          expr.line,
          expr.column,
        );
      }
    };

    switch (head.value) {
      case '->':
        expectArity(2);
        return {
          kind: 'arrow',
          from: parseTypeWith(expr.items[1]!, guard),
          to: parseTypeWith(expr.items[2]!, guard),
        };
      case 'and':
        expectArity(2);
        return {
          kind: 'and',
          left: parseTypeWith(expr.items[1]!, guard),
          right: parseTypeWith(expr.items[2]!, guard),
        };
      case 'or':
        expectArity(2);
        return {
          kind: 'or',
          left: parseTypeWith(expr.items[1]!, guard),
          right: parseTypeWith(expr.items[2]!, guard),
        };
      case 'atom':
        expectArity(1);
        return { kind: 'atom', name: readIdentifier(expr.items[1]!, 'proposition atom') };
      default:
        throw new KernelError('E_PARSE', `unknown type constructor '${head.value}'`, head.line, head.column);
    }
  } finally {
    leaveRecursion(guard);
  }
}

/** Renders a type in the same syntax the reader accepts. */
export function formatType(ty: Ty): string {
  const parts: string[] = [];
  const work: Array<Ty | string> = [ty];
  while (work.length > 0) {
    const item = work.pop()!;
    if (typeof item === 'string') {
      parts.push(item);
      continue;
    }
    switch (item.kind) {
      case 'atom':
        parts.push(item.name);
        break;
      case 'unit':
        parts.push('Unit');
        break;
      case 'void':
        parts.push('Void');
        break;
      case 'arrow':
        work.push(')', item.to, ' ', item.from, '(-> ');
        break;
      case 'and':
        work.push(')', item.right, ' ', item.left, '(and ');
        break;
      case 'or':
        work.push(')', item.right, ' ', item.left, '(or ');
        break;
    }
  }
  return parts.join('');
}

/** Structural equality; the kernel has no subtyping. */
export function sameType(a: Ty, b: Ty): boolean {
  const work: Array<readonly [Ty, Ty]> = [[a, b]];
  while (work.length > 0) {
    const [left, right] = work.pop()!;
    switch (left.kind) {
      case 'atom':
        if (right.kind !== 'atom' || left.name !== right.name) {
          return false;
        }
        break;
      case 'unit':
        if (right.kind !== 'unit') {
          return false;
        }
        break;
      case 'void':
        if (right.kind !== 'void') {
          return false;
        }
        break;
      case 'arrow':
        if (right.kind !== 'arrow') {
          return false;
        }
        work.push([left.from, right.from], [left.to, right.to]);
        break;
      case 'and':
        if (right.kind !== 'and') {
          return false;
        }
        work.push([left.left, right.left], [left.right, right.right]);
        break;
      case 'or':
        if (right.kind !== 'or') {
          return false;
        }
        work.push([left.left, right.left], [left.right, right.right]);
        break;
    }
  }
  return true;
}

/* ------------------------------------------------------------------ terms */

interface Positioned {
  readonly line: number;
  readonly column: number;
}

export type Term =
  | ({ readonly kind: 'var'; readonly name: string } & Positioned)
  | ({ readonly kind: 'lam'; readonly name: string; readonly type: Ty; readonly body: Term } & Positioned)
  | ({ readonly kind: 'app'; readonly fn: Term; readonly arg: Term } & Positioned)
  | ({ readonly kind: 'pair'; readonly left: Term; readonly right: Term } & Positioned)
  | ({ readonly kind: 'fst'; readonly pair: Term } & Positioned)
  | ({ readonly kind: 'snd'; readonly pair: Term } & Positioned)
  | ({ readonly kind: 'inl'; readonly value: Term } & Positioned)
  | ({ readonly kind: 'inr'; readonly value: Term } & Positioned)
  | ({
      readonly kind: 'case';
      readonly scrutinee: Term;
      readonly leftName: string;
      readonly left: Term;
      readonly rightName: string;
      readonly right: Term;
    } & Positioned)
  | ({ readonly kind: 'tt' } & Positioned)
  | ({ readonly kind: 'absurd'; readonly value: Term } & Positioned);

/** Parses a term expression. */
export function parseTerm(expr: SExpr): Term {
  return parseTermWith(expr, newRecursionGuard());
}

function parseTermWith(expr: SExpr, guard: RecursionGuard): Term {
  enterRecursion(guard, expr.line, expr.column);
  try {
    const at = { line: expr.line, column: expr.column };

    if (expr.kind === 'atom') {
      if (expr.value === 'tt') {
        return { kind: 'tt', ...at };
      }
      return { kind: 'var', name: identifierFromAtom(expr, 'variable'), ...at };
    }

    const items = expr.items;
    const head = items[0];
    if (head === undefined) {
      throw new KernelError('E_PARSE', 'empty term', expr.line, expr.column);
    }
    if (head.kind !== 'atom') {
      throw new KernelError(
        'E_PARSE',
        'a term must start with a term constructor symbol',
        expr.line,
        expr.column,
      );
    }

    const arity = items.length - 1;
    const expectArity = (expected: number): void => {
      if (arity !== expected) {
        throw new KernelError(
          'E_PARSE',
          `'${head.value}' expects ${expected} argument${expected === 1 ? '' : 's'}, got ${arity}`,
          expr.line,
          expr.column,
        );
      }
    };

    switch (head.value) {
      case 'lam':
        expectArity(3);
        return {
          kind: 'lam',
          name: readIdentifier(items[1]!, 'variable'),
          type: parseTypeWith(items[2]!, guard),
          body: parseTermWith(items[3]!, guard),
          ...at,
        };
      case 'app':
        expectArity(2);
        return {
          kind: 'app',
          fn: parseTermWith(items[1]!, guard),
          arg: parseTermWith(items[2]!, guard),
          ...at,
        };
      case 'pair':
        expectArity(2);
        return {
          kind: 'pair',
          left: parseTermWith(items[1]!, guard),
          right: parseTermWith(items[2]!, guard),
          ...at,
        };
      case 'fst':
        expectArity(1);
        return { kind: 'fst', pair: parseTermWith(items[1]!, guard), ...at };
      case 'snd':
        expectArity(1);
        return { kind: 'snd', pair: parseTermWith(items[1]!, guard), ...at };
      case 'inl':
        expectArity(1);
        return { kind: 'inl', value: parseTermWith(items[1]!, guard), ...at };
      case 'inr':
        expectArity(1);
        return { kind: 'inr', value: parseTermWith(items[1]!, guard), ...at };
      case 'case':
        expectArity(5);
        return {
          kind: 'case',
          scrutinee: parseTermWith(items[1]!, guard),
          leftName: readIdentifier(items[2]!, 'variable'),
          left: parseTermWith(items[3]!, guard),
          rightName: readIdentifier(items[4]!, 'variable'),
          right: parseTermWith(items[5]!, guard),
          ...at,
        };
      case 'tt':
        expectArity(0);
        return { kind: 'tt', ...at };
      case 'absurd':
        expectArity(1);
        return { kind: 'absurd', value: parseTermWith(items[1]!, guard), ...at };
      default:
        throw new KernelError('E_PARSE', `unknown term form '${head.value}'`, head.line, head.column);
    }
  } finally {
    leaveRecursion(guard);
  }
}

/* ------------------------------------------------------------- directives */

export type Directive =
  | ({ readonly kind: 'atom'; readonly name: string; readonly nameLine: number; readonly nameColumn: number } & Positioned)
  | ({
      readonly kind: 'theorem';
      readonly name: string;
      readonly nameLine: number;
      readonly nameColumn: number;
      readonly type: Ty;
      readonly proof: Term;
    } & Positioned)
  | ({ readonly kind: 'check'; readonly name: string; readonly nameLine: number; readonly nameColumn: number } & Positioned);

/** Parses one top-level form. */
export function parseDirective(expr: SExpr): Directive {
  const at = { line: expr.line, column: expr.column };

  if (expr.kind !== 'list') {
    throw new KernelError('E_PARSE', 'a top-level form must be a list', expr.line, expr.column);
  }

  const items = expr.items;
  const head = items[0];
  if (head === undefined) {
    throw new KernelError('E_PARSE', 'empty top-level form', expr.line, expr.column);
  }
  if (head.kind !== 'atom') {
    throw new KernelError(
      'E_PARSE',
      'a top-level form must start with a directive symbol',
      head.line,
      head.column,
    );
  }

  const arity = items.length - 1;
  const expectArity = (expected: number): void => {
    if (arity !== expected) {
      throw new KernelError(
        'E_PARSE',
        `'${head.value}' expects ${expected} argument${expected === 1 ? '' : 's'}, got ${arity}`,
        expr.line,
        expr.column,
      );
    }
  };

  switch (head.value) {
    case 'atom': {
      expectArity(1);
      const nameExpr = items[1]!;
      return {
        kind: 'atom',
        name: readIdentifier(nameExpr, 'proposition atom'),
        nameLine: nameExpr.line,
        nameColumn: nameExpr.column,
        ...at,
      };
    }
    case 'theorem': {
      expectArity(3);
      const nameExpr = items[1]!;
      return {
        kind: 'theorem',
        name: readIdentifier(nameExpr, 'theorem'),
        nameLine: nameExpr.line,
        nameColumn: nameExpr.column,
        type: parseType(items[2]!),
        proof: parseTerm(items[3]!),
        ...at,
      };
    }
    case 'check': {
      expectArity(1);
      const nameExpr = items[1]!;
      return {
        kind: 'check',
        name: readIdentifier(nameExpr, 'theorem'),
        nameLine: nameExpr.line,
        nameColumn: nameExpr.column,
        ...at,
      };
    }
    default:
      throw new KernelError('E_PARSE', `unknown directive '${head.value}'`, head.line, head.column);
  }
}
