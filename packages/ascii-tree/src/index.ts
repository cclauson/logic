/**
 * ASCII Tree Renderer
 *
 * Render trees as centered ASCII art with box-drawing characters.
 *
 * @example
 * ```ts
 * import { renderTree, node } from '@ceclauson/ascii-tree';
 *
 * const tree = node('root', [
 *   node('child1'),
 *   node('child2', [
 *     node('grandchild1'),
 *     node('grandchild2'),
 *   ]),
 * ]);
 *
 * console.log(renderTree(tree));
 * ```
 */

export {
  TreeNode,
  TreeChars,
  RenderOptions,
  UNICODE_CHARS,
  ASCII_CHARS,
} from './types';

export { LayoutNode, computeLayout } from './layout';
export { renderLayout } from './render';

import { TreeNode, RenderOptions, UNICODE_CHARS } from './types';
import { computeLayout } from './layout';
import { renderLayout } from './render';

/**
 * Helper to create a tree node
 */
export function node<T>(label: T, children?: TreeNode<T>[]): TreeNode<T> {
  return children ? { label, children } : { label };
}

/**
 * Render a tree to a string
 *
 * @param root - The root node of the tree
 * @param options - Rendering options
 * @returns ASCII art representation of the tree
 */
export function renderTree<T>(
  root: TreeNode<T>,
  options: RenderOptions<T> = {}
): string {
  const chars = { ...UNICODE_CHARS, ...options.chars };
  const layout = computeLayout(root, options);
  return renderLayout(layout, chars);
}
