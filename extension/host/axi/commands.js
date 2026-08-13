// Command table: the single source of truth mapping ergonomic verbs to MCP
// tools. Each command builds tool params from CLI args and formats the raw
// result into TOON + contextual `help:` next-step hints.
//
// A command shape:
//   {
//     tool,                       // MCP tool name (omit for multi-call dashboard)
//     summary,                    // one-liner for --help / listing
//     usage,                      // usage string
//     mutation,                   // true => reloads designer / changes state
//     buildParams(args, flags),   // -> params object (throws UsageError on bad input)
//     format(result, ctx),        // -> { text, help: [] }
//   }

import { UsageError } from './errors.js';
import { toon } from './toon.js';
import { flattenTree, pickFields, truncate, table, kv, firstArray } from './render.js';

// Parse `key=value` pairs into an object; values are kept as strings.
function parseAssignments(pairs) {
  const out = {};
  for (const p of pairs) {
    const eq = p.indexOf('=');
    if (eq === -1) throw new UsageError(`expected key=value, got "${p}"`);
    out[p.slice(0, eq)] = p.slice(eq + 1);
  }
  return out;
}

// Parse a component spec: "Type:Name" or "Type:Name:Parent".
function parseComponentSpec(spec) {
  const parts = spec.split(':');
  if (parts.length < 2) throw new UsageError(`component spec must be Type:Name (got "${spec}")`);
  const [type, name, parent] = parts;
  const out = { type, name };
  if (parent) out.parent = parent;
  return out;
}

export const COMMANDS = {
  project: {
    tool: 'get_project_info',
    summary: 'Show current project id, name, editor state, active screen',
    usage: 'project',
    format(r) {
      return {
        text: kv({
          projectId: r.projectId,
          projectName: r.projectName,
          currentScreen: r.currentScreen,
          designerOpen: r.isEditorOpen,
          blocksOpen: r.isBlocksEditorOpen
        }),
        help: ['appinventor-axi tree — list components', 'appinventor-axi diagnostics — check blocks']
      };
    }
  },

  tree: {
    tool: 'get_component_tree',
    summary: 'List the component tree for a screen',
    usage: 'tree [screen] [--fields name,type,parent]',
    buildParams(args) {
      return args[0] ? { screenName: args[0] } : {};
    },
    format(r, ctx) {
      const rows = flattenTree(r.scm && r.scm.Properties);
      const screen = (r.scm && r.scm.Properties && r.scm.Properties.$Name) || 'screen';
      if (rows.length <= 1) {
        return { text: `0 components on ${screen}`, help: ['appinventor-axi add Button:Btn1 — add a component'] };
      }
      const shown = pickFields(rows, ctx.flags.fields);
      return {
        text: table('components', shown),
        help: [
          'appinventor-axi schema <Type> — inspect a component type',
          'appinventor-axi set <Name> key=value — change a property'
        ]
      };
    }
  },

  schema: {
    tool: 'get_component_schema',
    summary: 'Show properties/events/methods for a component type',
    usage: 'schema <Type> [--full]',
    buildParams(args) {
      if (!args[0]) throw new UsageError('schema needs a component type, e.g. schema Button');
      return { componentType: args[0] };
    },
    format(r, ctx) {
      const sections = ['properties', 'events', 'methods'];
      const parts = [];
      for (const s of sections) {
        if (!Array.isArray(r[s])) continue;
        const names = r[s].map((x) => (typeof x === 'string' ? x : x.name || x.$Name || JSON.stringify(x)));
        if (ctx.flags.full) parts.push(toon(r[s], { name: s }));
        else parts.push(`${s}[${names.length}]: ${names.join(',')}`);
      }
      const known = new Set([...sections, 'success']);
      const extra = Object.fromEntries(Object.entries(r).filter(([k]) => !known.has(k)));
      const text = [Object.keys(extra).length ? kv(extra) : '', ...parts].filter(Boolean).join('\n');
      return { text: text || 'no schema fields returned', help: ['pass --full for complete definitions'] };
    }
  },

  types: {
    tool: 'get_all_component_types',
    summary: 'List all component types, grouped by category',
    usage: 'types [--category <name>]',
    format(r, ctx) {
      const list = Array.isArray(r.components) ? r.components : [];
      const norm = list.map((c) => (typeof c === 'string'
        ? { type: c, category: '?' }
        : { type: c.name || c.type || c.$Type, category: c.category || c.categoryString || '?' }));
      const filtered = ctx.flags.category
        ? norm.filter((c) => (c.category || '').toLowerCase() === ctx.flags.category.toLowerCase())
        : norm;
      if (filtered.length === 0) return { text: '0 component types', help: [] };
      // Category counts as a pre-computed aggregate.
      const counts = {};
      for (const c of filtered) counts[c.category] = (counts[c.category] || 0) + 1;
      const summary = Object.entries(counts).map(([category, count]) => ({ category, count }));
      return {
        text: [table('categories', summary), '', table('types', filtered)].join('\n'),
        help: ['appinventor-axi schema <Type> — inspect one', 'appinventor-axi search <query> — find by keyword']
      };
    }
  },

  search: {
    tool: 'search_components',
    summary: 'Search component types by keyword',
    usage: 'search <query>',
    buildParams(args) {
      if (!args[0]) throw new UsageError('search needs a query, e.g. search sound');
      return { query: args.join(' ') };
    },
    format(r) {
      const found = firstArray(r, ['matches', 'components', 'results']);
      const list = found ? found.value : [];
      if (list.length === 0) return { text: '0 matches', help: ['appinventor-axi types — list every component type'] };
      const norm = list.map((c) => (typeof c === 'string'
        ? { type: c }
        : { type: c.name || c.type || c.$Type, category: c.category || '?' }));
      return { text: table('matches', norm), help: ['appinventor-axi schema <Type> — inspect a match'] };
    }
  },

  blocks: {
    tool: 'get_blocks',
    summary: 'Show blocks (summary by default; --xml for raw XML)',
    usage: 'blocks [--xml] [--full]',
    buildParams(args, flags) {
      return { format: flags.xml ? 'xml' : 'summary' };
    },
    format(r, ctx) {
      if (ctx.flags.xml || r.xml != null) {
        const t = ctx.flags.full ? { text: r.xml || '', truncated: false } : truncate(r.xml, 1500);
        return { text: t.text + (t.truncated ? `\n... ${t.hint}` : ''), help: ['appinventor-axi diagnostics — warnings & orphans'] };
      }
      const { success, ...rest } = r;
      return { text: kv(rest), help: ['appinventor-axi blocks --xml — raw block XML'] };
    }
  },

  diagnostics: {
    tool: 'get_block_diagnostics',
    summary: 'Show block warnings, orphaned blocks, and counts',
    usage: 'diagnostics',
    format(r) {
      const { success, ...rest } = r;
      const warnCount = Array.isArray(rest.warnings) ? rest.warnings.length : (rest.warningCount || 0);
      return {
        text: kv(rest),
        help: warnCount > 0
          ? ['appinventor-axi blocks --xml — inspect the offending blocks']
          : ['no warnings — blocks look healthy']
      };
    }
  },

  add: {
    tool: 'add_components',
    mutation: true,
    summary: 'Add components (Type:Name or Type:Name:Parent)',
    usage: 'add <Type:Name> [Type:Name:Parent ...] [--screen S]',
    buildParams(args, flags) {
      if (args.length === 0) throw new UsageError('add needs at least one Type:Name spec');
      const params = { components: args.map(parseComponentSpec) };
      if (flags.screen) params.screenName = flags.screen;
      return params;
    },
    format(r) {
      const added = r.componentsAdded || [];
      return {
        text: `added[${added.length}]: ${added.join(',')}\nreloaded: ${r.reloadRequired ? 'yes' : 'no'}`,
        help: ['appinventor-axi tree — confirm the new tree', 'appinventor-axi set <Name> key=value — set properties']
      };
    }
  },

  set: {
    tool: 'update_component_properties',
    mutation: true,
    summary: 'Set component properties (Name key=value ...)',
    usage: 'set <Name> <key=value> [key=value ...] [--screen S]',
    buildParams(args, flags) {
      const [name, ...pairs] = args;
      if (!name) throw new UsageError('set needs a component name');
      if (pairs.length === 0) throw new UsageError('set needs at least one key=value');
      const params = { componentName: name, properties: parseAssignments(pairs) };
      if (flags.screen) params.screenName = flags.screen;
      return params;
    },
    format(r) {
      const changed = r.updatedProperties || [];
      return {
        text: `updated[${changed.length}]: ${changed.join(',')}`,
        help: ['appinventor-axi tree — verify', 'appinventor-axi undo — revert']
      };
    }
  },

  rm: {
    tool: 'remove_components',
    mutation: true,
    summary: 'Remove components by name',
    usage: 'rm <Name> [Name ...] [--screen S]',
    buildParams(args, flags) {
      if (args.length === 0) throw new UsageError('rm needs at least one component name');
      const params = { componentNames: args };
      if (flags.screen) params.screenName = flags.screen;
      return params;
    },
    format(r) {
      const removed = r.removedComponents || [];
      return { text: `removed[${removed.length}]: ${removed.join(',')}`, help: ['appinventor-axi tree — verify'] };
    }
  },

  screenshot: {
    tool: 'take_screenshot',
    summary: 'Capture a screenshot of the editor',
    usage: 'screenshot [--area <selector>]',
    buildParams(args, flags) {
      return flags.area ? { area: flags.area } : {};
    },
    format(r) {
      const len = r.imageData ? String(r.imageData).length : 0;
      return { text: `screenshot: ${len} bytes (base64)`, help: [] };
    }
  },

  reload: {
    tool: 'reload_designer',
    mutation: true,
    summary: 'Reload the designer (force GWT to re-fetch state)',
    usage: 'reload',
    format(r) {
      return { text: `reloaded${r.loadTime != null ? ` in ${r.loadTime}ms` : ''}`, help: [] };
    }
  },

  undo: {
    tool: 'undo',
    mutation: true,
    summary: 'Undo the last change(s)',
    usage: 'undo [--steps N]',
    buildParams(args, flags) {
      return flags.steps ? { steps: Number(flags.steps) } : {};
    },
    format(r) {
      return { text: `undos left: ${r.remainingUndos ?? '?'}, redos: ${r.remainingRedos ?? '?'}`, help: [] };
    }
  },

  redo: {
    tool: 'redo',
    mutation: true,
    summary: 'Redo previously undone change(s)',
    usage: 'redo [--steps N]',
    buildParams(args, flags) {
      return flags.steps ? { steps: Number(flags.steps) } : {};
    },
    format(r) {
      return { text: `undos left: ${r.remainingUndos ?? '?'}, redos: ${r.remainingRedos ?? '?'}`, help: [] };
    }
  }
};

// `block` is a small sub-command group over the block tools.
export const BLOCK_SUBCOMMANDS = {
  add: {
    tool: 'add_blocks',
    mutation: true,
    usage: 'block add --xml <xml> | --file <path>',
    buildParams(args, flags, xml) {
      if (!xml) throw new UsageError('block add needs --xml <xml> or --file <path>');
      return { xml };
    },
    format(r) {
      const warns = r.warnings || [];
      return {
        text: `blocksAdded: ${r.blocksAdded ?? '?'}\nwarnings[${warns.length}]: ${warns.join(',')}`,
        help: ['appinventor-axi diagnostics — verify no orphans']
      };
    }
  },
  clear: {
    tool: 'clear_blocks',
    mutation: true,
    usage: 'block clear [--ids id1,id2]',
    buildParams(args, flags) {
      return flags.ids ? { blockIds: String(flags.ids).split(',') } : {};
    },
    format(r) {
      return { text: `blocksRemoved: ${r.blocksRemoved ?? '?'}`, help: [] };
    }
  },
  modify: {
    tool: 'modify_block',
    mutation: true,
    usage: 'block modify <blockId> <fieldName> <newValue>',
    buildParams(args) {
      const [blockId, fieldName, newValue] = args;
      if (!blockId || !fieldName || newValue === undefined) {
        throw new UsageError('block modify needs <blockId> <fieldName> <newValue>');
      }
      return { blockId, fieldName, newValue };
    },
    format() {
      return { text: 'block modified', help: ['appinventor-axi diagnostics — verify'] };
    }
  }
};
