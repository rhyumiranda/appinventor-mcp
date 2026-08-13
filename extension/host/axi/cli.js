// appinventor-axi CLI. Routes ergonomic verbs to MCP tools over the control
// socket, renders TOON + contextual help, and returns AXI exit codes.

import fs from 'fs';
import { COMMANDS, BLOCK_SUBCOMMANDS } from './commands.js';
import { parseArgs, FLAG_SPECS } from './args.js';
import { ensureDaemon } from './ensure-daemon.js';
import { sendRequest } from './control-client.js';
import { UsageError, RuntimeError, formatError, EXIT_OK, EXIT_ERROR, EXIT_USAGE } from './errors.js';
import { runSetup } from './setup.js';

const EXEC = 'appinventor-axi';

const ERROR_HELP = {
  extension_disconnected: [
    'Open App Inventor (ai2.appinventor.mit.edu) in Chrome with the extension enabled.',
    `Then re-run: ${EXEC} project`
  ],
  timeout: ['The extension did not respond. Check the App Inventor tab is focused and reload it.'],
  session_expired: ['Your App Inventor session expired — reload the tab and sign in again.']
};

/**
 * Run the CLI.
 * @param {string[]} argv args after `node bin`.
 * @param {object} [io] { out, err } sinks (default console) for testability.
 * @returns {Promise<number>} exit code.
 */
export async function run(argv, io = {}) {
  const out = io.out || ((s) => process.stdout.write(s + '\n'));
  const err = io.err || ((s) => process.stderr.write(s + '\n'));

  try {
    const [command, ...rest] = argv;

    // Meta commands.
    if (!command) return await dashboard(out, err);
    if (command === '--help' || command === '-h' || command === 'help') { out(helpText()); return EXIT_OK; }
    if (command === 'version' || command === '--version') { out(version()); return EXIT_OK; }
    if (command === 'setup') return await runSetup(rest, { out, err });
    if (command === 'daemon') return await daemonCommand(rest, out, err);
    if (command === 'block') return await blockCommand(rest, out, err);

    const cmd = COMMANDS[command];
    if (!cmd) throw new UsageError(`unknown command "${command}"`, [`Run \`${EXEC} help\` for the command list.`]);

    const { positional, flags } = parseArgs(rest, FLAG_SPECS[command]);
    if (flags.help) { out(`usage: ${EXEC} ${cmd.usage}\n\n${cmd.summary}`); return EXIT_OK; }

    const params = cmd.buildParams ? cmd.buildParams(positional, flags) : {};
    const result = await callTool(cmd.tool, params, err);
    return emit(result, cmd, { flags }, flags.json, out);
  } catch (e) {
    return handleError(e, out);
  }
}

async function blockCommand(rest, out, err) {
  const [sub, ...args] = rest;
  const cmd = BLOCK_SUBCOMMANDS[sub];
  if (!cmd) throw new UsageError(`unknown block subcommand "${sub || ''}"`, ['block add | block clear | block modify']);
  const { positional, flags } = parseArgs(args, FLAG_SPECS[`block ${sub}`]);
  if (flags.help) { out(`usage: ${EXEC} ${cmd.usage}`); return EXIT_OK; }

  let xml = flags.xml;
  if (flags.file) {
    try { xml = fs.readFileSync(flags.file, 'utf8'); }
    catch { throw new UsageError(`cannot read --file ${flags.file}`); }
  }
  const params = cmd.buildParams(positional, flags, xml);
  const result = await callTool(cmd.tool, params, err);
  return emit(result, cmd, { flags }, flags.json, out);
}

async function daemonCommand(rest, out, err) {
  const [sub] = rest;
  if (sub === 'status') {
    try {
      const res = await sendRequest({ op: 'status' }, { timeoutMs: 2000 });
      out(`daemon: running\nconnections: ${res.connections}`);
    } catch {
      out('daemon: not running');
    }
    return EXIT_OK;
  }
  if (sub === 'start') {
    const { spawned } = await ensureDaemon({ log: (m) => err(m.trimEnd()) });
    out(spawned ? 'daemon: started' : 'daemon: already running');
    return EXIT_OK;
  }
  throw new UsageError(`usage: ${EXEC} daemon <status|start>`);
}

// Ensure a bridge is reachable, then send a tool call over the socket.
async function callTool(tool, params, err) {
  await ensureDaemon({ log: (m) => err(m.trimEnd()) });
  return sendRequest({ op: 'call', tool, params });
}

// Render a successful result, or convert a tool failure into an error exit.
function emit(result, cmd, ctx, asJson, out) {
  if (!result || result.success === false) {
    const code = (result && result.error) || 'tool_failed';
    const message = (result && (result.message || result.error)) || 'tool call failed';
    throw new RuntimeError(message, ERROR_HELP[code] || []);
  }
  if (asJson) { out(JSON.stringify(result, null, 2)); return EXIT_OK; }

  const { text, help } = cmd.format ? cmd.format(result, ctx) : { text: 'ok', help: [] };
  out(withHelp(text, help));
  return EXIT_OK;
}

function withHelp(text, help = []) {
  if (!help.length) return text;
  return `${text}\nhelp:\n${help.map((h) => `  ${h}`).join('\n')}`;
}

function handleError(e, out) {
  if (e instanceof UsageError) {
    out(formatError(e.message, 'usage', e.help || []));
    return EXIT_USAGE;
  }
  if (e instanceof RuntimeError) {
    out(formatError(e.message, 'runtime', e.help || []));
    return EXIT_ERROR;
  }
  out(formatError(e.message || String(e), 'internal'));
  return EXIT_ERROR;
}

// No-arg dashboard: live project state in one shot.
async function dashboard(out, err) {
  await ensureDaemon({ log: (m) => err(m.trimEnd()) });
  const project = await sendRequest({ op: 'call', tool: 'get_project_info', params: {} });
  if (!project || project.success === false) {
    const code = (project && project.error) || 'tool_failed';
    out(formatError((project && (project.message || project.error)) || 'no project', code, ERROR_HELP[code] || []));
    return EXIT_ERROR;
  }
  const screen = project.currentScreen || 'Screen1';
  const [tree, diag] = await Promise.all([
    sendRequest({ op: 'call', tool: 'get_component_tree', params: { screenName: screen } }),
    sendRequest({ op: 'call', tool: 'get_block_diagnostics', params: {} })
  ]);

  const compCount = tree && tree.scm ? Math.max(0, countComponents(tree.scm.Properties) - 1) : 0;
  const warnCount = diag && Array.isArray(diag.warnings) ? diag.warnings.length : (diag && diag.warningCount) || 0;

  const lines = [
    `${EXEC} — MIT App Inventor bridge`,
    '',
    `project: ${project.projectName || '?'} (${project.projectId ?? '?'})`,
    `screen: ${screen}`,
    `components: ${compCount}`,
    `blockWarnings: ${warnCount}`,
    'help:',
    `  ${EXEC} tree — list components`,
    `  ${EXEC} add Button:Btn1 — add a component`,
    `  ${EXEC} blocks — inspect blocks`,
    `  ${EXEC} help — all commands`
  ];
  out(lines.join('\n'));
  return EXIT_OK;
}

function countComponents(node) {
  if (!node) return 0;
  let n = 1;
  for (const c of node.$Components || []) n += countComponents(c);
  return n;
}

function version() {
  try {
    const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    return `${EXEC} ${pkg.version}`;
  } catch {
    return `${EXEC} unknown`;
  }
}

function helpText() {
  const lines = [`${EXEC} — MIT App Inventor MCP, agent-ergonomic CLI`, '', 'commands:'];
  lines.push(`  (none)            live project dashboard`);
  for (const [name, cmd] of Object.entries(COMMANDS)) {
    lines.push(`  ${name.padEnd(17)} ${cmd.summary}`);
  }
  lines.push(`  block add|clear|modify  manage blocks`);
  lines.push(`  daemon status|start     inspect/start the bridge daemon`);
  lines.push(`  setup hooks             install the SessionStart hook`);
  lines.push('', `run \`${EXEC} <command> --help\` for usage.`);
  return lines.join('\n');
}
