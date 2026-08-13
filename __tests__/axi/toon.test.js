import { describe, it, expect } from 'vitest';
import { toon } from '../../extension/host/axi/toon.js';

describe('toon encoder', () => {
  it('encodes an array of uniform objects as a table', () => {
    const out = toon([
      { number: 42, title: 'Fix login', state: 'open' },
      { number: 43, title: 'Dark mode', state: 'open' }
    ], { name: 'issues' });
    expect(out).toBe(
      'issues[2]{number,title,state}:\n' +
      '  42,Fix login,open\n' +
      '  43,Dark mode,open'
    );
  });

  it('encodes a flat object as key/value lines', () => {
    expect(toon({ projectId: 7, name: 'Demo', open: true })).toBe(
      'projectId: 7\nname: Demo\nopen: true'
    );
  });

  it('encodes a scalar array inline', () => {
    expect(toon(['a', 'b', 'c'], { name: 'tags' })).toBe('tags[3]: a,b,c');
  });

  it('quotes values that contain commas or colons', () => {
    const out = toon([{ k: 'a,b', v: 'x:y' }], { name: 'rows' });
    expect(out).toBe('rows[1]{k,v}:\n  "a,b","x:y"');
  });

  it('marks an empty array with [0]', () => {
    expect(toon([], { name: 'items' })).toBe('items[0]:');
  });

  it('unions keys across heterogeneous rows, blanking missing cells', () => {
    const out = toon([{ a: 1 }, { a: 2, b: 3 }], { name: 'r' });
    expect(out).toBe('r[2]{a,b}:\n  1,\n  2,3');
  });

  it('nests arrays under object keys', () => {
    const out = toon({ name: 'Form', kids: [{ n: 'B1' }, { n: 'B2' }] });
    expect(out).toBe('name: Form\nkids[2]{n}:\n  B1\n  B2');
  });
});
