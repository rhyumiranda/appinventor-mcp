import { describe, it, expect } from 'vitest';
import { parseArgs } from '../../extension/host/axi/args.js';
import { UsageError } from '../../extension/host/axi/errors.js';

describe('parseArgs', () => {
  it('separates positionals from flags', () => {
    const { positional, flags } = parseArgs(['Btn1', 'Text=Hi', '--screen', 'Screen2'], { screen: 'value' });
    expect(positional).toEqual(['Btn1', 'Text=Hi']);
    expect(flags).toEqual({ screen: 'Screen2' });
  });

  it('accepts --flag=value form', () => {
    const { flags } = parseArgs(['--category=UI'], { category: 'value' });
    expect(flags.category).toBe('UI');
  });

  it('treats declared bool flags as switches', () => {
    const { flags } = parseArgs(['--full'], { full: 'bool' });
    expect(flags.full).toBe(true);
  });

  it('splits list flags on comma', () => {
    const { flags } = parseArgs(['--fields', 'name,type'], { fields: 'list' });
    expect(flags.fields).toEqual(['name', 'type']);
  });

  it('rejects unknown flags with a UsageError', () => {
    expect(() => parseArgs(['--nope'], {})).toThrow(UsageError);
  });

  it('rejects a value flag with no value', () => {
    expect(() => parseArgs(['--screen'], { screen: 'value' })).toThrow(UsageError);
  });

  it('rejects a value passed to a bool flag', () => {
    expect(() => parseArgs(['--full=1'], { full: 'bool' })).toThrow(UsageError);
  });

  it('maps -h to help', () => {
    const { flags } = parseArgs(['-h'], {});
    expect(flags.help).toBe(true);
  });
});
