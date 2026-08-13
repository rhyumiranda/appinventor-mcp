// Structured errors + AXI exit codes. Errors go to stdout as data (never a
// stack trace), and the process exits with a stable code.
//
//   0  success
//   1  runtime error (extension offline, tool failure, timeout)
//   2  usage error (unknown command/flag, bad arguments)

export const EXIT_OK = 0;
export const EXIT_ERROR = 1;
export const EXIT_USAGE = 2;

export class UsageError extends Error {
  constructor(message, help) {
    super(message);
    this.name = 'UsageError';
    this.exitCode = EXIT_USAGE;
    this.help = help;
  }
}

export class RuntimeError extends Error {
  constructor(message, help) {
    super(message);
    this.name = 'RuntimeError';
    this.exitCode = EXIT_ERROR;
    this.help = help;
  }
}

/** Render a structured error block for stdout. */
export function formatError(error, code, helpLines = []) {
  const lines = [`error: ${error}`];
  if (code) lines.push(`code: ${code}`);
  if (helpLines.length) {
    lines.push('help:');
    for (const h of helpLines) lines.push(`  ${h}`);
  }
  return lines.join('\n');
}
