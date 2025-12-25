import { describe, it, expect } from 'vitest';
import { parse } from '../src/parser';
import { print } from '../src/printer';

describe('Roundtrip (parse -> print -> parse)', () => {
  const testCases = [
    // Atomic formulas
    'P',
    'Human(socrates)',
    'Loves(x, y)',
    'x = y',
    'f(x) = g(y)',

    // Negation
    '¬P',
    '¬¬P',
    '¬Human(x)',

    // Binary connectives
    'P ∧ Q',
    'P ∨ Q',
    'P → Q',
    'P ↔ Q',

    // Precedence
    'P ∨ Q ∧ R',
    'P → Q ∨ R',
    '¬P ∧ Q',

    // Quantifiers
    '∀x.P(x)',
    '∃x.P(x)',
    '∀x.∃y.R(x, y)',
    '∀x.P(x) → Q(x)',

    // Complex formulas
    '∀x.Human(x) → Mortal(x)',
    '∃x.Human(x) ∧ Wise(x)',
    '∀x.∀y.Loves(x, y) → Loves(y, x)',
    '(P ∨ Q) ∧ R',
    'P → (Q → R)',
  ];

  for (const input of testCases) {
    it(`roundtrips: ${input}`, () => {
      const ast1 = parse(input);
      const printed = print(ast1, 'unicode');
      const ast2 = parse(printed);

      expect(ast2).toEqual(ast1);
    });
  }

  it('roundtrips with ASCII style', () => {
    const input = 'forall x. Human(x) implies Mortal(x)';
    const ast1 = parse(input);
    const printed = print(ast1, 'ascii');
    const ast2 = parse(printed);

    expect(ast2).toEqual(ast1);
  });
});

describe('Printer output format', () => {
  it('prints in Unicode style by default', () => {
    const ast = parse('forall x. P(x) and Q(x)');
    expect(print(ast)).toBe('∀x.P(x) ∧ Q(x)');
  });

  it('prints in ASCII style when requested', () => {
    const ast = parse('∀x. P(x) ∧ Q(x)');
    expect(print(ast, 'ascii')).toBe('forall x.P(x) and Q(x)');
  });

  it('adds parentheses to preserve precedence', () => {
    const ast = parse('(P ∨ Q) ∧ R');
    expect(print(ast)).toBe('(P ∨ Q) ∧ R');
  });

  it('does not add unnecessary parentheses', () => {
    const ast = parse('P ∨ Q ∧ R');
    expect(print(ast)).toBe('P ∨ Q ∧ R');
  });
});
