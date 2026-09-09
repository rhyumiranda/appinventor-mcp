# appinventor-axi

Drive a live [MIT App Inventor](https://appinventor.mit.edu) project from an AI coding agent or the command line. `appinventor-axi` reads the project, changes components, edits blocks, and reports warnings through a local Chrome extension bridge.

It is useful when an agent needs to build an App Inventor screen without manually dragging components in the browser.

**Requirements:** Node.js 18+, Chrome or another Chromium browser, and an App Inventor project open at [ai2.appinventor.mit.edu](https://ai2.appinventor.mit.edu).

## Quick start

Clone the repository and install the CLI dependencies:

```sh
git clone https://github.com/rhyumiranda/appinventor-mcp.git
cd appinventor-mcp/extension/host
npm install
npm link
```

Load the browser extension once:

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Choose **Load unpacked** and select this repository's `extension/` directory.
4. Open an App Inventor project in the same browser.

Then inspect the connected project:

```sh
appinventor-axi
appinventor-axi tree
```

The first command starts the local bridge daemon when needed. A connected project produces a compact dashboard with its project name, active screen, component count, and block-warning count. `tree` then lists the current component hierarchy.

To make a change, use an explicit mutation command. This adds a button to the active screen and reloads the App Inventor designer:

```sh
appinventor-axi add Button:Btn1
```

## What it does

The CLI is an agent-friendly layer over the same bridge exposed through MCP. Its default output is TOON, a compact table format, and successful responses include suggested next commands.

| Need | Command |
| --- | --- |
| See project state | `appinventor-axi` or `appinventor-axi project` |
| List components | `appinventor-axi tree [screen]` |
| Find a component | `appinventor-axi search <query>` |
| Inspect a component API | `appinventor-axi schema <Type>` |
| Add, change, or remove components | `add`, `set`, `rm` |
| Inspect or edit blocks | `blocks`, `diagnostics`, `block add|clear|modify` |
| Capture the editor | `screenshot [--area <selector>]` |

Run `appinventor-axi help` for the full command list, or `appinventor-axi <command> --help` for command-specific syntax. Add `--json` to return the raw bridge result instead of TOON.

Examples:

```sh
# Add a layout and a nested button in one save/reload cycle.
appinventor-axi add HorizontalArrangement:Row1 Button:Go:Row1

# Set multiple properties on a component.
appinventor-axi set Go Text=Start Enabled=true

# Check the current block workspace before or after a change.
appinventor-axi diagnostics
```

## Use with an agent

This repository includes an ambient `appinventor-axi` skill for coding agents. After installing the CLI above, install that skill globally:

```sh
npx skills add rhyumiranda/appinventor-mcp --skill appinventor-axi -g
```

The skill tells a compatible agent to use `appinventor-axi` whenever it works on a connected App Inventor project. The exact agent support depends on the installed `skills` CLI configuration.

For Claude Code, `appinventor-axi setup hooks` can add a SessionStart hook that places the live project dashboard into new sessions.

## Raw MCP server

The CLI is the recommended interface, but the same bridge can also run as an MCP server over standard input/output. Configure an MCP client to launch `extension/host/index.js` with Node:

```json
{
  "mcpServers": {
    "appinventor": {
      "command": "node",
      "args": ["/absolute/path/to/appinventor-mcp/extension/host/index.js"]
    }
  }
}
```

The MCP server and CLI share the local bridge. Keep App Inventor open with the extension enabled before calling either interface.

## How it works

```text
agent or shell -> appinventor-axi -> local control socket -> bridge daemon
                                                        -> WebSocket :8765
                                                        -> Chrome extension
                                                        -> App Inventor

MCP client -> stdio -> same bridge core
```

The extension runs a page bridge in the browser's main world, where it can work with App Inventor's GWT and Blockly internals. The local daemon relays only between the CLI and browser extension; App Inventor saves project changes through its normal editor flow.

## Troubleshooting

| Message or symptom | What to do |
| --- | --- |
| `extension_disconnected` | Open App Inventor in Chrome and confirm the unpacked extension is enabled. Then run `appinventor-axi project`. |
| `session_expired` or a save error | Refresh the App Inventor tab and sign in again. |
| Empty blocks or workspace error | Switch the App Inventor tab to the Blocks editor. |
| `timeout` | The page may have reloaded during the call; retry after the App Inventor tab is ready. |

Component mutations save through App Inventor and reload the designer. Batch related changes into one `add`, `set`, or `rm` command to avoid repeated reloads.

## Limitations

- This is an integration with App Inventor's internal GWT and Blockly behavior, not an official App Inventor API. Changes to the App Inventor editor can break it.
- It controls a live browser tab; it does not provide an offline App Inventor editor.
- Block operations require the relevant project and screen to be open in App Inventor.

## Development

After installing the host dependencies, run the test suite from `extension/`:

```sh
cd extension
npm test
```

## License

[MIT](LICENSE) © Rhyu Miranda
