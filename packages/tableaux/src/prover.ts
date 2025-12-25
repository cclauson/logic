/**
 * Tableaux Prover
 *
 * Implements proof search using the semantic tableaux method.
 * Supports both propositional and first-order logic.
 */

import { Formula, Term, Theory, print, constant } from '@ceclauson/logic-core';
import { SignedFormula, T, F } from './signed';
import { applyRule, isLiteral, instantiateQuantifier } from './rules';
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
  /** Maximum gamma rule applications per formula (default: 3) */
  maxGammaApplications?: number;
}

const DEFAULT_MAX_STEPS = 1000;
const DEFAULT_MAX_GAMMA = 3;

/**
 * State for tracking FOL-specific information during proof search
 */
interface FOLState {
  /** Counter for generating fresh constants */
  freshConstantCounter: number;
  /** Ground terms available for gamma instantiation, per branch */
  branchTerms: Map<number, Set<string>>;
  /** Track gamma applications: nodeId -> Set of terms already used */
  gammaApplications: Map<number, Set<string>>;
}

/**
 * Generate a fresh constant name
 */
function freshConstant(state: FOLState): Term {
  const name = `c${state.freshConstantCounter}`;
  state.freshConstantCounter++;
  return constant(name);
}

/**
 * Collect all ground terms from a formula.
 * Includes free variables (treated as constants) and actual constants.
 */
function collectTerms(formula: Formula): Set<string> {
  const terms = new Set<string>();
  const boundVars = new Set<string>();

  function visitTerm(term: Term): void {
    if (term.type === 'variable') {
      // Free variables (not bound by any quantifier) can be treated as constants
      if (!boundVars.has(term.name)) {
        terms.add(term.name);
      }
      return;
    }
    if (term.type === 'functionApp') {
      // Check if it's a constant (no args) or ground function application
      if (term.args.length === 0) {
        terms.add(term.name);
      }
      // Recursively collect from args
      for (const arg of term.args) {
        visitTerm(arg);
      }
    }
  }

  function visit(f: Formula): void {
    switch (f.type) {
      case 'predicate':
        for (const arg of f.args) visitTerm(arg);
        break;
      case 'equality':
        visitTerm(f.left);
        visitTerm(f.right);
        break;
      case 'negation':
        visit(f.formula);
        break;
      case 'conjunction':
      case 'disjunction':
      case 'implication':
      case 'biconditional':
        visit(f.left);
        visit(f.right);
        break;
      case 'universal':
      case 'existential':
        // Track bound variable, visit body, then remove
        boundVars.add(f.variable.name);
        visit(f.formula);
        boundVars.delete(f.variable.name);
        break;
    }
  }

  visit(formula);
  return terms;
}

/**
 * Get all ground terms available on a branch
 */
function getBranchTerms(tableau: Tableau, branch: Branch, _state: FOLState): Term[] {
  const termStrings = new Set<string>();

  // Collect terms from all formulas on the branch
  for (const nodeId of branch) {
    const node = tableau.getNode(nodeId);
    if (node) {
      const terms = collectTerms(node.signedFormula.formula);
      for (const t of terms) {
        termStrings.add(t);
      }
    }
  }

  // If no terms found, add a default constant
  if (termStrings.size === 0) {
    termStrings.add('a');
  }

  // Convert to Term objects
  return Array.from(termStrings).map(name => constant(name));
}

/**
 * Prove that a formula is a tautology
 */
export function prove(formula: Formula, config: ProverConfig = {}): ProofResult {
  const { maxSteps = DEFAULT_MAX_STEPS, maxGammaApplications = DEFAULT_MAX_GAMMA, theory } = config;

  const tableau = new Tableau();
  tableau.addAssumption(F(formula));

  const folState: FOLState = {
    freshConstantCounter: 0,
    branchTerms: new Map(),
    gammaApplications: new Map(),
  };

  runTableau(tableau, maxSteps, maxGammaApplications, theory, folState);

  return { proved: tableau.isClosed(), tableau };
}

/**
 * Check if a formula is satisfiable
 */
export function satisfiable(formula: Formula, config: ProverConfig = {}): SatisfiabilityResult {
  const { maxSteps = DEFAULT_MAX_STEPS, maxGammaApplications = DEFAULT_MAX_GAMMA, theory } = config;

  const tableau = new Tableau();
  tableau.addAssumption(T(formula));

  const folState: FOLState = {
    freshConstantCounter: 0,
    branchTerms: new Map(),
    gammaApplications: new Map(),
  };

  runTableau(tableau, maxSteps, maxGammaApplications, theory, folState);

  const branches = tableau.getBranches();
  const openBranch = branches.find(b => !tableau.findContradiction(b));

  return { satisfiable: !!openBranch, tableau, openBranch };
}

/**
 * Run the tableaux algorithm using a simple recursive approach
 */
function runTableau(
  tableau: Tableau,
  maxSteps: number,
  maxGamma: number,
  theory: Theory | undefined,
  folState: FOLState
): void {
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
      const unexpanded = findUnexpanded(tableau, branch, theory, folState, maxGamma);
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

      } else if (result.type === 'delta') {
        // Delta rule: instantiate with fresh constant
        const freshTerm = freshConstant(folState);
        const instantiated = instantiateQuantifier(result, freshTerm);
        const newId = tableau.addNode(instantiated, { kind: 'rule', rule: result.rule, from: [nodeId] });

        // Update all branches containing this node
        const newBranches = branches.map(b => {
          if (b.includes(nodeId)) {
            return [...b, newId];
          }
          return b;
        });
        tableau.setBranches(newBranches);

      } else if (result.type === 'gamma') {
        // Gamma rule: instantiate with available terms
        const availableTerms = getBranchTerms(tableau, branch, folState);
        const usedTerms = folState.gammaApplications.get(nodeId) || new Set<string>();

        // Find a term we haven't used yet
        let termToUse: Term | null = null;
        for (const term of availableTerms) {
          const termStr = print({ type: 'predicate', name: (term as any).name, args: [] }).replace(/\(\)$/, '');
          if (!usedTerms.has(termStr)) {
            termToUse = term;
            usedTerms.add(termStr);
            break;
          }
        }

        if (termToUse) {
          folState.gammaApplications.set(nodeId, usedTerms);

          const instantiated = instantiateQuantifier(result, termToUse);
          const newId = tableau.addNode(instantiated, { kind: 'rule', rule: result.rule, from: [nodeId] });

          // Update all branches containing this node
          const newBranches = branches.map(b => {
            if (b.includes(nodeId)) {
              return [...b, newId];
            }
            return b;
          });
          tableau.setBranches(newBranches);
        }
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
  theory: Theory | undefined,
  folState: FOLState,
  maxGamma: number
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
    } else if (result.type === 'delta') {
      // For delta, check if any instantiation exists on the branch
      // Delta rules are applied exactly once with a fresh constant
      const hasChild = branch.some(id => {
        const n = tableau.getNode(id);
        return n && n.source.kind === 'rule' && n.source.from.includes(nodeId);
      });
      if (!hasChild) {
        return { nodeId, node };
      }
    } else if (result.type === 'gamma') {
      // For gamma, check if we can still instantiate with more terms
      const usedTerms = folState.gammaApplications.get(nodeId) || new Set<string>();
      const availableTerms = getBranchTerms(tableau, branch, folState);

      // Check if there's an unused term and we haven't hit maxGamma
      if (usedTerms.size < maxGamma) {
        const hasUnusedTerm = availableTerms.some(term => {
          const termStr = print({ type: 'predicate', name: (term as any).name, args: [] }).replace(/\(\)$/, '');
          return !usedTerms.has(termStr);
        });
        if (hasUnusedTerm) {
          return { nodeId, node };
        }
      }
    }
  }

  return null;
}

function formulasEqual(a: SignedFormula, b: SignedFormula): boolean {
  return a.sign === b.sign && print(a.formula) === print(b.formula);
}
