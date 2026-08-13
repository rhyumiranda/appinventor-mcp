// Bridge core: owns the WebSocket server that the Chrome extension connects to,
// and relays tool calls to it. Extracted from index.js so both the MCP stdio
// transport and the axi control socket can share one Chrome connection.

import { WebSocketServer } from 'ws';

const DEFAULT_WS_PORT = 8765;
const DEFAULT_TIMEOUT_MS = 30000;

/**
 * Create a bridge to the Chrome extension.
 *
 * @param {object} [opts]
 * @param {number} [opts.wsPort=8765] Port the extension connects to.
 * @param {number} [opts.timeoutMs=30000] Per-call timeout.
 * @param {(msg: string) => void} [opts.log] Log sink (defaults to stderr).
 * @returns {{ callTool: Function, connectionCount: Function, close: Function, wss: object }}
 */
export function createBridge({ wsPort = DEFAULT_WS_PORT, timeoutMs = DEFAULT_TIMEOUT_MS, log } = {}) {
  const write = log || ((m) => process.stderr.write(m));

  // Track ALL connected sockets — broadcast to all, first response wins.
  const connectedSockets = new Set();
  const pendingRequests = new Map();
  let requestCounter = 0;

  const wss = new WebSocketServer({ port: wsPort });

  wss.on('listening', () => write(`MCP Bridge WS server on port ${wsPort}\n`));

  wss.on('connection', (ws) => {
    connectedSockets.add(ws);
    write(`Chrome connection opened (total: ${connectedSockets.size})\n`);

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data);
        if (msg.type === 'ping') return; // ignore keepalive
        const resolve = pendingRequests.get(msg.requestId);
        if (resolve) {
          pendingRequests.delete(msg.requestId);
          resolve(msg.result);
        }
      } catch (err) {
        write(`WS parse error: ${err.message}\n`);
      }
    });

    ws.on('close', () => {
      connectedSockets.delete(ws);
      write(`Chrome connection closed (remaining: ${connectedSockets.size})\n`);
    });
  });

  wss.on('error', (err) => write(`WS server error: ${err.message}\n`));

  function liveSockets() {
    return [...connectedSockets].filter((ws) => ws.readyState === 1);
  }

  /** Number of live extension connections. */
  function connectionCount() {
    return liveSockets().length;
  }

  /**
   * Broadcast a tool call to all connected extensions; first response wins.
   * Always resolves with a structured result — never throws.
   */
  async function callTool(toolName, args) {
    const sockets = liveSockets();
    if (sockets.length === 0) {
      return {
        success: false,
        error: 'extension_disconnected',
        message: 'Chrome extension not connected. Open App Inventor in Chrome with the extension enabled.'
      };
    }

    const requestId = `req-${++requestCounter}`;
    write(`Broadcasting ${toolName} to ${sockets.length} connection(s)\n`);

    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        pendingRequests.delete(requestId);
        resolve({ success: false, error: 'timeout', message: `Extension request timed out (${timeoutMs / 1000}s)` });
      }, timeoutMs);

      pendingRequests.set(requestId, (result) => {
        clearTimeout(timeout);
        resolve(result);
      });

      const payload = JSON.stringify({ type: 'tool_call', requestId, tool: toolName, params: args });
      for (const ws of sockets) {
        try { ws.send(payload); } catch { /* ignore dead socket */ }
      }
    });
  }

  function close() {
    for (const [, resolve] of pendingRequests) {
      resolve({ success: false, error: 'shutdown', message: 'Bridge closing' });
    }
    pendingRequests.clear();
    wss.close();
  }

  return { callTool, connectionCount, close, wss };
}
