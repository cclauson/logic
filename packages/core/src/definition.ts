/**
 * Definitions and Theories
 *
 * A Definition defines a predicate or function in terms of other predicates/functions.
 * A Theory is a collection of definitions.
 */

import { Term, Formula } from './ast';

/**
 * A predicate definition: P(x₁, ..., xₙ) := φ
 * where φ is a formula with free variables among x₁, ..., xₙ
 */
export interface PredicateDefinition {
  kind: 'predicate';
  name: string;
  params: string[];
  body: Formula;
}

/**
 * A function definition: f(x₁, ..., xₙ) := t
 * where t is a term with variables among x₁, ..., xₙ
 */
export interface FunctionDefinition {
  kind: 'function';
  name: string;
  params: string[];
  body: Term;
}

export type Definition = PredicateDefinition | FunctionDefinition;

/**
 * Create a predicate definition
 */
export function definePredicate(
  name: string,
  params: string[],
  body: Formula
): PredicateDefinition {
  return { kind: 'predicate', name, params, body };
}

/**
 * Create a function definition
 */
export function defineFunction(
  name: string,
  params: string[],
  body: Term
): FunctionDefinition {
  return { kind: 'function', name, params, body };
}

/**
 * A Theory is an immutable collection of definitions.
 * Use the builder methods to create new theories with additional definitions.
 */
export class Theory {
  private readonly predicates: Map<string, PredicateDefinition>;
  private readonly functions: Map<string, FunctionDefinition>;

  constructor(
    predicates: Map<string, PredicateDefinition> = new Map(),
    functions: Map<string, FunctionDefinition> = new Map()
  ) {
    this.predicates = predicates;
    this.functions = functions;
  }

  /**
   * Create an empty theory
   */
  static empty(): Theory {
    return new Theory();
  }

  /**
   * Add a definition to the theory, returning a new theory
   */
  define(def: Definition): Theory {
    if (def.kind === 'predicate') {
      const newPredicates = new Map(this.predicates);
      newPredicates.set(def.name, def);
      return new Theory(newPredicates, this.functions);
    } else {
      const newFunctions = new Map(this.functions);
      newFunctions.set(def.name, def);
      return new Theory(this.predicates, newFunctions);
    }
  }

  /**
   * Add multiple definitions
   */
  defineAll(defs: Definition[]): Theory {
    let theory: Theory = this;
    for (const def of defs) {
      theory = theory.define(def);
    }
    return theory;
  }

  /**
   * Look up a predicate definition
   */
  lookupPredicate(name: string): PredicateDefinition | undefined {
    return this.predicates.get(name);
  }

  /**
   * Look up a function definition
   */
  lookupFunction(name: string): FunctionDefinition | undefined {
    return this.functions.get(name);
  }

  /**
   * Check if a predicate is defined
   */
  hasPredicate(name: string): boolean {
    return this.predicates.has(name);
  }

  /**
   * Check if a function is defined
   */
  hasFunction(name: string): boolean {
    return this.functions.has(name);
  }

  /**
   * Get all predicate definitions
   */
  allPredicates(): PredicateDefinition[] {
    return Array.from(this.predicates.values());
  }

  /**
   * Get all function definitions
   */
  allFunctions(): FunctionDefinition[] {
    return Array.from(this.functions.values());
  }

  /**
   * Get all definitions
   */
  allDefinitions(): Definition[] {
    return [...this.allPredicates(), ...this.allFunctions()];
  }
}
