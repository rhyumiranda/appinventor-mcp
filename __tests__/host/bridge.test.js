import { describe, it, expect, afterEach } from 'vitest';
import net from 'net';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { createBridge } from '../../extension/host/lib/bridge.js';

// `ws` is installed under extension/host/node_modules — resolve it from there.
const require = createRequire(new URL('../../extension/host/index.js', import.meta.url));
const { WebSocket } = require('ws');

import { startControlServer } from '../../extension/host/lib/control-socket.js';

const cleanups = [];
afterEach(async () => {
  while (cleanups.length) {
    try { await cleanups.pop()(); } catch { /* ignore */ }
  }
});

function silentBridge() {
  const bridge = createBridge({ wsPort: 0, timeoutMs: 2000, log: () => {} });
  cleanups.push(() => bridge.close());
  return bridge;
}

function wsPortOf(bridge) {
  return bridge.wss.address().port;
}

// Simulate the Chrome extension: connect and answer tool_call broadcasts.
function fakeExtension(port, responder) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    cleanups.push(() => ws.close());
    ws.on('message', (data) => {
      const msg = JSON.parse(data);
      if (msg.type !== 'tool_call') return;
      ws.send(JSON.stringify({ requestId: msg.requestId, result: responder(msg) }));
    });
    ws.on('open', () => resolve(ws));
  });
}

describe('createBridge', () => {
  it('returns extension_disconnected when no extension is connected', async () => {
    const bridge = silentBridge();
    const res = await bridge.callTool('get_project_info', {});
    expect(res.success).toBe(false);
    expect(res.error).toBe('extension_disconnected');
    expect(bridge.connectionCount()).toBe(0);
  });

  it('relays a tool call to the extension and returns its result', async () => {
    const bridge = silentBridge();
    await fakeExtension(wsPortOf(bridge), (msg) => ({ success: true, echo: msg.tool, params: msg.params }));
    // wait a tick for connectionCount to register
    await new Promise((r) => setTimeout(r, 20));
    expect(bridge.connectionCount()).toBe(1);

    const res = await bridge.callTool('add_components', { count: 3 });
    expect(res).toEqual({ success: true, echo: 'add_components', params: { count: 3 } });
  });

  it('times out with a structured error when the extension never answers', async () => {
    const bridge = createBridge({ wsPort: 0, timeoutMs: 60, log: () => {} });
    cleanups.push(() => bridge.close());
    const port = bridge.wss.address().port;
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    cleanups.push(() => ws.close());
    await new Promise((r) => ws.on('open', r));
    const res = await bridge.callTool('get_blocks', {});
    expect(res.success).toBe(false);
    expect(res.error).toBe('timeout');
  });
});

describe('control socket', () => {
  function tmpSock() {
    return path.join(os.tmpdir(), `axi-test-${process.pid}-${Math.floor(performance.now())}.sock`);
  }

  function client(sockPath) {
    const sock = net.createConnection(sockPath);
    cleanups.push(() => sock.destroy());
    const responses = [];
    const waiters = [];
    let buf = '';
    sock.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      let nl;
      while ((nl = buf.indexOf('\n')) !== -1) {
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 1);
        if (!line.trim()) continue;
        const parsed = JSON.parse(line);
        if (waiters.length) waiters.shift()(parsed);
        else responses.push(parsed);
      }
    });
    return {
      sock,
      send: (obj) => sock.write(JSON.stringify(obj) + '\n'),
      next: () => new Promise((resolve) => {
        if (responses.length) resolve(responses.shift());
        else waiters.push(resolve);
      })
    };
  }

  it('answers status with the bridge connection count', async () => {
    const sockPath = tmpSock();
    const stub = { connectionCount: () => 2, callTool: async () => ({ success: true }) };
    const server = await startControlServer(stub, { path: sockPath, log: () => {} });
    cleanups.push(() => new Promise((r) => server.close(r)));

    await new Promise((r) => setTimeout(r, 10));
    const c = client(sockPath);
    c.send({ id: 1, op: 'status' });
    const res = await c.next();
    expect(res).toEqual({ id: 1, result: { connections: 2 } });
  });

  it('relays a call op to bridge.callTool', async () => {
    const sockPath = tmpSock();
    const calls = [];
    const stub = {
      connectionCount: () => 1,
      callTool: async (tool, params) => { calls.push([tool, params]); return { success: true, tool }; }
    };
    const server = await startControlServer(stub, { path: sockPath, log: () => {} });
    cleanups.push(() => new Promise((r) => server.close(r)));

    await new Promise((r) => setTimeout(r, 10));
    const c = client(sockPath);
    c.send({ id: 7, op: 'call', tool: 'reload_designer', params: { screen: 'Screen1' } });
    const res = await c.next();
    expect(res).toEqual({ id: 7, result: { success: true, tool: 'reload_designer' } });
    expect(calls).toEqual([['reload_designer', { screen: 'Screen1' }]]);
  });

  it('rejects unknown ops and missing tool', async () => {
    const sockPath = tmpSock();
    const stub = { connectionCount: () => 0, callTool: async () => ({}) };
    const server = await startControlServer(stub, { path: sockPath, log: () => {} });
    cleanups.push(() => new Promise((r) => server.close(r)));

    await new Promise((r) => setTimeout(r, 10));
    const c = client(sockPath);
    c.send({ id: 1, op: 'frobnicate' });
    expect(await c.next()).toEqual({ id: 1, error: 'unknown_op:frobnicate' });
    c.send({ id: 2, op: 'call' });
    expect(await c.next()).toEqual({ id: 2, error: 'missing_tool' });
  });
});
