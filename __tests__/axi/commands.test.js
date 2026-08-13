import { describe, it, expect } from 'vitest';
import { COMMANDS, BLOCK_SUBCOMMANDS } from '../../extension/host/axi/commands.js';
import { UsageError } from '../../extension/host/axi/errors.js';

const ctx = (flags = {}) => ({ flags });

describe('command param building', () => {
  it('add parses Type:Name and Type:Name:Parent specs', () => {
    const p = COMMANDS.add.buildParams(['Button:Btn1', 'Label:L1:Arrangement1'], {});
    expect(p.components).toEqual([
      { type: 'Button', name: 'Btn1' },
      { type: 'Label', name: 'L1', parent: 'Arrangement1' }
    ]);
  });

  it('add threads --screen into screenName', () => {
    const p = COMMANDS.add.buildParams(['Button:B'], { screen: 'Screen2' });
    expect(p.screenName).toBe('Screen2');
  });

  it('add rejects a malformed spec', () => {
    expect(() => COMMANDS.add.buildParams(['Button'], {})).toThrow(UsageError);
  });

  it('set parses key=value assignments', () => {
    const p = COMMANDS.set.buildParams(['Btn1', 'Text=Hi', 'Width=100'], {});
    expect(p).toEqual({ componentName: 'Btn1', properties: { Text: 'Hi', Width: '100' } });
  });

  it('set requires at least one assignment', () => {
    expect(() => COMMANDS.set.buildParams(['Btn1'], {})).toThrow(UsageError);
  });

  it('schema requires a type', () => {
    expect(() => COMMANDS.schema.buildParams([], {})).toThrow(UsageError);
  });

  it('blocks selects xml format from --xml', () => {
    expect(COMMANDS.blocks.buildParams([], { xml: true })).toEqual({ format: 'xml' });
    expect(COMMANDS.blocks.buildParams([], {})).toEqual({ format: 'summary' });
  });

  it('block modify needs three positional args', () => {
    expect(() => BLOCK_SUBCOMMANDS.modify.buildParams(['id'], {})).toThrow(UsageError);
    expect(BLOCK_SUBCOMMANDS.modify.buildParams(['id', 'FIELD', 'val'], {}))
      .toEqual({ blockId: 'id', fieldName: 'FIELD', newValue: 'val' });
  });
});

describe('command formatting', () => {
  it('tree renders a component table and an empty state', () => {
    const scm = { Properties: { $Name: 'Screen1', $Type: 'Form', $Components: [
      { $Name: 'Btn1', $Type: 'Button' }
    ] } };
    const out = COMMANDS.tree.format({ scm }, ctx());
    expect(out.text).toContain('components[2]{name,type,parent}:');
    expect(out.text).toContain('Btn1,Button,Screen1');

    const empty = COMMANDS.tree.format({ scm: { Properties: { $Name: 'Screen1', $Type: 'Form' } } }, ctx());
    expect(empty.text).toBe('0 components on Screen1');
  });

  it('project renders key fields', () => {
    const out = COMMANDS.project.format({
      projectId: 5, projectName: 'Demo', currentScreen: 'Screen1',
      isEditorOpen: true, isBlocksEditorOpen: false
    });
    expect(out.text).toContain('projectName: Demo');
    expect(out.text).toContain('currentScreen: Screen1');
  });

  it('add reports created components and reload state', () => {
    const out = COMMANDS.add.format({ componentsAdded: ['Btn1', 'L1'], reloadRequired: true });
    expect(out.text).toBe('added[2]: Btn1,L1\nreloaded: yes');
  });

  it('types groups by category with counts', () => {
    const out = COMMANDS.types.format({ components: [
      { name: 'Button', category: 'UI' }, { name: 'Label', category: 'UI' },
      { name: 'Sound', category: 'Media' }
    ] }, ctx());
    expect(out.text).toContain('categories[2]{category,count}:');
    expect(out.text).toContain('UI,2');
    expect(out.text).toContain('types[3]{type,category}:');
  });
});
