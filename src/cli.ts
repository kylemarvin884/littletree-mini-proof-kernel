#!/usr/bin/env node
/**
 * Command line interface.
 *
 * Exit codes: 0 accepted, 1 rejected, 2 usage or I/O problem.
 * Diagnostics go to stdout so they can be piped; usage problems go to stderr.
 */
import { readFileSync } from 'node:fs';
import { sanitizeMessage } from './diagnostics';
import { checkProgram } from './kernel';
import { DEFAULT_MAX_DEPTH, MAX_DEPTH_CEILING } from './sexpr';

const USAGE = `Usage: mini-proof <file> [--json] [--max-depth <n>]

Checks a proof script written as S-expressions. Exit code 0 means every
theorem was accepted, 1 means at least one diagnostic was reported, and 2
means the command line or the input file was unusable.

Options:
  --json           print {"ok": boolean, "diagnostics": [...]} on stdout
  --max-depth <n>  maximum S-expression nesting depth, 1-${MAX_DEPTH_CEILING} (default ${DEFAULT_MAX_DEPTH})
  -h, --help       show this help
`;

class UsageError extends Error {}

interface CliOptions {
  readonly file: string;
  readonly json: boolean;
  readonly maxDepth: number;
}

function parseMaxDepth(raw: string): number {
  if (!/^[0-9]+$/.test(raw)) {
    throw new UsageError(`--max-depth expects a positive integer, got '${raw}'`);
  }
  const value = Number(raw);
  if (value < 1 || value > MAX_DEPTH_CEILING) {
    throw new UsageError(`--max-depth must be between 1 and ${MAX_DEPTH_CEILING}, got ${value}`);
  }
  return value;
}

function parseArgs(argv: readonly string[]): CliOptions | 'help' {
  let file: string | undefined;
  let json = false;
  let maxDepth = DEFAULT_MAX_DEPTH;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === '-h' || arg === '--help') {
      return 'help';
    }
    if (arg === '--json') {
      json = true;
      continue;
    }
    if (arg === '--max-depth') {
      const raw = argv[i + 1];
      if (raw === undefined) {
        throw new UsageError('--max-depth requires a value');
      }
      maxDepth = parseMaxDepth(raw);
      i += 1;
      continue;
    }
    if (arg.startsWith('--max-depth=')) {
      maxDepth = parseMaxDepth(arg.slice('--max-depth='.length));
      continue;
    }
    if (arg.startsWith('-') && arg.length > 1) {
      throw new UsageError(`unknown option '${arg}'`);
    }
    if (file !== undefined) {
      throw new UsageError(`unexpected argument '${arg}'`);
    }
    file = arg;
  }

  if (file === undefined) {
    throw new UsageError('missing input file');
  }
  return { file, json, maxDepth };
}

function main(argv: readonly string[]): number {
  let options: CliOptions | 'help';
  try {
    options = parseArgs(argv);
  } catch (err) {
    if (err instanceof UsageError) {
      process.stderr.write(`mini-proof: ${sanitizeMessage(err.message)}\n\n${USAGE}`);
      return 2;
    }
    throw err;
  }

  if (options === 'help') {
    process.stdout.write(USAGE);
    return 0;
  }

  let source: string;
  try {
    source = readFileSync(options.file, 'utf8');
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code ?? 'EIO';
    process.stderr.write(`mini-proof: cannot read '${sanitizeMessage(options.file)}' (${code})\n`);
    return 2;
  }

  const report = checkProgram(source, { file: options.file, maxDepth: options.maxDepth });

  if (options.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else if (report.ok) {
    process.stdout.write('ok: proof script verified\n');
  } else {
    for (const diagnostic of report.diagnostics) {
      process.stdout.write(
        `${sanitizeMessage(diagnostic.file)}:${diagnostic.line}:${diagnostic.column}: ${diagnostic.code}: ${diagnostic.message}\n`,
      );
    }
  }

  return report.ok ? 0 : 1;
}

process.exitCode = main(process.argv.slice(2));
