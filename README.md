# 📱 appinventor-axi

**Build Android apps by telling your AI what you want.** It drives [MIT App Inventor](https://appinventor.mit.edu) for you — adds the screens, buttons, and logic — so what took 30 minutes of dragging and dropping takes seconds.

Point your AI coding assistant (Claude Code, Cursor, and friends) at your App Inventor project and describe the app in plain English. `appinventor-axi` is the tool that lets the assistant actually do the work in the live editor, fast and cheaply, instead of guessing.

MIT-licensed. Local-first. Runs against your own browser — nothing leaves your machine.

```sh
$ appinventor-axi
appinventor-axi — MIT App Inventor bridge

project: DemoApp (12)
screen: Screen1
components: 2
blockWarnings: 0
help:
  appinventor-axi tree — list components
  appinventor-axi add Button:Btn1 — add a component
  appinventor-axi blocks — inspect blocks
  appinventor-axi help — all commands
```

## The problem

Ask an AI to build an App Inventor app today and it struggles. App Inventor is a drag-and-drop editor with no real way in — so the assistant can't just use it. Wire up the developer bridge and a new problem shows up: every small step floods the AI with noise. It asks where a button is and gets back a wall of data; it wants three facts and has to make three separate trips. That's slow, it runs up the bill, and the assistant loses the thread — editing the wrong screen, missing a broken block.

You wanted an app. You got a confused assistant burning tokens.

## The solution

appinventor-axi gives the assistant a clean set of commands and short, readable answers:

- **Talk, don't drag.** "Add a login screen with an email field and a button" becomes real components on the canvas.
- **One glance, full picture.** A single command shows the project — screens, components, and any broken blocks — so the AI always knows where it is.
- **Short answers, fewer steps.** It asks for exactly what it needs and gets a tidy reply back, so it finishes faster and spends fewer tokens.
- **Nothing to babysit.** Batch several changes at once and the editor saves and refreshes itself.
- **Every reply points to the next move**, so the assistant keeps momentum instead of guessing.

## Before & after

| | Without appinventor-axi | With appinventor-axi |
|---|---|---|
| **Building** | you drag every button by hand | describe it in plain English |
| **What the AI sees** | a wall of raw data, or nothing useful | one tidy snapshot of the project |
| **Speed** | many slow round-trips | one-shot commands |
| **Running cost** | tokens burned on noise | short answers, fewer steps |
| **Staying on track** | edits the wrong screen, misses broken blocks | always knows the current state |

## Requirements

- Node ≥ 18.
- Chrome (or Chromium: Arc, Edge) with the **bridge extension loaded** (`chrome://extensions` → Developer Mode → Load unpacked → `extension/`).
- App Inventor open at [ai2.appinventor.mit.edu](https://ai2.appinventor.mit.edu) — this drives that live tab; there's no offline mode. No manual setup step: the bridge auto-establishes the session on first use.

## Install

```sh
git clone https://github.com/rhyumiranda/appinventor-mcp.git
cd appinventor-mcp/extension/host && npm install
node bin/appinventor-axi.js <command>     # run directly
# or put `appinventor-axi` on PATH:
npm link
```

The CLI talks to a local **bridge daemon** that owns the WebSocket the extension connects to (`localhost:8765`) and relays into the browser tab. The daemon **auto-starts** on the first command — no native-messaging registration, no MCP client config needed for the CLI path. Override the socket with `APPINVENTOR_AXI_SOCK`.

### As an agent skill

appinventor-axi ships a [`SKILL.md`](extension/host/axi/skills/appinventor-axi/SKILL.md), so agents (Claude Code, Codex, OpenCode) install it and reach for it automatically on any App Inventor task:

```sh
npx skills add rhyumiranda/appinventor-mcp --skill appinventor-axi -g
```

The skill name is `appinventor-axi`. It's ambient (`user-invocable: false`) — not a `/slash` command; the agent activates it from its description whenever a task touches a connected App Inventor tab. Optionally run `appinventor-axi setup hooks` to show the dashboard at the start of each session.

<details>
<summary><strong>Prefer the raw MCP server?</strong></summary>

The same bridge speaks standard MCP over stdio (JSON-RPC 2.0, protocol `2024-11-05`). Point any MCP client at it — e.g. Claude Code `~/.claude.json`:

```json
{
  "appinventor": {
    "type": "stdio",
    "command": "node",
    "args": ["/absolute/path/to/extension/host/index.js"]
  }
}
```

The MCP host and the axi daemon share the same bridge core, so the control socket works while the MCP server runs too.

</details>

## Commands

```
appinventor-axi                    dashboard: project, screen, component count, warnings
project                            project id, name, screen, editor state
tree [screen] [--fields a,b]       component tree as TOON (name,type,parent)
schema <Type> [--full]             properties/events/methods of a component type
types [--category <c>]             all component types, grouped by category
search <query>                     find component types by keyword
blocks [--xml] [--full]            blocks summary, or raw XML with --xml
diagnostics                        block warnings, orphans, counts
add <Type:Name[:Parent]> ...       add components (auto-saves + reloads)
set <Name> key=value ...           set component properties
rm <Name> ...                      remove components
block add --xml <x> | --file <p>   inject blocks
block clear [--ids a,b]            clear blocks (all, or by id)
block modify <id> <field> <value>  change a block field
screenshot [--area <sel>]          capture the editor
reload | undo | redo               workspace controls
daemon status | start              inspect / start the bridge daemon
setup hooks                        install the SessionStart dashboard hook
```

Run `appinventor-axi <command> --help` for per-command usage. Add `--json` to any command for the raw tool result instead of TOON. Exit codes: `0` success, `1` runtime error (extension offline, tool failure), `2` usage error (bad command/flag).

```sh
$ appinventor-axi tree
components[3]{name,type,parent}:
  Screen1,Form,
  Btn1,Button,Screen1
  Lbl1,Label,Screen1
help:
  appinventor-axi schema <Type> — inspect a component type
  appinventor-axi set <Name> key=value — change a property
```

## Benchmarks

App Inventor–specific token benchmarks aren't measured yet — they need a live project plus a harness like penpot-axi's `scripts/bench.mjs`, which is on the roadmap. The savings come from the same AXI mechanics measured elsewhere: TOON encoding, 3–4 default fields, inline aggregates, and one dashboard call standing in for several reads.

On the published [AXI benchmark](https://axi.md), the sibling **gh-axi** posts 100% task success at **$0.050/task** versus the GitHub MCP's 87% at **$0.148** — 66% cheaper with half the turns, against the very CLI it wraps. This measures the pattern, not App Inventor directly; treat it as the mechanism, not a promise of exact numbers here.

## `--json` — the escape hatch

TOON is the default because it's compact, but any command will hand back the raw tool result with `--json` when you need every field or want to pipe into `jq`:

```sh
appinventor-axi project --json
appinventor-axi tree --json | jq '.scm.Properties.$Components'
```

Writes go through the named mutations — `add`, `set`, `rm`, and `block add|clear|modify` — each of which saves via GWT-RPC `save2` and reloads the designer. Batch related changes into one call to amortize the reload.

## How it works

```
agent → appinventor-axi (CLI) → control socket → bridge daemon → WebSocket :8765 → extension → App Inventor
                                  ~/.appinventor-axi/control.sock   (owns WS)      (MAIN world)   (GWT + Blockly)

MCP client (optional) ────────── stdio ───────────────────────────▶ same bridge core
```

- `extension/host/lib/bridge.js` — `createBridge()` owns the WebSocket server the extension connects to and exposes `callTool(name, params)`. Both `index.js` (MCP stdio) and `daemon.js` (the CLI's bridge) mount it, so the CLI reuses whichever bridge is already running or auto-spawns a daemon.
- `extension/host/axi/` — the CLI: TOON encoder, argument parser, command table, formatters, daemon lifecycle. Content scripts can't reach page globals, so `extension/page-bridge.js` runs in the MAIN world to touch `BlocklyPanel_*`, `Blockly.*`, and GWT-RPC internals.

See [`extension/host/axi/README.md`](extension/host/axi/README.md) for implementation notes and [`SKILL.md`](extension/host/axi/skills/appinventor-axi/SKILL.md) for the agent-facing contract.

## Development

```sh
cd extension && npm install
npx vitest run            # 184 tests: bridge relay, control socket, TOON, args, formatting, e2e
npx vitest run --coverage
```

The end-to-end test spins up a real daemon, connects a fake extension over WebSocket, and drives the CLI through the control socket — the closest match to real usage without a browser. TDD throughout (Red → Green → Refactor).

## Troubleshooting

| Problem | Fix |
|---|---|
| `extension_disconnected` | Open App Inventor in Chrome with the extension enabled; check the service worker shows `Connected`. Verify the daemon: `appinventor-axi daemon status`. |
| Session not established | The bridge auto-establishes on first use. If a call still fails, switch to the Designer view and retry. |
| `save2 failed` (401/403/500) | Your App Inventor session expired — refresh the tab and sign in again. |
| `blocks` empty / workspace missing | Switch to the Blocks editor view. |
| `timeout` | The page may have reloaded mid-request — retry. |

## Known limitations

- The designer reloads after component changes (~3s) — batch related changes into one command to minimize reloads.
- No official App Inventor API exists — this relies on reverse-engineered GWT-RPC and Blockly internals, so App Inventor UI changes can break it.

## License

MIT © Rhyu Miranda
