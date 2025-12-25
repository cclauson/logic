/**
 * Gentzen-Style Proof Renderer
 *
 * Renders natural deduction proofs in traditional Gentzen format:
 * - Premises appear ABOVE the conclusion
 * - Horizontal inference line separates premises from conclusion
 * - Rule name appears to the right of the inference line
 *
 * Example:
 *         [P]¹
 *       ────── →I¹
 *       P → P
 */

import { Formula, print as printFormula } from '@ceclauson/logic-core';
import { NDProofNode, Sequent } from './natural-deduction';

export interface GentzenOptions {
  /** Style for formula printing */
  style?: 'unicode' | 'ascii';
  /** Show full sequents (Γ ⊢ A) or just conclusions */
  showSequents?: boolean;
  /** Minimum line width */
  minLineWidth?: number;
  /** Show discharge markers ([A]¹ style) */
  showDischargeMarkers?: boolean;
}

/**
 * Internal layout node for Gentzen rendering
 */
interface GentzenLayout {
  /** The text content (conclusion) */
  content: string;
  /** Width of content */
  contentWidth: number;
  /** The rule annotation (e.g., "→I") */
  rule: string;
  /** Discharged assumption annotation (e.g., "¹") */
  discharge?: string;
  /** Total width of this subtree */
  width: number;
  /** Height of this subtree (in lines) */
  height: number;
  /** Premise layouts (children in proof tree) */
  premises: GentzenLayout[];
  /** X position for rendering */
  x: number;
}

/**
 * Render a natural deduction proof in Gentzen style
 */
export function renderGentzen(
  proof: NDProofNode,
  options: GentzenOptions = {}
): string {
  const { style = 'unicode', showSequents = false, minLineWidth = 3, showDischargeMarkers = false } = options;

  if (showDischargeMarkers) {
    return renderGentzenWithMarkers(proof, options);
  }

  // Build layout tree
  const layout = buildLayout(proof, style, showSequents, minLineWidth);

  // Compute positions
  computePositions(layout, 0);

  // Render to grid
  return renderToString(layout);
}

/**
 * Build the layout tree from a proof
 */
function buildLayout(
  node: NDProofNode,
  style: 'unicode' | 'ascii',
  showSequents: boolean,
  minLineWidth: number
): GentzenLayout {
  // Get content string
  const content = showSequents
    ? formatSequent(node.sequent, style)
    : printFormula(node.sequent.conclusion, style);

  const contentWidth = content.length;

  // Get rule annotation
  const rule = node.rule;
  const discharge = node.discharged
    ? formatDischarge(node.discharged, style)
    : undefined;

  // Recursively build premise layouts
  const premises = node.premises.map(p =>
    buildLayout(p, style, showSequents, minLineWidth)
  );

  // Compute dimensions
  let width: number;
  let height: number;

  if (premises.length === 0) {
    // Leaf (assumption): just the content
    width = contentWidth;
    height = 1;
  } else {
    // Compute total premises width (with spacing)
    const spacing = 3;
    const premisesWidth = premises.reduce((sum, p) => sum + p.width, 0)
      + spacing * (premises.length - 1);

    // Width is max of: premises, content, or minimum line width
    const lineWidth = Math.max(
      premisesWidth,
      contentWidth + (rule ? rule.length + 2 : 0),
      minLineWidth
    );
    width = Math.max(lineWidth, premisesWidth, contentWidth);

    // Height is premises height + 2 (for line and conclusion)
    const maxPremiseHeight = Math.max(...premises.map(p => p.height));
    height = maxPremiseHeight + 2;
  }

  return {
    content,
    contentWidth,
    rule,
    discharge,
    width,
    height,
    premises,
    x: 0,
  };
}

/**
 * Compute x positions for layout nodes
 */
function computePositions(node: GentzenLayout, left: number): void {
  if (node.premises.length === 0) {
    // Leaf: center in width
    node.x = left + Math.floor(node.width / 2);
    return;
  }

  const spacing = 3;

  // Compute total premises width
  const premisesWidth = node.premises.reduce((sum, p) => sum + p.width, 0)
    + spacing * (node.premises.length - 1);

  // Center premises under node width
  let premiseLeft = left + Math.floor((node.width - premisesWidth) / 2);
  premiseLeft = Math.max(left, premiseLeft);

  // Position each premise
  for (const premise of node.premises) {
    computePositions(premise, premiseLeft);
    premiseLeft += premise.width + spacing;
  }

  // Center this node under its premises
  if (node.premises.length > 0) {
    const first = node.premises[0]!;
    const last = node.premises[node.premises.length - 1]!;
    node.x = Math.floor((first.x + last.x) / 2);
  } else {
    node.x = left + Math.floor(node.width / 2);
  }
}

/**
 * Render layout to string (bottom-up)
 */
function renderToString(root: GentzenLayout): string {
  // Find dimensions
  const { width, height, minX } = getDimensions(root);

  // Create grid
  const grid: string[][] = Array.from({ length: height }, () =>
    Array.from({ length: width + 10 }, () => ' ')
  );

  // Render nodes (bottom-up: root at bottom)
  renderNode(grid, root, height - 1, -minX);

  // Convert grid to string
  return grid
    .map(row => row.join('').trimEnd())
    .join('\n')
    .trimEnd();
}

/**
 * Get dimensions of the layout
 */
function getDimensions(root: GentzenLayout): { width: number; height: number; minX: number } {
  let minX = root.x - Math.floor(root.contentWidth / 2);
  let maxX = root.x + Math.ceil(root.contentWidth / 2);

  function traverse(node: GentzenLayout): void {
    const left = node.x - Math.floor(node.contentWidth / 2);
    const right = node.x + Math.ceil(node.contentWidth / 2);
    minX = Math.min(minX, left);
    maxX = Math.max(maxX, right);
    for (const premise of node.premises) {
      traverse(premise);
    }
  }

  traverse(root);

  return {
    width: maxX - minX + 1,
    height: root.height,
    minX,
  };
}

/**
 * Render a node and its premises
 */
function renderNode(
  grid: string[][],
  node: GentzenLayout,
  bottomY: number,
  xOffset: number
): void {
  const x = node.x + xOffset;

  if (node.premises.length === 0) {
    // Leaf: just write content
    writeCenter(grid, x, bottomY, node.content);
    return;
  }

  // Write conclusion at bottom
  writeCenter(grid, x, bottomY, node.content);

  // Draw inference line above conclusion
  const lineY = bottomY - 1;
  const lineHalfWidth = Math.floor(Math.max(
    node.contentWidth,
    ...node.premises.map(p => p.contentWidth)
  ) / 2) + 1;

  for (let i = -lineHalfWidth; i <= lineHalfWidth; i++) {
    setChar(grid, x + i, lineY, '─');
  }

  // Write rule name after the line
  if (node.rule) {
    const ruleText = ` ${node.rule}`;
    if (node.discharge) {
      writeAt(grid, x + lineHalfWidth + 1, lineY, ruleText);
    } else {
      writeAt(grid, x + lineHalfWidth + 1, lineY, ruleText);
    }
  }

  // Render premises above the line
  const premiseY = lineY - 1;
  for (const premise of node.premises) {
    renderNode(grid, premise, premiseY, xOffset);
  }
}

/**
 * Write text centered at x position
 */
function writeCenter(grid: string[][], x: number, y: number, text: string): void {
  const startX = x - Math.floor(text.length / 2);
  for (let i = 0; i < text.length; i++) {
    setChar(grid, startX + i, y, text[i]!);
  }
}

/**
 * Write text starting at x position
 */
function writeAt(grid: string[][], x: number, y: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    setChar(grid, x + i, y, text[i]!);
  }
}

/**
 * Set a character in the grid
 */
function setChar(grid: string[][], x: number, y: number, char: string): void {
  if (y >= 0 && y < grid.length && x >= 0 && x < grid[y]!.length) {
    grid[y]![x] = char;
  }
}

/**
 * Format a sequent as string
 */
function formatSequent(seq: Sequent, style: 'unicode' | 'ascii'): string {
  const turnstile = style === 'unicode' ? '⊢' : '|-';
  const assumptions = seq.assumptions.map(f => printFormula(f, style)).join(', ');
  const conclusion = printFormula(seq.conclusion, style);

  if (assumptions.length === 0) {
    return conclusion;
  }
  return `${assumptions} ${turnstile} ${conclusion}`;
}

/**
 * Format discharge annotation
 */
function formatDischarge(formula: Formula, style: 'unicode' | 'ascii'): string {
  return `[${printFormula(formula, style)}]`;
}

/**
 * Render proof with assumption markers
 */
export function renderGentzenWithMarkers(
  proof: NDProofNode,
  options: GentzenOptions = {}
): string {
  const { style = 'unicode' } = options;

  // Collect all discharged assumptions and assign numbers
  const dischargeMap = new Map<string, number>();
  let dischargeNum = 1;

  function collectDischarges(node: NDProofNode): void {
    if (node.discharged) {
      const key = printFormula(node.discharged, style);
      if (!dischargeMap.has(key)) {
        dischargeMap.set(key, dischargeNum++);
      }
    }
    for (const premise of node.premises) {
      collectDischarges(premise);
    }
  }
  collectDischarges(proof);

  // Build layout with discharge markers
  const layout = buildLayoutWithMarkers(proof, style, dischargeMap);
  computePositions(layout, 0);
  return renderToString(layout);
}

/**
 * Build layout with discharge markers (superscript numbers)
 */
function buildLayoutWithMarkers(
  node: NDProofNode,
  style: 'unicode' | 'ascii',
  dischargeMap: Map<string, number>
): GentzenLayout {
  const conclusion = printFormula(node.sequent.conclusion, style);

  // Check if this is a discharged assumption
  let content = conclusion;
  const premises = node.premises.map(p =>
    buildLayoutWithMarkers(p, style, dischargeMap)
  );

  // Check if this conclusion matches any discharged assumption
  if (node.rule === 'assumption') {
    const marker = dischargeMap.get(conclusion);
    if (marker !== undefined) {
      // Mark this assumption with brackets and superscript
      const superscript = toSuperscript(marker);
      content = `[${conclusion}]${superscript}`;
    }
  }

  // Build rule annotation with discharge marker
  let rule: string = node.rule;
  if (node.discharged) {
    const key = printFormula(node.discharged, style);
    const marker = dischargeMap.get(key);
    if (marker !== undefined) {
      rule = `${node.rule}${toSuperscript(marker)}`;
    }
  }

  const contentWidth = content.length;
  const minLineWidth = 3;

  let width: number;
  let height: number;

  if (premises.length === 0) {
    width = contentWidth;
    height = 1;
  } else {
    const spacing = 3;
    const premisesWidth = premises.reduce((sum, p) => sum + p.width, 0)
      + spacing * (premises.length - 1);
    const lineWidth = Math.max(premisesWidth, contentWidth + rule.length + 2, minLineWidth);
    width = Math.max(lineWidth, premisesWidth, contentWidth);
    const maxPremiseHeight = Math.max(...premises.map(p => p.height));
    height = maxPremiseHeight + 2;
  }

  return {
    content,
    contentWidth,
    rule,
    discharge: node.discharged ? printFormula(node.discharged, style) : undefined,
    width,
    height,
    premises,
    x: 0,
  };
}

/**
 * Convert number to superscript
 */
function toSuperscript(n: number): string {
  const superscripts = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  return String(n)
    .split('')
    .map(d => superscripts[parseInt(d)] || d)
    .join('');
}
