/**
 * Tableaux to Natural Deduction Translation (Improved)
 *
 * This version directly follows the tableau structure to guide ND proof construction.
 *
 * Key insight: The tableau proves that ¬φ is unsatisfiable (all branches close).
 * This means φ is valid. We translate this into an ND proof of φ.
 *
 * Translation strategy:
 * 1. F-signed root = goal to prove using introduction rules
 * 2. T-signed formulas = facts to use with elimination rules
 * 3. Beta splits = case analysis (∨E) or branching goals
 * 4. Branch closure = contradiction (¬E deriving ⊥)
 * 5. Entire closure with F root = potentially RAA if classical
 */

import { Formula, Theory, expand as expandFormula } from '@ceclauson/logic-core';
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

export interface TranslationOptions {
  theory?: Theory;
  maxDepth?: number;
}

/**
 * Translate a closed tableau into a natural deduction proof
 */
export function translateTableauV2(
  tableau: Tableau,
  options: TranslationOptions = {}
): NDProof | null {
  if (!tableau.isClosed()) {
    return null; // Can only translate closed tableaux
  }

  const { theory, maxDepth = 25 } = options;

  const nodes = tableau.getAllNodes();
  if (nodes.length === 0) return null;

  // Find the initial assumption (should be F(goal) for validity proofs)
  const firstNode = nodes[0];
  if (!firstNode || firstNode.source.kind !== 'assumption') {
    return null;
  }

  const initialSF = firstNode.signedFormula;
  if (initialSF.sign !== 'F') {
    // T-signed root = satisfiability check, different kind of proof
    return null;
  }

  const goal = initialSF.formula;

  // Build the proof using tableau-guided construction
  const tree = buildProofFromTableau(goal, tableau, theory, maxDepth);

  if (!tree) {
    // Fall back to goal-directed synthesis if tableau-guided fails
    return translateGoalDirected(goal, [], theory, maxDepth);
  }

  const constructive = !usesRAA(tree);

  return {
    goal,
    tree,
    constructive,
  };
}

/**
 * Build proof by analyzing tableau structure
 *
 * IMPORTANT: T-signed formulas from the tableau are NOT directly usable as facts.
 * They were derived under the assumption F(goal), which means assuming ¬goal.
 * We cannot use them directly; we need goal-directed proof construction.
 */
function buildProofFromTableau(
  goal: Formula,
  _tableau: Tableau,
  theory: Theory | undefined,
  maxDepth: number
): NDProofNode | null {
  // Start with empty facts - we build the proof purely from the goal structure
  // The tableau's closure tells us a proof EXISTS, but we must construct it
  // using proper ND rules, not by reusing tableau-derived formulas.
  return translateGoalWithFacts(goal, [], theory, 0, maxDepth);
}

/**
 * Goal-directed proof construction with T-formulas as available facts
 */
function translateGoalWithFacts(
  goal: Formula,
  facts: Formula[],
  theory: Theory | undefined,
  depth: number,
  maxDepth: number
): NDProofNode | null {
  if (depth > maxDepth) return null;

  // Expand derived forms if theory provided
  const expandedGoal = theory ? expandFormula(goal, theory) : goal;
  const expandedFacts = theory
    ? facts.map(f => expandFormula(f, theory))
    : facts;

  // Check if goal is directly in facts
  if (formulaIn(expandedGoal, expandedFacts)) {
    return assumptionNode(expandedGoal, expandedFacts);
  }

  // Apply introduction rules based on goal structure
  switch (expandedGoal.type) {
    case 'conjunction':
      return proveConjunction(expandedGoal, expandedFacts, theory, depth, maxDepth);

    case 'disjunction':
      return proveDisjunction(expandedGoal, expandedFacts, theory, depth, maxDepth);

    case 'implication':
      return proveImplication(expandedGoal, expandedFacts, theory, depth, maxDepth);

    case 'negation':
      return proveNegation(expandedGoal, expandedFacts, theory, depth, maxDepth);

    case 'predicate':
    case 'equality':
      return proveAtomic(expandedGoal, expandedFacts, theory, depth, maxDepth);

    default:
      return null;
  }
}

/**
 * Prove A ∧ B: prove A and B separately, combine with ∧I
 */
function proveConjunction(
  goal: Formula & { type: 'conjunction' },
  facts: Formula[],
  theory: Theory | undefined,
  depth: number,
  maxDepth: number
): NDProofNode | null {
  const leftProof = translateGoalWithFacts(goal.left, facts, theory, depth + 1, maxDepth);
  const rightProof = translateGoalWithFacts(goal.right, facts, theory, depth + 1, maxDepth);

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
 * Prove A ∨ B: try each disjunct, or use case analysis on facts
 */
function proveDisjunction(
  goal: Formula & { type: 'disjunction' },
  facts: Formula[],
  theory: Theory | undefined,
  depth: number,
  maxDepth: number
): NDProofNode | null {
  // Try left disjunct
  const leftProof = translateGoalWithFacts(goal.left, facts, theory, depth + 1, maxDepth);
  if (leftProof) {
    return {
      sequent: sequent(leftProof.sequent.assumptions, goal),
      rule: '∨I₁',
      premises: [leftProof],
    };
  }

  // Try right disjunct
  const rightProof = translateGoalWithFacts(goal.right, facts, theory, depth + 1, maxDepth);
  if (rightProof) {
    return {
      sequent: sequent(rightProof.sequent.assumptions, goal),
      rule: '∨I₂',
      premises: [rightProof],
    };
  }

  // Try case analysis on disjunctive facts
  for (const fact of facts) {
    if (fact.type === 'disjunction') {
      const leftFacts = [...facts, fact.left];
      const rightFacts = [...facts, fact.right];

      const leftCase = translateGoalWithFacts(goal, leftFacts, theory, depth + 1, maxDepth);
      const rightCase = translateGoalWithFacts(goal, rightFacts, theory, depth + 1, maxDepth);

      if (leftCase && rightCase) {
        const disjProof = assumptionNode(fact, facts);
        return {
          sequent: sequent(
            mergeAssumptions(
              removeAssumption(fact.left, leftCase.sequent.assumptions),
              removeAssumption(fact.right, rightCase.sequent.assumptions)
            ),
            goal
          ),
          rule: '∨E',
          premises: [disjProof, leftCase, rightCase],
        };
      }
    }
  }

  // Try special case: LEM pattern (A ∨ ¬A)
  // Proof: Assume ¬(A ∨ ¬A). Derive ¬A (via nested proof). Derive ¬¬A (via nested proof).
  // Then ¬A ∧ ¬¬A → ⊥. By RAA, conclude A ∨ ¬A.
  if (goal.right.type === 'negation' && formulasEqual(goal.left, goal.right.formula)) {
    return proveLEM(goal.left, facts);
  }
  if (goal.left.type === 'negation' && formulasEqual(goal.right, goal.left.formula)) {
    // ¬A ∨ A case - swap and prove A ∨ ¬A, then use ∨I appropriately
    const swappedProof = proveLEM(goal.right, facts);
    if (swappedProof) {
      // We proved B ∨ ¬B where B = goal.right
      // We need ¬B ∨ B = goal.left ∨ goal.right
      // The swapped proof gives us B ∨ ¬B, but we need ¬B ∨ B
      // Actually we can reuse the same proof pattern with swapped disjuncts
      return proveLEMReversed(goal.right, facts);
    }
  }

  // Try RAA for classical disjunction
  return proveViaRAA(goal, facts, theory, depth, maxDepth);
}

/**
 * Check if two formulas are structurally equal
 */
function formulasEqual(a: Formula, b: Formula): boolean {
  if (a.type !== b.type) return false;

  switch (a.type) {
    case 'predicate':
      return b.type === 'predicate' && a.name === b.name &&
        a.args.length === b.args.length;
    case 'negation':
      return b.type === 'negation' && formulasEqual(a.formula, b.formula);
    case 'conjunction':
    case 'disjunction':
    case 'implication':
      return (b.type === a.type) &&
        formulasEqual(a.left, (b as typeof a).left) &&
        formulasEqual(a.right, (b as typeof a).right);
    default:
      return false;
  }
}

/**
 * Prove Law of Excluded Middle: A ∨ ¬A
 *
 * Classical proof structure:
 * 1. Assume ¬(A ∨ ¬A)
 * 2. Derive ¬A:
 *    - Assume A
 *    - A ∨ ¬A by ∨I₁
 *    - Contradiction with ¬(A ∨ ¬A)
 *    - Therefore ¬A by ¬I
 * 3. Derive A ∨ ¬A from ¬A by ∨I₂
 * 4. Contradiction with ¬(A ∨ ¬A)
 * 5. Conclude A ∨ ¬A by RAA
 */
function proveLEM(a: Formula, facts: Formula[]): NDProofNode | null {
  const negA: Formula = { type: 'negation', formula: a };
  const aOrNegA: Formula = { type: 'disjunction', left: a, right: negA };
  const negAOrNegA: Formula = { type: 'negation', formula: aOrNegA };

  const bot: Formula = { type: 'predicate', name: '⊥', args: [] };

  // Extended context: assuming ¬(A ∨ ¬A)
  const outerContext = [...facts, negAOrNegA];

  // Step 2: Prove ¬A (inside the ¬(A ∨ ¬A) assumption)
  // Sub-proof: Assume A, derive ⊥, conclude ¬A
  const innerContext = [...outerContext, a];

  // A ∨ ¬A from A via ∨I₁
  const aAssumed = assumptionNode(a, innerContext);
  const aOrNegAFromA: NDProofNode = {
    sequent: sequent(innerContext, aOrNegA),
    rule: '∨I₁',
    premises: [aAssumed],
  };

  // Contradiction: A ∨ ¬A and ¬(A ∨ ¬A)
  const negAOrNegAAssumed = assumptionNode(negAOrNegA, innerContext);
  const botFromA: NDProofNode = {
    sequent: sequent(innerContext, bot),
    rule: '¬E',
    premises: [aOrNegAFromA, negAOrNegAAssumed],
  };

  // ¬A by ¬I (discharging A)
  const negAProof: NDProofNode = {
    sequent: sequent(outerContext, negA),
    rule: '¬I',
    premises: [botFromA],
    discharged: a,
  };

  // Step 3: A ∨ ¬A from ¬A via ∨I₂
  const aOrNegAFromNegA: NDProofNode = {
    sequent: sequent(outerContext, aOrNegA),
    rule: '∨I₂',
    premises: [negAProof],
  };

  // Step 4: Contradiction with ¬(A ∨ ¬A)
  const negAOrNegAOuter = assumptionNode(negAOrNegA, outerContext);
  const botOuter: NDProofNode = {
    sequent: sequent(outerContext, bot),
    rule: '¬E',
    premises: [aOrNegAFromNegA, negAOrNegAOuter],
  };

  // Step 5: Conclude A ∨ ¬A by RAA (discharging ¬(A ∨ ¬A))
  return {
    sequent: sequent(facts, aOrNegA),
    rule: 'RAA',
    premises: [botOuter],
    discharged: negAOrNegA,
  };
}

/**
 * Prove ¬A ∨ A (reversed LEM)
 */
function proveLEMReversed(a: Formula, facts: Formula[]): NDProofNode | null {
  const negA: Formula = { type: 'negation', formula: a };
  const negAOrA: Formula = { type: 'disjunction', left: negA, right: a };
  const negNegAOrA: Formula = { type: 'negation', formula: negAOrA };

  const bot: Formula = { type: 'predicate', name: '⊥', args: [] };

  // Extended context: assuming ¬(¬A ∨ A)
  const outerContext = [...facts, negNegAOrA];

  // Prove ¬¬A (which is used to eventually get A)
  // Sub-proof: Assume ¬A, derive ⊥, conclude ¬¬A
  const innerContext = [...outerContext, negA];

  // ¬A ∨ A from ¬A via ∨I₁
  const negAAssumed = assumptionNode(negA, innerContext);
  const negAOrAFromNegA: NDProofNode = {
    sequent: sequent(innerContext, negAOrA),
    rule: '∨I₁',
    premises: [negAAssumed],
  };

  // Contradiction
  const negNegAOrAAssumed = assumptionNode(negNegAOrA, innerContext);
  const botFromNegA: NDProofNode = {
    sequent: sequent(innerContext, bot),
    rule: '¬E',
    premises: [negAOrAFromNegA, negNegAOrAAssumed],
  };

  // ¬¬A by ¬I
  const negNegA: Formula = { type: 'negation', formula: negA };
  const negNegAProof: NDProofNode = {
    sequent: sequent(outerContext, negNegA),
    rule: '¬I',
    premises: [botFromNegA],
    discharged: negA,
  };

  // Now we need to get A from ¬¬A using RAA
  // Assume ¬A again, contradict with ¬¬A
  const innerContext2 = [...outerContext, negA];
  const negAAssumed2 = assumptionNode(negA, innerContext2);
  const negNegAInContext: NDProofNode = {
    ...negNegAProof,
    sequent: sequent(innerContext2, negNegA),
  };
  const botFromNegA2: NDProofNode = {
    sequent: sequent(innerContext2, bot),
    rule: '¬E',
    premises: [negAAssumed2, negNegAInContext],
  };
  const aByRAA: NDProofNode = {
    sequent: sequent(outerContext, a),
    rule: 'RAA',
    premises: [botFromNegA2],
    discharged: negA,
  };

  // ¬A ∨ A from A via ∨I₂
  const negAOrAFromA: NDProofNode = {
    sequent: sequent(outerContext, negAOrA),
    rule: '∨I₂',
    premises: [aByRAA],
  };

  // Final contradiction
  const negNegAOrAOuter = assumptionNode(negNegAOrA, outerContext);
  const botOuter: NDProofNode = {
    sequent: sequent(outerContext, bot),
    rule: '¬E',
    premises: [negAOrAFromA, negNegAOrAOuter],
  };

  // Conclude ¬A ∨ A by RAA
  return {
    sequent: sequent(facts, negAOrA),
    rule: 'RAA',
    premises: [botOuter],
    discharged: negNegAOrA,
  };
}

/**
 * Prove A → B: assume A, prove B, then →I
 */
function proveImplication(
  goal: Formula & { type: 'implication' },
  facts: Formula[],
  theory: Theory | undefined,
  depth: number,
  maxDepth: number
): NDProofNode | null {
  const extendedFacts = [...facts, goal.left];
  const bodyProof = translateGoalWithFacts(goal.right, extendedFacts, theory, depth + 1, maxDepth);

  if (!bodyProof) return null;

  return {
    sequent: sequent(removeAssumption(goal.left, bodyProof.sequent.assumptions), goal),
    rule: '→I',
    premises: [bodyProof],
    discharged: goal.left,
  };
}

/**
 * Prove ¬A: assume A, derive ⊥, then ¬I
 */
function proveNegation(
  goal: Formula & { type: 'negation' },
  facts: Formula[],
  theory: Theory | undefined,
  depth: number,
  maxDepth: number
): NDProofNode | null {
  const inner = goal.formula;
  const extendedFacts = [...facts, inner];

  // Look for direct contradiction
  const contradiction = findContradictionPair(extendedFacts);
  if (contradiction) {
    const falseProof = buildFalseProof(contradiction, extendedFacts);
    return {
      sequent: sequent(removeAssumption(inner, facts), goal),
      rule: '¬I',
      premises: [falseProof],
      discharged: inner,
    };
  }

  // Try elimination rules to find contradiction
  const falseProof = deriveContradiction(extendedFacts, theory, depth + 1, maxDepth);
  if (falseProof) {
    return {
      sequent: sequent(removeAssumption(inner, facts), goal),
      rule: '¬I',
      premises: [falseProof],
      discharged: inner,
    };
  }

  return null;
}

/**
 * Prove atomic formula: must be in facts or derivable via elimination
 */
function proveAtomic(
  goal: Formula,
  facts: Formula[],
  theory: Theory | undefined,
  depth: number,
  maxDepth: number
): NDProofNode | null {
  if (depth > maxDepth) return null;

  // Direct check
  if (formulaIn(goal, facts)) {
    return assumptionNode(goal, facts);
  }

  // Try conjunction elimination
  for (const fact of facts) {
    if (fact.type === 'conjunction') {
      if (!formulaIn(fact.left, facts) || !formulaIn(fact.right, facts)) {
        const newFacts = [...facts];
        if (!formulaIn(fact.left, facts)) newFacts.push(fact.left);
        if (!formulaIn(fact.right, facts)) newFacts.push(fact.right);

        const proof = translateGoalWithFacts(goal, newFacts, theory, depth + 1, maxDepth);
        if (proof) return proof;
      }
    }
  }

  // Try modus ponens
  for (const fact of facts) {
    if (fact.type === 'implication') {
      if (formulaIn(fact.left, facts) && !formulaIn(fact.right, facts)) {
        const newFacts = [...facts, fact.right];
        const proof = translateGoalWithFacts(goal, newFacts, theory, depth + 1, maxDepth);
        if (proof) return proof;
      }
    }
  }

  // Try case analysis on disjunctions
  for (const fact of facts) {
    if (fact.type === 'disjunction') {
      const leftFacts = [...facts, fact.left];
      const rightFacts = [...facts, fact.right];

      const leftProof = translateGoalWithFacts(goal, leftFacts, theory, depth + 1, maxDepth);
      const rightProof = translateGoalWithFacts(goal, rightFacts, theory, depth + 1, maxDepth);

      if (leftProof && rightProof) {
        const disjProof = assumptionNode(fact, facts);
        return {
          sequent: sequent(
            mergeAssumptions(
              removeAssumption(fact.left, leftProof.sequent.assumptions),
              removeAssumption(fact.right, rightProof.sequent.assumptions)
            ),
            goal
          ),
          rule: '∨E',
          premises: [disjProof, leftProof, rightProof],
        };
      }
    }
  }

  // Last resort: RAA
  return proveViaRAA(goal, facts, theory, depth, maxDepth);
}

/**
 * Classical reasoning via RAA (Reductio ad Absurdum)
 * Assume ¬goal, derive ⊥, conclude goal
 */
function proveViaRAA(
  goal: Formula,
  facts: Formula[],
  theory: Theory | undefined,
  depth: number,
  maxDepth: number
): NDProofNode | null {
  if (depth > maxDepth) return null;

  const negGoal: Formula = { type: 'negation', formula: goal };
  const extendedFacts = [...facts, negGoal];

  // Look for direct contradiction with ¬goal
  const contradiction = findContradictionPair(extendedFacts);
  if (contradiction) {
    const falseProof = buildFalseProof(contradiction, extendedFacts);
    return {
      sequent: sequent(removeAssumption(negGoal, facts), goal),
      rule: 'RAA',
      premises: [falseProof],
      discharged: negGoal,
    };
  }

  // Try to derive contradiction through case analysis
  for (const fact of extendedFacts) {
    if (fact.type === 'disjunction') {
      const leftFacts = [...extendedFacts, fact.left];
      const rightFacts = [...extendedFacts, fact.right];

      const leftContra = findContradictionPair(leftFacts);
      const rightContra = findContradictionPair(rightFacts);

      if (leftContra && rightContra) {
        const disjProof = assumptionNode(fact, extendedFacts);
        const leftFalse = buildFalseProof(leftContra, leftFacts);
        const rightFalse = buildFalseProof(rightContra, rightFacts);

        const falseProof: NDProofNode = {
          sequent: sequent(extendedFacts, { type: 'predicate', name: '⊥', args: [] }),
          rule: '∨E',
          premises: [disjProof, leftFalse, rightFalse],
        };

        return {
          sequent: sequent(removeAssumption(negGoal, facts), goal),
          rule: 'RAA',
          premises: [falseProof],
          discharged: negGoal,
        };
      }
    }
  }

  // Try deriving contradiction via eliminations
  const falseProof = deriveContradiction(extendedFacts, theory, depth + 1, maxDepth);
  if (falseProof) {
    return {
      sequent: sequent(removeAssumption(negGoal, facts), goal),
      rule: 'RAA',
      premises: [falseProof],
      discharged: negGoal,
    };
  }

  return null;
}

/**
 * Try to derive ⊥ from the given facts using elimination rules
 */
function deriveContradiction(
  facts: Formula[],
  theory: Theory | undefined,
  depth: number,
  maxDepth: number
): NDProofNode | null {
  if (depth > maxDepth) return null;

  // Check for direct contradiction
  const contradiction = findContradictionPair(facts);
  if (contradiction) {
    return buildFalseProof(contradiction, facts);
  }

  // Try conjunction elimination
  for (const fact of facts) {
    if (fact.type === 'conjunction') {
      if (!formulaIn(fact.left, facts) || !formulaIn(fact.right, facts)) {
        const newFacts = [...facts];
        if (!formulaIn(fact.left, facts)) newFacts.push(fact.left);
        if (!formulaIn(fact.right, facts)) newFacts.push(fact.right);

        const result = deriveContradiction(newFacts, theory, depth + 1, maxDepth);
        if (result) return result;
      }
    }
  }

  // Try modus ponens
  for (const fact of facts) {
    if (fact.type === 'implication') {
      if (formulaIn(fact.left, facts) && !formulaIn(fact.right, facts)) {
        const newFacts = [...facts, fact.right];
        const result = deriveContradiction(newFacts, theory, depth + 1, maxDepth);
        if (result) return result;
      }
    }
  }

  // Try case analysis on disjunctions
  for (const fact of facts) {
    if (fact.type === 'disjunction') {
      const leftFacts = [...facts, fact.left];
      const rightFacts = [...facts, fact.right];

      const leftContra = deriveContradiction(leftFacts, theory, depth + 1, maxDepth);
      const rightContra = deriveContradiction(rightFacts, theory, depth + 1, maxDepth);

      if (leftContra && rightContra) {
        const disjProof = assumptionNode(fact, facts);
        return {
          sequent: sequent(facts, { type: 'predicate', name: '⊥', args: [] }),
          rule: '∨E',
          premises: [disjProof, leftContra, rightContra],
        };
      }
    }
  }

  return null;
}

/**
 * Find a contradiction pair (A and ¬A) in formulas
 */
function findContradictionPair(
  formulas: Formula[]
): { positive: Formula; negative: Formula } | null {
  for (const f of formulas) {
    if (f.type === 'negation') {
      const inner = f.formula;
      if (formulaIn(inner, formulas)) {
        return { positive: inner, negative: f };
      }
    } else {
      const negated: Formula = { type: 'negation', formula: f };
      if (formulaIn(negated, formulas)) {
        return { positive: f, negative: negated };
      }
    }
  }
  return null;
}

/**
 * Build a proof of ⊥ from a contradiction pair
 */
function buildFalseProof(
  contradiction: { positive: Formula; negative: Formula },
  facts: Formula[]
): NDProofNode {
  const posProof = assumptionNode(contradiction.positive, facts);
  const negProof = assumptionNode(contradiction.negative, facts);

  return {
    sequent: sequent(facts, { type: 'predicate', name: '⊥', args: [] }),
    rule: '¬E',
    premises: [posProof, negProof],
  };
}

/**
 * Goal-directed proof without tableau guidance (fallback)
 */
function translateGoalDirected(
  goal: Formula,
  facts: Formula[],
  theory: Theory | undefined,
  maxDepth: number
): NDProof | null {
  const tree = translateGoalWithFacts(goal, facts, theory, 0, maxDepth);
  if (!tree) return null;

  return {
    goal,
    tree,
    constructive: !usesRAA(tree),
  };
}

/**
 * Check if a proof tree uses RAA
 */
function usesRAA(node: NDProofNode): boolean {
  if (node.rule === 'RAA') return true;
  return node.premises.some(usesRAA);
}
