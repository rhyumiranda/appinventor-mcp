// Client for the control socket. Sends one request, resolves its reply.

import net from 'net';
import { socketPath } from '../lib/control-socket.js';

/** Thrown when the daemon socket is absent or not accepting connections. */
export class NoDaemonError extends Error {
  constructor(message) {
    super(message);
    this.name = 'NoDaemonError';
  }
}

let idCounter = 0;

/**
 * Send a single control request and await its reply.
 * @param {object} request e.g. { op: 'call', tool, params } or { op: 'status' }
 * @param {object} [opts]
 * @param {string} [opts.path] socket path.
 * @param {number} [opts.timeoutMs=32000]
 * @returns {Promise<*>} the `result` field of the reply.
 */
export function sendRequest(request, { path = socketPath(), timeoutMs = 32000 } = {}) {
  return new Promise((resolve, reject) => {
    const id = ++idCounter;
    const sock = net.createConnection(path);
    let buf = '';
    let done = false;

    const finish = (fn, arg) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      sock.destroy();
      fn(arg);
    };

    const timer = setTimeout(() => finish(reject, new Error('control socket timeout')), timeoutMs);

    sock.on('connect', () => sock.write(JSON.stringify({ id, ...request }) + '\n'));

    sock.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      let nl;
      while ((nl = buf.indexOf('\n')) !== -1) {
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 1);
        if (!line.trim()) continue;
        let msg;
        try { msg = JSON.parse(line); } catch { continue; }
        if (msg.id !== id) continue;
        if (msg.error) finish(reject, new Error(msg.error));
        else finish(resolve, msg.result);
      }
    });

    sock.on('error', (err) => {
      if (err.code === 'ENOENT' || err.code === 'ECONNREFUSED') {
        finish(reject, new NoDaemonError(err.code));
      } else {
        finish(reject, err);
      }
    });
  });
}
