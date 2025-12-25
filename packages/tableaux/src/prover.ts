/**
 * Tableaux Prover
 *
 * Implements proof search using the semantic tableaux method.
 */

import { Formula, Theory, print } from '@ceclauson/logic-core';
import { SignedFormula, T, F } from './signed';
import { applyRule, isLiteral } from './rules';
import { Tableau, Branch } from './tableau';

export interface ProofResult {
  proved: boolean;
  tableau: Tableau;
}

export interface SatisfiabilityResult {
  satisfiable: boolean;
  tableau: Tableau;
  openBranch?: Branch;
}

export interface ProverConfig {
  maxSteps?: number;
  theory?: Theory;
}

const DEFAULT_MAX_STEPS = 1000;

/**
 * Prove that a formula is a tautology
 */
export function prove(formula: Formula, config: ProverConfig = {}): ProofResult {
  const { maxSteps = DEFAULT_MAX_STEPS, theory } = config;

  const tableau = new Tableau();
  tableau.addAssumption(F(formula));
  runTableau(tableau, maxSteps, theory);

  return { proved: tableau.isClosed(), tableau };
}

/**
 * Check if a formula is satisfiable
 */
export function satisfiable(formula: Formula, config: ProverConfig = {}): SatisfiabilityResult {
  const { maxSteps = DEFAULT_MAX_STEPS, theory } = config;

  const tableau = new Tableau();
  tableau.addAssumption(T(formula));
  runTableau(tableau, maxSteps, theory);

  const branches = tableau.getBranches();
  const openBranch = branches.find(b => !tableau.findContradiction(b));

  return { satisfiable: !!openBranch, tableau, openBranch };
}

/**
 * Run the tableaux algorithm using a simple recursive approach
 */
function runTableau(tableau: Tableau, maxSteps: number, theory?: Theory): void {
  let steps = 0;

  // Process until all branches are either closed or fully expanded
  while (steps < maxSteps) {
    const branches = tableau.getBranches();
    let madeProgress = false;

    // Find the first open branch with unexpanded formulas
    for (let bi = 0; bi < branches.length; bi++) {
      const branch = branches[bi]!;

      // Skip closed branches
      if (tableau.findContradiction(branch)) {
        continue;
      }

      // Find first unexpanded non-literal
      const unexpanded = findUnexpanded(tableau, branch, theory);
      if (!unexpanded) continue;

      const { nodeId, node } = unexpanded;
      const result = applyRule(node.signedFormula, theory);
      steps++;
      madeProgress = true;

      if (result.type === 'expand') {
        // Expansion of derived form - add the expanded formula to this branch
        const newId = tableau.addNode(result.result, { kind: 'rule', rule: 'expand', from: [nodeId] });

        // Update all branches containing this node
        const newBranches = branches.map(b => {
          if (b.includes(nodeId)) {
            return [...b, newId];
          }
          return b;
        });
        tableau.setBranches(newBranches);

      } else if (result.type === 'alpha') {
        // Add results to this branch
        const newIds = result.results.map(sf =>
          tableau.addNode(sf, { kind: 'rule', rule: result.rule, from: [nodeId] })
        );

        // Update all branches containing this node
        const newBranches = branches.map(b => {
          if (b.includes(nodeId)) {
            return [...b, ...newIds];
          }
          return b;
        });
        tableau.setBranches(newBranches);

      } else if (result.type === 'beta') {
        // Split this branch
        const newBranches: Branch[] = [];

        for (let i = 0; i < branches.length; i++) {
          if (i === bi) {
            // Replace this branch with split branches
            for (const branchFormulas of result.branches) {
              const newIds = branchFormulas.map(sf =>
                tableau.addNode(sf, { kind: 'rule', rule: result.rule, from: [nodeId] })
              );
              newBranches.push([...branch, ...newIds]);
            }
          } else {
            newBranches.push(branches[i]!);
          }
        }
        tableau.setBranches(newBranches);
      }

      break; // Restart from beginning after any change
    }

    if (!madeProgress) break;
  }
}

/**
 * Check if a formula has been expanded on this branch
 * A formula is "expanded" if all its rule-derived children are on the branch
 */
function findUnexpanded(
  tableau: Tableau,
  branch: Branch,
  theory?: Theory
): { nodeId: number; node: ReturnType<Tableau['getNode']> & {} } | null {
  for (const nodeId of branch) {
    const node = tableau.getNode(nodeId);
    if (!node) continue;
    if (isLiteral(node.signedFormula, theory)) continue;

    // Check if this node has been expanded (has children on this branch)
    const result = applyRule(node.signedFormula, theory);

    if (result.type === 'expand') {
      // For expand, check if the expanded formula is on the branch
      const isPresent = branch.some(id => {
        const n = tableau.getNode(id);
        return n && formulasEqual(n.signedFormula, result.result);
      });
      if (!isPresent) {
        return { nodeId, node };
      }
    } else if (result.type === 'alpha') {
      // For alpha, all results should be on the branch
      const allPresent = result.results.every(sf =>
        branch.some(id => {
          const n = tableau.getNode(id);
          return n && formulasEqual(n.signedFormula, sf);
        })
      );
      if (!allPresent) {
        return { nodeId, node };
      }
    } else if (result.type === 'beta') {
      // For beta, at least one complete branch should be present
      const anyBranchPresent = result.branches.some(branchFormulas =>
        branchFormulas.every(sf =>
          branch.some(id => {
            const n = tableau.getNode(id);
            return n && formulasEqual(n.signedFormula, sf);
          })
        )
      );
      if (!anyBranchPresent) {
        return { nodeId, node };
      }
    }
  }

  return null;
}

function formulasEqual(a: SignedFormula, b: SignedFormula): boolean {
  return a.sign === b.sign && print(a.formula) === print(b.formula);
}
