/**
 * Lexer for First-Order Logic
 * Supports both Unicode (∀, ∃, ∧, ∨, →, ↔, ¬) and ASCII (forall, exists, and, or, implies, iff, not)
 */

import { ParseError, SourceLocation } from './errors';

export enum TokenType {
  // Quantifiers
  FORALL = 'FORALL',
  EXISTS = 'EXISTS',

  // Logical connectives
  AND = 'AND',
  OR = 'OR',
  NOT = 'NOT',
  IMPLIES = 'IMPLIES',
  IFF = 'IFF',

  // Equality
  EQUALS = 'EQUALS',

  // Punctuation
  LPAREN = 'LPAREN',
  RPAREN = 'RPAREN',
  DOT = 'DOT',
  COMMA = 'COMMA',

  // Identifier
  IDENT = 'IDENT',

  // End of input
  EOF = 'EOF',
}

export interface Token {
  type: TokenType;
  value: string;
  location: SourceLocation;
}

// Keywords mapped to token types
const KEYWORDS: Record<string, TokenType> = {
  forall: TokenType.FORALL,
  exists: TokenType.EXISTS,
  and: TokenType.AND,
  or: TokenType.OR,
  not: TokenType.NOT,
  implies: TokenType.IMPLIES,
  iff: TokenType.IFF,
};

// Single/multi-char symbols
const SYMBOLS: Record<string, TokenType> = {
  // Unicode
  '∀': TokenType.FORALL,
  '∃': TokenType.EXISTS,
  '∧': TokenType.AND,
  '∨': TokenType.OR,
  '¬': TokenType.NOT,
  '→': TokenType.IMPLIES,
  '↔': TokenType.IFF,
  // ASCII alternatives
  '&': TokenType.AND,
  '|': TokenType.OR,
  '~': TokenType.NOT,
  // Common
  '=': TokenType.EQUALS,
  '(': TokenType.LPAREN,
  ')': TokenType.RPAREN,
  '.': TokenType.DOT,
  ',': TokenType.COMMA,
};

// Multi-char ASCII operators
const MULTI_CHAR_OPERATORS: Record<string, TokenType> = {
  '->': TokenType.IMPLIES,
  '<->': TokenType.IFF,
};

export class Lexer {
  private pos = 0;
  private line = 1;
  private column = 1;

  constructor(private readonly source: string) {}

  tokenize(): Token[] {
    const tokens: Token[] = [];

    while (!this.isAtEnd()) {
      this.skipWhitespace();
      if (this.isAtEnd()) break;

      const token = this.nextToken();
      tokens.push(token);
    }

    tokens.push({
      type: TokenType.EOF,
      value: '',
      location: this.currentLocation(),
    });

    return tokens;
  }

  private nextToken(): Token {
    const location = this.currentLocation();

    // Try multi-char operators first
    for (const [op, type] of Object.entries(MULTI_CHAR_OPERATORS)) {
      if (this.source.slice(this.pos, this.pos + op.length) === op) {
        this.advance(op.length);
        return { type, value: op, location };
      }
    }

    // Single-char symbols
    const char = this.peek();
    if (char in SYMBOLS) {
      this.advance();
      return { type: SYMBOLS[char]!, value: char, location };
    }

    // Identifiers and keywords
    if (this.isIdentStart(char)) {
      return this.readIdentifier(location);
    }

    throw new ParseError(`Unexpected character: ${char}`, location, this.source);
  }

  private readIdentifier(location: SourceLocation): Token {
    const start = this.pos;

    while (!this.isAtEnd() && this.isIdentChar(this.peek())) {
      this.advance();
    }

    const value = this.source.slice(start, this.pos);

    // Check if it's a keyword
    const keyword = KEYWORDS[value.toLowerCase()];
    if (keyword) {
      return { type: keyword, value, location };
    }

    return { type: TokenType.IDENT, value, location };
  }

  private isIdentStart(char: string): boolean {
    return /[a-zA-Z_]/.test(char);
  }

  private isIdentChar(char: string): boolean {
    return /[a-zA-Z0-9_]/.test(char);
  }

  private skipWhitespace(): void {
    while (!this.isAtEnd() && /\s/.test(this.peek())) {
      if (this.peek() === '\n') {
        this.line++;
        this.column = 1;
      } else {
        this.column++;
      }
      this.pos++;
    }
  }

  private peek(): string {
    return this.source[this.pos] ?? '';
  }

  private advance(count = 1): void {
    for (let i = 0; i < count; i++) {
      if (this.source[this.pos] === '\n') {
        this.line++;
        this.column = 1;
      } else {
        this.column++;
      }
      this.pos++;
    }
  }

  private isAtEnd(): boolean {
    return this.pos >= this.source.length;
  }

  private currentLocation(): SourceLocation {
    return {
      offset: this.pos,
      line: this.line,
      column: this.column,
    };
  }
}

export function tokenize(source: string): Token[] {
  return new Lexer(source).tokenize();
}
