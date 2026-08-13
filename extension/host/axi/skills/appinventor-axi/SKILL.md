---
name: appinventor-axi
description: "Build and edit MIT App Inventor apps through the appinventor-axi CLI — read the project/component tree, inspect component schemas and blocks, add/update/remove components, add or modify blocks, take screenshots, and reload the designer. Use whenever a task touches App Inventor: creating a screen layout, wiring blocks, changing component properties, or checking block warnings."
user-invocable: false
---

# appinventor-axi

Agent-ergonomic CLI wrapping the MIT App Inventor MCP. Prefer this over the raw MCP tools for App Inventor work — it is token-efficient (TOON output), returns pre-computed aggregates, and suggests the next step after every command.

Run it as `appinventor-axi <command>` (linked from `extension/host/bin/appinventor-axi.js`). Output is TOON — a compact, positional table format; pipe through `grep`/`head` only when a list is very long.

## Prerequisites

App Inventor must be open in Chrome with the bridge extension enabled. The CLI talks to a local bridge daemon that relays into the browser tab. The daemon auto-starts on the first command — no manual setup. If a command reports `extension_disconnected`, ask the user to open `ai2.appinventor.mit.edu` in Chrome with the extension loaded.

## Workflow

1. Run `appinventor-axi` with no arguments for a live dashboard — project, active screen, component count, block warnings, and suggested next commands.
2. Read state: `tree` (components), `schema <Type>`, `blocks`, `diagnostics`.
3. Discover components: `types` (grouped by category) or `search <keyword>`.
4. Mutate: `add`, `set`, `rm`, `block add|clear|modify`. Mutations save and reload the designer automatically.
5. Every response ends with `help:` next-step hints — follow them.

## Commands

```
(none)                     live dashboard
project                    project id, name, screen, editor state
tree [screen]              component tree (name,type,parent)
schema <Type> [--full]     properties/events/methods of a component type
types [--category <c>]     all component types, grouped by category
search <query>             find component types by keyword
blocks [--xml] [--full]    blocks summary, or raw XML with --xml
diagnostics                block warnings, orphans, counts
add <Type:Name> ...        add components (Type:Name or Type:Name:Parent)
set <Name> key=value ...    set component properties
rm <Name> ...              remove components
block add --xml <x>|--file <p>   inject blocks
block clear [--ids a,b]    clear blocks (all, or by id)
block modify <id> <field> <value>  change a block field
screenshot [--area <sel>]  capture the editor
reload | undo | redo       workspace controls
daemon status|start        inspect/start the bridge daemon
setup hooks                install a SessionStart dashboard hook
```

Run `appinventor-axi <command> --help` for per-command usage. Add `--json` to any command to get the raw tool result instead of TOON. Add `--fields a,b` on `tree` to choose columns.

## Tips

- Components are specified as `Type:Name`, or `Type:Name:Parent` to nest inside an arrangement, e.g. `add HorizontalArrangement:Row1 Button:Go:Row1`.
- Batch related component changes into one `add`/`set` call — each mutation triggers a ~3s designer reload.
- Exit codes: `0` success, `1` runtime error (extension offline, tool failure), `2` usage error (bad command/flag).
- `search`/`types` before `add` to confirm the exact component type name.
