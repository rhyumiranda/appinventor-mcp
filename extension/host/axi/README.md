# appinventor-axi

An [AXI](https://axi.md)-compliant CLI over the MIT App Inventor MCP bridge. Same
capabilities as the 15 MCP tools, but built for agents: TOON output, tiny default
schemas, a no-arg live dashboard, contextual `help:` next-step hints, structured
errors with stable exit codes, and an optional ambient session hook.

## Why a CLI on top of the MCP

MCP pays a per-call tax — eager tool schemas, JSON envelopes, one round-trip each.
AXI collapses that: the agent runs a shell command, gets a compact table plus the
suggested next command. Fewer tokens, fewer turns, same reach into App Inventor.

## Architecture

```
Agent shell ──▶ appinventor-axi <cmd> ──▶ control socket ──▶ Bridge daemon ──▶ Chrome ext ──▶ App Inventor
                       │ auto-spawns daemon if none                (owns WS :8765)
MCP client (optional) ──▶ stdio ─────────────────────────────────▶ same Bridge core
```

- `lib/bridge.js` — `createBridge()` owns the WebSocket server the Chrome
  extension connects to (port 8765) and exposes `callTool(name, params)`.
- `lib/control-socket.js` — a unix-domain socket (`~/.appinventor-axi/control.sock`)
  that relays CLI requests into the bridge. Both `index.js` (the MCP host) and
  `daemon.js` (the standalone bridge) start it, so the CLI reuses whichever bridge
  is already running, or auto-spawns a daemon.

The Chrome extension and all tool logic are unchanged — the CLI reuses the same
relay the MCP host uses.

## Install / run

```sh
cd extension/host && npm install
node bin/appinventor-axi.js            # live dashboard
node bin/appinventor-axi.js tree       # component tree
# or link it onto PATH:
npm link                               # exposes `appinventor-axi`
```

Open App Inventor (`ai2.appinventor.mit.edu`) in Chrome with the bridge extension
enabled first — the CLI drives that tab.

## Commands

See `appinventor-axi help`, or the skill at `skills/appinventor-axi/SKILL.md`.
Highlights:

| Command | Does |
|---|---|
| `(none)` | live dashboard: project, screen, component count, warnings |
| `tree [screen]` | component tree as TOON (`name,type,parent`) |
| `add Type:Name[:Parent] …` | add components (auto-saves + reloads) |
| `set Name key=value …` | update component properties |
| `rm Name …` | remove components |
| `schema Type [--full]` | component properties/events/methods |
| `types [--category c]` | catalog grouped by category |
| `blocks [--xml] [--full]` | block summary or raw XML |
| `diagnostics` | block warnings / orphans |
| `block add\|clear\|modify` | edit blocks |
| `daemon status\|start` | inspect / start the bridge daemon |
| `setup hooks` | install a SessionStart dashboard hook |

Global flags: `--json` (raw result instead of TOON), `--help`.

## Exit codes

`0` success · `1` runtime error (extension offline, tool failure, timeout) ·
`2` usage error (unknown command/flag, bad arguments).

## Tests

```sh
cd extension && npx vitest run
```

Covers the bridge relay, control socket, TOON encoder, argument parser, command
formatting, and an end-to-end run (real daemon + fake extension + CLI).
