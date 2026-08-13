#!/usr/bin/env node

// Standalone bridge daemon. Auto-spawned by the appinventor-axi CLI when no MCP
// host is running. Owns the WS server (Chrome connects here) and the control
// socket (the CLI connects here). No stdio MCP transport.

import { createBridge } from './lib/bridge.js';
import { startControlServer, socketPath } from './lib/control-socket.js';

const stderr = process.stderr;

let bridge;
try {
  const wsPort = Number(process.env.APPINVENTOR_AXI_WS_PORT) || 8765;
  bridge = createBridge({ wsPort });
} catch (err) {
  stderr.write(`Daemon failed to start bridge: ${err.message}\n`);
  process.exit(1);
}

startControlServer(bridge)
  .then(() => stderr.write(`appinventor-axi daemon ready (socket: ${socketPath()})\n`))
  .catch((err) => {
    stderr.write(`Daemon failed to open control socket: ${err.message}\n`);
    bridge.close();
    process.exit(1);
  });

function shutdown() {
  try { bridge.close(); } catch { /* already down */ }
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
