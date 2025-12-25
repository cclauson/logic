import { describe, it, expect } from 'vitest';
import { renderTree, node, ASCII_CHARS } from '../src/index';

describe('renderTree', () => {
  describe('single node', () => {
    it('renders a single node', () => {
      const tree = node('root');
      expect(renderTree(tree)).toBe('root');
    });

    it('renders a single node with long label', () => {
      const tree = node('hello world');
      expect(renderTree(tree)).toBe('hello world');
    });
  });

  describe('simple trees', () => {
    it('renders a tree with two children', () => {
      const tree = node('root', [node('left'), node('right')]);
      const result = renderTree(tree);
      expect(result).toContain('root');
      expect(result).toContain('left');
      expect(result).toContain('right');
      expect(result).toContain('┌');
      expect(result).toContain('┐');
    });

    it('renders a tree with three children', () => {
      const tree = node('root', [
        node('a'),
        node('b'),
        node('c'),
      ]);
      const result = renderTree(tree);
      expect(result).toContain('root');
      expect(result).toContain('a');
      expect(result).toContain('b');
      expect(result).toContain('c');
    });

    it('renders a tree with single child using vertical line', () => {
      const tree = node('parent', [node('child')]);
      const result = renderTree(tree);
      expect(result).toContain('parent');
      expect(result).toContain('│');
      expect(result).toContain('child');
    });
  });

  describe('nested trees', () => {
    it('renders a two-level tree', () => {
      const tree = node('root', [
        node('left', [node('A'), node('B')]),
        node('right', [node('C'), node('D')]),
      ]);
      const result = renderTree(tree);
      expect(result).toContain('root');
      expect(result).toContain('left');
      expect(result).toContain('right');
      expect(result).toContain('A');
      expect(result).toContain('B');
      expect(result).toContain('C');
      expect(result).toContain('D');
    });

    it('renders deeply nested tree', () => {
      const tree = node('1', [
        node('2', [
          node('3', [
            node('4'),
          ]),
        ]),
      ]);
      const result = renderTree(tree);
      expect(result).toContain('1');
      expect(result).toContain('2');
      expect(result).toContain('3');
      expect(result).toContain('4');
    });
  });

  describe('options', () => {
    it('uses custom stringify function', () => {
      const tree = node(42, [node(1), node(2)]);
      const result = renderTree(tree, {
        stringify: (n) => `#${n}`,
      });
      expect(result).toContain('#42');
      expect(result).toContain('#1');
      expect(result).toContain('#2');
    });

    it('uses ASCII characters', () => {
      const tree = node('root', [node('a'), node('b')]);
      const result = renderTree(tree, { chars: ASCII_CHARS });
      expect(result).toContain('+');
      expect(result).toContain('-');
      expect(result).not.toContain('─');
      expect(result).not.toContain('┌');
    });
  });

  describe('edge cases', () => {
    it('handles unbalanced trees', () => {
      const tree = node('root', [
        node('short'),
        node('longer-name', [
          node('deep1'),
          node('deep2'),
        ]),
      ]);
      const result = renderTree(tree);
      expect(result).toContain('root');
      expect(result).toContain('short');
      expect(result).toContain('longer-name');
      expect(result).toContain('deep1');
      expect(result).toContain('deep2');
    });

    it('uses cross junction when parent overlaps with middle child', () => {
      const tree = node('root', [
        node('a'),
        node('b'),
        node('c'),
      ]);
      const result = renderTree(tree);
      // When 3 children, the parent is centered over the middle child
      expect(result).toContain('┼');
    });
  });
});

describe('node helper', () => {
  it('creates leaf node', () => {
    const n = node('leaf');
    expect(n.label).toBe('leaf');
    expect(n.children).toBeUndefined();
  });

  it('creates node with children', () => {
    const n = node('parent', [node('child')]);
    expect(n.label).toBe('parent');
    expect(n.children).toHaveLength(1);
    expect(n.children![0].label).toBe('child');
  });

  it('works with generic types', () => {
    const n = node({ id: 1, name: 'test' });
    expect(n.label.id).toBe(1);
    expect(n.label.name).toBe('test');
  });
});
