// Small rendering helpers shared by the command formatters.

import { toon } from './toon.js';

/** Flatten an SCM Properties tree into {name,type,parent} rows. */
export function flattenTree(properties) {
  const rows = [];
  if (!properties) return rows;
  const walk = (node, parent) => {
    rows.push({ name: node.$Name, type: node.$Type, parent });
    for (const child of node.$Components || []) walk(child, node.$Name);
  };
  walk(properties, '');
  return rows;
}

/** Keep only requested fields (from --fields) if provided. */
export function pickFields(rows, fields) {
  if (!fields || !fields.length) return rows;
  return rows.map((r) => {
    const out = {};
    for (const f of fields) out[f] = r[f];
    return out;
  });
}

/** Truncate a long string with a size hint and a --full escape note. */
export function truncate(str, max = 1200) {
  if (str == null) return { text: '', truncated: false };
  const s = String(str);
  if (s.length <= max) return { text: s, truncated: false };
  return {
    text: s.slice(0, max),
    truncated: true,
    hint: `truncated, ${s.length} chars total — pass --full for everything`
  };
}

/** Render an array as a named TOON table. */
export function table(name, rows) {
  return toon(rows, { name });
}

/** Render an object as TOON key/value lines. */
export function kv(obj) {
  return toon(obj);
}

/** Pull an array field off a result under any of several likely keys. */
export function firstArray(result, keys) {
  for (const k of keys) {
    if (Array.isArray(result[k])) return { key: k, value: result[k] };
  }
  return null;
}
