import { describe, it, expect } from 'vitest';
import { tokenize, TokenType } from '../src/lexer';

describe('Lexer', () => {
  it('tokenizes Unicode symbols', () => {
    const tokens = tokenize('∀x.∃y.P(x,y)');
    expect(tokens.map((t) => t.type)).toEqual([
      TokenType.FORALL,
      TokenType.IDENT,
      TokenType.DOT,
      TokenType.EXISTS,
      TokenType.IDENT,
      TokenType.DOT,
      TokenType.IDENT,
      TokenType.LPAREN,
      TokenType.IDENT,
      TokenType.COMMA,
      TokenType.IDENT,
      TokenType.RPAREN,
      TokenType.EOF,
    ]);
  });

  it('tokenizes ASCII keywords', () => {
    const tokens = tokenize('forall x. exists y. P(x, y)');
    expect(tokens.map((t) => t.type)).toEqual([
      TokenType.FORALL,
      TokenType.IDENT,
      TokenType.DOT,
      TokenType.EXISTS,
      TokenType.IDENT,
      TokenType.DOT,
      TokenType.IDENT,
      TokenType.LPAREN,
      TokenType.IDENT,
      TokenType.COMMA,
      TokenType.IDENT,
      TokenType.RPAREN,
      TokenType.EOF,
    ]);
  });

  it('tokenizes logical connectives (Unicode)', () => {
    const tokens = tokenize('P ∧ Q ∨ R → S ↔ T');
    expect(tokens.map((t) => t.type)).toEqual([
      TokenType.IDENT,
      TokenType.AND,
      TokenType.IDENT,
      TokenType.OR,
      TokenType.IDENT,
      TokenType.IMPLIES,
      TokenType.IDENT,
      TokenType.IFF,
      TokenType.IDENT,
      TokenType.EOF,
    ]);
  });

  it('tokenizes logical connectives (ASCII)', () => {
    const tokens = tokenize('P and Q or R implies S iff T');
    expect(tokens.map((t) => t.type)).toEqual([
      TokenType.IDENT,
      TokenType.AND,
      TokenType.IDENT,
      TokenType.OR,
      TokenType.IDENT,
      TokenType.IMPLIES,
      TokenType.IDENT,
      TokenType.IFF,
      TokenType.IDENT,
      TokenType.EOF,
    ]);
  });

  it('tokenizes ASCII arrow operators', () => {
    const tokens = tokenize('P -> Q <-> R');
    expect(tokens.map((t) => t.type)).toEqual([
      TokenType.IDENT,
      TokenType.IMPLIES,
      TokenType.IDENT,
      TokenType.IFF,
      TokenType.IDENT,
      TokenType.EOF,
    ]);
  });

  it('tokenizes alternative ASCII symbols', () => {
    const tokens = tokenize('~P & Q | R');
    expect(tokens.map((t) => t.type)).toEqual([
      TokenType.NOT,
      TokenType.IDENT,
      TokenType.AND,
      TokenType.IDENT,
      TokenType.OR,
      TokenType.IDENT,
      TokenType.EOF,
    ]);
  });

  it('tokenizes negation', () => {
    const tokens = tokenize('¬P');
    expect(tokens.map((t) => t.type)).toEqual([
      TokenType.NOT,
      TokenType.IDENT,
      TokenType.EOF,
    ]);
  });

  it('tokenizes equality', () => {
    const tokens = tokenize('x = y');
    expect(tokens.map((t) => t.type)).toEqual([
      TokenType.IDENT,
      TokenType.EQUALS,
      TokenType.IDENT,
      TokenType.EOF,
    ]);
  });

  it('preserves identifier values', () => {
    const tokens = tokenize('Human(socrates)');
    expect(tokens[0]).toMatchObject({ type: TokenType.IDENT, value: 'Human' });
    expect(tokens[2]).toMatchObject({ type: TokenType.IDENT, value: 'socrates' });
  });

  it('tracks line and column numbers', () => {
    const tokens = tokenize('P\nQ');
    expect(tokens[0]?.location).toEqual({ offset: 0, line: 1, column: 1 });
    expect(tokens[1]?.location).toEqual({ offset: 2, line: 2, column: 1 });
  });
});
