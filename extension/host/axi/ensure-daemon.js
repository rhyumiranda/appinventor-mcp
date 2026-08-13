// Daemon lifecycle: reuse a running bridge (MCP host or a prior daemon) via the
// control socket; if none answers, spawn a detached daemon and wait for it.

import { spawn } from 'child_process';
import fs from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import { socketPath } from '../lib/control-socket.js';
import { sendRequest, NoDaemonError } from './control-client.js';

const DAEMON_PATH = fileURLToPath(new URL('../daemon.js', import.meta.url));

async function pingOnce(sockPath) {
  try {
    await sendRequest({ op: 'ping' }, { path: sockPath, timeoutMs: 1500 });
    return true;
  } catch (err) {
    if (err instanceof NoDaemonError) return false;
    throw err;
  }
}

/**
 * Ensure a bridge daemon is reachable on the control socket.
 * @param {object} [opts]
 * @param {string} [opts.path] socket path (test override).
 * @param {number} [opts.startTimeoutMs=5000] how long to wait for a spawned daemon.
 * @param {(m: string) => void} [opts.log]
 * @returns {Promise<{ spawned: boolean, path: string }>}
 */
export async function ensureDaemon({ path: sockPath = socketPath(), startTimeoutMs = 5000, log = () => {} } = {}) {
  if (await pingOnce(sockPath)) return { spawned: false, path: sockPath };

  // Stale socket file left by a crashed process — remove so the daemon can bind.
  try { if (fs.existsSync(sockPath)) fs.unlinkSync(sockPath); } catch { /* ignore */ }

  log('starting appinventor-axi daemon…\n');
  const child = spawn(process.execPath, [DAEMON_PATH], {
    detached: true,
    stdio: 'ignore',
    env: { ...process.env, APPINVENTOR_AXI_SOCK: sockPath }
  });
  child.unref();

  const deadline = Date.now() + startTimeoutMs;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 100));
    if (await pingOnce(sockPath)) return { spawned: true, path: sockPath };
  }
  throw new Error(`daemon did not become ready within ${startTimeoutMs}ms`);
}

export { DAEMON_PATH };
