/**
 * Variable Substitution for Terms and Formulas
 *
 * Substitution replaces free variables with terms. It must handle
 * variable capture by renaming bound variables when necessary.
 */

import {
  Term,
  Formula,
  variable,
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

export type Substitution = Map<string, Term>;

/**
 * Get all variable names that appear in a term
 */
export function termVariables(term: Term): Set<string> {
  switch (term.type) {
    case 'variable':
      return new Set([term.name]);
    case 'functionApp': {
      const vars = new Set<string>();
      for (const arg of term.args) {
        for (const v of termVariables(arg)) {
          vars.add(v);
        }
      }
      return vars;
    }
  }
}

/**
 * Get all free variable names in a formula
 */
export function freeVariables(formula: Formula): Set<string> {
  switch (formula.type) {
    case 'predicate': {
      const vars = new Set<string>();
      for (const arg of formula.args) {
        for (const v of termVariables(arg)) {
          vars.add(v);
        }
      }
      return vars;
    }
    case 'equality': {
      const vars = new Set<string>();
      for (const v of termVariables(formula.left)) vars.add(v);
      for (const v of termVariables(formula.right)) vars.add(v);
      return vars;
    }
    case 'negation':
      return freeVariables(formula.formula);
    case 'conjunction':
    case 'disjunction':
    case 'implication':
    case 'biconditional': {
      const vars = new Set<string>();
      for (const v of freeVariables(formula.left)) vars.add(v);
      for (const v of freeVariables(formula.right)) vars.add(v);
      return vars;
    }
    case 'universal':
    case 'existential': {
      const vars = freeVariables(formula.formula);
      vars.delete(formula.variable.name);
      return vars;
    }
  }
}

/**
 * Generate a fresh variable name that doesn't clash with the given set
 */
function freshVariable(base: string, avoid: Set<string>): string {
  if (!avoid.has(base)) return base;

  let i = 1;
  while (avoid.has(`${base}${i}`)) {
    i++;
  }
  return `${base}${i}`;
}

/**
 * Substitute variables in a term
 */
export function substituteTerm(term: Term, subst: Substitution): Term {
  switch (term.type) {
    case 'variable': {
      const replacement = subst.get(term.name);
      return replacement ?? term;
    }
    case 'functionApp':
      return functionApp(
        term.name,
        term.args.map((arg) => substituteTerm(arg, subst))
      );
  }
}

/**
 * Substitute free variables in a formula
 *
 * This handles variable capture by renaming bound variables when necessary.
 * For example, substituting [y/x] in ∀y.P(x,y) must rename the bound y
 * to avoid capturing the free y in the substitution.
 */
export function substitute(formula: Formula, subst: Substitution): Formula {
  switch (formula.type) {
    case 'predicate':
      return predicate(
        formula.name,
        formula.args.map((arg) => substituteTerm(arg, subst))
      );

    case 'equality':
      return equality(
        substituteTerm(formula.left, subst),
        substituteTerm(formula.right, subst)
      );

    case 'negation':
      return negation(substitute(formula.formula, subst));

    case 'conjunction':
      return conjunction(
        substitute(formula.left, subst),
        substitute(formula.right, subst)
      );

    case 'disjunction':
      return disjunction(
        substitute(formula.left, subst),
        substitute(formula.right, subst)
      );

    case 'implication':
      return implication(
        substitute(formula.left, subst),
        substitute(formula.right, subst)
      );

    case 'biconditional':
      return biconditional(
        substitute(formula.left, subst),
        substitute(formula.right, subst)
      );

    case 'universal':
    case 'existential': {
      const boundVar = formula.variable.name;

      // If the bound variable is being substituted, remove it from substitution
      // (bound variables shadow free variables)
      const newSubst = new Map(subst);
      newSubst.delete(boundVar);

      // Check if we need to rename to avoid capture
      // Capture occurs if: (1) we're substituting some var x with a term containing boundVar,
      // and (2) x is free in the body
      const bodyFree = freeVariables(formula.formula);
      let needsRename = false;

      for (const [varName, term] of subst) {
        if (bodyFree.has(varName) && termVariables(term).has(boundVar)) {
          needsRename = true;
          break;
        }
      }

      if (needsRename) {
        // Collect all variables to avoid
        const avoid = new Set<string>();
        for (const v of bodyFree) avoid.add(v);
        for (const [, term] of subst) {
          for (const v of termVariables(term)) avoid.add(v);
        }

        // Generate fresh name and rename
        const freshName = freshVariable(boundVar, avoid);
        const renameSubst = new Map<string, Term>([[boundVar, variable(freshName)]]);
        const renamedBody = substitute(formula.formula, renameSubst);

        const finalBody = substitute(renamedBody, newSubst);
        const newVar = variable(freshName);

        return formula.type === 'universal'
          ? universal(newVar, finalBody)
          : existential(newVar, finalBody);
      }

      // No capture, just substitute in body
      const newBody = substitute(formula.formula, newSubst);
      return formula.type === 'universal'
        ? universal(formula.variable, newBody)
        : existential(formula.variable, newBody);
    }
  }
}

/**
 * Create a substitution from parallel arrays of variable names and terms
 */
export function makeSubstitution(names: string[], terms: Term[]): Substitution {
  if (names.length !== terms.length) {
    throw new Error('Substitution: names and terms must have same length');
  }
  const subst = new Map<string, Term>();
  for (let i = 0; i < names.length; i++) {
    subst.set(names[i]!, terms[i]!);
  }
  return subst;
}
