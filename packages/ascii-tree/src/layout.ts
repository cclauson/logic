import { TreeNode, RenderOptions } from './types';

/**
 * Internal node with computed layout information
 */
export interface LayoutNode {
  label: string;
  width: number;      // Total width needed for this subtree
  labelWidth: number; // Width of just the label
  x: number;          // X position of label center
  y: number;          // Y position (row)
  children: LayoutNode[];
}

/**
 * Compute layout for a tree
 */
export function computeLayout<T>(
  root: TreeNode<T>,
  options: RenderOptions<T> = {}
): LayoutNode {
  const stringify = options.stringify ?? String;
  const spacing = options.spacing ?? 2;

  // First pass: convert to layout nodes and compute widths (bottom-up)
  const layoutRoot = computeWidths(root, stringify, spacing);

  // Second pass: compute x positions (top-down)
  computePositions(layoutRoot, 0);

  // Third pass: compute y positions (levels)
  computeLevels(layoutRoot, 0);

  return layoutRoot;
}

/**
 * First pass: compute widths bottom-up
 */
function computeWidths<T>(
  node: TreeNode<T>,
  stringify: (label: T) => string,
  spacing: number
): LayoutNode {
  const label = stringify(node.label);
  const labelWidth = label.length;

  const children = (node.children ?? []).map(child =>
    computeWidths(child, stringify, spacing)
  );

  let width: number;
  if (children.length === 0) {
    // Leaf node: width is just the label
    width = labelWidth;
  } else {
    // Internal node: width is sum of children widths + spacing between them
    const childrenWidth = children.reduce((sum, c) => sum + c.width, 0)
      + spacing * (children.length - 1);
    width = Math.max(labelWidth, childrenWidth);
  }

  return {
    label,
    width,
    labelWidth,
    x: 0,  // Will be computed in second pass
    y: 0,  // Will be computed in third pass
    children,
  };
}

/**
 * Second pass: compute x positions top-down
 * Each node is centered over its children
 */
function computePositions(node: LayoutNode, left: number): void {
  const spacing = 2; // TODO: pass through

  if (node.children.length === 0) {
    // Leaf: center in available width
    node.x = left + Math.floor(node.width / 2);
  } else {
    // Position children first
    let childLeft = left;

    // If label is wider than children, center children under label
    const childrenWidth = node.children.reduce((sum, c) => sum + c.width, 0)
      + spacing * (node.children.length - 1);

    if (node.labelWidth > childrenWidth) {
      childLeft = left + Math.floor((node.labelWidth - childrenWidth) / 2);
    }

    for (const child of node.children) {
      computePositions(child, childLeft);
      childLeft += child.width + spacing;
    }

    // Center this node over its children
    const firstChild = node.children[0]!;
    const lastChild = node.children[node.children.length - 1]!;
    node.x = Math.floor((firstChild.x + lastChild.x) / 2);
  }
}

/**
 * Third pass: compute y positions (depth-first)
 */
function computeLevels(node: LayoutNode, level: number): void {
  node.y = level;
  for (const child of node.children) {
    computeLevels(child, level + 2); // 2 rows per level (label + connectors)
  }
}

/**
 * Get the total dimensions needed for the tree
 */
export function getDimensions(root: LayoutNode): { width: number; height: number } {
  let maxX = 0;
  let maxY = 0;

  function traverse(node: LayoutNode): void {
    const labelEnd = node.x + Math.ceil(node.labelWidth / 2);
    maxX = Math.max(maxX, labelEnd);
    maxY = Math.max(maxY, node.y);
    for (const child of node.children) {
      traverse(child);
    }
  }

  traverse(root);

  return {
    width: maxX + 1,
    height: maxY + 1,
  };
}

/**
 * Get the minimum x value (for normalization)
 */
export function getMinX(root: LayoutNode): number {
  let minX = root.x - Math.floor(root.labelWidth / 2);

  function traverse(node: LayoutNode): void {
    const labelStart = node.x - Math.floor(node.labelWidth / 2);
    minX = Math.min(minX, labelStart);
    for (const child of node.children) {
      traverse(child);
    }
  }

  traverse(root);
  return minX;
}

/**
 * Shift all x positions by an offset
 */
export function shiftX(root: LayoutNode, offset: number): void {
  root.x += offset;
  for (const child of root.children) {
    shiftX(child, offset);
  }
}
