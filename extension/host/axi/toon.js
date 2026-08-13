// Minimal TOON (Token-Optimized Object Notation) encoder.
//
// TOON drops JSON's braces, quotes, and commas where they are not needed,
// aligning uniform records into a compact table. Shapes we emit:
//
//   object            ->  key: value        (one per line; nested indents)
//   array of objects  ->  name[N]{k1,k2}:   header + comma-separated rows
//   array of scalars  ->  name[N]: a,b,c     (inline)
//
// Values are quoted only when ambiguous (contain a comma, colon, newline, or
// leading/trailing space, or look like a reserved token).

const INDENT = '  ';

/**
 * Encode a value as TOON.
 * @param {*} value
 * @param {object} [opts]
 * @param {string} [opts.name] name for a top-level array header.
 * @returns {string}
 */
export function toon(value, { name } = {}) {
  if (Array.isArray(value)) {
    return encodeArray(name || 'items', value, 0);
  }
  if (isPlainObject(value)) {
    return encodeObject(value, 0);
  }
  return scalar(value);
}

function encodeObject(obj, depth) {
  const pad = INDENT.repeat(depth);
  const lines = [];
  for (const [key, val] of Object.entries(obj)) {
    if (val === undefined) continue;
    if (Array.isArray(val)) {
      lines.push(encodeArray(key, val, depth));
    } else if (isPlainObject(val)) {
      lines.push(`${pad}${key}:`);
      lines.push(encodeObject(val, depth + 1));
    } else {
      lines.push(`${pad}${key}: ${scalar(val)}`);
    }
  }
  return lines.join('\n');
}

function encodeArray(name, arr, depth) {
  const pad = INDENT.repeat(depth);
  const rowPad = INDENT.repeat(depth + 1);

  if (arr.length === 0) {
    return `${pad}${name}[0]:`;
  }

  const allObjects = arr.every(isPlainObject);
  if (allObjects) {
    // Union of keys, preserving first-seen order.
    const keys = [];
    for (const item of arr) {
      for (const k of Object.keys(item)) if (!keys.includes(k)) keys.push(k);
    }
    const header = `${pad}${name}[${arr.length}]{${keys.join(',')}}:`;
    const rows = arr.map((item) =>
      rowPad + keys.map((k) => scalar(item[k] === undefined ? '' : item[k])).join(',')
    );
    return [header, ...rows].join('\n');
  }

  const allScalars = arr.every((v) => !isPlainObject(v) && !Array.isArray(v));
  if (allScalars) {
    return `${pad}${name}[${arr.length}]: ${arr.map(scalar).join(',')}`;
  }

  // Mixed/nested: one entry per line.
  const header = `${pad}${name}[${arr.length}]:`;
  const rows = arr.map((item) => {
    if (isPlainObject(item)) return encodeObject(item, depth + 1);
    if (Array.isArray(item)) return encodeArray('-', item, depth + 1);
    return rowPad + scalar(item);
  });
  return [header, ...rows].join('\n');
}

function scalar(v) {
  if (v === null) return 'null';
  if (v === true) return 'true';
  if (v === false) return 'false';
  if (typeof v === 'number') return String(v);
  const s = String(v);
  if (s === '') return '';
  if (needsQuote(s)) return `"${s.replace(/"/g, '\\"')}"`;
  return s;
}

function needsQuote(s) {
  return /[,:\n]/.test(s) || s !== s.trim() || /^(true|false|null)$/.test(s);
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}
