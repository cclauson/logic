/**
 * First-Order Logic AST Types
 */

// ============================================================================
// Terms
// ============================================================================

export interface Variable {
  type: 'variable';
  name: string;
}

export interface FunctionApp {
  type: 'functionApp';
  name: string;
  args: Term[];
}

export type Term = Variable | FunctionApp;

// Helper: Constants are just 0-arity function applications
export function isConstant(term: Term): term is FunctionApp {
  return term.type === 'functionApp' && term.args.length === 0;
}

// ============================================================================
// Formulas
// ============================================================================

export interface Predicate {
  type: 'predicate';
  name: string;
  args: Term[];
}

export interface Equality {
  type: 'equality';
  left: Term;
  right: Term;
}

export interface Negation {
  type: 'negation';
  formula: Formula;
}

export interface Conjunction {
  type: 'conjunction';
  left: Formula;
  right: Formula;
}

export interface Disjunction {
  type: 'disjunction';
  left: Formula;
  right: Formula;
}

export interface Implication {
  type: 'implication';
  left: Formula;
  right: Formula;
}

export interface Biconditional {
  type: 'biconditional';
  left: Formula;
  right: Formula;
}

export interface Universal {
  type: 'universal';
  variable: Variable;
  formula: Formula;
}

export interface Existential {
  type: 'existential';
  variable: Variable;
  formula: Formula;
}

export type Formula =
  | Predicate
  | Equality
  | Negation
  | Conjunction
  | Disjunction
  | Implication
  | Biconditional
  | Universal
  | Existential;

// ============================================================================
// AST Constructors (for convenience)
// ============================================================================

export function variable(name: string): Variable {
  return { type: 'variable', name };
}

export function functionApp(name: string, args: Term[]): FunctionApp {
  return { type: 'functionApp', name, args };
}

export function constant(name: string): FunctionApp {
  return functionApp(name, []);
}

export function predicate(name: string, args: Term[]): Predicate {
  return { type: 'predicate', name, args };
}

export function equality(left: Term, right: Term): Equality {
  return { type: 'equality', left, right };
}

export function negation(formula: Formula): Negation {
  return { type: 'negation', formula };
}

export function conjunction(left: Formula, right: Formula): Conjunction {
  return { type: 'conjunction', left, right };
}

export function disjunction(left: Formula, right: Formula): Disjunction {
  return { type: 'disjunction', left, right };
}

export function implication(left: Formula, right: Formula): Implication {
  return { type: 'implication', left, right };
}

export function biconditional(left: Formula, right: Formula): Biconditional {
  return { type: 'biconditional', left, right };
}

export function universal(variable: Variable, formula: Formula): Universal {
  return { type: 'universal', variable, formula };
}

export function existential(variable: Variable, formula: Formula): Existential {
  return { type: 'existential', variable, formula };
}
