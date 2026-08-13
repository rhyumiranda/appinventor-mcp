// End-to-end: spawn the real daemon, connect a fake Chrome extension, and drive
// the CLI through the control socket — the closest match to real usage.

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn } from 'child_process';
import net from 'net';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { run } from '../../extension/host/axi/cli.js';

const require = createRequire(new URL('../../extension/host/index.js', import.meta.url));
const { WebSocket } = require('ws');

const DAEMON = fileURLToPath(new URL('../../extension/host/daemon.js', import.meta.url));
const WS_PORT = 8791; // ephemeral-ish; avoids the prod 8765
const SOCK = path.join(os.tmpdir(), `axi-e2e-${process.pid}.sock`);

let daemon;
let ext;

// A fake extension that answers tool calls like the real page bridge would.
function fakeExtension() {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${WS_PORT}`);
    ws.on('message', (data) => {
      const msg = JSON.parse(data);
      if (msg.type !== 'tool_call') return;
      ws.send(JSON.stringify({ requestId: msg.requestId, result: respond(msg.tool, msg.params) }));
    });
    ws.on('open', () => resolve(ws));
  });
}

function respond(tool, params) {
  switch (tool) {
    case 'get_project_info':
      return { success: true, projectId: 12, projectName: 'DemoApp', currentScreen: 'Screen1', isEditorOpen: true, isBlocksEditorOpen: false };
    case 'get_component_tree':
      return { success: true, scm: { Properties: { $Name: 'Screen1', $Type: 'Form', $Components: [
        { $Name: 'Btn1', $Type: 'Button' }, { $Name: 'Lbl1', $Type: 'Label' }
      ] } } };
    case 'get_block_diagnostics':
      return { success: true, warnings: [], blockCount: 3 };
    case 'add_components':
      return { success: true, componentsAdded: params.components.map((c) => c.name), reloadRequired: true };
    default:
      return { success: false, error: `unhandled:${tool}` };
  }
}

function waitForSocket(p, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const tick = () => {
      const s = net.createConnection(p);
      s.on('connect', () => { s.destroy(); resolve(); });
      s.on('error', () => {
        s.destroy();
        if (Date.now() > deadline) reject(new Error('daemon socket never came up'));
        else setTimeout(tick, 100);
      });
    };
    tick();
  });
}

beforeAll(async () => {
  daemon = spawn(process.execPath, [DAEMON], {
    stdio: 'ignore',
    env: { ...process.env, APPINVENTOR_AXI_SOCK: SOCK, APPINVENTOR_AXI_WS_PORT: String(WS_PORT) }
  });
  await waitForSocket(SOCK);
  ext = await fakeExtension();
  process.env.APPINVENTOR_AXI_SOCK = SOCK;
  await new Promise((r) => setTimeout(r, 50));
});

afterAll(() => {
  try { ext && ext.close(); } catch { /* ignore */ }
  try { daemon && daemon.kill('SIGTERM'); } catch { /* ignore */ }
});

function capture() {
  const lines = [];
  return { io: { out: (s) => lines.push(s), err: () => {} }, text: () => lines.join('\n') };
}

describe('appinventor-axi end-to-end', () => {
  it('renders the dashboard from live tool calls', async () => {
    const c = capture();
    const code = await run([], c.io);
    expect(code).toBe(0);
    expect(c.text()).toContain('project: DemoApp (12)');
    expect(c.text()).toContain('components: 2');
    expect(c.text()).toContain('blockWarnings: 0');
  });

  it('lists the component tree in TOON', async () => {
    const c = capture();
    const code = await run(['tree'], c.io);
    expect(code).toBe(0);
    expect(c.text()).toContain('components[3]{name,type,parent}:');
    expect(c.text()).toContain('Btn1,Button,Screen1');
  });

  it('adds components and reports them', async () => {
    const c = capture();
    const code = await run(['add', 'Button:Go', 'Label:Title'], c.io);
    expect(code).toBe(0);
    expect(c.text()).toContain('added[2]: Go,Title');
    expect(c.text()).toContain('reloaded: yes');
  });

  it('emits raw JSON with --json', async () => {
    const c = capture();
    const code = await run(['project', '--json'], c.io);
    expect(code).toBe(0);
    expect(JSON.parse(c.text()).projectName).toBe('DemoApp');
  });
});
