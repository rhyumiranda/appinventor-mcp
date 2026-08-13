// Control socket: a local unix-domain socket that the appinventor-axi CLI
// connects to. It speaks newline-delimited JSON and relays to the bridge, so
// the CLI reuses the same Chrome connection the MCP host already holds.
//
// Protocol (one JSON object per line):
//   request:  { id, op: 'call', tool, params }  ->  { id, result }
//             { id, op: 'status' }              ->  { id, result: { connections } }
//             { id, op: 'ping' }                ->  { id, result: { ok: true } }
//   error:    { id, error }

import net from 'net';
import fs from 'fs';
import os from 'os';
import path from 'path';

/** Resolve the control socket path (override with APPINVENTOR_AXI_SOCK). */
export function socketPath() {
  return process.env.APPINVENTOR_AXI_SOCK || path.join(os.homedir(), '.appinventor-axi', 'control.sock');
}

/**
 * Start the control socket server bound to a bridge.
 * @param {{ callTool: Function, connectionCount: Function }} bridge
 * @param {object} [opts]
 * @param {string} [opts.path] socket path (defaults to socketPath()).
 * @param {(m: string) => void} [opts.log]
 * @returns {Promise<import('net').Server>}
 */
export function startControlServer(bridge, { path: sockPath = socketPath(), log } = {}) {
  const write = log || ((m) => process.stderr.write(m));

  fs.mkdirSync(path.dirname(sockPath), { recursive: true });
  // Clear any stale socket file left by a crashed process.
  try { fs.unlinkSync(sockPath); } catch { /* not present */ }

  const server = net.createServer((sock) => {
    let buf = '';
    sock.on('data', async (chunk) => {
      buf += chunk.toString('utf8');
      let nl;
      while ((nl = buf.indexOf('\n')) !== -1) {
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 1);
        if (!line.trim()) continue;
        await handleLine(line, sock, bridge, write);
      }
    });
    sock.on('error', () => { /* client vanished */ });
  });

  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(sockPath, () => {
      write(`Control socket listening at ${sockPath}\n`);
      resolve(server);
    });
  });
}

async function handleLine(line, sock, bridge, write) {
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    sock.write(JSON.stringify({ error: 'bad_json' }) + '\n');
    return;
  }
  const { id, op, tool, params } = msg;
  try {
    let result;
    if (op === 'status') {
      result = { connections: bridge.connectionCount() };
    } else if (op === 'ping') {
      result = { ok: true };
    } else if (op === 'call') {
      if (!tool) {
        sock.write(JSON.stringify({ id, error: 'missing_tool' }) + '\n');
        return;
      }
      result = await bridge.callTool(tool, params || {});
    } else {
      sock.write(JSON.stringify({ id, error: `unknown_op:${op}` }) + '\n');
      return;
    }
    sock.write(JSON.stringify({ id, result }) + '\n');
  } catch (err) {
    write(`Control handler error: ${err.message}\n`);
    sock.write(JSON.stringify({ id, error: err.message }) + '\n');
  }
}
