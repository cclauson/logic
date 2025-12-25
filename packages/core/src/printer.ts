/**
 * Pretty Printer for First-Order Logic AST
 * Supports both Unicode and ASCII output styles
 */

import { Formula, Term } from './ast';

export type PrintStyle = 'unicode' | 'ascii';

interface Symbols {
  forall: string;
  exists: string;
  and: string;
  or: string;
  not: string;
  implies: string;
  iff: string;
}

const UNICODE_SYMBOLS: Symbols = {
  forall: '∀',
  exists: '∃',
  and: '∧',
  or: '∨',
  not: '¬',
  implies: '→',
  iff: '↔',
};

const ASCII_SYMBOLS: Symbols = {
  forall: 'forall ',
  exists: 'exists ',
  and: ' and ',
  or: ' or ',
  not: 'not ',
  implies: ' -> ',
  iff: ' <-> ',
};

// Precedence levels for determining when to add parentheses
const PRECEDENCE: Record<Formula['type'], number> = {
  biconditional: 1,
  implication: 2,
  disjunction: 3,
  conjunction: 4,
  negation: 5,
  universal: 5,
  existential: 5,
  predicate: 6,
  equality: 6,
};

export class Printer {
  private symbols: Symbols;

  constructor(private style: PrintStyle = 'unicode') {
    this.symbols = style === 'unicode' ? UNICODE_SYMBOLS : ASCII_SYMBOLS;
  }

  printFormula(formula: Formula): string {
    return this.formula(formula, 0);
  }

  printTerm(term: Term): string {
    return this.term(term);
  }

  private formula(f: Formula, parentPrecedence: number): string {
    const thisPrecedence = PRECEDENCE[f.type];
    const needsParens = thisPrecedence < parentPrecedence;

    let result: string;

    switch (f.type) {
      case 'predicate':
        if (f.args.length === 0) {
          result = f.name;
        } else {
          result = `${f.name}(${f.args.map((t) => this.term(t)).join(', ')})`;
        }
        break;

      case 'equality':
        result = `${this.term(f.left)} = ${this.term(f.right)}`;
        break;

      case 'negation':
        result = `${this.symbols.not}${this.formula(f.formula, thisPrecedence)}`;
        break;

      case 'conjunction':
        result = `${this.formula(f.left, thisPrecedence)}${this.style === 'unicode' ? ' ' + this.symbols.and + ' ' : this.symbols.and}${this.formula(f.right, thisPrecedence + 1)}`;
        break;

      case 'disjunction':
        result = `${this.formula(f.left, thisPrecedence)}${this.style === 'unicode' ? ' ' + this.symbols.or + ' ' : this.symbols.or}${this.formula(f.right, thisPrecedence + 1)}`;
        break;

      case 'implication':
        result = `${this.formula(f.left, thisPrecedence + 1)}${this.style === 'unicode' ? ' ' + this.symbols.implies + ' ' : this.symbols.implies}${this.formula(f.right, thisPrecedence)}`;
        break;

      case 'biconditional':
        result = `${this.formula(f.left, thisPrecedence + 1)}${this.style === 'unicode' ? ' ' + this.symbols.iff + ' ' : this.symbols.iff}${this.formula(f.right, thisPrecedence + 1)}`;
        break;

      case 'universal':
        result = `${this.symbols.forall}${f.variable.name}.${this.formula(f.formula, 0)}`;
        break;

      case 'existential':
        result = `${this.symbols.exists}${f.variable.name}.${this.formula(f.formula, 0)}`;
        break;
    }

    return needsParens ? `(${result})` : result;
  }

  private term(t: Term): string {
    switch (t.type) {
      case 'variable':
        return t.name;
      case 'functionApp':
        if (t.args.length === 0) {
          return t.name;
        }
        return `${t.name}(${t.args.map((arg) => this.term(arg)).join(', ')})`;
    }
  }
}

/**
 * Print a formula to a string
 */
export function print(formula: Formula, style: PrintStyle = 'unicode'): string {
  return new Printer(style).printFormula(formula);
}

/**
 * Print a term to a string
 */
export function printTerm(term: Term, style: PrintStyle = 'unicode'): string {
  return new Printer(style).printTerm(term);
}
