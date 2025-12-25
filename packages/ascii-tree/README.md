# @ceclauson/ascii-tree

Render trees as centered ASCII art with box-drawing characters.

## Installation

```bash
npm install @ceclauson/ascii-tree
```

## Usage

```typescript
import { renderTree, node } from '@ceclauson/ascii-tree';

const tree = node('root', [
  node('child1'),
  node('child2', [
    node('grandchild1'),
    node('grandchild2'),
  ]),
]);

console.log(renderTree(tree));
```

Output:
```
        root
          │
     ┌────┴────┐
  child1    child2
               │
          ┌────┴────┐
    grandchild1  grandchild2
```

## API

### `node(label, children?)`

Create a tree node:

```typescript
import { node } from '@ceclauson/ascii-tree';

// Leaf node
const leaf = node('leaf');

// Node with children
const parent = node('parent', [
  node('child1'),
  node('child2'),
]);
```

### `renderTree(root, options?)`

Render a tree to a string:

```typescript
import { renderTree } from '@ceclauson/ascii-tree';

const output = renderTree(tree, {
  stringify: (label) => String(label),
  spacing: 2,
  chars: { /* custom characters */ },
});
```

### Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `stringify` | `(label: T) => string` | `String` | Convert labels to strings |
| `spacing` | `number` | `2` | Minimum horizontal spacing between siblings |
| `chars` | `Partial<TreeChars>` | Unicode | Box-drawing characters |

### Custom Labels

Use any type for labels with a custom stringify function:

```typescript
interface MyNode {
  name: string;
  value: number;
}

const tree = node<MyNode>({ name: 'root', value: 42 }, [
  node({ name: 'child', value: 10 }),
]);

console.log(renderTree(tree, {
  stringify: (label) => `${label.name}(${label.value})`,
}));
```

### Character Sets

Two built-in character sets are available:

```typescript
import { renderTree, UNICODE_CHARS, ASCII_CHARS } from '@ceclauson/ascii-tree';

// Unicode (default) - uses box-drawing characters
// ─ │ ┬ ┴ ┼ ┌ ┐

// ASCII - for environments without Unicode
// - | + + + + +
console.log(renderTree(tree, { chars: ASCII_CHARS }));
```

Custom characters:

```typescript
console.log(renderTree(tree, {
  chars: {
    horizontal: '═',
    vertical: '║',
    down: '╦',
    up: '╩',
    left: '╔',
    right: '╗',
  },
}));
```

## Advanced Usage

For more control, use the layout and render functions separately:

```typescript
import { computeLayout, renderLayout, UNICODE_CHARS } from '@ceclauson/ascii-tree';

// Compute the layout (positions and dimensions)
const layout = computeLayout(tree, { spacing: 3 });

// Render to string
const output = renderLayout(layout, UNICODE_CHARS);
```

### TreeNode Type

```typescript
interface TreeNode<T = string> {
  label: T;
  children?: TreeNode<T>[];
}
```

### TreeChars Type

```typescript
interface TreeChars {
  horizontal: string;  // ─ (horizontal line)
  vertical: string;    // │ (vertical line)
  down: string;        // ┬ (parent connects down)
  up: string;          // ┴ (child connects up)
  cross: string;       // ┼ (both up and down)
  left: string;        // ┌ (left corner)
  right: string;       // ┐ (right corner)
}
```

## Examples

### Binary Tree

```typescript
const binaryTree = node('1', [
  node('2', [
    node('4'),
    node('5'),
  ]),
  node('3', [
    node('6'),
    node('7'),
  ]),
]);

console.log(renderTree(binaryTree));
```

```
        1
        │
   ┌────┴────┐
   2         3
   │         │
 ┌─┴─┐     ┌─┴─┐
 4   5     6   7
```

### File System

```typescript
const fileTree = node('src/', [
  node('components/', [
    node('Button.tsx'),
    node('Input.tsx'),
  ]),
  node('utils/', [
    node('helpers.ts'),
  ]),
  node('index.ts'),
]);

console.log(renderTree(fileTree));
```

```
              src/
                │
    ┌───────────┼───────────┐
components/   utils/     index.ts
    │           │
 ┌──┴──┐    helpers.ts
Button.tsx  Input.tsx
```

## License

MIT
