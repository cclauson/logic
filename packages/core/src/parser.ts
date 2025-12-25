/**
 * Recursive Descent Parser for First-Order Logic
 *
 * Grammar (informal):
 *   formula     → iff
 *   iff         → implies (('↔' | 'iff' | '<->') implies)*
 *   implies     → disjunction (('→' | 'implies' | '->') disjunction)*
 *   disjunction → conjunction (('∨' | 'or' | '|') conjunction)*
 *   conjunction → unary (('∧' | 'and' | '&') unary)*
 *   unary       → ('¬' | 'not' | '~') unary | quantified
 *   quantified  → ('∀' | 'forall' | '∃' | 'exists') IDENT '.' formula | primary
 *   primary     → IDENT '(' termList ')' | term '=' term | '(' formula ')'
 *   term        → IDENT '(' termList ')' | IDENT
 *   termList    → term (',' term)*
 *
 * Precedence (low to high): iff, implies, or, and, not/quantifiers, atoms
 * Associativity: implies and iff are right-associative; and, or are left-associative
 */

import {
  Formula,
  Term,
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
import { Token, TokenType, tokenize } from './lexer';
import { ParseError } from './errors';

export class Parser {
  private pos = 0;
  private tokens: Token[] = [];

  constructor(private readonly source: string) {}

  parse(): Formula {
    this.tokens = tokenize(this.source);
    const formula = this.parseFormula();

    if (!this.isAtEnd()) {
      throw this.error(`Unexpected token: ${this.peek().value}`);
    }

    return formula;
  }

  parseTerm(): Term {
    this.tokens = tokenize(this.source);
    const term = this.term();

    if (!this.isAtEnd()) {
      throw this.error(`Unexpected token: ${this.peek().value}`);
    }

    return term;
  }

  // =========================================================================
  // Formula parsing
  // =========================================================================

  private parseFormula(): Formula {
    return this.iff();
  }

  private iff(): Formula {
    let left = this.implies();

    while (this.match(TokenType.IFF)) {
      const right = this.implies();
      left = biconditional(left, right);
    }

    return left;
  }

  private implies(): Formula {
    let left = this.disjunction();

    // Right associative: a → b → c = a → (b → c)
    if (this.match(TokenType.IMPLIES)) {
      const right = this.implies();
      left = implication(left, right);
    }

    return left;
  }

  private disjunction(): Formula {
    let left = this.conjunction();

    while (this.match(TokenType.OR)) {
      const right = this.conjunction();
      left = disjunction(left, right);
    }

    return left;
  }

  private conjunction(): Formula {
    let left = this.unary();

    while (this.match(TokenType.AND)) {
      const right = this.unary();
      left = conjunction(left, right);
    }

    return left;
  }

  private unary(): Formula {
    if (this.match(TokenType.NOT)) {
      return negation(this.unary());
    }

    return this.quantified();
  }

  private quantified(): Formula {
    if (this.match(TokenType.FORALL)) {
      const v = this.expectIdent('variable');
      this.expect(TokenType.DOT);
      const body = this.parseFormula();
      return universal(variable(v), body);
    }

    if (this.match(TokenType.EXISTS)) {
      const v = this.expectIdent('variable');
      this.expect(TokenType.DOT);
      const body = this.parseFormula();
      return existential(variable(v), body);
    }

    return this.primary();
  }

  private primary(): Formula {
    // Parenthesized formula
    if (this.match(TokenType.LPAREN)) {
      const formula = this.parseFormula();
      this.expect(TokenType.RPAREN);
      return formula;
    }

    // Must be a predicate or equality
    // First parse a term, then check for = or end
    const firstTerm = this.term();

    // Check for equality
    if (this.match(TokenType.EQUALS)) {
      const secondTerm = this.term();
      return equality(firstTerm, secondTerm);
    }

    // Must be a predicate (0-arity predicate from a variable, or predicate from function app)
    if (firstTerm.type === 'variable') {
      // A lone variable is a 0-arity predicate
      return predicate(firstTerm.name, []);
    } else {
      // A function application becomes a predicate
      return predicate(firstTerm.name, firstTerm.args);
    }
  }

  // =========================================================================
  // Term parsing
  // =========================================================================

  private term(): Term {
    const name = this.expectIdent('term');

    // Check for function application
    if (this.match(TokenType.LPAREN)) {
      const args = this.termList();
      this.expect(TokenType.RPAREN);
      return functionApp(name, args);
    }

    // Just a variable
    return variable(name);
  }

  private termList(): Term[] {
    const terms: Term[] = [];

    // Handle empty argument list
    if (this.check(TokenType.RPAREN)) {
      return terms;
    }

    terms.push(this.term());

    while (this.match(TokenType.COMMA)) {
      terms.push(this.term());
    }

    return terms;
  }

  // =========================================================================
  // Helper methods
  // =========================================================================

  private peek(): Token {
    return this.tokens[this.pos] ?? {
      type: TokenType.EOF,
      value: '',
      location: { offset: this.source.length, line: 1, column: 1 },
    };
  }

  private check(type: TokenType): boolean {
    return this.peek().type === type;
  }

  private match(type: TokenType): boolean {
    if (this.check(type)) {
      this.pos++;
      return true;
    }
    return false;
  }

  private expect(type: TokenType): Token {
    if (this.check(type)) {
      return this.tokens[this.pos++]!;
    }
    throw this.error(`Expected ${type}, got ${this.peek().type}`);
  }

  private expectIdent(context: string): string {
    const token = this.peek();
    if (token.type === TokenType.IDENT) {
      this.pos++;
      return token.value;
    }
    throw this.error(`Expected identifier for ${context}, got ${token.type}`);
  }

  private isAtEnd(): boolean {
    return this.peek().type === TokenType.EOF;
  }

  private error(message: string): ParseError {
    const token = this.peek();
    return new ParseError(message, token.location, this.source);
  }
}

/**
 * Parse a first-order logic formula
 */
export function parse(source: string): Formula {
  return new Parser(source).parse();
}

/**
 * Parse a term
 */
export function parseTerm(source: string): Term {
  return new Parser(source).parseTerm();
}
