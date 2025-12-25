/**
 * Tableaux Rules
 *
 * α-rules (non-branching): decompose into formulas that must both hold
 * β-rules (branching): decompose into alternatives (at least one must hold)
 * γ-rules (universal): can be applied multiple times with different terms
 * δ-rules (existential): applied once with a fresh constant
 *
 * Rule types:
 * - Negation, Conjunction, Disjunction, Implication, Biconditional (propositional)
 * - Universal, Existential (first-order)
 */

import { Formula, Term, Theory, expandOnce, print, substitute } from '@ceclauson/logic-core';
import { SignedFormula, T, F } from './signed';

export type RuleType = 'alpha' | 'beta' | 'gamma' | 'delta' | 'expand' | 'literal';

/**
 * Result of applying an α-rule (non-branching)
 * All resulting formulas are added to the current branch
 */
export interface AlphaResult {
  type: 'alpha';
  rule: string;
  results: SignedFormula[];
}

/**
 * Result of applying a β-rule (branching)
 * Each branch array represents a new branch to create
 */
export interface BetaResult {
  type: 'beta';
  rule: string;
  branches: SignedFormula[][];
}

/**
 * Result of expanding a derived form
 */
export interface ExpandResult {
  type: 'expand';
  rule: string;
  result: SignedFormula;
}

/**
 * A literal is an atomic formula or its negation - no further decomposition
 */
export interface LiteralResult {
  type: 'literal';
}

/**
 * Result of applying a γ-rule (universal instantiation)
 * Can be applied multiple times with different terms
 * T(∀x.P(x)) → T(P(t)) for any term t
 * F(∃x.P(x)) → F(P(t)) for any term t
 */
export interface GammaResult {
  type: 'gamma';
  rule: string;
  variable: string;
  body: Formula;
  sign: 'T' | 'F';
}

/**
 * Result of applying a δ-rule (existential instantiation)
 * Applied once with a fresh constant
 * T(∃x.P(x)) → T(P(c)) where c is fresh
 * F(∀x.P(x)) → F(P(c)) where c is fresh
 */
export interface DeltaResult {
  type: 'delta';
  rule: string;
  variable: string;
  body: Formula;
  sign: 'T' | 'F';
}

export type RuleResult = AlphaResult | BetaResult | GammaResult | DeltaResult | ExpandResult | LiteralResult;

/**
 * Instantiate a gamma or delta rule with a specific term
 */
export function instantiateQuantifier(
  result: GammaResult | DeltaResult,
  term: Term
): SignedFormula {
  const subst = new Map<string, Term>([[result.variable, term]]);
  const instantiated = substitute(result.body, subst);
  return result.sign === 'T' ? T(instantiated) : F(instantiated);
}

/**
 * Check if a formula has a derived form at the TOP LEVEL only.
 * We only expand when we can't apply normal α/β rules.
 */
function hasTopLevelDerivedForm(formula: Formula, theory: Theory): boolean {
  switch (formula.type) {
    case 'predicate':
      // A predicate is top-level derived if it's defined in the theory
      return theory.hasPredicate(formula.name);
    case 'equality':
      // Equality with derived function terms needs expansion
      return containsDerivedTerms(formula.left, theory) ||
             containsDerivedTerms(formula.right, theory);
    // For all other formula types, we can apply α/β rules first
    // so no need to expand yet
    default:
      return false;
  }
}

function containsDerivedTerms(term: { type: string; name?: string; args?: any[] }, theory: Theory): boolean {
  if (term.type === 'functionApp') {
    if (theory.hasFunction(term.name!)) return true;
    return (term.args || []).some((arg: any) => containsDerivedTerms(arg, theory));
  }
  return false;
}

/**
 * Classify and apply the appropriate rule to a signed formula
 * If a theory is provided, derived forms are expanded as a rule
 */
export function applyRule(sf: SignedFormula, theory?: Theory): RuleResult {
  const { sign, formula } = sf;

  // Check for derived form expansion first (only at top level)
  if (theory && hasTopLevelDerivedForm(formula, theory)) {
    const expanded = expandOnce(formula, theory);
    // Only return expand if something actually changed
    if (print(expanded) !== print(formula)) {
      return {
        type: 'expand',
        rule: 'expand',
        result: { sign, formula: expanded },
      };
    }
  }

  switch (formula.type) {
    // =========================================================================
    // Negation
    // =========================================================================
    case 'negation':
      // T(¬A) → F(A)  [α]
      // F(¬A) → T(A)  [α]
      return {
        type: 'alpha',
        rule: sign === 'T' ? 'T¬' : 'F¬',
        results: [sign === 'T' ? F(formula.formula) : T(formula.formula)],
      };

    // =========================================================================
    // Conjunction
    // =========================================================================
    case 'conjunction':
      if (sign === 'T') {
        // T(A ∧ B) → T(A), T(B)  [α]
        return {
          type: 'alpha',
          rule: 'T∧',
          results: [T(formula.left), T(formula.right)],
        };
      } else {
        // F(A ∧ B) → F(A) | F(B)  [β]
        return {
          type: 'beta',
          rule: 'F∧',
          branches: [[F(formula.left)], [F(formula.right)]],
        };
      }

    // =========================================================================
    // Disjunction
    // =========================================================================
    case 'disjunction':
      if (sign === 'T') {
        // T(A ∨ B) → T(A) | T(B)  [β]
        return {
          type: 'beta',
          rule: 'T∨',
          branches: [[T(formula.left)], [T(formula.right)]],
        };
      } else {
        // F(A ∨ B) → F(A), F(B)  [α]
        return {
          type: 'alpha',
          rule: 'F∨',
          results: [F(formula.left), F(formula.right)],
        };
      }

    // =========================================================================
    // Implication
    // =========================================================================
    case 'implication':
      if (sign === 'T') {
        // T(A → B) → F(A) | T(B)  [β]
        return {
          type: 'beta',
          rule: 'T→',
          branches: [[F(formula.left)], [T(formula.right)]],
        };
      } else {
        // F(A → B) → T(A), F(B)  [α]
        return {
          type: 'alpha',
          rule: 'F→',
          results: [T(formula.left), F(formula.right)],
        };
      }

    // =========================================================================
    // Biconditional
    // =========================================================================
    case 'biconditional':
      if (sign === 'T') {
        // T(A ↔ B) → (T(A), T(B)) | (F(A), F(B))  [β]
        return {
          type: 'beta',
          rule: 'T↔',
          branches: [
            [T(formula.left), T(formula.right)],
            [F(formula.left), F(formula.right)],
          ],
        };
      } else {
        // F(A ↔ B) → (T(A), F(B)) | (F(A), T(B))  [β]
        return {
          type: 'beta',
          rule: 'F↔',
          branches: [
            [T(formula.left), F(formula.right)],
            [F(formula.left), T(formula.right)],
          ],
        };
      }

    // =========================================================================
    // Atomic formulas (predicates, equality) - literals, no decomposition
    // =========================================================================
    case 'predicate':
    case 'equality':
      return { type: 'literal' };

    // =========================================================================
    // Quantifiers (First-Order Logic)
    // =========================================================================
    case 'universal':
      if (sign === 'T') {
        // T(∀x.P(x)) → T(P(t)) for any term t  [γ-rule]
        return {
          type: 'gamma',
          rule: 'T∀',
          variable: formula.variable.name,
          body: formula.formula,
          sign: 'T',
        };
      } else {
        // F(∀x.P(x)) → F(P(c)) where c is fresh  [δ-rule]
        return {
          type: 'delta',
          rule: 'F∀',
          variable: formula.variable.name,
          body: formula.formula,
          sign: 'F',
        };
      }

    case 'existential':
      if (sign === 'T') {
        // T(∃x.P(x)) → T(P(c)) where c is fresh  [δ-rule]
        return {
          type: 'delta',
          rule: 'T∃',
          variable: formula.variable.name,
          body: formula.formula,
          sign: 'T',
        };
      } else {
        // F(∃x.P(x)) → F(P(t)) for any term t  [γ-rule]
        return {
          type: 'gamma',
          rule: 'F∃',
          variable: formula.variable.name,
          body: formula.formula,
          sign: 'F',
        };
      }
  }
}

/**
 * Check if a signed formula is a literal (no further decomposition possible)
 */
export function isLiteral(sf: SignedFormula, theory?: Theory): boolean {
  return applyRule(sf, theory).type === 'literal';
}

/**
 * Get the rule name for a signed formula (for display purposes)
 */
export function getRuleName(sf: SignedFormula, theory?: Theory): string | null {
  const result = applyRule(sf, theory);
  if (result.type === 'literal') return null;
  return result.rule;
}
