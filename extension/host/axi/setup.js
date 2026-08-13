// `appinventor-axi setup hooks` — install a SessionStart hook so agents get the
// live project dashboard at the start of every session (AXI ambient context).
//
// Supports Claude Code (~/.claude/settings.json). The hook simply runs
// `appinventor-axi` with no args and feeds its dashboard into the session.

import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { UsageError, EXIT_OK } from './errors.js';

const BIN = fileURLToPath(new URL('../bin/appinventor-axi.js', import.meta.url));

export async function runSetup(args, { out }) {
  const [what] = args;
  if (what !== 'hooks') {
    throw new UsageError('usage: appinventor-axi setup hooks');
  }
  const settingsPath = path.join(os.homedir(), '.claude', 'settings.json');
  const command = `node ${BIN} || true`;

  const settings = readJson(settingsPath) || {};
  settings.hooks = settings.hooks || {};
  const list = settings.hooks.SessionStart = settings.hooks.SessionStart || [];

  const already = JSON.stringify(list).includes('appinventor-axi');
  if (already) {
    out('SessionStart hook already installed.');
    return EXIT_OK;
  }

  list.push({ hooks: [{ type: 'command', command }] });
  fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
  fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + '\n');
  out(`Installed SessionStart hook in ${settingsPath}\nRestart your agent session for it to take effect.`);
  return EXIT_OK;
}

function readJson(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); }
  catch { return null; }
}
