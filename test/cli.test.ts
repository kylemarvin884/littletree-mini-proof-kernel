import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { MAX_DEPTH_CEILING } from '../src/index';

const ROOT = path.resolve(__dirname, '..', '..');
const CLI = path.join(ROOT, 'dist', 'src', 'cli.js');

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

function run(args: readonly string[]) {
  return spawnSync(process.execPath, [CLI, ...args], { cwd: ROOT, encoding: 'utf8' });
}

describe('CLI exit codes and text output', () => {
  it('accepts a valid proof with exit code 0', () => {
    const result = run(['examples/valid/and-comm.proof']);
    assert.equal(result.status, 0);
    assert.equal(result.stdout, 'ok: proof script verified\n');
    assert.equal(result.stderr, '');
  });

  it('rejects an invalid proof with exit code 1 and a located diagnostic', () => {
    const result = run(['examples/invalid/fst-non-pair.proof']);
    assert.equal(result.status, 1);
    assert.equal(
      result.stdout,
      'examples/invalid/fst-non-pair.proof:4:5: E_EXPECTED_PAIR: fst requires a conjunction, but the argument has type p\n',
    );
    assert.equal(result.stderr, '');
  });

  it('prints every diagnostic for a file with several problems', () => {
    const result = run(['examples/invalid/duplicate-theorem.proof']);
    assert.equal(result.status, 1);
    const lines = result.stdout.trimEnd().split('\n');
    assert.equal(lines.length, 1);
    assert.match(lines[0]!, /^examples\/invalid\/duplicate-theorem\.proof:5:10: E_DUPLICATE_THEOREM: /);
  });

  it('is byte-for-byte deterministic', () => {
    for (const args of [
      ['examples/invalid/branch-mismatch.proof'],
      ['--json', 'examples/invalid/branch-mismatch.proof'],
    ]) {
      const first = run(args);
      const second = run(args);
      assert.equal(first.status, second.status);
      assert.equal(first.stdout, second.stdout);
      assert.equal(first.stderr, second.stderr);
    }
  });

  it('escapes control characters in text diagnostics', () => {
    const directory = mkdtempSync(path.join(os.tmpdir(), 'mini-proof-kernel-'));
    try {
      const file = path.join(directory, 'escape.proof');
      writeFileSync(file, '(theorem t p (\u001b[31mbogus x))', 'utf8');
      const result = run([file]);
      assert.equal(result.status, 1);
      assert.ok(!result.stdout.includes('\u001b'), 'raw escape must not reach stdout');
      assert.match(result.stdout, /\\u001b/);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});

describe('CLI --json', () => {
  it('reports failures as parseable JSON', () => {
    const result = run(['--json', 'examples/invalid/unknown-theorem.proof']);
    assert.equal(result.status, 1);
    const report = JSON.parse(result.stdout) as {
      ok: boolean;
      diagnostics: Array<{ code: string; message: string; file: string; line: number; column: number }>;
    };
    assert.deepEqual(Object.keys(report).sort(), ['diagnostics', 'ok']);
    assert.equal(report.ok, false);
    assert.deepEqual(report.diagnostics, [
      {
        code: 'E_UNKNOWN_THEOREM',
        message: "unknown theorem 'missing'",
        file: 'examples/invalid/unknown-theorem.proof',
        line: 2,
        column: 8,
      },
    ]);
  });

  it('reports success as parseable JSON', () => {
    const result = run(['--json', 'examples/valid/distribution.proof']);
    assert.equal(result.status, 0);
    const report = JSON.parse(result.stdout) as { ok: boolean; diagnostics: unknown[] };
    assert.deepEqual(report, { ok: true, diagnostics: [] });
  });

  it('can be combined with --max-depth', () => {
    const directory = mkdtempSync(path.join(os.tmpdir(), 'mini-proof-kernel-'));
    try {
      const file = path.join(directory, 'deep.proof');
      writeFileSync(file, '('.repeat(50) + 'x' + ')'.repeat(50), 'utf8');
      const result = run(['--json', '--max-depth=8', file]);
      assert.equal(result.status, 1);
      const report = JSON.parse(result.stdout) as {
        ok: boolean;
        diagnostics: Array<{ code: string; line: number; column: number }>;
      };
      assert.equal(report.ok, false);
      assert.equal(report.diagnostics[0]!.code, 'E_DEPTH_LIMIT');
      assert.equal(report.diagnostics[0]!.line, 1);
      assert.equal(report.diagnostics[0]!.column, 9);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('accepts a matched theorem at the maximum depth with parseable JSON', () => {
    const directory = mkdtempSync(path.join(os.tmpdir(), 'mini-proof-kernel-'));
    try {
      const file = path.join(directory, 'max-depth.proof');
      writeFileSync(file, nestedProof(MAX_DEPTH_CEILING - 1), 'utf8');
      const result = run(['--json', '--max-depth', String(MAX_DEPTH_CEILING), file]);
      assert.equal(result.status, 0);
      assert.equal(result.stderr, '');
      assert.deepEqual(JSON.parse(result.stdout), { ok: true, diagnostics: [] });
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});

describe('CLI usage errors', () => {
  it('exits 2 when the input file is missing', () => {
    const result = run(['does-not-exist.proof']);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /cannot read 'does-not-exist\.proof' \(ENOENT\)/);
  });

  it('exits 2 for an unknown option', () => {
    const result = run(['--nope', 'examples/valid/and-comm.proof']);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /unknown option '--nope'/);
  });

  it('exits 2 without an input file', () => {
    const result = run([]);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /missing input file/);
  });

  it('exits 2 for invalid --max-depth values', () => {
    for (const raw of ['0', 'abc', String(MAX_DEPTH_CEILING + 1), '4097']) {
      const result = run(['--max-depth', raw, 'examples/valid/and-comm.proof']);
      assert.equal(result.status, 2, `max-depth ${raw} should be rejected`);
      assert.match(result.stderr, /--max-depth/);
    }
    const missing = run(['--max-depth']);
    assert.equal(missing.status, 2);
  });

  it('prints usage with --help and exit code 0', () => {
    const result = run(['--help']);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /^Usage: mini-proof <file> \[--json\] \[--max-depth <n>\]/);
    assert.match(result.stdout, /Exit code 0 means every[\s\S]*theorem was accepted/);
  });
});
