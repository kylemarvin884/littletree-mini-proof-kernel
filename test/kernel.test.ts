import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  check,
  checkProgram,
  DEFAULT_MAX_DEPTH,
  ERROR_CODES,
  KernelError,
  MAX_DEPTH_CEILING,
  parseTerm,
  readAll,
} from '../src/index';
import type { Environment, ErrorCode, SExpr, Term, Ty } from '../src/index';

const ROOT = path.resolve(__dirname, '..', '..');
const VALID_DIR = path.join(ROOT, 'examples', 'valid');
const INVALID_DIR = path.join(ROOT, 'examples', 'invalid');

function checkFixture(dir: 'valid' | 'invalid', name: string) {
  const absolute = path.join(ROOT, 'examples', dir, name);
  return checkProgram(readFileSync(absolute, 'utf8'), { file: `examples/${dir}/${name}` });
}

/** Builds a theorem with `depth` nested arrows and matching lambdas. */
function nestedProof(depth: number): string {
  let type = 'p';
  let term = 'x';
  for (let i = 0; i < depth; i += 1) {
    type = `(-> p ${type})`;
    term = `(lam x p ${term})`;
  }
  return `(theorem deep ${type} ${term})`;
}

const REQUIRED_VALID = [
  'and-comm.proof',
  'curry.proof',
  'distribution.proof',
  'double-neg-intro.proof',
  'or-comm.proof',
  'uncurry.proof',
];

const INVALID_CASES: ReadonlyArray<readonly [string, ErrorCode, number, number]> = [
  ['absurd-non-void.proof', 'E_ABSURD_NON_VOID', 3, 3],
  ['apply-non-function.proof', 'E_EXPECTED_FUNCTION', 3, 3],
  ['branch-mismatch.proof', 'E_BRANCH_MISMATCH', 4, 5],
  ['duplicate-theorem.proof', 'E_DUPLICATE_THEOREM', 5, 10],
  ['fst-non-pair.proof', 'E_EXPECTED_PAIR', 4, 5],
  ['type-mismatch.proof', 'E_TYPE_MISMATCH', 3, 3],
  ['unbound-variable.proof', 'E_UNBOUND_VAR', 2, 16],
  ['unknown-theorem.proof', 'E_UNKNOWN_THEOREM', 2, 8],
];

describe('example fixtures', () => {
  it('ships the six required valid proofs', () => {
    const names = readdirSync(VALID_DIR).filter((name) => name.endsWith('.proof'));
    for (const required of REQUIRED_VALID) {
      assert.ok(names.includes(required), `missing examples/valid/${required}`);
    }
  });

  const validNames = readdirSync(VALID_DIR)
    .filter((name) => name.endsWith('.proof'))
    .sort();
  for (const name of validNames) {
    it(`accepts examples/valid/${name}`, () => {
      const report = checkFixture('valid', name);
      assert.deepEqual(report.diagnostics, []);
      assert.equal(report.ok, true);
    });
  }

  it('ships exactly the eight invalid proofs', () => {
    const names = readdirSync(INVALID_DIR)
      .filter((name) => name.endsWith('.proof'))
      .sort();
    assert.deepEqual(names, INVALID_CASES.map(([name]) => name));
  });

  for (const [name, code, line, column] of INVALID_CASES) {
    it(`rejects examples/invalid/${name} with ${code} at ${line}:${column}`, () => {
      const report = checkFixture('invalid', name);
      assert.equal(report.ok, false);
      assert.equal(report.diagnostics.length, 1);
      const diagnostic = report.diagnostics[0]!;
      assert.equal(diagnostic.code, code);
      assert.equal(diagnostic.file, `examples/invalid/${name}`);
      assert.equal(diagnostic.line, line);
      assert.equal(diagnostic.column, column);
      assert.ok(diagnostic.message.length > 0);
    });
  }
});

describe('diagnostic vocabulary', () => {
  it('exposes exactly ten unique codes', () => {
    assert.equal(ERROR_CODES.length, 10);
    assert.equal(new Set(ERROR_CODES).size, 10);
  });

  it('uses only known codes for every fixture diagnostic', () => {
    for (const [name] of INVALID_CASES) {
      for (const diagnostic of checkFixture('invalid', name).diagnostics) {
        assert.ok((ERROR_CODES as readonly string[]).includes(diagnostic.code));
      }
    }
  });
});

describe('reader', () => {
  it('reports 1-based positions after comments and newlines', () => {
    const forms = readAll('; leading comment\n(theorem t p\n  x)');
    assert.equal(forms.length, 1);
    const form = forms[0]!;
    assert.equal(form.kind, 'list');
    assert.equal(form.line, 2);
    assert.equal(form.column, 1);
    if (form.kind !== 'list') {
      return;
    }
    assert.equal(form.items[1]!.line, 2);
    assert.equal(form.items[1]!.column, 10);
    assert.equal(form.items[2]!.line, 2);
    assert.equal(form.items[2]!.column, 12);
    assert.equal(form.items[3]!.line, 3);
    assert.equal(form.items[3]!.column, 3);
  });

  it('enforces the default depth limit', () => {
    assert.equal(DEFAULT_MAX_DEPTH, 128);
    const source = '('.repeat(DEFAULT_MAX_DEPTH + 1) + 'x' + ')'.repeat(DEFAULT_MAX_DEPTH + 1);
    const report = checkProgram(source, { file: 'deep.proof' });
    assert.equal(report.ok, false);
    assert.equal(report.diagnostics.length, 1);
    assert.equal(report.diagnostics[0]!.code, 'E_DEPTH_LIMIT');
    assert.equal(report.diagnostics[0]!.line, 1);
    assert.equal(report.diagnostics[0]!.column, DEFAULT_MAX_DEPTH + 1);
  });

  it('rejects an out-of-range depth option without recursing', () => {
    assert.throws(() => readAll('x', 0), RangeError);
    assert.throws(() => readAll('x', MAX_DEPTH_CEILING + 1), RangeError);
    assert.throws(() => readAll('x', 4097), RangeError);
    assert.throws(() => checkProgram('x', { maxDepth: 0 }), RangeError);
  });

  it('parses deeply nested input beyond the default limit when allowed', () => {
    const depth = 200;
    const source = '('.repeat(depth) + 'x' + ')'.repeat(depth);
    const report = checkProgram(source, { maxDepth: MAX_DEPTH_CEILING });
    assert.equal(report.ok, false);
    assert.equal(report.diagnostics[0]!.code, 'E_PARSE');
  });

  it('ignores a leading UTF-8 BOM', () => {
    const forms = readAll('\uFEFF(theorem truth Unit tt)');
    assert.equal(forms.length, 1);
    assert.equal(forms[0]!.line, 1);
    assert.equal(forms[0]!.column, 1);
    const report = checkProgram('\uFEFF(theorem truth Unit tt)', { file: 'bom.proof' });
    assert.equal(report.ok, true);
    assert.deepEqual(report.diagnostics, []);
  });

  it('reports unterminated lists at the opening parenthesis', () => {
    const report = checkProgram('(theorem t p\n  x', { file: 'open.proof' });
    assert.equal(report.diagnostics[0]!.code, 'E_PARSE');
    assert.equal(report.diagnostics[0]!.line, 1);
    assert.equal(report.diagnostics[0]!.column, 1);
  });

  it('reports a stray closing parenthesis', () => {
    const report = checkProgram('  )', { file: 'stray.proof' });
    assert.equal(report.diagnostics[0]!.code, 'E_PARSE');
    assert.equal(report.diagnostics[0]!.line, 1);
    assert.equal(report.diagnostics[0]!.column, 3);
  });
});

describe('depth safety', () => {
  it('accepts a matched nested-lambda theorem at the maximum accepted depth', () => {
    const depth = MAX_DEPTH_CEILING - 1;
    const report = checkProgram(nestedProof(depth), {
      file: 'deep.proof',
      maxDepth: MAX_DEPTH_CEILING,
    });
    assert.equal(report.ok, true);
    assert.deepEqual(report.diagnostics, []);
  });

  it('rejects input one level above the ceiling with E_DEPTH_LIMIT', () => {
    const report = checkProgram(nestedProof(MAX_DEPTH_CEILING), {
      file: 'too-deep.proof',
      maxDepth: MAX_DEPTH_CEILING,
    });
    assert.equal(report.ok, false);
    assert.equal(report.diagnostics.length, 1);
    assert.equal(report.diagnostics[0]!.code, 'E_DEPTH_LIMIT');
  });

  it('guards direct parseTerm use with E_DEPTH_LIMIT', () => {
    let expr: SExpr = { kind: 'atom', value: 'x', line: 1, column: 1 };
    for (let i = 0; i < 2000; i += 1) {
      const node: SExpr = {
        kind: 'list',
        items: [
          { kind: 'atom', value: 'lam', line: 1, column: 1 },
          { kind: 'atom', value: 'x', line: 1, column: 1 },
          { kind: 'atom', value: 'p', line: 1, column: 1 },
          expr,
        ],
        line: 1,
        column: 1,
      };
      expr = node;
    }
    assert.throws(
      () => parseTerm(expr),
      (err: unknown) => err instanceof KernelError && err.code === 'E_DEPTH_LIMIT',
    );
  });

  it('guards direct check use with E_DEPTH_LIMIT', () => {
    const p: Ty = { kind: 'atom', name: 'p' };
    const env: Environment = { vars: new Map(), lemmas: new Map() };
    let expected: Ty = p;
    let term: Term = { kind: 'var', name: 'x', line: 1, column: 1 };
    for (let i = 0; i < 2000; i += 1) {
      expected = { kind: 'arrow', from: p, to: expected };
      term = { kind: 'lam', name: 'x', type: p, body: term, line: 1, column: 1 };
    }
    assert.throws(
      () => check(env, term, expected),
      (err: unknown) => err instanceof KernelError && err.code === 'E_DEPTH_LIMIT',
    );
  });
});

describe('program checking', () => {
  it('accepts empty and comment-only input', () => {
    for (const source of ['', '   \n\t\n', '; nothing to prove\n']) {
      const report = checkProgram(source);
      assert.equal(report.ok, true);
      assert.deepEqual(report.diagnostics, []);
    }
  });

  it('returns exactly the documented report shape', () => {
    const report = checkProgram('(check nope)', { file: 'shape.proof' });
    assert.deepEqual(Object.keys(report).sort(), ['diagnostics', 'ok']);
    assert.deepEqual(Object.keys(report.diagnostics[0]!).sort(), [
      'code',
      'column',
      'file',
      'line',
      'message',
    ]);
  });

  it('is deterministic across runs', () => {
    const source = readFileSync(path.join(INVALID_DIR, 'branch-mismatch.proof'), 'utf8');
    const first = JSON.stringify(checkProgram(source, { file: 'branch.proof' }));
    const second = JSON.stringify(checkProgram(source, { file: 'branch.proof' }));
    assert.equal(first, second);
  });

  it('escapes control characters in diagnostic messages', () => {
    const report = checkProgram('(theorem t p (\u001b[31mbogus x))', { file: 'escape.proof' });
    assert.equal(report.ok, false);
    const message = report.diagnostics[0]!.message;
    assert.ok(!message.includes('\u001b'), 'raw escape must not survive');
    assert.ok(message.includes('\\u001b'), 'escape must be rendered visibly');
  });

  it('accepts ex falso from a Void premise', () => {
    const report = checkProgram('(theorem ex-falso (-> Void p) (lam h Void (absurd h)))');
    assert.equal(report.ok, true);
  });

  it('accepts bare tt as a Unit proof', () => {
    const report = checkProgram('(theorem truth Unit tt)');
    assert.equal(report.ok, true);
  });

  it('allows atoms to be used without an explicit declaration', () => {
    const report = checkProgram('(theorem id (-> p p) (lam x p x))');
    assert.equal(report.ok, true);
  });

  it('treats (atom p) declarations as idempotent documentation', () => {
    const source = '(atom p)\n(atom p)\n(theorem id (-> p p) (lam x p x))';
    const report = checkProgram(source);
    assert.equal(report.ok, true);
  });

  it('reuses checked theorems as lemmas', () => {
    const source = [
      '(theorem identity (-> p p) (lam x p x))',
      '(theorem applied (-> p p) (lam y p (app identity y)))',
      '(check applied)',
    ].join('\n');
    const report = checkProgram(source, { file: 'lemma.proof' });
    assert.equal(report.ok, true);
    assert.deepEqual(report.diagnostics, []);
  });

  it('lets a binder shadow a theorem with the same name', () => {
    const source = [
      '(theorem id (-> p p) (lam x p x))',
      '(theorem shadow (-> p p) (lam id p id))',
    ].join('\n');
    assert.equal(checkProgram(source).ok, true);
  });

  it('does not register a theorem whose proof fails', () => {
    const source = ['(theorem bad p (lam x p x))', '(check bad)'].join('\n');
    const report = checkProgram(source, { file: 'cascade.proof' });
    assert.deepEqual(
      report.diagnostics.map((diagnostic) => diagnostic.code),
      ['E_TYPE_MISMATCH', 'E_UNKNOWN_THEOREM'],
    );
  });

  it('reports independent failures in source order', () => {
    const source = [
      '(theorem first p missing)',
      '(theorem second p (app (tt) (tt)))',
    ].join('\n');
    const report = checkProgram(source);
    assert.deepEqual(
      report.diagnostics.map((diagnostic) => diagnostic.code),
      ['E_UNBOUND_VAR', 'E_EXPECTED_FUNCTION'],
    );
    assert.deepEqual(
      report.diagnostics.map((diagnostic) => diagnostic.line),
      [1, 2],
    );
  });
});

describe('type checker rules', () => {
  const cases: ReadonlyArray<readonly [string, string, ErrorCode]> = [
    ['case on a non-disjunction', '(theorem t (-> p p) (lam h p (case h x x y y)))', 'E_TYPE_MISMATCH'],
    ['inl against an atom', '(theorem t p (inl (tt)))', 'E_TYPE_MISMATCH'],
    ['inr against an atom', '(theorem t p (inr (tt)))', 'E_TYPE_MISMATCH'],
    ['lambda domain mismatch', '(theorem t (-> p p) (lam x q x))', 'E_TYPE_MISMATCH'],
    ['lambda against an atom', '(theorem t p (lam x p x))', 'E_TYPE_MISMATCH'],
    ['pair against an atom', '(theorem t p (pair (tt) (tt)))', 'E_TYPE_MISMATCH'],
    ['snd on a non-pair', '(theorem t (-> p p) (lam x p (snd x)))', 'E_EXPECTED_PAIR'],
    ['absurd on a non-Void premise', '(theorem t p (absurd (tt)))', 'E_ABSURD_NON_VOID'],
    ['unannotated lambda in argument position', '(theorem t p (app (lam x p x) (tt)))', 'E_TYPE_MISMATCH'],
  ];

  for (const [label, source, code] of cases) {
    it(`rejects ${label}`, () => {
      const report = checkProgram(source, { file: 'rule.proof' });
      assert.equal(report.ok, false);
      assert.equal(report.diagnostics[0]!.code, code);
    });
  }

  it('accepts a case whose branches agree with the expected type', () => {
    const source = '(theorem t (-> (or p p) p) (lam h (or p p) (case h x x y y)))';
    assert.equal(checkProgram(source).ok, true);
  });

  it('renders nested types in diagnostics', () => {
    const source = '(theorem t (-> (and p (or q r)) Unit) (lam x p x))';
    const report = checkProgram(source, { file: 'format.proof' });
    assert.equal(report.diagnostics[0]!.code, 'E_TYPE_MISMATCH');
    assert.match(report.diagnostics[0]!.message, /\(and p \(or q r\)\)/);
  });

  it('rejects a mismatched lambda annotation inside an application', () => {
    const source = '(theorem t p (app (lam x q x) (tt)))';
    const report = checkProgram(source);
    assert.equal(report.diagnostics[0]!.code, 'E_TYPE_MISMATCH');
  });
});

describe('parse errors', () => {
  const cases: ReadonlyArray<readonly [string, string]> = [
    ['missing lambda arity', '(theorem t p (lam x p))'],
    ['unknown term form', '(theorem t p (bogus x))'],
    ['unknown directive', '(axiom p)'],
    ['reserved atom name', '(atom and)'],
    ['reserved binder name', '(theorem t p (lam tt p tt))'],
    ['tt applied to arguments', '(theorem t Unit (tt tt))'],
    ['invalid identifier', '(theorem 9bad p x)'],
    ['top-level atom', 'p'],
    ['empty top-level form', '()'],
  ];

  for (const [label, source] of cases) {
    it(`reports E_PARSE for ${label}`, () => {
      const report = checkProgram(source, { file: 'parse.proof' });
      assert.equal(report.ok, false);
      assert.equal(report.diagnostics[0]!.code, 'E_PARSE');
      assert.ok(report.diagnostics[0]!.line >= 1);
      assert.ok(report.diagnostics[0]!.column >= 1);
    });
  }
});
