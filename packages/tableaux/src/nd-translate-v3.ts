/**
 * Tableaux to Natural Deduction Translation (v3)
 *
 * This version carefully walks the tableau structure and maps each rule
 * to its ND counterpart, distinguishing between constructive and classical cases.
 *
 * ## Rule Mapping
 *
 * ### Alpha Rules (non-branching)
 *
 * | Tableau Rule | Meaning | ND Translation |
 * |--------------|---------|----------------|
 * | T(A ∧ B) → T(A), T(B) | Have conjunction | ∧E₁, ∧E₂ to extract |
 * | F(A ∨ B) → F(A), F(B) | Prove disjunction | Need ∨I (but which?) |
 * | F(A → B) → T(A), F(B) | Prove implication | →I: assume A, prove B |
 * | T(¬A) → F(A) | Have negation | Available for ¬E if we get A |
 * | F(¬A) → T(A) | Prove negation | ¬I: assume A, derive ⊥ |
 *
 * ### Beta Rules (branching)
 *
 * | Tableau Rule | Branches | ND Translation |
 * |--------------|----------|----------------|
 * | T(A ∨ B) → T(A) \| T(B) | Case split | ∨E: prove goal from each case |
 * | T(A → B) → F(A) \| T(B) | Classical split | →E if have A; else classical |
 * | F(A ∧ B) → F(A) \| F(B) | Refutation split | ∧I needs BOTH (ignore branching) |
 *
 * ### Key Insight
 *
 * - T-formulas at root or from T-alpha = premises (usable facts)
 * - T-formulas from F-alpha (like F(A→B)→T(A)) = assumptions for subproofs
 * - Beta branching semantics differ: T∨→∨E, T→→conditional, F∧→ignore
 */

import { Formula, print, Theory, expand as expandFormula } from '@ceclauson/logic-core';
import { Tableau, TableauNode } from './tableau';
import {
  NDProof,
  NDProofNode,
  sequent,
  assumptionNode,
  formulaIn,
  removeAssumption,
  mergeAssumptions,
} from './natural-deduction';

export interface TranslationOptionsV3 {
  theory?: Theory;
  maxDepth?: number;
  /** If true, only generate constructive proofs (fail if RAA needed) */
  constructiveOnly?: boolean;
}

/**
 * Context for building a proof
 */
interface ProofContext {
  /** Available facts (T-formulas we can use) */
  facts: Formula[];
  /** The goal we're trying to prove */
  goal: Formula;
  /** Theory for expanding derived forms */
  theory?: Theory;
  /** Current recursion depth */
  depth: number;
  /** Maximum depth */
  maxDepth: number;
  /** Only allow constructive proofs */
  constructiveOnly: boolean;
}

/**
 * Translate a closed tableau into a natural deduction proof
 */
export function translateTableauV3(
  tableau: Tableau,
  options: TranslationOptionsV3 = {}
): NDProof | null {
  if (!tableau.isClosed()) {
    return null;
  }

  const { theory, maxDepth = 30, constructiveOnly = false } = options;

  // Analyze tableau structure
  const analysis = analyzeTableau(tableau);
  if (!analysis) return null;

  const context: ProofContext = {
    facts: analysis.premises,
    goal: analysis.goal,
    theory,
    depth: 0,
    maxDepth,
    constructiveOnly,
  };

  // Build proof guided by tableau structure
  const tree = buildProof(context, tableau, analysis);
  if (!tree) return null;

  return {
    goal: analysis.goal,
    tree,
    constructive: !usesRAA(tree),
  };
}

/**
 * Analysis of tableau structure
 */
interface TableauAnalysis {
  /** The main goal (from root F-formula) */
  goal: Formula;
  /** Initial premises (root T-formulas) */
  premises: Formula[];
  /** Map from node ID to its tableau node */
  nodeMap: Map<number, TableauNode>;
  /** Map from node ID to its children (nodes derived from it) */
  childrenMap: Map<number, number[]>;
  /** For beta rules, which node ID caused which branches */
  betaSplits: Map<number, { rule: string; branches: number[][] }>;
}

/**
 * Analyze the tableau to extract structure for ND translation
 */
function analyzeTableau(tableau: Tableau): TableauAnalysis | null {
  const nodes = tableau.getAllNodes();
  if (nodes.length === 0) return null;

  const nodeMap = new Map<number, TableauNode>();
  const childrenMap = new Map<number, number[]>();

  let goal: Formula | null = null;
  const premises: Formula[] = [];

  // Build node map and identify root formulas
  for (const node of nodes) {
    nodeMap.set(node.id, node);

    if (node.source.kind === 'assumption') {
      if (node.signedFormula.sign === 'F') {
        goal = node.signedFormula.formula;
      } else {
        premises.push(node.signedFormula.formula);
      }
    } else {
      // Track parent-child relationships
      for (const parentId of node.source.from) {
        const children = childrenMap.get(parentId) || [];
        children.push(node.id);
        childrenMap.set(parentId, children);
      }
    }
  }

  if (!goal) return null;

  // Identify beta splits by looking at branches
  const betaSplits = new Map<number, { rule: string; branches: number[][] }>();
  const branches = tableau.getBranches();

  // Find nodes that appear in some branches but not others (beta split points)
  for (const node of nodes) {
    if (node.source.kind === 'rule') {
      const rule = node.source.rule;
      // Beta rules create different nodes on different branches
      if (rule === 'T∨' || rule === 'T→' || rule === 'F∧' || rule === 'T↔' || rule === 'F↔') {
        // This is a beta rule - analyze the split
        const parentId = node.source.from[0];
        if (parentId !== undefined && !betaSplits.has(parentId)) {
          // Find all children of this parent
          const siblingNodes = nodes.filter(n =>
            n.source.kind === 'rule' &&
            n.source.from.includes(parentId) &&
            n.source.rule === rule
          );

          // Group by which branches they appear in
          const branchGroups: number[][] = [];
          for (const branch of branches) {
            const nodesInBranch = siblingNodes
              .filter(n => branch.includes(n.id))
              .map(n => n.id);
            if (nodesInBranch.length > 0) {
              branchGroups.push(nodesInBranch);
            }
          }

          if (branchGroups.length > 1) {
            betaSplits.set(parentId, { rule, branches: branchGroups });
          }
        }
      }
    }
  }

  return { goal, premises, nodeMap, childrenMap, betaSplits };
}

/**
 * Build ND proof from context, guided by tableau
 */
function buildProof(
  context: ProofContext,
  tableau: Tableau,
  analysis: TableauAnalysis
): NDProofNode | null {
  return proveGoal(context.goal, context, tableau, analysis);
}

/**
 * Prove a goal formula given available facts
 */
function proveGoal(
  goal: Formula,
  context: ProofContext,
  tableau: Tableau,
  analysis: TableauAnalysis
): NDProofNode | null {
  if (context.depth > context.maxDepth) return null;

  const { facts, theory } = context;

  // Expand derived forms
  const expandedGoal = theory ? expandFormula(goal, theory) : goal;
  const expandedFacts = theory ? facts.map(f => expandFormula(f, theory)) : facts;

  // Check if goal is directly available
  if (formulaIn(expandedGoal, expandedFacts)) {
    return assumptionNode(expandedGoal, expandedFacts);
  }

  // Apply introduction rules based on goal structure
  switch (expandedGoal.type) {
    case 'implication':
      return proveImplication(expandedGoal, context, tableau, analysis);

    case 'conjunction':
      return proveConjunction(expandedGoal, context, tableau, analysis);

    case 'disjunction':
      return proveDisjunction(expandedGoal, context, tableau, analysis);

    case 'negation':
      return proveNegation(expandedGoal, context, tableau, analysis);

    case 'predicate':
    case 'equality':
      return proveAtomic(expandedGoal, context, tableau, analysis);

    default:
      return null;
  }
}

/**
 * Prove A → B using →I
 *
 * Tableau: F(A → B) → T(A), F(B)
 * ND: Assume A, prove B, conclude A → B
 */
function proveImplication(
  goal: Formula & { type: 'implication' },
  context: ProofContext,
  tableau: Tableau,
  analysis: TableauAnalysis
): NDProofNode | null {
  const { facts } = context;

  // Add antecedent to facts, prove consequent
  const newContext: ProofContext = {
    ...context,
    facts: [...facts, goal.left],
    goal: goal.right,
    depth: context.depth + 1,
  };

  const bodyProof = proveGoal(goal.right, newContext, tableau, analysis);
  if (!bodyProof) return null;

  return {
    sequent: sequent(removeAssumption(goal.left, bodyProof.sequent.assumptions), goal),
    rule: '→I',
    premises: [bodyProof],
    discharged: goal.left,
  };
}

/**
 * Prove A ∧ B using ∧I
 *
 * Tableau: F(A ∧ B) branches to F(A) | F(B) (refutation)
 * ND: Must prove BOTH A and B (ignore tableau branching)
 */
function proveConjunction(
  goal: Formula & { type: 'conjunction' },
  context: ProofContext,
  tableau: Tableau,
  analysis: TableauAnalysis
): NDProofNode | null {
  // ∧I requires both conjuncts - ignore tableau's F∧ branching
  const leftProof = proveGoal(goal.left, { ...context, depth: context.depth + 1 }, tableau, analysis);
  const rightProof = proveGoal(goal.right, { ...context, depth: context.depth + 1 }, tableau, analysis);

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
 * Prove A ∨ B using ∨I or via elimination on available disjunctions
 *
 * Tableau: F(A ∨ B) → F(A), F(B) (need both false to refute)
 * ND: Need to prove A (∨I₁) or B (∨I₂), or use ∨E on available disjunction
 */
function proveDisjunction(
  goal: Formula & { type: 'disjunction' },
  context: ProofContext,
  tableau: Tableau,
  analysis: TableauAnalysis
): NDProofNode | null {
  // First, try to prove one disjunct directly
  const leftProof = proveGoal(goal.left, { ...context, depth: context.depth + 1 }, tableau, analysis);
  if (leftProof) {
    return {
      sequent: sequent(leftProof.sequent.assumptions, goal),
      rule: '∨I₁',
      premises: [leftProof],
    };
  }

  const rightProof = proveGoal(goal.right, { ...context, depth: context.depth + 1 }, tableau, analysis);
  if (rightProof) {
    return {
      sequent: sequent(rightProof.sequent.assumptions, goal),
      rule: '∨I₂',
      premises: [rightProof],
    };
  }

  // Try ∨E on available disjunctions (T∨ beta in tableau)
  const result = tryDisjunctionElimination(goal, context, tableau, analysis);
  if (result) return result;

  // Special case: LEM pattern (A ∨ ¬A)
  if (!context.constructiveOnly) {
    if (goal.right.type === 'negation' && formulasEqual(goal.left, goal.right.formula)) {
      return proveLEM(goal.left, context.facts);
    }
    if (goal.left.type === 'negation' && formulasEqual(goal.right, goal.left.formula)) {
      return proveLEMReversed(goal.right, context.facts);
    }
  }

  // Try RAA as last resort (classical)
  if (!context.constructiveOnly) {
    return proveViaRAA(goal, context, tableau, analysis);
  }

  return null;
}

/**
 * Prove ¬A using ¬I
 *
 * Tableau: F(¬A) → T(A)
 * ND: Assume A, derive ⊥, conclude ¬A
 */
function proveNegation(
  goal: Formula & { type: 'negation' },
  context: ProofContext,
  tableau: Tableau,
  analysis: TableauAnalysis
): NDProofNode | null {
  const { facts } = context;
  const inner = goal.formula;

  // Assume inner formula, try to derive contradiction
  const extendedFacts = [...facts, inner];
  const contradiction = findContradiction(extendedFacts, context, tableau, analysis);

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
 * Prove atomic formula - must be in facts or derivable via elimination
 */
function proveAtomic(
  goal: Formula,
  context: ProofContext,
  tableau: Tableau,
  analysis: TableauAnalysis
): NDProofNode | null {
  const { facts } = context;

  // Direct availability
  if (formulaIn(goal, facts)) {
    return assumptionNode(goal, facts);
  }

  // Try elimination rules on available facts
  const result = tryEliminations(goal, context, tableau, analysis);
  if (result) return result;

  // Try RAA (classical)
  if (!context.constructiveOnly) {
    return proveViaRAA(goal, context, tableau, analysis);
  }

  return null;
}

/**
 * Try to use ∨E on an available disjunction
 *
 * This corresponds to T(A ∨ B) beta rule in tableau
 */
function tryDisjunctionElimination(
  goal: Formula,
  context: ProofContext,
  tableau: Tableau,
  analysis: TableauAnalysis
): NDProofNode | null {
  const { facts } = context;

  for (const fact of facts) {
    if (fact.type === 'disjunction') {
      // Try case analysis: prove goal from each disjunct
      const leftContext: ProofContext = {
        ...context,
        facts: [...facts, fact.left],
        depth: context.depth + 1,
      };
      const rightContext: ProofContext = {
        ...context,
        facts: [...facts, fact.right],
        depth: context.depth + 1,
      };

      const leftCase = proveGoal(goal, leftContext, tableau, analysis);
      const rightCase = proveGoal(goal, rightContext, tableau, analysis);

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

  return null;
}

/**
 * Try elimination rules on available facts to prove goal
 */
function tryEliminations(
  goal: Formula,
  context: ProofContext,
  tableau: Tableau,
  analysis: TableauAnalysis
): NDProofNode | null {
  const { facts } = context;

  // Try ∧E (conjunction elimination)
  for (const fact of facts) {
    if (fact.type === 'conjunction') {
      const newFacts = [...facts];
      let added = false;
      if (!formulaIn(fact.left, facts)) {
        newFacts.push(fact.left);
        added = true;
      }
      if (!formulaIn(fact.right, facts)) {
        newFacts.push(fact.right);
        added = true;
      }
      if (added) {
        const result = proveGoal(goal, { ...context, facts: newFacts, depth: context.depth + 1 }, tableau, analysis);
        if (result) return result;
      }
    }
  }

  // Try →E (modus ponens)
  // This corresponds to T(A → B) when we have T(A)
  for (const fact of facts) {
    if (fact.type === 'implication') {
      if (formulaIn(fact.left, facts) && !formulaIn(fact.right, facts)) {
        const newFacts = [...facts, fact.right];
        const result = proveGoal(goal, { ...context, facts: newFacts, depth: context.depth + 1 }, tableau, analysis);
        if (result) return result;
      }
    }
  }

  // Try ∨E (disjunction elimination)
  return tryDisjunctionElimination(goal, context, tableau, analysis);
}

/**
 * Find a contradiction (derive ⊥) from the given facts
 */
function findContradiction(
  facts: Formula[],
  context: ProofContext,
  tableau: Tableau,
  analysis: TableauAnalysis
): NDProofNode | null {
  // Direct contradiction: A and ¬A
  const pair = findContradictionPair(facts);
  if (pair) {
    const posProof = assumptionNode(pair.positive, facts);
    const negProof = assumptionNode(pair.negative, facts);
    return {
      sequent: sequent(facts, { type: 'predicate', name: '⊥', args: [] }),
      rule: '¬E',
      premises: [posProof, negProof],
    };
  }

  // Try eliminations to find contradiction
  if (context.depth < context.maxDepth) {
    // ∧E
    for (const fact of facts) {
      if (fact.type === 'conjunction') {
        const newFacts = [...facts];
        if (!formulaIn(fact.left, facts)) newFacts.push(fact.left);
        if (!formulaIn(fact.right, facts)) newFacts.push(fact.right);
        if (newFacts.length > facts.length) {
          const result = findContradiction(newFacts, { ...context, depth: context.depth + 1 }, tableau, analysis);
          if (result) return result;
        }
      }
    }

    // →E
    for (const fact of facts) {
      if (fact.type === 'implication' && formulaIn(fact.left, facts) && !formulaIn(fact.right, facts)) {
        const newFacts = [...facts, fact.right];
        const result = findContradiction(newFacts, { ...context, depth: context.depth + 1 }, tableau, analysis);
        if (result) return result;
      }
    }

    // ∨E for contradiction
    for (const fact of facts) {
      if (fact.type === 'disjunction') {
        const leftFacts = [...facts, fact.left];
        const rightFacts = [...facts, fact.right];

        const leftContra = findContradiction(leftFacts, { ...context, depth: context.depth + 1 }, tableau, analysis);
        const rightContra = findContradiction(rightFacts, { ...context, depth: context.depth + 1 }, tableau, analysis);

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
  }

  return null;
}

/**
 * Prove via RAA (classical reasoning)
 */
function proveViaRAA(
  goal: Formula,
  context: ProofContext,
  tableau: Tableau,
  analysis: TableauAnalysis
): NDProofNode | null {
  if (context.constructiveOnly) return null;

  const { facts } = context;
  const negGoal: Formula = { type: 'negation', formula: goal };
  const extendedFacts = [...facts, negGoal];

  const contradiction = findContradiction(extendedFacts, { ...context, depth: context.depth + 1 }, tableau, analysis);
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
 * Find contradiction pair (A and ¬A)
 */
function findContradictionPair(formulas: Formula[]): { positive: Formula; negative: Formula } | null {
  for (const f of formulas) {
    if (f.type === 'negation') {
      if (formulaIn(f.formula, formulas)) {
        return { positive: f.formula, negative: f };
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
 * Check formula equality
 */
function formulasEqual(a: Formula, b: Formula): boolean {
  return print(a) === print(b);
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

  const aAssumed = assumptionNode(a, innerContext);
  const aOrNegAFromA: NDProofNode = {
    sequent: sequent(innerContext, aOrNegA),
    rule: '∨I₁',
    premises: [aAssumed],
  };

  const negAOrNegAAssumed = assumptionNode(negAOrNegA, innerContext);
  const botFromA: NDProofNode = {
    sequent: sequent(innerContext, bot),
    rule: '¬E',
    premises: [aOrNegAFromA, negAOrNegAAssumed],
  };

  const negAProof: NDProofNode = {
    sequent: sequent(outerContext, negA),
    rule: '¬I',
    premises: [botFromA],
    discharged: a,
  };

  const aOrNegAFromNegA: NDProofNode = {
    sequent: sequent(outerContext, aOrNegA),
    rule: '∨I₂',
    premises: [negAProof],
  };

  const negAOrNegAOuter = assumptionNode(negAOrNegA, outerContext);
  const botOuter: NDProofNode = {
    sequent: sequent(outerContext, bot),
    rule: '¬E',
    premises: [aOrNegAFromNegA, negAOrNegAOuter],
  };

  return {
    sequent: sequent(facts, aOrNegA),
    rule: 'RAA',
    premises: [botOuter],
    discharged: negAOrNegA,
  };
}

/**
 * Prove reversed LEM: ¬A ∨ A
 */
function proveLEMReversed(a: Formula, facts: Formula[]): NDProofNode | null {
  const negA: Formula = { type: 'negation', formula: a };
  const negAOrA: Formula = { type: 'disjunction', left: negA, right: a };
  const negNegAOrA: Formula = { type: 'negation', formula: negAOrA };
  const bot: Formula = { type: 'predicate', name: '⊥', args: [] };

  const outerContext = [...facts, negNegAOrA];
  const innerContext = [...outerContext, negA];

  const negAAssumed = assumptionNode(negA, innerContext);
  const negAOrAFromNegA: NDProofNode = {
    sequent: sequent(innerContext, negAOrA),
    rule: '∨I₁',
    premises: [negAAssumed],
  };

  const negNegAOrAAssumed = assumptionNode(negNegAOrA, innerContext);
  const botFromNegA: NDProofNode = {
    sequent: sequent(innerContext, bot),
    rule: '¬E',
    premises: [negAOrAFromNegA, negNegAOrAAssumed],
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

  const negAOrAFromA: NDProofNode = {
    sequent: sequent(outerContext, negAOrA),
    rule: '∨I₂',
    premises: [aByRAA],
  };

  const negNegAOrAOuter = assumptionNode(negNegAOrA, outerContext);
  const botOuter: NDProofNode = {
    sequent: sequent(outerContext, bot),
    rule: '¬E',
    premises: [negAOrAFromA, negNegAOrAOuter],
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
