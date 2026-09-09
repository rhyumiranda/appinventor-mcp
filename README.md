<h1 align="center">appinventor-axi</h1>

<p align="center">
  Build a live MIT App Inventor project from your coding agent.
</p>

<p align="center">
  <a href="https://github.com/rhyumiranda/appinventor-mcp/blob/main/LICENSE">
    <img src="https://img.shields.io/github/license/rhyumiranda/appinventor-mcp" alt="MIT License">
  </a>
</p>

`appinventor-axi` connects an AI coding agent or shell to the App Inventor tab already open in your browser. Read the project, inspect components and blocks, make focused changes, then check warnings without manually dragging every piece in the editor.

It is a local bridge: the CLI talks to a local daemon, which relays commands to the installed Chrome extension and the live App Inventor editor.

## Start here

**You need:** Node.js 18+, a Chromium browser, the unpacked extension, and an App Inventor project open at [ai2.appinventor.mit.edu](https://ai2.appinventor.mit.edu).

### 1. Install the CLI

```sh
git clone https://github.com/rhyumiranda/appinventor-mcp.git
cd appinventor-mcp/extension/host
npm install
npm link
```

`npm link` makes `appinventor-axi` available on your shell path. To run it without linking, use `node bin/appinventor-axi.js <command>` from `extension/host`.

### 2. Connect App Inventor

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select this repository's `extension/` directory.
4. Open your App Inventor project in that browser.

### 3. See the project, then change it

```sh
# Snapshot the connected project: active screen, component count, and warnings.
appinventor-axi

# Read the component hierarchy before editing it.
appinventor-axi tree

# Make a live change to the active screen.
appinventor-axi add Button:Btn1
```

The first command starts the bridge daemon when needed. When the extension is connected, the dashboard confirms the project name, active screen, component count, and block-warning count. Component mutations save through App Inventor and reload the designer.

## The workflow

App Inventor remains the source of truth. `appinventor-axi` gives an agent a small, readable control surface around that live project:

```text
inspect -> choose components or blocks -> make one focused change -> verify
```

Batch related component changes in one command where possible. Each component mutation triggers a designer reload.

| Goal | Command | Effect |
| --- | --- | --- |
| Get oriented | `appinventor-axi` or `project` | Reads live project state |
| Inspect the UI | `tree [screen]` | Lists the component hierarchy |
| Find a component | `search <query>` | Searches the component catalog |
| Understand a component | `schema <Type>` | Shows properties, events, and methods |
| Add components | `add <Type:Name> ...` | Saves and reloads the designer |
| Change component properties | `set <Name> key=value ...` | Saves and reloads the designer |
| Remove components | `rm <Name> ...` | Saves and reloads the designer |
| Inspect blocks | `blocks` or `diagnostics` | Reads blocks and warnings |
| Edit blocks | `block add|clear|modify` | Changes the current block workspace |
| Capture the editor | `screenshot [--area <selector>]` | Returns a base64 screenshot |

The default output is TOON, a compact table format suited to agents. Add `--json` to any command for the raw bridge result. Run `appinventor-axi help` for all commands or `appinventor-axi <command> --help` for exact syntax.

### A small real flow

```sh
# Add a layout and a button inside it in one reload cycle.
appinventor-axi add HorizontalArrangement:Row1 Button:Go:Row1

# Set the button's properties.
appinventor-axi set Go Text=Start Enabled=true

# Check block health after wiring behavior in the editor or through the bridge.
appinventor-axi diagnostics
```

## Choose an interface

| Interface | Use it when | Setup |
| --- | --- | --- |
| CLI | You or an agent can run shell commands | Follow the quick start above |
| Agent skill | Your coding agent supports the `skills` CLI | Install the skill after the CLI |
| MCP server | Your client needs MCP over standard input/output | Point the client at `extension/host/index.js` |

### Agent skill

This repository includes an ambient `appinventor-axi` skill. After installing the CLI, install the skill globally:

```sh
npx skills add rhyumiranda/appinventor-mcp --skill appinventor-axi -g
```

The skill directs compatible agents to use `appinventor-axi` for connected App Inventor work. For Claude Code, `appinventor-axi setup hooks` can add the live dashboard to new sessions.

### Raw MCP server

The CLI and MCP server share the same local bridge. Configure an MCP client to start the host with Node:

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

Keep App Inventor open with the extension enabled before using either interface.

## Connection model

```text
agent or shell
      |
      v
appinventor-axi ----- local control socket ----- bridge daemon
                                                      |
                                                      v
                                               WebSocket :8765
                                                      |
                                                      v
                                             Chrome extension
                                                      |
                                                      v
                                               App Inventor

MCP client -- stdio --------------------------------> same bridge core
```

The page bridge runs in the browser's main world to work with App Inventor's GWT and Blockly internals. The local daemon relays between the CLI and extension; App Inventor continues to save changes through its normal editor flow.

## Troubleshooting

| Message or symptom | What to do |
| --- | --- |
| `extension_disconnected` | Open App Inventor in Chrome, confirm the unpacked extension is enabled, then run `appinventor-axi project`. |
| `session_expired` or a save error | Refresh the App Inventor tab and sign in again. |
| Empty blocks or workspace error | Switch the App Inventor tab to the Blocks editor. |
| `timeout` | Let the page finish reloading, then retry. |

## Limits

- This is not an official App Inventor API. It depends on internal GWT and Blockly behavior, which App Inventor updates can change.
- It controls a live browser tab. It is not an offline App Inventor editor.
- Block operations need the intended project and screen open in App Inventor.

## Development

After installing the host dependencies, run the tests from `extension/`:

```sh
cd extension
npm test
```

## License

[MIT](LICENSE) Copyright 2026 Rhyu Miranda
