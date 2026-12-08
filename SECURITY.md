# Security policy

## Supported versions

The latest released `1.x` line receives security fixes.

## Reporting a vulnerability

This is a local developer tool, but it parses untrusted text. If you find a way
to make the CLI crash, hang, read files it was not asked to read, or accept a
proof that should be rejected, please report it privately to the repository
maintainers instead of opening a public issue. Include the proof script, the
command, the observed result and the expected result.

Please do not include secrets or personal data in reports.

## Design boundaries

- No network access at build or runtime; tests spawn only local processes.
- No credentials, environment variables, telemetry or configuration files.
- The only file the CLI reads is the path given on the command line.
- The S-expression reader enforces a nesting limit (default 128, maximum 256)
  before descending, so deeply nested input is rejected with `E_DEPTH_LIMIT`
  rather than exhausting the stack. Recursive syntax and typing passes also
  carry an internal recursion budget for callers that build trees directly.
- The ten documented error codes and the JSON shape are the stable interface;
  changes are treated as compatibility changes.
