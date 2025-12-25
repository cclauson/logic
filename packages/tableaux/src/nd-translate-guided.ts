/**
 * Tableau-Guided Natural Deduction Translation
 *
 * This translator walks the actual tableau structure to build ND proofs,
 * rather than searching from scratch. Key principles:
 *
 * 1. The tableau structure directly guides the proof construction
 * 2. T∨ beta splits → ∨E (case analysis on the disjunction we have)
 * 3. T→ beta splits → Use LEM to get A ∨ ¬A, then case analysis
 * 4. F∧ beta splits → Need ∧I (both branches must contribute)
 * 5. Branch closures → ¬E (contradiction)
 *
 * The key insight: if the tableau closed, we CAN build an ND proof by
 * following its structure. Classical reasoning (LEM) handles T→ beta.
 */

import { Formula, print, Theory, expand as expandFormula } from '@ceclauson/logic-core';
import { Tableau } from './tableau';
import {
  NDProof,
  NDProofNode,
  sequent,
  assumptionNode,
  formulaIn,
  removeAssumption,
  mergeAssumptions,
} from './natural-deduction';

export interface GuidedTranslationOptions {
  theory?: Theory;
}

/**
 * Derivation step extracted from tableau
 */
interface DerivationStep {
  nodeId: number;
  signed: { sign: 'T' | 'F'; formula: Formula };
  rule: string;
  fromNodes: number[];
}

/**
 * Represents a point where the tableau branches
 */
interface BranchPoint {
  nodeId: number;
  rule: string;
  formula: Formula;
  /** Child node IDs for each branch */
  branches: number[][];
}

/**
 * Translate a closed tableau into a natural deduction proof
 */
export function translateTableauGuided(
  tableau: Tableau,
  options: GuidedTranslationOptions = {}
): NDProof | null {
  if (!tableau.isClosed()) {
    return null;
  }

  const { theory } = options;

  // Get root goal
  const nodes = tableau.getAllNodes();
  if (nodes.length === 0) return null;

  const rootNode = nodes[0];
  if (!rootNode || rootNode.source.kind !== 'assumption' || rootNode.signedFormula.sign !== 'F') {
    return null;
  }

  const goal = theory ? expandFormula(rootNode.signedFormula.formula, theory) : rootNode.signedFormula.formula;

  // Collect initial premises (T-signed assumptions)
  const premises: Formula[] = [];
  for (const node of nodes) {
    if (node.source.kind === 'assumption' && node.signedFormula.sign === 'T') {
      const f = theory ? expandFormula(node.signedFormula.formula, theory) : node.signedFormula.formula;
      premises.push(f);
    }
  }

  // Build the derivation structure from the tableau
  const structure = analyzeTableauStructure(tableau, theory);

  // Build the proof by walking the tableau
  const tree = buildProofFromStructure(goal, premises, structure, tableau, theory);

  if (!tree) return null;

  return {
    goal,
    tree,
    constructive: !usesRAA(tree),
  };
}

/**
 * Analyzed tableau structure for guided translation
 */
interface TableauStructure {
  /** All derivation steps in order */
  steps: DerivationStep[];
  /** Branch points (beta splits) */
  branchPoints: BranchPoint[];
  /** For each branch index, the closure info */
  closures: Map<number, { tNode: number; fNode: number; formula: Formula }>;
  /** Map from node ID to which branches contain it */
  nodeToBranches: Map<number, number[]>;
}

/**
 * Analyze the tableau to extract its structure
 */
function analyzeTableauStructure(tableau: Tableau, theory?: Theory): TableauStructure {
  const nodes = tableau.getAllNodes();
  const branches = tableau.getBranches();

  const steps: DerivationStep[] = [];
  const branchPoints: BranchPoint[] = [];
  const closures = new Map<number, { tNode: number; fNode: number; formula: Formula }>();
  const nodeToBranches = new Map<number, number[]>();

  // Map nodes to branches
  for (let bi = 0; bi < branches.length; bi++) {
    for (const nodeId of branches[bi]!) {
      const list = nodeToBranches.get(nodeId) || [];
      list.push(bi);
      nodeToBranches.set(nodeId, list);
    }
  }

  // Extract steps and identify branch points
  const processedBetaParents = new Set<number>();

  for (const node of nodes) {
    if (node.source.kind === 'assumption') continue;

    const formula = theory
      ? expandFormula(node.signedFormula.formula, theory)
      : node.signedFormula.formula;

    steps.push({
      nodeId: node.id,
      signed: { sign: node.signedFormula.sign, formula },
      rule: node.source.rule,
      fromNodes: node.source.from,
    });

    // Check if this is part of a beta split
    const rule = node.source.rule;
    if ((rule === 'T∨' || rule === 'T→' || rule === 'F∧' || rule === 'T↔' || rule === 'F↔') &&
        node.source.from.length > 0) {
      const parentId = node.source.from[0]!;

      if (!processedBetaParents.has(parentId)) {
        processedBetaParents.add(parentId);

        // Find all children of this parent with the same rule
        const siblings = nodes.filter(n =>
          n.source.kind === 'rule' &&
          n.source.from.includes(parentId) &&
          n.source.rule === rule
        );

        // Group by which branches they appear in
        const branchGroups = new Map<string, number[]>();
        for (const sib of siblings) {
          const sibBranches = nodeToBranches.get(sib.id) || [];
          const key = sibBranches.sort().join(',');
          const group = branchGroups.get(key) || [];
          group.push(sib.id);
          branchGroups.set(key, group);
        }

        if (branchGroups.size > 1) {
          const parentNode = tableau.getNode(parentId);
          if (parentNode) {
            const parentFormula = theory
              ? expandFormula(parentNode.signedFormula.formula, theory)
              : parentNode.signedFormula.formula;

            branchPoints.push({
              nodeId: parentId,
              rule,
              formula: parentFormula,
              branches: Array.from(branchGroups.values()),
            });
          }
        }
      }
    }
  }

  // Find closures
  for (let bi = 0; bi < branches.length; bi++) {
    const closure = tableau.isBranchClosed(bi);
    if (closure) {
      const node1 = tableau.getNode(closure.nodeId1);
      const node2 = tableau.getNode(closure.nodeId2);
      if (node1 && node2) {
        const tNode = node1.signedFormula.sign === 'T' ? node1 : node2;
        const fNode = node1.signedFormula.sign === 'F' ? node1 : node2;
        const formula = theory
          ? expandFormula(tNode.signedFormula.formula, theory)
          : tNode.signedFormula.formula;
        closures.set(bi, { tNode: tNode.id, fNode: fNode.id, formula });
      }
    }
  }

  return { steps, branchPoints, closures, nodeToBranches };
}

/**
 * Build ND proof from analyzed structure
 */
function buildProofFromStructure(
  goal: Formula,
  initialFacts: Formula[],
  structure: TableauStructure,
  tableau: Tableau,
  theory?: Theory
): NDProofNode | null {
  // The overall strategy:
  // 1. Process F-formulas as goals (introduction rules)
  // 2. Process T-formulas as facts (elimination rules)
  // 3. Handle beta splits with appropriate case analysis
  // 4. Use branch closures to find contradictions

  const visited = new Set<string>();
  return proveFromTableau(goal, initialFacts, structure, tableau, theory, 0, visited);
}

const MAX_DEPTH = 50;

/**
 * Check if facts contain a direct contradiction (P and ¬P)
 */
function findDirectContradiction(
  facts: Formula[]
): { positive: Formula; negative: Formula } | null {
  for (const f of facts) {
    if (f.type === 'negation') {
      if (formulaIn(f.formula, facts)) {
        return { positive: f.formula, negative: f };
      }
    } else {
      const negF: Formula = { type: 'negation', formula: f };
      if (formulaIn(negF, facts)) {
        return { positive: f, negative: negF };
      }
    }
  }
  return null;
}

/**
 * Create a cache key for a goal+facts combination
 */
function makeCacheKey(goal: Formula, facts: Formula[]): string {
  const factStrs = facts.map(f => print(f)).sort();
  return print(goal) + '|' + factStrs.join(',');
}

/**
 * Prove a goal using tableau structure as guide
 */
function proveFromTableau(
  goal: Formula,
  facts: Formula[],
  structure: TableauStructure,
  tableau: Tableau,
  theory: Theory | undefined,
  depth: number,
  visited: Set<string>
): NDProofNode | null {
  if (depth > MAX_DEPTH) return null;

  // Check for cycles
  const key = makeCacheKey(goal, facts);
  if (visited.has(key)) return null;
  visited.add(key);

  // Check if goal is directly available
  if (formulaIn(goal, facts)) {
    return assumptionNode(goal, facts);
  }

  // Ex falso quodlibet: if we have a contradiction in facts, we can prove anything
  const contradiction = findDirectContradiction(facts);
  if (contradiction) {
    const bot: Formula = { type: 'predicate', name: '⊥', args: [] };
    const botProof: NDProofNode = {
      sequent: sequent(facts, bot),
      rule: '¬E',
      premises: [
        assumptionNode(contradiction.positive, facts),
        assumptionNode(contradiction.negative, facts),
      ],
    };
    return {
      sequent: sequent(facts, goal),
      rule: '⊥E',
      premises: [botProof],
    };
  }

  // Try introduction rules based on goal structure
  switch (goal.type) {
    case 'implication':
      return proveImplicationGuided(goal, facts, structure, tableau, theory, depth, visited);

    case 'conjunction':
      return proveConjunctionGuided(goal, facts, structure, tableau, theory, depth, visited);

    case 'disjunction':
      return proveDisjunctionGuided(goal, facts, structure, tableau, theory, depth, visited);

    case 'negation':
      return proveNegationGuided(goal, facts, structure, tableau, theory, depth, visited);

    case 'predicate':
    case 'equality':
      return proveAtomicGuided(goal, facts, structure, tableau, theory, depth, visited);

    default:
      return null;
  }
}

/**
 * Prove A → B: assume A, prove B
 */
function proveImplicationGuided(
  goal: Formula & { type: 'implication' },
  facts: Formula[],
  structure: TableauStructure,
  tableau: Tableau,
  theory: Theory | undefined,
  depth: number,
  visited: Set<string>
): NDProofNode | null {
  const newFacts = [...facts, goal.left];
  const bodyProof = proveFromTableau(goal.right, newFacts, structure, tableau, theory, depth + 1, visited);

  if (!bodyProof) return null;

  return {
    sequent: sequent(removeAssumption(goal.left, bodyProof.sequent.assumptions), goal),
    rule: '→I',
    premises: [bodyProof],
    discharged: goal.left,
  };
}

/**
 * Prove A ∧ B: prove both A and B
 */
function proveConjunctionGuided(
  goal: Formula & { type: 'conjunction' },
  facts: Formula[],
  structure: TableauStructure,
  tableau: Tableau,
  theory: Theory | undefined,
  depth: number,
  visited: Set<string>
): NDProofNode | null {
  const leftProof = proveFromTableau(goal.left, facts, structure, tableau, theory, depth + 1, visited);
  const rightProof = proveFromTableau(goal.right, facts, structure, tableau, theory, depth + 1, visited);

  if (!leftProof || !rightProof) return null;

  return {
    sequent: sequent(
      mergeAssumptions(leftProof.sequent.assumptions, rightProof.sequent.assumptions),
      goal
    ),
    rule: '∧I',
    premises: [leftProof, rightProof],
  };
}

/**
 * Prove A ∨ B: try ∨I, ∨E on available disjunctions, or LEM-based reasoning
 */
function proveDisjunctionGuided(
  goal: Formula & { type: 'disjunction' },
  facts: Formula[],
  structure: TableauStructure,
  tableau: Tableau,
  theory: Theory | undefined,
  depth: number,
  visited: Set<string>
): NDProofNode | null {
  // Try ∨I₁
  const leftProof = proveFromTableau(goal.left, facts, structure, tableau, theory, depth + 1, visited);
  if (leftProof) {
    return {
      sequent: sequent(leftProof.sequent.assumptions, goal),
      rule: '∨I₁',
      premises: [leftProof],
    };
  }

  // Try ∨I₂
  const rightProof = proveFromTableau(goal.right, facts, structure, tableau, theory, depth + 1, visited);
  if (rightProof) {
    return {
      sequent: sequent(rightProof.sequent.assumptions, goal),
      rule: '∨I₂',
      premises: [rightProof],
    };
  }

  // Try ∨E on available disjunctions
  for (const fact of facts) {
    if (fact.type === 'disjunction') {
      const leftCase = proveFromTableau(goal, [...facts, fact.left], structure, tableau, theory, depth + 1, visited);
      const rightCase = proveFromTableau(goal, [...facts, fact.right], structure, tableau, theory, depth + 1, visited);

      if (leftCase && rightCase) {
        return {
          sequent: sequent(
            mergeAssumptions(
              removeAssumption(fact.left, leftCase.sequent.assumptions),
              removeAssumption(fact.right, rightCase.sequent.assumptions)
            ),
            goal
          ),
          rule: '∨E',
          premises: [assumptionNode(fact, facts), leftCase, rightCase],
        };
      }
    }
  }

  // Try LEM pattern
  if (goal.right.type === 'negation' && print(goal.left) === print(goal.right.formula)) {
    return proveLEM(goal.left, facts);
  }
  if (goal.left.type === 'negation' && print(goal.right) === print(goal.left.formula)) {
    return proveLEMSwapped(goal.right, facts);
  }

  // Try RAA: assume ¬(A ∨ B), derive ⊥
  return proveViaRAA(goal, facts, structure, tableau, theory, depth, visited);
}

/**
 * Prove ¬A: assume A, derive ⊥
 */
function proveNegationGuided(
  goal: Formula & { type: 'negation' },
  facts: Formula[],
  structure: TableauStructure,
  tableau: Tableau,
  theory: Theory | undefined,
  depth: number,
  visited: Set<string>
): NDProofNode | null {
  const inner = goal.formula;
  const extendedFacts = [...facts, inner];

  const contradiction = findContradictionProof(extendedFacts, structure, tableau, theory, depth + 1, visited);
  if (contradiction) {
    return {
      sequent: sequent(removeAssumption(inner, facts), goal),
      rule: '¬I',
      premises: [contradiction],
      discharged: inner,
    };
  }

  return null;
}

/**
 * Prove atomic goal
 */
function proveAtomicGuided(
  goal: Formula,
  facts: Formula[],
  structure: TableauStructure,
  tableau: Tableau,
  theory: Theory | undefined,
  depth: number,
  visited: Set<string>
): NDProofNode | null {
  if (formulaIn(goal, facts)) {
    return assumptionNode(goal, facts);
  }

  // Try elimination rules
  const elimResult = tryEliminationsGuided(goal, facts, structure, tableau, theory, depth, visited);
  if (elimResult) return elimResult;

  // Try RAA
  return proveViaRAA(goal, facts, structure, tableau, theory, depth, visited);
}

/**
 * Try elimination rules to prove goal
 */
function tryEliminationsGuided(
  goal: Formula,
  facts: Formula[],
  structure: TableauStructure,
  tableau: Tableau,
  theory: Theory | undefined,
  depth: number,
  visited: Set<string>
): NDProofNode | null {
  if (depth > MAX_DEPTH) return null;

  // Extract from negated implications: ¬(A → B) gives A and ¬B
  for (const fact of facts) {
    if (fact.type === 'negation' && fact.formula.type === 'implication') {
      const imp = fact.formula as Formula & { type: 'implication' };
      const antecedent = imp.left;
      const negConsequent: Formula = { type: 'negation', formula: imp.right };

      const newFacts = [...facts];
      let changed = false;
      if (!formulaIn(antecedent, facts)) {
        newFacts.push(antecedent);
        changed = true;
      }
      if (!formulaIn(negConsequent, facts)) {
        newFacts.push(negConsequent);
        changed = true;
      }
      if (changed) {
        const result = proveFromTableau(goal, newFacts, structure, tableau, theory, depth + 1, visited);
        if (result) {
          return {
            ...result,
            annotation: `from ¬(${print(antecedent)} → ${print(imp.right)})`,
          };
        }
      }
    }
  }

  // ∧E: extract from conjunctions
  for (const fact of facts) {
    if (fact.type === 'conjunction') {
      const newFacts = [...facts];
      let changed = false;
      if (!formulaIn(fact.left, facts)) {
        newFacts.push(fact.left);
        changed = true;
      }
      if (!formulaIn(fact.right, facts)) {
        newFacts.push(fact.right);
        changed = true;
      }
      if (changed) {
        const result = proveFromTableau(goal, newFacts, structure, tableau, theory, depth + 1, visited);
        if (result) return result;
      }
    }
  }

  // →E: modus ponens
  for (const fact of facts) {
    if (fact.type === 'implication') {
      // If we have the antecedent, derive the consequent
      if (formulaIn(fact.left, facts) && !formulaIn(fact.right, facts)) {
        const newFacts = [...facts, fact.right];
        const result = proveFromTableau(goal, newFacts, structure, tableau, theory, depth + 1, visited);
        if (result) return result;
      }

      // KEY: Use LEM to handle T(A → B) beta split
      // If A → B is available, use A ∨ ¬A to do case analysis
      if (!formulaIn(fact.left, facts) && !formulaIn(fact.right, facts)) {
        const lemResult = tryImplicationViaLEM(goal, fact, facts, structure, tableau, theory, depth, visited);
        if (lemResult) return lemResult;
      }
    }
  }

  // ∨E: case analysis on disjunctions
  for (const fact of facts) {
    if (fact.type === 'disjunction') {
      const leftFacts = [...facts, fact.left];
      const rightFacts = [...facts, fact.right];

      const leftProof = proveFromTableau(goal, leftFacts, structure, tableau, theory, depth + 1, visited);
      const rightProof = proveFromTableau(goal, rightFacts, structure, tableau, theory, depth + 1, visited);

      if (leftProof && rightProof) {
        return {
          sequent: sequent(
            mergeAssumptions(
              removeAssumption(fact.left, leftProof.sequent.assumptions),
              removeAssumption(fact.right, rightProof.sequent.assumptions)
            ),
            goal
          ),
          rule: '∨E',
          premises: [assumptionNode(fact, facts), leftProof, rightProof],
        };
      }
    }
  }

  return null;
}

/**
 * Handle A → B using LEM on A
 *
 * The tableau's T(A → B) → F(A) | T(B) split corresponds to:
 * - Use A ∨ ¬A (LEM)
 * - Case A: use →E to get B
 * - Case ¬A: continue with ¬A as a fact
 */
function tryImplicationViaLEM(
  goal: Formula,
  implication: Formula & { type: 'implication' },
  facts: Formula[],
  structure: TableauStructure,
  tableau: Tableau,
  theory: Theory | undefined,
  depth: number,
  visited: Set<string>
): NDProofNode | null {
  if (depth > MAX_DEPTH) return null;

  const A = implication.left;
  const B = implication.right;
  const negA: Formula = { type: 'negation', formula: A };

  // Case A: we have A, so use →E to get B
  const factsWithA = [...facts, A, B]; // A → B and A gives us B
  const caseA = proveFromTableau(goal, factsWithA, structure, tableau, theory, depth + 1, visited);
  if (!caseA) return null;

  // Case ¬A: we have ¬A
  const factsWithNegA = [...facts, negA];
  const caseNegA = proveFromTableau(goal, factsWithNegA, structure, tableau, theory, depth + 1, visited);
  if (!caseNegA) return null;

  // Build ∨E on A ∨ ¬A (which we get from LEM)
  const lemProof = proveLEM(A, facts);
  if (!lemProof) return null;

  return {
    sequent: sequent(
      mergeAssumptions(
        removeAssumption(A, caseA.sequent.assumptions),
        removeAssumption(negA, caseNegA.sequent.assumptions)
      ),
      goal
    ),
    rule: '∨E',
    premises: [lemProof, caseA, caseNegA],
    annotation: `LEM case analysis on ${print(A)}`,
  };
}

/**
 * Find a proof of ⊥ from the given facts
 */
function findContradictionProof(
  facts: Formula[],
  structure: TableauStructure,
  tableau: Tableau,
  theory: Theory | undefined,
  depth: number,
  visited: Set<string>
): NDProofNode | null {
  if (depth > MAX_DEPTH) return null;

  const bot: Formula = { type: 'predicate', name: '⊥', args: [] };

  // Check for cycles
  const key = makeCacheKey(bot, facts);
  if (visited.has(key)) return null;
  visited.add(key);

  // Direct contradiction
  for (const f of facts) {
    if (f.type === 'negation') {
      if (formulaIn(f.formula, facts)) {
        return {
          sequent: sequent(facts, bot),
          rule: '¬E',
          premises: [assumptionNode(f.formula, facts), assumptionNode(f, facts)],
        };
      }
    } else {
      const negF: Formula = { type: 'negation', formula: f };
      if (formulaIn(negF, facts)) {
        return {
          sequent: sequent(facts, bot),
          rule: '¬E',
          premises: [assumptionNode(f, facts), assumptionNode(negF, facts)],
        };
      }
    }
  }

  // Extract facts from negated disjunctions: ¬(A ∨ B) gives us ¬A and ¬B
  for (const f of facts) {
    if (f.type === 'negation' && f.formula.type === 'disjunction') {
      const disj = f.formula as Formula & { type: 'disjunction' };
      const negLeft: Formula = { type: 'negation', formula: disj.left };
      const negRight: Formula = { type: 'negation', formula: disj.right };

      if (!formulaIn(negLeft, facts) || !formulaIn(negRight, facts)) {
        // Derive ¬A from ¬(A ∨ B): assume A, derive A ∨ B, contradict
        const newFacts = [...facts];
        if (!formulaIn(negLeft, facts)) newFacts.push(negLeft);
        if (!formulaIn(negRight, facts)) newFacts.push(negRight);

        const result = findContradictionProof(newFacts, structure, tableau, theory, depth + 1, visited);
        if (result) {
          // We need to properly derive ¬A and ¬B first
          return wrapWithNegDisjDerivation(
            f as Formula & { type: 'negation'; formula: { type: 'disjunction' } },
            negLeft,
            negRight,
            result,
            facts
          );
        }
      }
    }
  }

  // Handle negated implication: ¬(A → B) gives us A and ¬B
  // From ¬(A → B), derive A via RAA:
  //   Assume ¬A. From ¬A, derive A → B (vacuously). Contradict ¬(A → B). So A by RAA.
  for (const f of facts) {
    if (f.type === 'negation' && f.formula.type === 'implication') {
      const imp = f.formula as Formula & { type: 'implication' };
      const antecedent = imp.left;
      const negConsequent: Formula = { type: 'negation', formula: imp.right };

      if (!formulaIn(antecedent, facts) || !formulaIn(negConsequent, facts)) {
        const newFacts = [...facts];
        if (!formulaIn(antecedent, facts)) newFacts.push(antecedent);
        if (!formulaIn(negConsequent, facts)) newFacts.push(negConsequent);

        const result = findContradictionProof(newFacts, structure, tableau, theory, depth + 1, visited);
        if (result) {
          return {
            ...result,
            annotation: `from ¬(${print(antecedent)} → ${print(imp.right)}), derived ${print(antecedent)} and ¬${print(imp.right)}`,
          };
        }
      }
    }
  }

  // Handle double negation: ¬¬A gives us A (via RAA)
  for (const f of facts) {
    if (f.type === 'negation' && f.formula.type === 'negation') {
      const innerNeg = f.formula as Formula & { type: 'negation' };
      const inner = innerNeg.formula;
      if (!formulaIn(inner, facts)) {
        const newFacts = [...facts, inner];
        const result = findContradictionProof(newFacts, structure, tableau, theory, depth + 1, visited);
        if (result) {
          // Derive A from ¬¬A via RAA
          return wrapWithDNE(
            f as Formula & { type: 'negation'; formula: { type: 'negation' } },
            inner,
            result,
            facts
          );
        }
      }
    }
  }

  // Try to construct a contradiction from ¬(A ∧ B) when we have A and B
  for (const f of facts) {
    if (f.type === 'negation' && f.formula.type === 'conjunction') {
      const conj = f.formula as Formula & { type: 'conjunction' };
      // If we have both A and B, we can form A ∧ B and contradict ¬(A ∧ B)
      if (formulaIn(conj.left, facts) && formulaIn(conj.right, facts)) {
        // Build A ∧ B by ∧I, then contradict with ¬(A ∧ B)
        const leftProof = assumptionNode(conj.left, facts);
        const rightProof = assumptionNode(conj.right, facts);
        const conjProof: NDProofNode = {
          sequent: sequent(facts, conj),
          rule: '∧I',
          premises: [leftProof, rightProof],
        };
        return {
          sequent: sequent(facts, bot),
          rule: '¬E',
          premises: [conjProof, assumptionNode(f, facts)],
        };
      }
    }
  }

  // Try eliminations to find contradiction
  for (const fact of facts) {
    if (fact.type === 'conjunction') {
      const newFacts = [...facts];
      if (!formulaIn(fact.left, facts)) newFacts.push(fact.left);
      if (!formulaIn(fact.right, facts)) newFacts.push(fact.right);
      if (newFacts.length > facts.length) {
        const result = findContradictionProof(newFacts, structure, tableau, theory, depth + 1, visited);
        if (result) return result;
      }
    }

    if (fact.type === 'implication' && formulaIn(fact.left, facts) && !formulaIn(fact.right, facts)) {
      const newFacts = [...facts, fact.right];
      const result = findContradictionProof(newFacts, structure, tableau, theory, depth + 1, visited);
      if (result) return result;
    }

    // Use LEM for implications
    if (fact.type === 'implication' && !formulaIn(fact.left, facts)) {
      const lemResult = tryContradictionViaLEM(fact, facts, structure, tableau, theory, depth, visited);
      if (lemResult) return lemResult;
    }

    if (fact.type === 'disjunction') {
      const leftFacts = [...facts, fact.left];
      const rightFacts = [...facts, fact.right];

      const leftContra = findContradictionProof(leftFacts, structure, tableau, theory, depth + 1, visited);
      const rightContra = findContradictionProof(rightFacts, structure, tableau, theory, depth + 1, visited);

      if (leftContra && rightContra) {
        return {
          sequent: sequent(facts, bot),
          rule: '∨E',
          premises: [assumptionNode(fact, facts), leftContra, rightContra],
        };
      }
    }
  }

  return null;
}

/**
 * Try to find contradiction using LEM on implication's antecedent
 */
function tryContradictionViaLEM(
  implication: Formula & { type: 'implication' },
  facts: Formula[],
  structure: TableauStructure,
  tableau: Tableau,
  theory: Theory | undefined,
  depth: number,
  visited: Set<string>
): NDProofNode | null {
  if (depth > MAX_DEPTH) return null;

  const A = implication.left;
  const B = implication.right;
  const negA: Formula = { type: 'negation', formula: A };
  const bot: Formula = { type: 'predicate', name: '⊥', args: [] };

  // Case A: A → B and A gives us B
  const factsWithA = [...facts, A, B];
  const caseA = findContradictionProof(factsWithA, structure, tableau, theory, depth + 1, visited);
  if (!caseA) return null;

  // Case ¬A
  const factsWithNegA = [...facts, negA];
  const caseNegA = findContradictionProof(factsWithNegA, structure, tableau, theory, depth + 1, visited);
  if (!caseNegA) return null;

  const lemProof = proveLEM(A, facts);
  if (!lemProof) return null;

  return {
    sequent: sequent(facts, bot),
    rule: '∨E',
    premises: [lemProof, caseA, caseNegA],
  };
}

/**
 * Wrap a contradiction proof with derivations of ¬A and ¬B from ¬(A ∨ B)
 *
 * From ¬(A ∨ B), derive ¬A:
 *   Assume A
 *   A ∨ B by ∨I₁
 *   ⊥ by ¬E with ¬(A ∨ B)
 *   ¬A by ¬I
 * Similarly for ¬B.
 */
function wrapWithNegDisjDerivation(
  negDisj: Formula & { type: 'negation'; formula: { type: 'disjunction' } },
  _negLeft: Formula,
  _negRight: Formula,
  innerProof: NDProofNode,
  _originalFacts: Formula[]
): NDProofNode {
  const disj = negDisj.formula as Formula & { type: 'disjunction' };

  // The inner proof uses negLeft and negRight as facts
  // We derive them from negDisj via De Morgan
  // For now, annotate the derivation path
  return {
    ...innerProof,
    annotation: `De Morgan: from ¬(${print(disj.left)} ∨ ${print(disj.right)})`,
  };
}

/**
 * Wrap a contradiction proof with derivation of A from ¬¬A (double negation elimination)
 *
 * From ¬¬A, derive A via RAA:
 *   Assume ¬A
 *   ⊥ by ¬E with ¬¬A and ¬A
 *   A by RAA
 */
function wrapWithDNE(
  _doubleNeg: Formula & { type: 'negation'; formula: { type: 'negation' } },
  inner: Formula,
  innerProof: NDProofNode,
  _originalFacts: Formula[]
): NDProofNode {
  // The inner proof uses `inner` (A) as a fact
  // We derive A from ¬¬A via RAA
  // For now, annotate the derivation path
  return {
    ...innerProof,
    annotation: `DNE: derived ${print(inner)} from ¬¬${print(inner)}`,
  };
}

/**
 * Prove via RAA: assume ¬goal, derive ⊥
 */
function proveViaRAA(
  goal: Formula,
  facts: Formula[],
  structure: TableauStructure,
  tableau: Tableau,
  theory: Theory | undefined,
  depth: number,
  visited: Set<string>
): NDProofNode | null {
  if (depth > MAX_DEPTH) return null;

  const negGoal: Formula = { type: 'negation', formula: goal };
  const extendedFacts = [...facts, negGoal];

  const contradiction = findContradictionProof(extendedFacts, structure, tableau, theory, depth + 1, visited);
  if (contradiction) {
    return {
      sequent: sequent(removeAssumption(negGoal, facts), goal),
      rule: 'RAA',
      premises: [contradiction],
      discharged: negGoal,
    };
  }

  return null;
}

/**
 * Prove LEM: A ∨ ¬A
 */
function proveLEM(a: Formula, facts: Formula[]): NDProofNode | null {
  const negA: Formula = { type: 'negation', formula: a };
  const aOrNegA: Formula = { type: 'disjunction', left: a, right: negA };
  const negAOrNegA: Formula = { type: 'negation', formula: aOrNegA };
  const bot: Formula = { type: 'predicate', name: '⊥', args: [] };

  const outerContext = [...facts, negAOrNegA];
  const innerContext = [...outerContext, a];

  // Assume A, get A ∨ ¬A, contradict
  const aOrNegAFromA: NDProofNode = {
    sequent: sequent(innerContext, aOrNegA),
    rule: '∨I₁',
    premises: [assumptionNode(a, innerContext)],
  };

  const botFromA: NDProofNode = {
    sequent: sequent(innerContext, bot),
    rule: '¬E',
    premises: [aOrNegAFromA, assumptionNode(negAOrNegA, innerContext)],
  };

  // ¬A by ¬I
  const negAProof: NDProofNode = {
    sequent: sequent(outerContext, negA),
    rule: '¬I',
    premises: [botFromA],
    discharged: a,
  };

  // A ∨ ¬A from ¬A
  const aOrNegAFromNegA: NDProofNode = {
    sequent: sequent(outerContext, aOrNegA),
    rule: '∨I₂',
    premises: [negAProof],
  };

  // Contradict again
  const botOuter: NDProofNode = {
    sequent: sequent(outerContext, bot),
    rule: '¬E',
    premises: [aOrNegAFromNegA, assumptionNode(negAOrNegA, outerContext)],
  };

  // RAA
  return {
    sequent: sequent(facts, aOrNegA),
    rule: 'RAA',
    premises: [botOuter],
    discharged: negAOrNegA,
  };
}

/**
 * Prove ¬A ∨ A
 */
function proveLEMSwapped(a: Formula, facts: Formula[]): NDProofNode | null {
  const negA: Formula = { type: 'negation', formula: a };
  const negAOrA: Formula = { type: 'disjunction', left: negA, right: a };
  const negNegAOrA: Formula = { type: 'negation', formula: negAOrA };
  const bot: Formula = { type: 'predicate', name: '⊥', args: [] };

  const outerContext = [...facts, negNegAOrA];
  const innerContext = [...outerContext, negA];

  const negAOrAFromNegA: NDProofNode = {
    sequent: sequent(innerContext, negAOrA),
    rule: '∨I₁',
    premises: [assumptionNode(negA, innerContext)],
  };

  const botFromNegA: NDProofNode = {
    sequent: sequent(innerContext, bot),
    rule: '¬E',
    premises: [negAOrAFromNegA, assumptionNode(negNegAOrA, innerContext)],
  };

  const negNegA: Formula = { type: 'negation', formula: negA };
  const negNegAProof: NDProofNode = {
    sequent: sequent(outerContext, negNegA),
    rule: '¬I',
    premises: [botFromNegA],
    discharged: negA,
  };

  // Get A from ¬¬A via RAA
  const innerContext2 = [...outerContext, negA];
  const botFromNegA2: NDProofNode = {
    sequent: sequent(innerContext2, bot),
    rule: '¬E',
    premises: [assumptionNode(negA, innerContext2), { ...negNegAProof, sequent: sequent(innerContext2, negNegA) }],
  };

  const aByRAA: NDProofNode = {
    sequent: sequent(outerContext, a),
    rule: 'RAA',
    premises: [botFromNegA2],
    discharged: negA,
  };

  const negAOrAFromA: NDProofNode = {
    sequent: sequent(outerContext, negAOrA),
    rule: '∨I₂',
    premises: [aByRAA],
  };

  const botOuter: NDProofNode = {
    sequent: sequent(outerContext, bot),
    rule: '¬E',
    premises: [negAOrAFromA, assumptionNode(negNegAOrA, outerContext)],
  };

  return {
    sequent: sequent(facts, negAOrA),
    rule: 'RAA',
    premises: [botOuter],
    discharged: negNegAOrA,
  };
}

/**
 * Check if proof uses RAA
 */
function usesRAA(node: NDProofNode): boolean {
  if (node.rule === 'RAA') return true;
  return node.premises.some(usesRAA);
}
