// Argument parser. Fails loudly on unknown flags (AXI: usage error, exit 2).
//
// Flag types per command are declared in FLAG_SPECS. Every command also accepts
// the global flags `--help/-h` and `--json`.

import { UsageError } from './errors.js';

const GLOBAL_FLAGS = { help: 'bool', json: 'bool' };

export const FLAG_SPECS = {
  tree: { fields: 'list' },
  schema: { full: 'bool' },
  types: { category: 'value' },
  search: {},
  blocks: { xml: 'bool', full: 'bool' },
  diagnostics: {},
  project: {},
  add: { screen: 'value' },
  set: { screen: 'value' },
  rm: { screen: 'value' },
  screenshot: { area: 'value' },
  reload: {},
  undo: { steps: 'value' },
  redo: { steps: 'value' },
  'block add': { xml: 'value', file: 'value' },
  'block clear': { ids: 'value' },
  'block modify': {}
};

/**
 * Parse argv tokens for a command into positional args and typed flags.
 * @param {string[]} tokens tokens AFTER the command name.
 * @param {Record<string,'bool'|'value'|'list'>} spec allowed flags for this command.
 * @returns {{ positional: string[], flags: Record<string, any> }}
 */
export function parseArgs(tokens, spec = {}) {
  const allowed = { ...GLOBAL_FLAGS, ...spec };
  const positional = [];
  const flags = {};

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok === '-h') { flags.help = true; continue; }
    if (!tok.startsWith('--')) { positional.push(tok); continue; }

    const eq = tok.indexOf('=');
    const name = (eq === -1 ? tok.slice(2) : tok.slice(2, eq));
    const inlineVal = eq === -1 ? undefined : tok.slice(eq + 1);

    const type = allowed[name];
    if (!type) throw new UsageError(`unknown flag --${name}`);

    if (type === 'bool') {
      if (inlineVal !== undefined) throw new UsageError(`--${name} takes no value`);
      flags[name] = true;
      continue;
    }

    // value / list flag needs a value
    let value = inlineVal;
    if (value === undefined) {
      value = tokens[++i];
      if (value === undefined) throw new UsageError(`--${name} needs a value`);
    }
    flags[name] = type === 'list' ? value.split(',').filter(Boolean) : value;
  }

  return { positional, flags };
}
