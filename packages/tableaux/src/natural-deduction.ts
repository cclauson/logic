/**
 * Natural Deduction Types
 *
 * Represents natural deduction proofs in Gentzen tree format.
 * Each node shows a sequent: Γ ⊢ A (assumptions ⊢ conclusion)
 *
 * The proof tree is built bottom-up: the root is the final conclusion,
 * and children are the premises used to derive it.
 */

import { Formula, print } from '@ceclauson/logic-core';

/**
 * A sequent represents a judgment: from assumptions Γ, we can derive A
 */
export interface Sequent {
  assumptions: Formula[];  // Γ (list of active assumptions)
  conclusion: Formula;     // A (what we're proving)
}

/**
 * Natural deduction inference rules
 */
export type NDRule =
  // Conjunction
  | '∧I'      // Conjunction introduction: from A and B, derive A ∧ B
  | '∧E₁'     // Conjunction elimination left: from A ∧ B, derive A
  | '∧E₂'     // Conjunction elimination right: from A ∧ B, derive B
  // Disjunction
  | '∨I₁'     // Disjunction intro left: from A, derive A ∨ B
  | '∨I₂'     // Disjunction intro right: from B, derive A ∨ B
  | '∨E'      // Disjunction elimination (case analysis)
  // Implication
  | '→I'      // Implication intro: assuming A, if we derive B, then derive A → B
  | '→E'      // Implication elimination (modus ponens): from A → B and A, derive B
  // Negation
  | '¬I'      // Negation intro: assuming A, if we derive ⊥, then derive ¬A
  | '¬E'      // Negation elimination: from A and ¬A, derive ⊥
  // Absurdity
  | '⊥E'      // Ex falso: from ⊥, derive anything
  | 'RAA'     // Reductio ad absurdum: assuming ¬A, if we derive ⊥, then derive A
  // Structural
  | 'assumption'  // Using an assumption
  | 'axiom';      // An axiom (premise given)

/**
 * A node in a natural deduction proof tree
 */
export interface NDProofNode {
  sequent: Sequent;
  rule: NDRule;
  /**
   * Premises (children in the proof tree).
   * For rules like ∨E, there are 3 premises:
   * 1. The disjunction A ∨ B
   * 2. The derivation from A
   * 3. The derivation from B
   */
  premises: NDProofNode[];
  /**
   * For rules that discharge assumptions (→I, ¬I, ∨E, RAA),
   * this indicates which assumption is being discharged.
   */
  discharged?: Formula;
  /**
   * Optional annotation for the derivation
   */
  annotation?: string;
}

/**
 * A complete natural deduction proof
 */
export interface NDProof {
  /** The goal being proved (what the proof establishes) */
  goal: Formula;
  /** The proof tree */
  tree: NDProofNode;
  /** Whether this is a constructive (intuitionistic) proof */
  constructive: boolean;
}

/**
 * Create a sequent
 */
export function sequent(assumptions: Formula[], conclusion: Formula): Sequent {
  return { assumptions, conclusion };
}

/**
 * Create an assumption node (a leaf in the proof tree)
 */
export function assumptionNode(formula: Formula, assumptions: Formula[]): NDProofNode {
  return {
    sequent: sequent(assumptions, formula),
    rule: 'assumption',
    premises: [],
  };
}

/**
 * Create an axiom node (a premise that doesn't need justification)
 */
export function axiomNode(formula: Formula): NDProofNode {
  return {
    sequent: sequent([formula], formula),
    rule: 'axiom',
    premises: [],
  };
}

/**
 * Check if a formula appears in a list (structural equality via print)
 */
export function formulaIn(formula: Formula, list: Formula[]): boolean {
  const target = print(formula);
  return list.some(f => print(f) === target);
}

/**
 * Remove a formula from a list of assumptions
 */
export function removeAssumption(formula: Formula, assumptions: Formula[]): Formula[] {
  const target = print(formula);
  return assumptions.filter(f => print(f) !== target);
}

/**
 * Merge two assumption lists (union, avoiding duplicates)
 */
export function mergeAssumptions(a: Formula[], b: Formula[]): Formula[] {
  const result = [...a];
  const seen = new Set(a.map(f => print(f)));
  for (const f of b) {
    const s = print(f);
    if (!seen.has(s)) {
      result.push(f);
      seen.add(s);
    }
  }
  return result;
}
