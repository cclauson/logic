/**
 * A node in the tree to be rendered
 */
export interface TreeNode<T = string> {
  label: T;
  children?: TreeNode<T>[];
}

/**
 * Characters used for drawing the tree
 */
export interface TreeChars {
  /** Horizontal line character (default: '─') */
  horizontal: string;
  /** Vertical line character (default: '│') */
  vertical: string;
  /** Junction where parent connects down (default: '┬') */
  down: string;
  /** Junction where child connects up (default: '┴') */
  up: string;
  /** Cross junction for both up and down (default: '┼') */
  cross: string;
  /** Left corner (default: '┌') */
  left: string;
  /** Right corner (default: '┐') */
  right: string;
}

/**
 * Options for rendering the tree
 */
export interface RenderOptions<T = string> {
  /** Convert a label to a string (default: String) */
  stringify?: (label: T) => string;
  /** Characters for drawing (default: Unicode box-drawing) */
  chars?: Partial<TreeChars>;
  /** Minimum horizontal spacing between sibling nodes (default: 2) */
  spacing?: number;
}

/**
 * Default Unicode box-drawing characters
 */
export const UNICODE_CHARS: TreeChars = {
  horizontal: '─',
  vertical: '│',
  down: '┬',
  up: '┴',
  cross: '┼',
  left: '┌',
  right: '┐',
};

/**
 * ASCII-only characters for environments without Unicode support
 */
export const ASCII_CHARS: TreeChars = {
  horizontal: '-',
  vertical: '|',
  down: '+',
  up: '+',
  cross: '+',
  left: '+',
  right: '+',
};
