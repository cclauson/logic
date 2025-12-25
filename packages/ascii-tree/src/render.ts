import { TreeChars, UNICODE_CHARS } from './types';
import { LayoutNode, getDimensions, getMinX, shiftX } from './layout';

/**
 * A 2D grid of characters
 */
class Grid {
  private cells: string[][];
  readonly width: number;
  readonly height: number;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.cells = Array.from({ length: height }, () =>
      Array.from({ length: width }, () => ' ')
    );
  }

  set(x: number, y: number, char: string): void {
    if (x >= 0 && x < this.width && y >= 0 && y < this.height) {
      this.cells[y]![x] = char;
    }
  }

  get(x: number, y: number): string {
    if (x >= 0 && x < this.width && y >= 0 && y < this.height) {
      return this.cells[y]![x]!;
    }
    return ' ';
  }

  /**
   * Write a string centered at position x
   */
  writeCenter(x: number, y: number, text: string): void {
    const startX = x - Math.floor(text.length / 2);
    for (let i = 0; i < text.length; i++) {
      this.set(startX + i, y, text[i]!);
    }
  }

  /**
   * Draw a horizontal line from x1 to x2 at row y
   */
  drawHorizontal(y: number, x1: number, x2: number, char: string): void {
    const start = Math.min(x1, x2);
    const end = Math.max(x1, x2);
    for (let x = start; x <= end; x++) {
      this.set(x, y, char);
    }
  }

  /**
   * Convert grid to string
   */
  toString(): string {
    return this.cells
      .map(row => row.join('').trimEnd())
      .join('\n')
      .trimEnd();
  }
}

/**
 * Render a layout tree to a string
 */
export function renderLayout(root: LayoutNode, chars: TreeChars = UNICODE_CHARS): string {
  // Normalize positions so minimum x is 0
  const minX = getMinX(root);
  if (minX < 0) {
    shiftX(root, -minX);
  }

  // Calculate grid dimensions
  const dims = getDimensions(root);

  // Add some padding
  const grid = new Grid(dims.width + root.labelWidth, dims.height);

  // Render nodes recursively
  renderNode(grid, root, chars);

  return grid.toString();
}

/**
 * Render a single node and its children
 */
function renderNode(grid: Grid, node: LayoutNode, chars: TreeChars): void {
  // Draw this node's label
  grid.writeCenter(node.x, node.y, node.label);

  if (node.children.length === 0) {
    return;
  }

  // Draw connector line below this node
  const connectorY = node.y + 1;

  if (node.children.length === 1) {
    // Single child: just a vertical line
    const child = node.children[0]!;
    grid.set(node.x, connectorY, chars.vertical);
    renderNode(grid, child, chars);
  } else {
    // Multiple children: horizontal line with junctions
    const firstChild = node.children[0]!;
    const lastChild = node.children[node.children.length - 1]!;

    // Draw horizontal line
    grid.drawHorizontal(connectorY, firstChild.x, lastChild.x, chars.horizontal);

    // Draw junction under parent (pointing up to parent)
    grid.set(node.x, connectorY, chars.up);

    // Draw corners/junctions for each child
    for (let i = 0; i < node.children.length; i++) {
      const child = node.children[i]!;
      if (i === 0) {
        grid.set(child.x, connectorY, chars.left);
      } else if (i === node.children.length - 1) {
        grid.set(child.x, connectorY, chars.right);
      } else {
        // Middle children: use cross if overlapping with parent, otherwise down junction
        if (child.x === node.x) {
          grid.set(child.x, connectorY, chars.cross);
        } else {
          grid.set(child.x, connectorY, chars.down);
        }
      }
    }

    // Recursively render children
    for (const child of node.children) {
      renderNode(grid, child, chars);
    }
  }
}
