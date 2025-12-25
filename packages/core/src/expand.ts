/**
 * Expansion of Derived Forms
 *
 * Expands predicates and functions defined in a Theory to their definitions.
 */

import {
  Term,
  Formula,
  functionApp,
  predicate,
  equality,
  negation,
  conjunction,
  disjunction,
  implication,
  biconditional,
  universal,
  existential,
} from './ast';
import { Theory } from './definition';
import { substitute, substituteTerm, makeSubstitution } from './substitute';

/**
 * Expand function applications in a term (one level)
 */
export function expandTermOnce(term: Term, theory: Theory): Term {
  switch (term.type) {
    case 'variable':
      return term;

    case 'functionApp': {
      // First, recursively expand arguments
      const expandedArgs = term.args.map((arg) => expandTermOnce(arg, theory));

      // Check if this function is defined
      const def = theory.lookupFunction(term.name);
      if (def) {
        if (def.params.length !== expandedArgs.length) {
          throw new Error(
            `Function ${term.name} expects ${def.params.length} arguments, got ${expandedArgs.length}`
          );
        }
        // Substitute parameters with arguments in the body
        const subst = makeSubstitution(def.params, expandedArgs);
        return substituteTerm(def.body, subst);
      }

      // Not defined, just return with expanded args
      return functionApp(term.name, expandedArgs);
    }
  }
}

/**
 * Fully expand all function applications in a term
 */
export function expandTerm(term: Term, theory: Theory): Term {
  let current = term;
  let expanded = expandTermOnce(current, theory);

  // Keep expanding until no more changes
  // (handles nested definitions)
  while (!termsEqual(current, expanded)) {
    current = expanded;
    expanded = expandTermOnce(current, theory);
  }

  return expanded;
}

/**
 * Expand derived predicates in a formula (one level)
 */
export function expandOnce(formula: Formula, theory: Theory): Formula {
  switch (formula.type) {
    case 'predicate': {
      // First expand terms in arguments
      const expandedArgs = formula.args.map((arg) => expandTermOnce(arg, theory));

      // Check if this predicate is defined
      const def = theory.lookupPredicate(formula.name);
      if (def) {
        if (def.params.length !== expandedArgs.length) {
          throw new Error(
            `Predicate ${formula.name} expects ${def.params.length} arguments, got ${expandedArgs.length}`
          );
        }
        // Substitute parameters with arguments in the body
        const subst = makeSubstitution(def.params, expandedArgs);
        return substitute(def.body, subst);
      }

      // Not defined, just return with expanded args
      return predicate(formula.name, expandedArgs);
    }

    case 'equality':
      return equality(
        expandTermOnce(formula.left, theory),
        expandTermOnce(formula.right, theory)
      );

    case 'negation':
      return negation(expandOnce(formula.formula, theory));

    case 'conjunction':
      return conjunction(
        expandOnce(formula.left, theory),
        expandOnce(formula.right, theory)
      );

    case 'disjunction':
      return disjunction(
        expandOnce(formula.left, theory),
        expandOnce(formula.right, theory)
      );

    case 'implication':
      return implication(
        expandOnce(formula.left, theory),
        expandOnce(formula.right, theory)
      );

    case 'biconditional':
      return biconditional(
        expandOnce(formula.left, theory),
        expandOnce(formula.right, theory)
      );

    case 'universal':
      return universal(formula.variable, expandOnce(formula.formula, theory));

    case 'existential':
      return existential(formula.variable, expandOnce(formula.formula, theory));
  }
}

/**
 * Fully expand all derived forms in a formula
 */
export function expand(formula: Formula, theory: Theory): Formula {
  let current = formula;
  let expanded = expandOnce(current, theory);

  // Keep expanding until no more changes
  while (!formulasEqual(current, expanded)) {
    current = expanded;
    expanded = expandOnce(current, theory);
  }

  return expanded;
}

// ============================================================================
// Equality helpers (for detecting fixed point)
// ============================================================================

function termsEqual(a: Term, b: Term): boolean {
  if (a.type !== b.type) return false;

  switch (a.type) {
    case 'variable':
      return a.name === (b as typeof a).name;
    case 'functionApp': {
      const bFunc = b as typeof a;
      if (a.name !== bFunc.name) return false;
      if (a.args.length !== bFunc.args.length) return false;
      return a.args.every((arg, i) => termsEqual(arg, bFunc.args[i]!));
    }
  }
}

function formulasEqual(a: Formula, b: Formula): boolean {
  if (a.type !== b.type) return false;

  switch (a.type) {
    case 'predicate': {
      const bPred = b as typeof a;
      if (a.name !== bPred.name) return false;
      if (a.args.length !== bPred.args.length) return false;
      return a.args.every((arg, i) => termsEqual(arg, bPred.args[i]!));
    }

    case 'equality': {
      const bEq = b as typeof a;
      return termsEqual(a.left, bEq.left) && termsEqual(a.right, bEq.right);
    }

    case 'negation':
      return formulasEqual(a.formula, (b as typeof a).formula);

    case 'conjunction':
    case 'disjunction':
    case 'implication':
    case 'biconditional': {
      const bBin = b as typeof a;
      return formulasEqual(a.left, bBin.left) && formulasEqual(a.right, bBin.right);
    }

    case 'universal':
    case 'existential': {
      const bQuant = b as typeof a;
      return (
        a.variable.name === bQuant.variable.name &&
        formulasEqual(a.formula, bQuant.formula)
      );
    }
  }
}
