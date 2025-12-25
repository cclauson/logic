/**
 * Tableau Pretty Printer
 *
 * Formats a tableau for display, showing the tree structure,
 * rule applications, and branch closures.
 */

import { Tableau } from './tableau';
import { printSigned } from './signed';
import { renderTree, TreeNode, ASCII_CHARS } from '@ceclauson/ascii-tree';

export interface PrintOptions {
  /** Style for formula printing */
  style?: 'unicode' | 'ascii';
  /** Show node IDs */
  showIds?: boolean;
  /** Show which rule derived each formula */
  showRules?: boolean;
}

/**
 * Print a tableau as a list of lines with structure indicators
 */
export function printTableau(tableau: Tableau, options: PrintOptions = {}): string {
  const { style = 'unicode', showIds = true, showRules = true } = options;

  const lines: string[] = [];
  const nodes = tableau.getAllNodes();

  for (const node of nodes) {
    const parts: string[] = [];

    if (showIds) {
      parts.push(`${node.id}.`);
    }

    parts.push(printSigned(node.signedFormula, style));

    if (showRules && node.source.kind === 'rule') {
      parts.push(`[${node.source.rule}: ${node.source.from.join(', ')}]`);
    } else if (showRules && node.source.kind === 'assumption') {
      parts.push('[assumption]');
    }

    lines.push(parts.join(' '));
  }

  // Add branch closure info
  const branches = tableau.getBranches();
  if (branches.length > 0) {
    lines.push('');
    lines.push('Branches:');
    branches.forEach((branch, idx) => {
      const closure = tableau.findContradiction(branch);
      if (closure) {
        lines.push(`  Branch ${idx + 1}: CLOSED (${closure.nodeId1} ✗ ${closure.nodeId2})`);
      } else {
        lines.push(`  Branch ${idx + 1}: OPEN`);
      }
    });
  }

  // Add result
  lines.push('');
  if (tableau.isClosed()) {
    lines.push('Result: All branches closed - formula proved');
  } else {
    lines.push('Result: Some branches open - not a tautology');
  }

  return lines.join('\n');
}

/**
 * Print a tableau in a more compact tree-like format
 */
export function printTableauTree(tableau: Tableau, options: PrintOptions = {}): string {
  const { style = 'unicode' } = options;

  const nodes = tableau.getAllNodes();
  if (nodes.length === 0) return '(empty tableau)';

  const lines: string[] = [];

  // Simple indented format based on derivation depth
  const depths = new Map<number, number>();

  // Find which nodes are involved in closures
  const closureNodes = new Set<number>();
  for (const branch of tableau.getBranches()) {
    const closure = tableau.findContradiction(branch);
    if (closure) {
      closureNodes.add(closure.nodeId1);
      closureNodes.add(closure.nodeId2);
    }
  }

  for (const node of nodes) {
    let depth = 0;
    if (node.source.kind === 'rule' && node.source.from.length > 0) {
      const parentDepth = depths.get(node.source.from[0]!) ?? 0;
      depth = parentDepth + 1;
    }
    depths.set(node.id, depth);

    const indent = '  '.repeat(depth);
    const sf = printSigned(node.signedFormula, style);
    const mark = closureNodes.has(node.id) ? ' ×' : '';
    lines.push(`${indent}${node.id}. ${sf}${mark}`);
  }

  return lines.join('\n');
}

/**
 * Print just the result summary
 */
export function printResult(tableau: Tableau): string {
  if (tableau.isClosed()) {
    const branches = tableau.getBranches();
    return `Proved (${branches.length} branch${branches.length === 1 ? '' : 'es'} closed)`;
  } else {
    const openCount = tableau.openBranchCount();
    return `Not proved (${openCount} open branch${openCount === 1 ? '' : 'es'})`;
  }
}

/**
 * Print a tableau as a centered ASCII tree
 *
 * Alpha rules (non-branching) show results chained vertically.
 * Beta rules (branching) show results as separate branches.
 */
export function printTableauAsciiTree(tableau: Tableau, options: PrintOptions = {}): string {
  const { style = 'unicode' } = options;

  const branches = tableau.getBranches();
  if (branches.length === 0) return '(empty tableau)';

  // Find which nodes are involved in closures
  const closureNodes = new Set<number>();
  for (const branch of branches) {
    const closure = tableau.findContradiction(branch);
    if (closure) {
      closureNodes.add(closure.nodeId1);
      closureNodes.add(closure.nodeId2);
    }
  }

  // Helper to get node label
  function getLabel(nodeId: number): string {
    const node = tableau.getNode(nodeId);
    if (!node) return '?';
    const mark = closureNodes.has(nodeId) ? ' ×' : '';
    return printSigned(node.signedFormula, style) + mark;
  }

  // Build tree from branches using a trie-like structure
  // Each branch is a path; we find common prefixes and split points
  function buildFromBranches(branchPaths: number[][]): TreeNode<string> {
    if (branchPaths.length === 0) {
      return { label: '(empty)' };
    }

    // Find the common prefix of all branches
    let prefixLen = 0;
    const firstBranch = branchPaths[0]!;

    outer: while (prefixLen < firstBranch.length) {
      const nodeId = firstBranch[prefixLen];
      for (const branch of branchPaths) {
        if (prefixLen >= branch.length || branch[prefixLen] !== nodeId) {
          break outer;
        }
      }
      prefixLen++;
    }

    if (prefixLen === 0) {
      // No common prefix - this shouldn't happen for valid tableaux
      return { label: '?' };
    }

    // Build a chain for the common prefix
    let root: TreeNode<string> = { label: getLabel(firstBranch[0]!) };
    let current = root;

    for (let i = 1; i < prefixLen; i++) {
      const next: TreeNode<string> = { label: getLabel(firstBranch[i]!) };
      current.children = [next];
      current = next;
    }

    // If all branches are exhausted at the prefix, we're done
    if (branchPaths.every(b => b.length <= prefixLen)) {
      return root;
    }

    // Group remaining branches by their next node (the divergence point)
    const groups = new Map<number, number[][]>();
    for (const branch of branchPaths) {
      if (branch.length > prefixLen) {
        const nextNode = branch[prefixLen]!;
        if (!groups.has(nextNode)) {
          groups.set(nextNode, []);
        }
        groups.get(nextNode)!.push(branch.slice(prefixLen));
      }
    }

    // Recursively build subtrees for each group
    if (groups.size > 0) {
      current.children = Array.from(groups.values()).map(subBranches =>
        buildFromBranches(subBranches)
      );
    }

    return root;
  }

  const tree = buildFromBranches(branches);
  return renderTree(tree, {
    chars: style === 'ascii' ? ASCII_CHARS : undefined,
  });
}
