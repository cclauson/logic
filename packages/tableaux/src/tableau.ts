/**
 * Tableau Tree Structure
 *
 * A tableau is built as a tree of signed formulas, where:
 * - The root is the initial assumption (typically F(goal) for proving goal)
 * - Each node may have been derived from parent nodes via a rule
 * - Branches split when β-rules are applied
 * - A branch closes when it contains a contradiction (T(φ) and F(φ))
 */

import { SignedFormula, contradicts, printSigned } from './signed';

/**
 * Source of a tableau node - either an assumption or derived via rule
 */
export type NodeSource =
  | { kind: 'assumption' }
  | { kind: 'rule'; rule: string; from: number[] };

/**
 * A node in the tableau
 */
export interface TableauNode {
  id: number;
  signedFormula: SignedFormula;
  source: NodeSource;
}

/**
 * Information about a closed branch
 */
export interface ClosureInfo {
  nodeId1: number;
  nodeId2: number;
}

/**
 * A branch is a list of node IDs representing a path
 */
export type Branch = number[];

/**
 * The complete tableau structure
 *
 * Uses a simple model: store nodes and branches separately.
 * Branches are maintained explicitly during proof search.
 */
export class Tableau {
  private nodes: Map<number, TableauNode> = new Map();
  private nextId = 0;
  private _branches: Branch[] = [];
  private closures: Map<number, ClosureInfo> = new Map(); // branch index -> closure info

  /**
   * Add a node to the tableau
   */
  addNode(sf: SignedFormula, source: NodeSource): number {
    const id = this.nextId++;
    this.nodes.set(id, { id, signedFormula: sf, source });
    return id;
  }

  /**
   * Add assumption and initialize first branch
   */
  addAssumption(sf: SignedFormula): number {
    const id = this.addNode(sf, { kind: 'assumption' });
    this._branches = [[id]];
    return id;
  }

  /**
   * Get a node by ID
   */
  getNode(id: number): TableauNode | undefined {
    return this.nodes.get(id);
  }

  /**
   * Get all nodes
   */
  getAllNodes(): TableauNode[] {
    return Array.from(this.nodes.values()).sort((a, b) => a.id - b.id);
  }

  /**
   * Get all branches
   */
  getBranches(): Branch[] {
    return this._branches;
  }

  /**
   * Set branches (used by prover)
   */
  setBranches(branches: Branch[]): void {
    this._branches = branches;
  }

  /**
   * Record that a branch is closed
   */
  markClosed(branchIndex: number, info: ClosureInfo): void {
    this.closures.set(branchIndex, info);
  }

  /**
   * Check if a specific branch is closed
   */
  isBranchClosed(branchIndex: number): ClosureInfo | null {
    return this.closures.get(branchIndex) ?? null;
  }

  /**
   * Check if a branch contains a contradiction
   */
  findContradiction(branch: Branch): ClosureInfo | null {
    const formulas: { id: number; sf: SignedFormula }[] = [];

    for (const nodeId of branch) {
      const node = this.nodes.get(nodeId);
      if (!node) continue;

      for (const prev of formulas) {
        if (contradicts(node.signedFormula, prev.sf)) {
          return { nodeId1: prev.id, nodeId2: node.id };
        }
      }
      formulas.push({ id: nodeId, sf: node.signedFormula });
    }

    return null;
  }

  /**
   * Check if the entire tableau is closed
   */
  isClosed(): boolean {
    if (this._branches.length === 0) return false;

    for (let i = 0; i < this._branches.length; i++) {
      // Check cached closure or compute
      if (!this.closures.has(i)) {
        const closure = this.findContradiction(this._branches[i]!);
        if (closure) {
          this.closures.set(i, closure);
        }
      }

      if (!this.closures.has(i)) {
        return false; // This branch is open
      }
    }

    return true;
  }

  /**
   * Get number of open branches
   */
  openBranchCount(): number {
    let count = 0;
    for (let i = 0; i < this._branches.length; i++) {
      if (!this.closures.has(i)) {
        const closure = this.findContradiction(this._branches[i]!);
        if (!closure) count++;
      }
    }
    return count;
  }

  /**
   * Debug string
   */
  toString(): string {
    const lines: string[] = [];
    for (const node of this.getAllNodes()) {
      const sourceStr =
        node.source.kind === 'assumption'
          ? 'assumption'
          : `${node.source.rule} from [${node.source.from.join(', ')}]`;
      lines.push(`${node.id}: ${printSigned(node.signedFormula)} [${sourceStr}]`);
    }
    return lines.join('\n');
  }
}
