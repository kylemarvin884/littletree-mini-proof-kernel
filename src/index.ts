/**
 * Public library surface. `checkProgram` is the only entry point most
 * consumers need; the rest is exported for tooling and tests.
 */
export { checkProgram } from './kernel';
export type { CheckOptions, Report } from './kernel';
export { ERROR_CODES, KernelError } from './diagnostics';
export type { Diagnostic, ErrorCode } from './diagnostics';
export { DEFAULT_MAX_DEPTH, MAX_DEPTH_CEILING, readAll } from './sexpr';
export type { SAtom, SExpr, SList } from './sexpr';
export { formatType, parseDirective, parseTerm, parseType, sameType } from './ast';
export type { Directive, Term, Ty } from './ast';
export { check, infer } from './checker';
export type { Environment, Lemma } from './checker';
