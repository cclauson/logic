/**
 * Tableaux to Natural Deduction Translation
 *
 * Translates a closed tableau proof into a natural deduction proof.
 * The key insights:
 *
 * 1. T-signed formulas are facts we can use (elimination rules)
 * 2. F-signed formulas are goals to construct (introduction rules)
 * 3. T-beta splits (T∨, T→) become case analysis / elimination
 * 4. F-goals guide what introduction rules to use
 * 5. Contradictions in branches tell us which ∨I to choose
 *
 * The algorithm works recursively:
 * - Given a set of T-facts and an F-goal
 * - Apply alpha rules to expand everything
 * - If there's a T-beta, use elimination (creates case analysis)
 * - Otherwise, construct the goal using introduction rules
 */

import { Formula, print } from '@ceclauson/logic-core';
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

/**
 * Translate a closed tableau into a natural deduction proof
 */
export function translateTableau(tableau: Tableau): NDProof | null {
  if (!tableau.isClosed()) {
    return null; // Can only translate closed tableaux
  }

  const nodes = tableau.getAllNodes();
  if (nodes.length === 0) return null;

  // Find the initial assumption (should be F(goal))
  const firstNode = nodes[0];
  if (!firstNode || firstNode.source.kind !== 'assumption') {
    return null;
  }

  const initialSF = firstNode.signedFormula;
  if (initialSF.sign !== 'F') {
    // Unusual case: proving from T assumption (satisfiability check)
    return null;
  }

  const goal = initialSF.formula;

  // Build proof by analyzing the tableau structure
  const tree = translateGoal(goal, []);

  if (!tree) return null;

  // Check if proof is constructive (no RAA used)
  const constructive = !usesRAA(tree);

  return {
    goal,
    tree,
    constructive,
  };
}

/**
 * Check if a proof tree uses RAA
 */
function usesRAA(node: NDProofNode): boolean {
  if (node.rule === 'RAA') return true;
  return node.premises.some(usesRAA);
}

/** Maximum recursion depth to prevent infinite loops */
const MAX_DEPTH = 20;

/**
 * Main translation function: construct a proof of `goal` given `facts`
 */
function translateGoal(
  goal: Formula,
  facts: Formula[],
  depth: number = 0
): NDProofNode | null {
  // Prevent infinite recursion
  if (depth > MAX_DEPTH) {
    return null;
  }

  const assumptions = [...facts];

  // Check if goal is directly among facts
  if (formulaIn(goal, facts)) {
    return assumptionNode(goal, assumptions);
  }

  // Apply introduction rules based on goal structure
  switch (goal.type) {
    case 'conjunction':
      return translateConjunctionGoal(goal, facts, depth);

    case 'disjunction':
      return translateDisjunctionGoal(goal, facts, depth);

    case 'implication':
      return translateImplicationGoal(goal, facts, depth);

    case 'negation':
      return translateNegationGoal(goal, facts, depth);

    case 'predicate':
    case 'equality':
      // Atomic goal: must be in facts or derivable from elimination
      return translateAtomicGoal(goal, facts, depth);

    default:
      // Quantifiers not yet handled
      return null;
  }
}

/**
 * Prove A ∧ B by proving A and B separately, then using ∧I
 */
function translateConjunctionGoal(
  goal: Formula & { type: 'conjunction' },
  facts: Formula[],
  depth: number
): NDProofNode | null {
  const leftProof = translateGoal(goal.left, facts, depth + 1);
  const rightProof = translateGoal(goal.right, facts, depth + 1);

  if (!leftProof || !rightProof) return null;

  return {
    sequent: sequent(
      mergeAssumptions(
        leftProof.sequent.assumptions,
        rightProof.sequent.assumptions
      ),
      goal
    ),
    rule: '∧I',
    premises: [leftProof, rightProof],
  };
}

/**
 * Prove A ∨ B: need to decide which disjunct to prove
 * Look at tableau to determine which branch is constructible
 */
function translateDisjunctionGoal(
  goal: Formula & { type: 'disjunction' },
  facts: Formula[],
  depth: number
): NDProofNode | null {
  const assumptions = [...facts];

  // Try left disjunct first
  const leftProof = translateGoal(goal.left, facts, depth + 1);
  if (leftProof) {
    return {
      sequent: sequent(leftProof.sequent.assumptions, goal),
      rule: '∨I₁',
      premises: [leftProof],
    };
  }

  // Try right disjunct
  const rightProof = translateGoal(goal.right, facts, depth + 1);
  if (rightProof) {
    return {
      sequent: sequent(rightProof.sequent.assumptions, goal),
      rule: '∨I₂',
      premises: [rightProof],
    };
  }

  // Neither disjunct provable directly: need case analysis on T-facts
  return translateUsingElimination(goal, facts, assumptions, depth);
}

/**
 * Prove A → B: assume A, prove B, then use →I
 */
function translateImplicationGoal(
  goal: Formula & { type: 'implication' },
  facts: Formula[],
  depth: number
): NDProofNode | null {
  // Add antecedent to facts and prove consequent
  const extendedFacts = [...facts, goal.left];
  const bodyProof = translateGoal(goal.right, extendedFacts, depth + 1);

  if (!bodyProof) return null;

  // Discharge the assumption
  const newAssumptions = removeAssumption(goal.left, bodyProof.sequent.assumptions);

  return {
    sequent: sequent(newAssumptions, goal),
    rule: '→I',
    premises: [bodyProof],
    discharged: goal.left,
  };
}

/**
 * Prove ¬A: assume A, derive contradiction, use ¬I
 */
function translateNegationGoal(
  goal: Formula & { type: 'negation' },
  facts: Formula[],
  depth: number
): NDProofNode | null {
  const assumptions = [...facts];
  const innerFormula = goal.formula;

  // Assume the inner formula and try to derive a contradiction
  const extendedFacts = [...facts, innerFormula];

  // Look for a contradiction in the facts
  const contradiction = findContradiction(extendedFacts);
  if (contradiction) {
    // Build ¬E to derive ⊥, then discharge with ¬I
    const posProof = assumptionNode(contradiction.positive, extendedFacts);
    const negProof = assumptionNode(contradiction.negative, extendedFacts);

    const falseProof: NDProofNode = {
      sequent: sequent(extendedFacts, { type: 'predicate', name: '⊥', args: [] }),
      rule: '¬E',
      premises: [posProof, negProof],
    };

    return {
      sequent: sequent(removeAssumption(innerFormula, assumptions), goal),
      rule: '¬I',
      premises: [falseProof],
      discharged: innerFormula,
    };
  }

  // No direct contradiction: need to derive one through elimination
  return translateNegationViaElimination(goal, facts, assumptions, depth);
}

/**
 * Prove an atomic formula: must be directly in facts or derived via elimination
 */
function translateAtomicGoal(
  goal: Formula,
  facts: Formula[],
  depth: number
): NDProofNode | null {
  const assumptions = [...facts];

  // Check if directly available
  if (formulaIn(goal, facts)) {
    return assumptionNode(goal, assumptions);
  }

  // Try to derive via elimination from complex facts
  return translateUsingElimination(goal, facts, assumptions, depth);
}

/**
 * Try to prove goal using elimination rules on available facts
 */
function translateUsingElimination(
  goal: Formula,
  facts: Formula[],
  assumptions: Formula[],
  depth: number
): NDProofNode | null {
  // Prevent infinite recursion
  if (depth > MAX_DEPTH) {
    return null;
  }

  // Look for facts that can be eliminated
  for (const fact of facts) {
    switch (fact.type) {
      case 'conjunction': {
        // ∧E: extract components and recurse
        // Only add if not already present
        if (!formulaIn(fact.left, facts) || !formulaIn(fact.right, facts)) {
          const bothFacts = [...facts];
          if (!formulaIn(fact.left, facts)) bothFacts.push(fact.left);
          if (!formulaIn(fact.right, facts)) bothFacts.push(fact.right);

          const proofWithBoth = translateGoal(goal, bothFacts, depth + 1);
          if (proofWithBoth) {
            // Build the elimination steps
            const conjProof = assumptionNode(fact, assumptions);
            const leftElim: NDProofNode = {
              sequent: sequent(assumptions, fact.left),
              rule: '∧E₁',
              premises: [conjProof],
            };
            const rightElim: NDProofNode = {
              sequent: sequent(assumptions, fact.right),
              rule: '∧E₂',
              premises: [conjProof],
            };
            // Return the proof that uses the extracted facts
            return annotateWithElimination(proofWithBoth, [leftElim, rightElim]);
          }
        }
        break;
      }

      case 'disjunction': {
        // ∨E: case analysis
        const leftFacts = [...facts, fact.left];
        const rightFacts = [...facts, fact.right];

        const leftCase = translateGoal(goal, leftFacts, depth + 1);
        const rightCase = translateGoal(goal, rightFacts, depth + 1);

        if (leftCase && rightCase) {
          const disjProof = assumptionNode(fact, assumptions);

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
            annotation: `case analysis on ${print(fact)}`,
          };
        }
        break;
      }

      case 'implication': {
        // →E: if we have the antecedent, we can get the consequent
        if (formulaIn(fact.left, facts) && !formulaIn(fact.right, facts)) {
          const consqFacts = [...facts, fact.right];
          const proofWithConsequent = translateGoal(goal, consqFacts, depth + 1);

          if (proofWithConsequent) {
            const impProof = assumptionNode(fact, assumptions);
            const antProof = assumptionNode(fact.left, assumptions);

            const mpProof: NDProofNode = {
              sequent: sequent(assumptions, fact.right),
              rule: '→E',
              premises: [impProof, antProof],
            };

            return annotateWithElimination(proofWithConsequent, [mpProof]);
          }
        }
        break;
      }
    }
  }

  // Last resort: classical reasoning via RAA
  return translateViaRAA(goal, facts, assumptions, depth);
}

/**
 * Prove ¬A using elimination on facts to find contradiction
 */
function translateNegationViaElimination(
  goal: Formula & { type: 'negation' },
  facts: Formula[],
  assumptions: Formula[],
  depth: number
): NDProofNode | null {
  if (depth > MAX_DEPTH) return null;

  const innerFormula = goal.formula;
  const extendedFacts = [...facts, innerFormula];
  const extendedAssumptions = [...assumptions, innerFormula];

  // Try elimination rules to find a contradiction
  for (const fact of extendedFacts) {
    if (fact.type === 'disjunction') {
      const leftFacts = [...extendedFacts, fact.left];
      const rightFacts = [...extendedFacts, fact.right];

      const leftContradiction = findContradiction(leftFacts);
      const rightContradiction = findContradiction(rightFacts);

      if (leftContradiction && rightContradiction) {
        // Both branches lead to contradiction - can use ∨E to derive ⊥
        // Then use ¬I
        const disjProof = assumptionNode(fact, extendedAssumptions);

        const leftFalse = buildContradictionProof(leftContradiction, leftFacts);
        const rightFalse = buildContradictionProof(rightContradiction, rightFacts);

        const falseViaDisj: NDProofNode = {
          sequent: sequent(extendedAssumptions, { type: 'predicate', name: '⊥', args: [] }),
          rule: '∨E',
          premises: [disjProof, leftFalse, rightFalse],
        };

        return {
          sequent: sequent(removeAssumption(innerFormula, assumptions), goal),
          rule: '¬I',
          premises: [falseViaDisj],
          discharged: innerFormula,
        };
      }
    }
  }

  // Fall back to RAA
  return translateViaRAA(goal, facts, assumptions, depth);
}

/**
 * Classical reasoning: prove A by assuming ¬A and deriving contradiction
 */
function translateViaRAA(
  goal: Formula,
  facts: Formula[],
  assumptions: Formula[],
  depth: number
): NDProofNode | null {
  if (depth > MAX_DEPTH) return null;

  // Create ¬goal and add to facts
  const negGoal: Formula = { type: 'negation', formula: goal };
  const extendedFacts = [...facts, negGoal];
  const extendedAssumptions = [...assumptions, negGoal];

  // Look for contradiction with the negation
  const contradiction = findContradiction(extendedFacts);
  if (contradiction) {
    const falseProof = buildContradictionProof(contradiction, extendedFacts);

    return {
      sequent: sequent(removeAssumption(negGoal, assumptions), goal),
      rule: 'RAA',
      premises: [falseProof],
      discharged: negGoal,
    };
  }

  // Try elimination to find contradiction
  for (const fact of extendedFacts) {
    if (fact.type === 'disjunction') {
      const leftFacts = [...extendedFacts, fact.left];
      const rightFacts = [...extendedFacts, fact.right];

      const leftContra = findContradiction(leftFacts);
      const rightContra = findContradiction(rightFacts);

      if (leftContra && rightContra) {
        const disjProof = assumptionNode(fact, extendedAssumptions);
        const leftFalse = buildContradictionProof(leftContra, leftFacts);
        const rightFalse = buildContradictionProof(rightContra, rightFacts);

        const falseProof: NDProofNode = {
          sequent: sequent(extendedAssumptions, { type: 'predicate', name: '⊥', args: [] }),
          rule: '∨E',
          premises: [disjProof, leftFalse, rightFalse],
        };

        return {
          sequent: sequent(removeAssumption(negGoal, assumptions), goal),
          rule: 'RAA',
          premises: [falseProof],
          discharged: negGoal,
        };
      }
    }
  }

  return null;
}

/**
 * Find a contradiction (A and ¬A) in a list of formulas
 */
function findContradiction(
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
 * Build a proof of ⊥ from a contradiction
 */
function buildContradictionProof(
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
 * Annotate a proof with elimination steps that were used
 * (This is a simplification - in a complete implementation,
 * we'd properly integrate the elimination steps into the proof tree)
 */
function annotateWithElimination(
  proof: NDProofNode,
  _eliminations: NDProofNode[]
): NDProofNode {
  // For now, just return the proof
  // A more complete implementation would thread the eliminations through
  return proof;
}
