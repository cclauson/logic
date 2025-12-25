import { describe, it, expect } from 'vitest';
import { parse, parseTerm } from '../src/parser';
import {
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
} from '../src/ast';

describe('Parser - Terms', () => {
  it('parses a variable', () => {
    expect(parseTerm('x')).toEqual(variable('x'));
  });

  it('parses a constant (0-arity function)', () => {
    expect(parseTerm('socrates')).toEqual(variable('socrates'));
  });

  it('parses a function application', () => {
    expect(parseTerm('f(x)')).toEqual(functionApp('f', [variable('x')]));
  });

  it('parses nested function applications', () => {
    expect(parseTerm('f(g(x), y)')).toEqual(
      functionApp('f', [functionApp('g', [variable('x')]), variable('y')])
    );
  });

  it('parses a 0-arity function application', () => {
    expect(parseTerm('c()')).toEqual(functionApp('c', []));
  });
});

describe('Parser - Atomic Formulas', () => {
  it('parses a propositional variable', () => {
    expect(parse('P')).toEqual(predicate('P', []));
  });

  it('parses a predicate with arguments', () => {
    expect(parse('Human(socrates)')).toEqual(
      predicate('Human', [variable('socrates')])
    );
  });

  it('parses equality', () => {
    expect(parse('x = y')).toEqual(equality(variable('x'), variable('y')));
  });

  it('parses equality with function terms', () => {
    expect(parse('f(x) = g(y)')).toEqual(
      equality(functionApp('f', [variable('x')]), functionApp('g', [variable('y')]))
    );
  });
});

describe('Parser - Negation', () => {
  it('parses negation (Unicode)', () => {
    expect(parse('¬P')).toEqual(negation(predicate('P', [])));
  });

  it('parses negation (ASCII not)', () => {
    expect(parse('not P')).toEqual(negation(predicate('P', [])));
  });

  it('parses negation (ASCII ~)', () => {
    expect(parse('~P')).toEqual(negation(predicate('P', [])));
  });

  it('parses double negation', () => {
    expect(parse('¬¬P')).toEqual(negation(negation(predicate('P', []))));
  });
});

describe('Parser - Binary Connectives', () => {
  it('parses conjunction (Unicode)', () => {
    expect(parse('P ∧ Q')).toEqual(conjunction(predicate('P', []), predicate('Q', [])));
  });

  it('parses conjunction (ASCII)', () => {
    expect(parse('P and Q')).toEqual(conjunction(predicate('P', []), predicate('Q', [])));
  });

  it('parses disjunction', () => {
    expect(parse('P ∨ Q')).toEqual(disjunction(predicate('P', []), predicate('Q', [])));
  });

  it('parses implication', () => {
    expect(parse('P → Q')).toEqual(implication(predicate('P', []), predicate('Q', [])));
  });

  it('parses biconditional', () => {
    expect(parse('P ↔ Q')).toEqual(biconditional(predicate('P', []), predicate('Q', [])));
  });
});

describe('Parser - Precedence', () => {
  it('and binds tighter than or', () => {
    // P ∨ Q ∧ R = P ∨ (Q ∧ R)
    expect(parse('P ∨ Q ∧ R')).toEqual(
      disjunction(predicate('P', []), conjunction(predicate('Q', []), predicate('R', [])))
    );
  });

  it('or binds tighter than implies', () => {
    // P → Q ∨ R = P → (Q ∨ R)
    expect(parse('P → Q ∨ R')).toEqual(
      implication(predicate('P', []), disjunction(predicate('Q', []), predicate('R', [])))
    );
  });

  it('implies binds tighter than iff', () => {
    // P ↔ Q → R = P ↔ (Q → R)
    expect(parse('P ↔ Q → R')).toEqual(
      biconditional(predicate('P', []), implication(predicate('Q', []), predicate('R', [])))
    );
  });

  it('implies is right associative', () => {
    // P → Q → R = P → (Q → R)
    expect(parse('P → Q → R')).toEqual(
      implication(
        predicate('P', []),
        implication(predicate('Q', []), predicate('R', []))
      )
    );
  });

  it('and is left associative', () => {
    // P ∧ Q ∧ R = (P ∧ Q) ∧ R
    expect(parse('P ∧ Q ∧ R')).toEqual(
      conjunction(
        conjunction(predicate('P', []), predicate('Q', [])),
        predicate('R', [])
      )
    );
  });

  it('negation binds tightest', () => {
    // ¬P ∧ Q = (¬P) ∧ Q
    expect(parse('¬P ∧ Q')).toEqual(
      conjunction(negation(predicate('P', [])), predicate('Q', []))
    );
  });
});

describe('Parser - Quantifiers', () => {
  it('parses universal quantifier (Unicode)', () => {
    expect(parse('∀x.P(x)')).toEqual(
      universal(variable('x'), predicate('P', [variable('x')]))
    );
  });

  it('parses universal quantifier (ASCII)', () => {
    expect(parse('forall x. P(x)')).toEqual(
      universal(variable('x'), predicate('P', [variable('x')]))
    );
  });

  it('parses existential quantifier', () => {
    expect(parse('∃x.P(x)')).toEqual(
      existential(variable('x'), predicate('P', [variable('x')]))
    );
  });

  it('parses nested quantifiers', () => {
    expect(parse('∀x.∃y.R(x,y)')).toEqual(
      universal(
        variable('x'),
        existential(variable('y'), predicate('R', [variable('x'), variable('y')]))
      )
    );
  });

  it('quantifier body extends to end', () => {
    // ∀x. P(x) → Q(x) = ∀x. (P(x) → Q(x))
    expect(parse('∀x. P(x) → Q(x)')).toEqual(
      universal(
        variable('x'),
        implication(predicate('P', [variable('x')]), predicate('Q', [variable('x')]))
      )
    );
  });
});

describe('Parser - Parentheses', () => {
  it('overrides precedence with parentheses', () => {
    expect(parse('(P ∨ Q) ∧ R')).toEqual(
      conjunction(
        disjunction(predicate('P', []), predicate('Q', [])),
        predicate('R', [])
      )
    );
  });

  it('handles nested parentheses', () => {
    expect(parse('((P))')).toEqual(predicate('P', []));
  });
});

describe('Parser - Complex Formulas', () => {
  it('parses a complex formula', () => {
    // ∀x. Human(x) → ∃y. Parent(y, x)
    expect(parse('∀x. Human(x) → ∃y. Parent(y, x)')).toEqual(
      universal(
        variable('x'),
        implication(
          predicate('Human', [variable('x')]),
          existential(variable('y'), predicate('Parent', [variable('y'), variable('x')]))
        )
      )
    );
  });
});
