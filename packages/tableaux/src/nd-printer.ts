/**
 * Natural Deduction Proof Printer
 *
 * Renders natural deduction proofs in Gentzen tree format.
 * Each node shows: premises over a line, with the conclusion and rule below.
 *
 * Example output:
 *
 *     [A]¹  A → B
 *    ─────────────── →E
 *          B
 *    ─────────────── →I¹
 *       A → B
 *
 * The sequent format shows: Γ ⊢ A (assumptions ⊢ conclusion)
 */

import { Formula, print as printFormula } from '@ceclauson/logic-core';
import { NDProof, NDProofNode, Sequent } from './natural-deduction';
import { renderTree, TreeNode, ASCII_CHARS } from '@ceclauson/ascii-tree';

export interface NDPrintOptions {
  /** Style for formula printing */
  style?: 'unicode' | 'ascii';
  /** Show full sequents (Γ ⊢ A) or just conclusions */
  showSequents?: boolean;
  /** Compact mode: single line per inference */
  compact?: boolean;
}

/**
 * Print a sequent: Γ ⊢ A
 */
export function printSequent(
  seq: Sequent,
  style: 'unicode' | 'ascii' = 'unicode'
): string {
  const turnstile = style === 'unicode' ? '⊢' : '|-';
  const assumptions = seq.assumptions.map(f => printFormula(f, style)).join(', ');
  const conclusion = printFormula(seq.conclusion, style);

  if (assumptions.length === 0) {
    return `${turnstile} ${conclusion}`;
  }
  return `${assumptions} ${turnstile} ${conclusion}`;
}

/**
 * Print a natural deduction proof as a tree
 */
export function printNDProof(
  proof: NDProof,
  options: NDPrintOptions = {}
): string {
  const { style = 'unicode', showSequents = true } = options;

  const lines: string[] = [];

  lines.push('Natural Deduction Proof');
  lines.push('═'.repeat(40));

  if (showSequents) {
    lines.push(`Goal: ${printFormula(proof.goal, style)}`);
    lines.push(`Constructive: ${proof.constructive ? 'Yes' : 'No (uses RAA)'}`);
    lines.push('');
  }

  // Print the proof tree
  const treeStr = printNDTree(proof.tree, options);
  lines.push(treeStr);

  return lines.join('\n');
}

/**
 * Print a proof tree node as an ASCII tree
 */
export function printNDTree(
  node: NDProofNode,
  options: NDPrintOptions = {}
): string {
  const { style = 'unicode', showSequents = false } = options;

  // Convert ND proof tree to TreeNode for rendering
  function toTreeNode(n: NDProofNode): TreeNode<string> {
    let label: string;

    if (showSequents) {
      label = `${printSequent(n.sequent, style)}  [${n.rule}]`;
    } else {
      const conclusion = printFormula(n.sequent.conclusion, style);
      label = `${conclusion}  [${n.rule}]`;
    }

    if (n.discharged) {
      const disc = printFormula(n.discharged, style);
      label += ` (discharge: ${disc})`;
    }

    if (n.annotation) {
      label += ` — ${n.annotation}`;
    }

    if (n.premises.length === 0) {
      return { label };
    }

    return {
      label,
      children: n.premises.map(toTreeNode),
    };
  }

  const tree = toTreeNode(node);
  return renderTree(tree, {
    chars: style === 'ascii' ? ASCII_CHARS : undefined,
  });
}

/**
 * Print a proof in linear format (more traditional)
 */
export function printNDLinear(
  proof: NDProof,
  options: NDPrintOptions = {}
): string {
  const { style = 'unicode', showSequents = true } = options;

  const lines: string[] = [];
  let lineNum = 1;
  const lineMap = new Map<NDProofNode, number>();

  // Traverse proof tree in post-order (premises before conclusions)
  function visit(node: NDProofNode): void {
    // Visit premises first
    for (const p of node.premises) {
      visit(p);
    }

    // Record this node
    lineMap.set(node, lineNum);

    // Format the line
    const premiseNums = node.premises.map(p => lineMap.get(p) || '?').join(', ');

    let line = `${lineNum}. `;

    if (showSequents) {
      line += printSequent(node.sequent, style);
    } else {
      line += printFormula(node.sequent.conclusion, style);
    }

    line += `  [${node.rule}`;
    if (premiseNums) {
      line += `: ${premiseNums}`;
    }
    line += ']';

    if (node.discharged) {
      const disc = printFormula(node.discharged, style);
      line += ` (discharge ${disc})`;
    }

    lines.push(line);
    lineNum++;
  }

  lines.push('Natural Deduction Proof (Linear Format)');
  lines.push('═'.repeat(45));
  lines.push(`Goal: ${printFormula(proof.goal, style)}`);
  lines.push(`Constructive: ${proof.constructive ? 'Yes' : 'No'}`);
  lines.push('─'.repeat(45));

  visit(proof.tree);

  lines.push('─'.repeat(45));
  lines.push(`∴ ${printFormula(proof.goal, style)}`);

  return lines.join('\n');
}

/**
 * Print a proof in Fitch-style format (boxed subproofs)
 */
export function printNDFitch(
  proof: NDProof,
  options: NDPrintOptions = {}
): string {
  const { style = 'unicode' } = options;

  const lines: string[] = [];
  let lineNum = 1;
  let depth = 0;
  const lineMap = new Map<NDProofNode, number>();

  // Track which assumptions open subproofs
  const subproofStack: Formula[] = [];

  function indent(): string {
    return '│ '.repeat(depth);
  }

  function visit(node: NDProofNode): void {
    // Handle subproof opening
    if (node.rule === '→I' || node.rule === '¬I' || node.rule === 'RAA') {
      // This node has a subproof for the discharged assumption
      const discharged = node.discharged;
      if (discharged && node.premises.length > 0) {
        // Start subproof
        lines.push(`${indent()}┌─ assume: ${printFormula(discharged, style)}`);
        subproofStack.push(discharged);
        depth++;

        // Visit the subproof
        visit(node.premises[0]!);

        // Close subproof
        depth--;
        subproofStack.pop();
        lines.push(`${indent()}└─`);
      }
    } else {
      // Visit premises first (for rules that don't create subproofs)
      for (const p of node.premises) {
        visit(p);
      }
    }

    // Record this line
    lineMap.set(node, lineNum);

    // Format based on rule
    const conclusion = printFormula(node.sequent.conclusion, style);
    const premiseNums = node.premises
      .filter(p => lineMap.has(p))
      .map(p => lineMap.get(p))
      .join(', ');

    let justification = node.rule;
    if (premiseNums && node.rule !== '→I' && node.rule !== '¬I' && node.rule !== 'RAA') {
      justification += ` ${premiseNums}`;
    }

    if (node.rule === 'assumption') {
      lines.push(`${indent()}${lineNum}. ${conclusion}  [assumption]`);
    } else {
      lines.push(`${indent()}${lineNum}. ${conclusion}  [${justification}]`);
    }

    lineNum++;
  }

  lines.push('Natural Deduction Proof (Fitch Style)');
  lines.push('═'.repeat(45));
  lines.push(`Goal: ${printFormula(proof.goal, style)}`);
  lines.push(`Constructive: ${proof.constructive ? 'Yes' : 'No'}`);
  lines.push('─'.repeat(45));

  visit(proof.tree);

  lines.push('─'.repeat(45));
  lines.push(`∴ ${printFormula(proof.goal, style)}`);

  return lines.join('\n');
}
